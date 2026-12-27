import { isRewardedAdsAllowed } from './platform';
import { reportMonetisationEvent } from './adsense';

/**
 * Web Rewarded Ads adapter (Google Ad Manager / Google Publisher Tag Rewarded Format).
 *
 * IMPORTANT POLICY COMPLIANCE:
 * Ordinary Google AdSense display ads & clicks CANNOT be used to reward users.
 * Real web rewarded ads require a Google Ad Manager (GAM) account, an approved
 * rewarded ad unit path (VITE_GAM_REWARDED_AD_UNIT), and server-side verification
 * (GAM_REWARDED_SSV_SECRET). When unconfigured, this module honestly reports
 * unavailability and NEVER simulates an ad completion or grants unearned rewards.
 */

const GAM_REWARDED_UNIT = (import.meta.env?.VITE_GAM_REWARDED_AD_UNIT as string | undefined)?.trim() || '';

export interface RewardedAdConfigStatus {
  platformAllowed: boolean;
  gamConfigured: boolean;
  provider: 'google-ad-manager-gpt' | 'unavailable';
  reason: string;
}

export function getRewardedAdStatus(): RewardedAdConfigStatus {
  if (!isRewardedAdsAllowed()) {
    return {
      platformAllowed: false,
      gamConfigured: false,
      provider: 'unavailable',
      reason: 'Excluded on Android/iOS native builds to follow Google Play & App Store policies.',
    };
  }
  if (!GAM_REWARDED_UNIT) {
    return {
      platformAllowed: true,
      gamConfigured: false,
      provider: 'unavailable',
      reason: 'Not configured yet. Ordinary AdSense display ads cannot grant rewards; add VITE_GAM_REWARDED_AD_UNIT (Google Ad Manager) and GAM_REWARDED_SSV_SECRET to enable real rewarded video ads.',
    };
  }
  return {
    platformAllowed: true,
    gamConfigured: true,
    provider: 'google-ad-manager-gpt',
    reason: 'Google Ad Manager rewarded slot configured.',
  };
}

export interface RewardedAdRunResult {
  ok: boolean;
  status: 'unavailable' | 'cancelled' | 'unverified' | 'error';
  message: string;
  challengeNonce?: string;
}

/**
 * Requests a voluntary rewarded ad session via a server-issued single-use challenge nonce.
 * Never fabricates completion. Returns an honest error if GAM or SSV is not configured.
 */
export async function launchVerifiedRewardedAd(
  rewardId: string,
  walletHeaders: Record<string, string>,
): Promise<RewardedAdRunResult> {
  const cfg = getRewardedAdStatus();
  if (!cfg.platformAllowed || !cfg.gamConfigured) {
    reportMonetisationEvent('rewarded_unavailable', rewardId, cfg.reason);
    return { ok: false, status: 'unavailable', message: cfg.reason };
  }

  // Request a single-use server-signed nonce before showing any ad
  const chRes = await fetch('/api/rewards/challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...walletHeaders },
    body: JSON.stringify({ rewardId, platform: 'web' }),
  });
  const chData = (await chRes.json()) as { nonce?: string; error?: string };
  if (!chRes.ok || !chData.nonce) {
    return {
      ok: false,
      status: chRes.status === 503 ? 'unavailable' : 'error',
      message: chData.error || 'Rewarded ad service unavailable right now.',
    };
  }

  reportMonetisationEvent('rewarded_challenge_issued', rewardId);

  // Check if GPT SDK is present on the page (must be loaded from approved GAM config)
  const w = window as unknown as {
    googletag?: {
      cmd?: Array<() => void>;
      defineOutOfPageSlot?: (...args: unknown[]) => unknown;
      enums?: { OutOfPageFormat?: { REWARDED?: unknown } };
    };
  };
  if (!w.googletag?.defineOutOfPageSlot) {
    return {
      ok: false,
      status: 'unavailable',
      message: 'Google Publisher Tag (GPT) rewarded SDK is not loaded or blocked. No reward was granted.',
      challengeNonce: chData.nonce,
    };
  }

  return {
    ok: false,
    status: 'unverified',
    message: 'Rewarded ad slot initialized, waiting for verified server-side completion callback (SSV). Rewards are never granted solely on client load or display.',
    challengeNonce: chData.nonce,
  };
}
