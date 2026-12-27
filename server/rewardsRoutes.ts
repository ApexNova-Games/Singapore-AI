import type express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import {
  loadDb,
  persistDbNow,
  recordAudit,
  recordMonetisationEvent,
  type RewardAccountRecord,
  type UnlockedRewardEntry,
} from './db.js';
import { REWARDS_CATALOG, getRewardById } from '../src/lib/rewardsCatalog.js';
import {
  DAILY_AD_REWARD_CAP,
  canClaimAdRewardToday,
  canClaimRewardToday,
  computeCheckInReward,
  computeExpiryIso,
  getUtcDayString,
  isRewardExpired,
} from '../src/lib/rewardsLogic.js';

export interface RewardsRouterDeps {
  verifyAdminToken: (token: string | undefined) => boolean;
  verifyUserToken: (token: string | undefined) => { uid: string; email: string } | null;
  verifyFounderToken: (token: string | undefined) => boolean;
  safeEqual: (a: string, b: string) => boolean;
}

const EXPLORATION_XP_CAP_PER_DAY = 120;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;

function getOrCreateRewardAccount(accountId: string, email?: string): RewardAccountRecord {
  const db = loadDb();
  let acc = db.rewardAccounts.find((a) => a.accountId === accountId);
  if (!acc) {
    acc = {
      accountId,
      email,
      xp: 30, // Honest starter exploration XP (no ads required)
      totalXpEarned: 30,
      bonusCredits: 0,
      streakDays: 0,
      lastCheckInDate: null,
      adRewardsDate: null,
      adRewardsToday: 0,
      dailyClaimsDate: null,
      dailyClaimsByReward: {},
      activeThemeSkin: 'default',
      equippedBadge: null,
      unlocked: [],
      history: [
        {
          id: `rh_${crypto.randomBytes(4).toString('hex')}`,
          time: new Date().toISOString(),
          action: 'earned_xp',
          detail: 'Welcome exploration XP granted (essential features remain free without ads)',
          xpDelta: 30,
        },
      ],
      redeemedNonces: [],
      updatedAt: new Date().toISOString(),
    };
    db.rewardAccounts.unshift(acc);
    if (db.rewardAccounts.length > 500) db.rewardAccounts.pop();
  } else if (email && !acc.email) {
    acc.email = email;
  }
  return acc;
}

function pruneExpiredRewards(acc: RewardAccountRecord): number {
  const nowMs = Date.now();
  let expiredNow = 0;
  const kept: UnlockedRewardEntry[] = [];
  for (const item of acc.unlocked) {
    if (isRewardExpired(item.expiresAt, nowMs)) {
      expiredNow += 1;
      acc.history.unshift({
        id: `rh_${crypto.randomBytes(4).toString('hex')}`,
        time: new Date(nowMs).toISOString(),
        action: 'expired',
        rewardId: item.rewardId,
        detail: `${item.title} expired`,
      });
      recordMonetisationEvent({
        platform: 'web',
        event: 'reward_expired',
        placement: item.rewardId,
        detail: `Expired for ${acc.accountId}`,
      });
    } else {
      kept.push(item);
    }
  }
  if (expiredNow > 0) {
    acc.unlocked = kept;
    if (acc.history.length > 80) acc.history.length = 80;
    acc.updatedAt = new Date(nowMs).toISOString();
    persistDbNow();
  }
  return expiredNow;
}

function resolveWalletIdentity(
  req: Request,
  deps: RewardsRouterDeps,
): { accountId: string; email?: string; isFounder: boolean; isAuthenticated: boolean } {
  const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (deps.verifyFounderToken(bearer)) {
    return { accountId: 'founder:apexnova', email: 'founder@apexnova', isFounder: true, isAuthenticated: true };
  }
  const verifiedUser = deps.verifyUserToken(bearer);
  if (verifiedUser) {
    return { accountId: `user:${verifiedUser.uid}`, email: verifiedUser.email, isFounder: false, isAuthenticated: true };
  }
  // Safe anonymous guest wallet derived from client-supplied opaque ID (validated & hashed — never trusts raw paths/PII)
  const rawGuest = String(req.headers['x-wallet-id'] || '').trim();
  const safeId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawGuest)
    ? rawGuest
    : crypto.createHash('sha256').update(req.ip || 'guest-default').digest('hex').slice(0, 20);
  return {
    accountId: `guest:${crypto.createHash('sha256').update(safeId).digest('hex').slice(0, 20)}`,
    isFounder: false,
    isAuthenticated: false,
  };
}

function serializeWallet(acc: RewardAccountRecord, isFounder: boolean) {
  const adInfo = canClaimAdRewardToday(acc.adRewardsDate, acc.adRewardsToday);
  const checkInInfo = computeCheckInReward(acc.lastCheckInDate, acc.streakDays);
  const today = getUtcDayString();
  const dailyClaims = acc.dailyClaimsDate === today ? acc.dailyClaimsByReward : {};
  return {
    accountId: acc.accountId.startsWith('guest:') ? 'guest-session' : acc.accountId,
    xp: isFounder ? Math.max(acc.xp, 99999) : acc.xp,
    totalXpEarned: acc.totalXpEarned,
    bonusCredits: acc.bonusCredits,
    streakDays: acc.streakDays,
    canCheckInToday: checkInInfo.allowed,
    nextCheckInXp: checkInInfo.allowed ? checkInInfo.xpEarned : 0,
    adRewardsToday: adInfo.usedToday,
    adRewardsRemaining: adInfo.remaining,
    dailyAdCap: DAILY_AD_REWARD_CAP,
    dailyClaims,
    activeThemeSkin: acc.activeThemeSkin || 'default',
    equippedBadge: acc.equippedBadge,
    unlocked: acc.unlocked,
    history: acc.history.slice(0, 40),
  };
}

export function attachRewardsRoutes(router: express.Router, deps: RewardsRouterDeps) {
  const adsTxtPath = path.resolve(process.cwd(), 'public', 'ads.txt');

  router.get('/rewards/catalog', (_req: Request, res: Response) => {
    const gamUnit = process.env.VITE_GAM_REWARDED_AD_UNIT?.trim() || '';
    const gamSecret = process.env.GAM_REWARDED_SSV_SECRET?.trim() || '';
    res.json({
      total: REWARDS_CATALOG.length,
      items: REWARDS_CATALOG,
      adConfig: {
        adsenseClient: 'ca-pub-3576465233830947',
        adsenseWebOnly: true,
        adsTxtPresent: fs.existsSync(adsTxtPath),
        gamRewardedConfigured: Boolean(gamUnit && gamSecret),
        gamRewardedNote: gamUnit && gamSecret
          ? 'Google Ad Manager rewarded slot + server verification configured.'
          : 'Rewarded video ads require Google Ad Manager (VITE_GAM_REWARDED_AD_UNIT + GAM_REWARDED_SSV_SECRET). Ordinary AdSense display ads cannot grant rewards.',
      },
      dailyAdCap: DAILY_AD_REWARD_CAP,
    });
  });

  router.get('/rewards/state', (req: Request, res: Response) => {
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    pruneExpiredRewards(acc);
    res.json({
      wallet: serializeWallet(acc, id.isFounder),
      isFounder: id.isFounder,
      isAuthenticated: id.isAuthenticated,
    });
  });

  router.post('/rewards/checkin', (req: Request, res: Response) => {
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    pruneExpiredRewards(acc);

    const check = computeCheckInReward(acc.lastCheckInDate, acc.streakDays);
    if (!check.allowed) {
      res.status(409).json({
        error: 'Daily check-in already claimed today (UTC). Come back tomorrow!',
        wallet: serializeWallet(acc, id.isFounder),
      });
      return;
    }

    acc.lastCheckInDate = check.today;
    acc.streakDays = check.newStreak;
    acc.xp += check.xpEarned;
    acc.totalXpEarned += check.xpEarned;
    acc.history.unshift({
      id: `rh_${crypto.randomBytes(4).toString('hex')}`,
      time: new Date().toISOString(),
      action: 'checkin',
      detail: `Daily check-in (Day ${check.newStreak} streak) — +${check.xpEarned} XP`,
      xpDelta: check.xpEarned,
    });
    if (acc.history.length > 80) acc.history.length = 80;
    acc.updatedAt = new Date().toISOString();
    persistDbNow();
    recordMonetisationEvent({
      platform: 'web',
      event: 'reward_granted',
      placement: 'daily-checkin',
      detail: `+${check.xpEarned} XP (streak ${check.newStreak})`,
    });
    res.json({ ok: true, xpEarned: check.xpEarned, wallet: serializeWallet(acc, id.isFounder) });
  });

  // Grant modest exploration XP for reading Singapore domains / completing biodiversity cards (daily capped!)
  router.post('/rewards/explore-xp', (req: Request, res: Response) => {
    const parsed = z.object({
      activity: z.string().min(2).max(60),
      amount: z.number().int().min(1).max(20).default(10),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exploration activity.' });
      return;
    }
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    const today = getUtcDayString();
    const earnedToday = acc.history
      .filter((h) => h.action === 'earned_xp' && h.time.startsWith(today))
      .reduce((sum, h) => sum + (h.xpDelta || 0), 0);

    if (earnedToday >= EXPLORATION_XP_CAP_PER_DAY) {
      res.status(429).json({
        error: `Daily exploration XP cap (${EXPLORATION_XP_CAP_PER_DAY} XP) reached. Come back tomorrow!`,
        wallet: serializeWallet(acc, id.isFounder),
      });
      return;
    }

    const grant = Math.min(parsed.data.amount, EXPLORATION_XP_CAP_PER_DAY - earnedToday);
    acc.xp += grant;
    acc.totalXpEarned += grant;
    acc.history.unshift({
      id: `rh_${crypto.randomBytes(4).toString('hex')}`,
      time: new Date().toISOString(),
      action: 'earned_xp',
      detail: `Explored ${parsed.data.activity} (+${grant} XP)`,
      xpDelta: grant,
    });
    if (acc.history.length > 80) acc.history.length = 80;
    acc.updatedAt = new Date().toISOString();
    persistDbNow();
    res.json({ ok: true, xpEarned: grant, wallet: serializeWallet(acc, id.isFounder) });
  });

  // Redeem earned XP for any real reward in REWARDS_CATALOG
  router.post('/rewards/redeem-xp', (req: Request, res: Response) => {
    const parsed = z.object({ rewardId: z.string().min(2).max(120) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reward ID.' });
      return;
    }
    const reward = getRewardById(parsed.data.rewardId);
    if (!reward) {
      res.status(404).json({ error: 'Reward not found in catalogue.' });
      return;
    }
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    pruneExpiredRewards(acc);

    // Permanent non-consumable duplicate prevention
    if (!reward.consumable && reward.expiresHours === null && acc.unlocked.some((u) => u.rewardId === reward.id)) {
      res.status(409).json({ error: 'You already own this permanent reward.', wallet: serializeWallet(acc, id.isFounder) });
      return;
    }

    // Daily per-reward limit enforcement
    const claimCheck = canClaimRewardToday(acc.dailyClaimsDate, acc.dailyClaimsByReward, reward.id, reward.dailyLimit);
    if (!claimCheck.allowed) {
      res.status(429).json({
        error: `Daily limit reached for ${reward.title} (${reward.dailyLimit}/day).`,
        wallet: serializeWallet(acc, id.isFounder),
      });
      return;
    }

    if (!id.isFounder && acc.xp < reward.xpCost) {
      res.status(402).json({
        error: `Need ${reward.xpCost} XP (you have ${acc.xp} XP). Complete daily check-ins or explore Singapore biomes to earn XP.`,
        wallet: serializeWallet(acc, id.isFounder),
      });
      return;
    }

    if (!id.isFounder) {
      acc.xp -= reward.xpCost;
    }
    if (acc.dailyClaimsDate !== claimCheck.today) {
      acc.dailyClaimsDate = claimCheck.today;
      acc.dailyClaimsByReward = {};
    }
    acc.dailyClaimsByReward[reward.id] = (acc.dailyClaimsByReward[reward.id] || 0) + 1;

    const nowIso = new Date().toISOString();
    const expiresAt = computeExpiryIso(reward.expiresHours);
    if (reward.actionKind === 'grant_credits' && reward.actionPayload.credits) {
      acc.bonusCredits += reward.actionPayload.credits;
    }
    if (reward.actionKind === 'apply_theme' && reward.actionPayload.themeSkin) {
      acc.activeThemeSkin = reward.actionPayload.themeSkin;
    }
    if (reward.actionKind === 'equip_badge' && reward.actionPayload.badgeEmoji) {
      acc.equippedBadge = reward.actionPayload.badgeEmoji;
    }

    acc.unlocked.unshift({
      rewardId: reward.id,
      title: reward.title,
      category: reward.category,
      grantedAt: nowIso,
      expiresAt,
      source: id.isFounder ? 'founder' : 'xp',
      usedCount: 0,
    });
    acc.history.unshift({
      id: `rh_${crypto.randomBytes(4).toString('hex')}`,
      time: nowIso,
      action: 'redeemed',
      rewardId: reward.id,
      detail: `Unlocked ${reward.title}${id.isFounder ? ' (Founder)' : ` (-${reward.xpCost} XP)`}`,
      xpDelta: id.isFounder ? 0 : -reward.xpCost,
    });
    if (acc.history.length > 80) acc.history.length = 80;
    acc.updatedAt = nowIso;
    persistDbNow();

    recordMonetisationEvent({
      platform: 'web',
      event: 'reward_granted',
      placement: reward.id,
      detail: `Source: ${id.isFounder ? 'founder' : 'xp'}`,
    });
    recordAudit('reward-redeemed', `${acc.accountId} redeemed ${reward.id}`);

    res.json({ ok: true, reward, wallet: serializeWallet(acc, id.isFounder) });
  });

  // Record using / equipping an unlocked reward
  router.post('/rewards/use', (req: Request, res: Response) => {
    const parsed = z.object({ rewardId: z.string().min(2).max(120) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reward ID.' });
      return;
    }
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    pruneExpiredRewards(acc);

    const entry = acc.unlocked.find((u) => u.rewardId === parsed.data.rewardId);
    const catalogItem = getRewardById(parsed.data.rewardId);
    if (!entry && !id.isFounder) {
      res.status(403).json({ error: 'Unlock this reward first before using it.' });
      return;
    }
    if (entry) {
      entry.usedCount += 1;
      entry.lastUsedAt = new Date().toISOString();
    }
    if (catalogItem?.actionKind === 'apply_theme' && catalogItem.actionPayload.themeSkin) {
      acc.activeThemeSkin = catalogItem.actionPayload.themeSkin;
    }
    if (catalogItem?.actionKind === 'equip_badge' && catalogItem.actionPayload.badgeEmoji) {
      acc.equippedBadge = catalogItem.actionPayload.badgeEmoji;
    }
    acc.history.unshift({
      id: `rh_${crypto.randomBytes(4).toString('hex')}`,
      time: new Date().toISOString(),
      action: 'used',
      rewardId: parsed.data.rewardId,
      detail: `Activated ${catalogItem?.title || parsed.data.rewardId}`,
    });
    if (acc.history.length > 80) acc.history.length = 80;
    acc.updatedAt = new Date().toISOString();
    persistDbNow();

    recordMonetisationEvent({
      platform: 'web',
      event: 'reward_used',
      placement: parsed.data.rewardId,
    });
    res.json({ ok: true, wallet: serializeWallet(acc, id.isFounder) });
  });

  // Reset active theme skin back to default
  router.post('/rewards/reset-theme', (req: Request, res: Response) => {
    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    acc.activeThemeSkin = 'default';
    acc.updatedAt = new Date().toISOString();
    persistDbNow();
    res.json({ ok: true, wallet: serializeWallet(acc, id.isFounder) });
  });

  // Issue single-use server-side rewarded-ad challenge nonce (WEB ONLY; fails honestly if GAM is not configured!)
  router.post('/rewards/challenge', (req: Request, res: Response) => {
    const parsed = z.object({
      rewardId: z.string().min(2).max(120),
      platform: z.enum(['web', 'android', 'ios', 'other']).default('web'),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid rewarded-ad challenge request.' });
      return;
    }
    if (parsed.data.platform !== 'web') {
      recordMonetisationEvent({
        platform: parsed.data.platform,
        event: 'rewarded_rejected',
        placement: parsed.data.rewardId,
        detail: 'Web rewarded ads excluded on native platforms',
      });
      res.status(403).json({
        error: 'AdSense/web rewarded ads are strictly excluded on Android/iOS native builds.',
      });
      return;
    }
    const reward = getRewardById(parsed.data.rewardId);
    if (!reward) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }

    const gamUnit = process.env.VITE_GAM_REWARDED_AD_UNIT?.trim() || '';
    const gamSecret = process.env.GAM_REWARDED_SSV_SECRET?.trim() || '';
    if (!gamUnit || !gamSecret) {
      recordMonetisationEvent({
        platform: 'web',
        event: 'rewarded_unavailable',
        placement: parsed.data.rewardId,
        detail: 'GAM rewarded unit or SSV secret not configured',
      });
      res.status(503).json({
        error: 'Rewarded video ads are not configured yet. Add VITE_GAM_REWARDED_AD_UNIT (Google Ad Manager) and GAM_REWARDED_SSV_SECRET in Settings > Secrets. Ordinary AdSense display ads cannot grant rewards.',
        configured: false,
      });
      return;
    }

    const id = resolveWalletIdentity(req, deps);
    const acc = getOrCreateRewardAccount(id.accountId, id.email);
    const adCheck = canClaimAdRewardToday(acc.adRewardsDate, acc.adRewardsToday);
    if (!adCheck.allowed) {
      res.status(429).json({
        error: `Daily rewarded-ad limit (${DAILY_AD_REWARD_CAP}/day) reached.`,
      });
      return;
    }

    const db = loadDb();
    const nonce = `rwc_${crypto.randomBytes(16).toString('hex')}`;
    const nowMs = Date.now();
    db.rewardChallenges.unshift({
      nonce,
      accountId: acc.accountId,
      rewardId: reward.id,
      platform: 'web',
      status: 'issued',
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + CHALLENGE_TTL_MS).toISOString(),
    });
    if (db.rewardChallenges.length > 500) db.rewardChallenges.length = 500;
    persistDbNow();

    recordMonetisationEvent({
      platform: 'web',
      event: 'rewarded_challenge_issued',
      placement: reward.id,
    });
    res.json({ nonce, expiresInSec: Math.round(CHALLENGE_TTL_MS / 1000) });
  });

  // Strict Server-Side Verification (SSV) endpoint for Rewarded Ads.
  // Rejects ANY unverified/client-simulated claim and prevents replay/duplicates!
  router.post('/rewards/verify-ad', (req: Request, res: Response) => {
    const parsed = z.object({
      nonce: z.string().min(8).max(120),
      rewardId: z.string().min(2).max(120),
      signature: z.string().min(16).max(256),
      platform: z.enum(['web', 'android', 'ios', 'other']).default('web'),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }
    if (parsed.data.platform !== 'web') {
      res.status(403).json({ error: 'Web rewarded ads are disabled on non-web platforms.' });
      return;
    }

    const ssvSecret = process.env.GAM_REWARDED_SSV_SECRET?.trim() || '';
    if (!ssvSecret) {
      recordMonetisationEvent({
        platform: 'web',
        event: 'rewarded_rejected',
        placement: parsed.data.rewardId,
        detail: 'Missing GAM_REWARDED_SSV_SECRET',
      });
      res.status(503).json({ error: 'Server-side reward verification secret is not configured.' });
      return;
    }

    const db = loadDb();
    const challenge = db.rewardChallenges.find((c) => c.nonce === parsed.data.nonce);
    if (!challenge || challenge.rewardId !== parsed.data.rewardId) {
      recordMonetisationEvent({
        platform: 'web',
        event: 'rewarded_rejected',
        placement: parsed.data.rewardId,
        detail: 'Unknown or mismatched nonce',
      });
      res.status(403).json({ error: 'Invalid or unknown reward challenge nonce.' });
      return;
    }
    if (challenge.status !== 'issued') {
      recordMonetisationEvent({
        platform: 'web',
        event: 'rewarded_rejected',
        placement: parsed.data.rewardId,
        detail: 'Duplicate replay attempt blocked',
      });
      res.status(409).json({ error: 'Reward challenge nonce already used or rejected (duplicate prevented).' });
      return;
    }
    if (isRewardExpired(challenge.expiresAt)) {
      challenge.status = 'expired';
      persistDbNow();
      res.status(410).json({ error: 'Reward challenge nonce expired.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', ssvSecret)
      .update(`${challenge.nonce}:${challenge.accountId}:${challenge.rewardId}`)
      .digest('hex');

    if (!deps.safeEqual(parsed.data.signature, expectedSig)) {
      challenge.status = 'rejected';
      persistDbNow();
      recordMonetisationEvent({
        platform: 'web',
        event: 'rewarded_rejected',
        placement: parsed.data.rewardId,
        detail: 'Invalid SSV HMAC signature',
      });
      res.status(403).json({ error: 'Reward signature verification failed. No reward was granted.' });
      return;
    }

    const acc = getOrCreateRewardAccount(challenge.accountId);
    if (acc.redeemedNonces.includes(challenge.nonce)) {
      res.status(409).json({ error: 'Duplicate reward claim blocked.' });
      return;
    }
    const adCheck = canClaimAdRewardToday(acc.adRewardsDate, acc.adRewardsToday);
    if (!adCheck.allowed) {
      res.status(429).json({ error: `Daily rewarded-ad limit (${DAILY_AD_REWARD_CAP}/day) reached.` });
      return;
    }

    const reward = getRewardById(challenge.rewardId);
    if (!reward) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    challenge.status = 'claimed';
    challenge.claimedAt = nowIso;
    acc.redeemedNonces.unshift(challenge.nonce);
    if (acc.redeemedNonces.length > 200) acc.redeemedNonces.length = 200;
    acc.adRewardsDate = adCheck.today;
    acc.adRewardsToday = adCheck.usedToday + 1;
    if (reward.actionKind === 'grant_credits' && reward.actionPayload.credits) {
      acc.bonusCredits += reward.actionPayload.credits;
    }
    acc.unlocked.unshift({
      rewardId: reward.id,
      title: reward.title,
      category: reward.category,
      grantedAt: nowIso,
      expiresAt: computeExpiryIso(reward.expiresHours),
      source: 'rewarded_ad',
      usedCount: 0,
    });
    acc.history.unshift({
      id: `rh_${crypto.randomBytes(4).toString('hex')}`,
      time: nowIso,
      action: 'ad_reward',
      rewardId: reward.id,
      detail: `Verified rewarded ad unlocked ${reward.title}`,
    });
    acc.updatedAt = nowIso;
    persistDbNow();

    recordMonetisationEvent({
      platform: 'web',
      event: 'rewarded_verified',
      placement: reward.id,
    });
    recordAudit('rewarded-ad-verified', `${acc.accountId} unlocked ${reward.id}`);
    res.json({ ok: true, reward, wallet: serializeWallet(acc, false) });
  });

  // Honest client telemetry ingestion (strictly rejects revenue fabrication!)
  router.post('/monetisation/event', (req: Request, res: Response) => {
    const parsed = z.object({
      platform: z.enum(['web', 'android', 'ios', 'other']).default('web'),
      event: z.enum([
        'adsense_script_loaded',
        'adsense_script_error',
        'ad_slot_requested',
        'ad_slot_filled',
        'ad_slot_unfilled',
        'ad_slot_error',
        'consent_personalized',
        'consent_non_personalized',
        'consent_declined',
        'rewarded_unavailable',
        'rewarded_challenge_issued',
        'rewarded_verified',
        'rewarded_rejected',
        'reward_granted',
        'reward_used',
        'reward_expired',
      ]),
      placement: z.string().max(80).optional(),
      detail: z.string().max(200).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid monetisation event payload.' });
      return;
    }
    recordMonetisationEvent(parsed.data);
    res.json({ ok: true });
  });

  // Strictly owner-only monetisation & ads analytics dashboard (ZERO fabricated earnings!)
  router.get('/admin/monetisation', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!deps.verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const db = loadDb();
    const events = db.monetisationEvents;
    const countEvent = (name: string) => events.filter((e) => e.event === name).length;
    const byPlatform = {
      web: events.filter((e) => e.platform === 'web').length,
      android: events.filter((e) => e.platform === 'android').length,
      ios: events.filter((e) => e.platform === 'ios').length,
      other: events.filter((e) => e.platform === 'other').length,
    };

    const nowMs = Date.now();
    let totalGranted = 0;
    let totalUsed = 0;
    let activeCount = 0;
    let expiredCount = 0;
    for (const acc of db.rewardAccounts) {
      for (const u of acc.unlocked) {
        totalGranted += 1;
        totalUsed += u.usedCount;
        if (isRewardExpired(u.expiresAt, nowMs)) expiredCount += 1;
        else activeCount += 1;
      }
      expiredCount += acc.history.filter((h) => h.action === 'expired').length;
    }

    const gamConfigured = Boolean(process.env.VITE_GAM_REWARDED_AD_UNIT?.trim() && process.env.GAM_REWARDED_SSV_SECRET?.trim());
    const reportingConfigured = Boolean(process.env.ADSENSE_REPORTING_API_KEY?.trim() || process.env.ADSENSE_OAUTH_REFRESH_TOKEN?.trim());
    const slotsConfigured = {
      home: Boolean(process.env.VITE_ADSENSE_SLOT_HOME?.trim()),
      explore: Boolean(process.env.VITE_ADSENSE_SLOT_EXPLORE?.trim()),
      biomes: Boolean(process.env.VITE_ADSENSE_SLOT_BIOMES?.trim()),
      discover: Boolean(process.env.VITE_ADSENSE_SLOT_DISCOVER?.trim()),
    };

    res.json({
      adsense: {
        publisherId: 'ca-pub-3576465233830947',
        webOnlyEnforced: true,
        adsTxtPresent: fs.existsSync(adsTxtPath),
        slotsConfigured,
        scriptLoadedCount: countEvent('adsense_script_loaded'),
        scriptErrorCount: countEvent('adsense_script_error'),
        slotRequested: countEvent('ad_slot_requested'),
        slotFilled: countEvent('ad_slot_filled'),
        slotUnfilled: countEvent('ad_slot_unfilled'),
        slotErrors: countEvent('ad_slot_error'),
        reportingApiConnected: reportingConfigured,
        estimatedRevenueUSD: reportingConfigured ? null : null,
        finalisedRevenueUSD: reportingConfigured ? null : null,
        revenueNote: reportingConfigured
          ? 'AdSense Reporting API credentials detected — connect server-side OAuth fetch to pull live earnings.'
          : 'No fabricated revenue shown. Connect Google AdSense Reporting API credentials in Settings > Secrets to display real estimated & finalised ad earnings.',
      },
      rewardedAds: {
        gamConfigured,
        challengesIssued: db.rewardChallenges.length,
        verifiedCompletions: db.rewardChallenges.filter((c) => c.status === 'claimed').length,
        rejectedAttempts: db.rewardChallenges.filter((c) => c.status === 'rejected').length + countEvent('rewarded_rejected'),
        unavailableHits: countEvent('rewarded_unavailable'),
        dailyCapPerAccount: DAILY_AD_REWARD_CAP,
      },
      rewards: {
        catalogSize: REWARDS_CATALOG.length,
        accountsCount: db.rewardAccounts.length,
        totalGranted,
        totalUsed,
        activeCount,
        expiredCount,
      },
      consent: {
        personalized: countEvent('consent_personalized'),
        nonPersonalized: countEvent('consent_non_personalized'),
        declined: countEvent('consent_declined'),
      },
      platforms: {
        eventsByPlatform: byPlatform,
        policy: {
          web: 'Google AdSense enabled (single head tag) + GAM rewarded-ready',
          android: 'AdSense excluded at build time (BUILD_TARGET=android)',
          ios: 'AdSense excluded at build time (BUILD_TARGET=ios)',
        },
      },
      verifiedShopRevenueINR: db.verifiedOrders.reduce((sum, o) => sum + (Number(o.amountINR) || 0), 0),
      recentEvents: events.slice(0, 25),
    });
  });
}
