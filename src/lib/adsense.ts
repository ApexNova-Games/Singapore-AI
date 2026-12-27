import { getAppPlatform, isWebAdSenseAllowed } from './platform';

export const ADSENSE_CLIENT_ID = 'ca-pub-3576465233830947';
export const CONSENT_STORAGE_KEY = 'sg_ai_ad_consent_v1';

export type AdConsentChoice = 'unset' | 'personalized' | 'non_personalized' | 'declined';

export type AdPlacementKey = 'home' | 'explore' | 'biomes' | 'discover' | 'singapore' | 'education';

const SLOT_ENV_MAP: Record<AdPlacementKey, string> = {
  home: (import.meta.env?.VITE_ADSENSE_SLOT_HOME as string | undefined) || '',
  explore: (import.meta.env?.VITE_ADSENSE_SLOT_EXPLORE as string | undefined) || '',
  biomes: (import.meta.env?.VITE_ADSENSE_SLOT_BIOMES as string | undefined) || '',
  discover: (import.meta.env?.VITE_ADSENSE_SLOT_DISCOVER as string | undefined) || '',
  singapore: (import.meta.env?.VITE_ADSENSE_SLOT_EXPLORE as string | undefined) || '',
  education: (import.meta.env?.VITE_ADSENSE_SLOT_BIOMES as string | undefined) || '',
};

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
    __sgAdSenseProbeDone?: boolean;
    __sgAdSenseState?: 'loading' | 'ready' | 'blocked' | 'excluded';
  }
}

export function getAdConsent(): AdConsentChoice {
  try {
    const v = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (v === 'personalized' || v === 'non_personalized' || v === 'declined') return v;
  } catch {
    // ignore storage restrictions
  }
  return 'unset';
}

export function setAdConsent(choice: Exclude<AdConsentChoice, 'unset'>) {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // ignore storage restrictions
  }
  if (!isWebAdSenseAllowed()) return;
  try {
    if (window.adsbygoogle) {
      (window.adsbygoogle as unknown as { requestNonPersonalizedAds?: number }).requestNonPersonalizedAds =
        choice === 'non_personalized' ? 1 : 0;
    }
  } catch {
    // ignore
  }
  const eventMap = {
    personalized: 'consent_personalized',
    non_personalized: 'consent_non_personalized',
    declined: 'consent_declined',
  } as const;
  reportMonetisationEvent(eventMap[choice], 'consent-banner');
}

export function reportMonetisationEvent(
  event:
    | 'adsense_script_loaded'
    | 'adsense_script_error'
    | 'ad_slot_requested'
    | 'ad_slot_filled'
    | 'ad_slot_unfilled'
    | 'ad_slot_error'
    | 'consent_personalized'
    | 'consent_non_personalized'
    | 'consent_declined'
    | 'rewarded_unavailable'
    | 'rewarded_challenge_issued'
    | 'rewarded_verified'
    | 'rewarded_rejected'
    | 'reward_granted'
    | 'reward_used'
    | 'reward_expired',
  placement?: string,
  detail?: string,
) {
  try {
    void fetch('/api/monetisation/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: getAppPlatform(),
        event,
        placement,
        detail,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}

export function getAdSenseScriptCount(): number {
  if (typeof document === 'undefined') return 0;
  return document.querySelectorAll('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]').length;
}

/**
 * Verifies the single AdSense tag in <head> once per page load without injecting duplicates.
 */
export function initAdSenseOnce(): 'loading' | 'ready' | 'blocked' | 'excluded' {
  if (!isWebAdSenseAllowed()) {
    if (typeof window !== 'undefined') window.__sgAdSenseState = 'excluded';
    return 'excluded';
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'excluded';
  if (window.__sgAdSenseProbeDone && window.__sgAdSenseState) return window.__sgAdSenseState;

  window.__sgAdSenseProbeDone = true;
  const scripts = document.querySelectorAll<HTMLScriptElement>(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
  );

  // Guard against any accidental duplicate tag injection at runtime
  if (scripts.length > 1) {
    scripts.forEach((s, idx) => {
      if (idx > 0) s.remove();
    });
  }

  const primary = scripts[0];
  if (!primary) {
    window.__sgAdSenseState = 'blocked';
    reportMonetisationEvent('adsense_script_error', 'head', 'AdSense tag missing from web document');
    return 'blocked';
  }

  window.__sgAdSenseState = 'loading';
  const markReady = () => {
    window.__sgAdSenseState = 'ready';
    reportMonetisationEvent('adsense_script_loaded', 'head', `client=${ADSENSE_CLIENT_ID}`);
  };
  const markBlocked = () => {
    window.__sgAdSenseState = 'blocked';
    reportMonetisationEvent('adsense_script_error', 'head', 'Script blocked or network error');
  };

  if (Array.isArray(window.adsbygoogle) && 'push' in window.adsbygoogle && typeof (window.adsbygoogle as { loaded?: boolean }).loaded === 'boolean') {
    markReady();
  } else {
    primary.addEventListener('load', markReady, { once: true });
    primary.addEventListener('error', markBlocked, { once: true });
    // Honest timeout check for blockers that swallow events silently
    window.setTimeout(() => {
      if (window.__sgAdSenseState === 'loading') {
        const loaded = Boolean((window.adsbygoogle as unknown as { loaded?: boolean } | undefined)?.loaded);
        if (loaded) markReady();
      }
    }, 4500);
  }

  return window.__sgAdSenseState;
}

export function getAdSlotId(placement: AdPlacementKey): string {
  const val = SLOT_ENV_MAP[placement]?.trim() || '';
  return /^\d{6,16}$/.test(val) ? val : '';
}

/**
 * Returns clean, non-deceptive responsive AdSense container markup.
 * On Android/iOS builds, returns an empty string (excluded completely).
 */
export function renderAdSlotMarkup(placement: AdPlacementKey, label = 'Sponsored'): string {
  if (!isWebAdSenseAllowed()) return '';
  const consent = getAdConsent();
  if (consent === 'declined') {
    return `<div data-sg-ad-placement="${placement}" data-sg-ad-status="consent-declined" class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/60 px-3.5 py-2.5 text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-2">
      <span>Ads paused — privacy preference set to decline advertising cookies.</span>
      <button type="button" data-open-consent="1" class="text-sky-400 hover:underline font-medium cursor-pointer shrink-0">Manage</button>
    </div>`;
  }

  const slotId = getAdSlotId(placement);
  if (!slotId) {
    return `<aside data-sg-ad-placement="${placement}" data-sg-ad-status="awaiting-slot" aria-label="Advertisement slot" class="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-input)]/40 px-4 py-3 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <span class="uppercase tracking-wider text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 mr-1.5">Ad · Web Only</span>
        <span>Responsive AdSense placement (<code>${placement}</code>) ready for <code>${ADSENSE_CLIENT_ID}</code>. Add <code>VITE_ADSENSE_SLOT_${placement.toUpperCase()}</code> or enable Auto Ads after site approval.</span>
      </div>
      <span class="text-[10px] opacity-80 shrink-0">No fake ads shown</span>
    </aside>`;
  }

  return `<aside data-sg-ad-placement="${placement}" data-sg-ad-status="loading" aria-label="${label}" class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 p-2 text-center overflow-hidden">
    <div class="text-[9px] uppercase tracking-widest text-[var(--text-muted)] mb-1 text-left px-1">${label}</div>
    <ins class="adsbygoogle"
      style="display:block"
      data-ad-client="${ADSENSE_CLIENT_ID}"
      data-ad-slot="${slotId}"
      data-ad-format="auto"
      data-full-width-responsive="true"
      ${consent === 'non_personalized' ? 'data-npa="1"' : ''}></ins>
    <div data-sg-ad-fallback class="hidden py-2 text-[11px] text-[var(--text-muted)]">Ad currently unavailable (no fill or blocked).</div>
  </aside>`;
}

/**
 * Safely initializes uninitialized <ins class="adsbygoogle"> slots inside a root element.
 * Never initializes the same slot twice, never simulates impressions/fills.
 */
export function hydrateAdSlots(root: HTMLElement) {
  if (!isWebAdSenseAllowed()) return;
  initAdSenseOnce();

  const slots = root.querySelectorAll<HTMLElement>('aside[data-sg-ad-placement]');
  slots.forEach((wrap) => {
    const placement = (wrap.getAttribute('data-sg-ad-placement') || 'explore') as AdPlacementKey;
    const ins = wrap.querySelector<HTMLElement>('ins.adsbygoogle');
    if (!ins || ins.getAttribute('data-sg-ad-init') === '1') return;

    ins.setAttribute('data-sg-ad-init', '1');
    wrap.setAttribute('data-sg-ad-status', 'requested');
    reportMonetisationEvent('ad_slot_requested', placement);

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      // Observe honest AdSense status attribute written by Google script
      const observer = new MutationObserver(() => {
        const status = ins.getAttribute('data-ad-status');
        const fallback = wrap.querySelector<HTMLElement>('[data-sg-ad-fallback]');
        if (status === 'filled') {
          wrap.setAttribute('data-sg-ad-status', 'filled');
          fallback?.classList.add('hidden');
          reportMonetisationEvent('ad_slot_filled', placement);
          observer.disconnect();
        } else if (status === 'unfilled') {
          wrap.setAttribute('data-sg-ad-status', 'unfilled');
          fallback?.classList.remove('hidden');
          reportMonetisationEvent('ad_slot_unfilled', placement);
          observer.disconnect();
        }
      });
      observer.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
      window.setTimeout(() => {
        if (wrap.getAttribute('data-sg-ad-status') === 'requested') {
          const fallback = wrap.querySelector<HTMLElement>('[data-sg-ad-fallback]');
          fallback?.classList.remove('hidden');
          wrap.setAttribute('data-sg-ad-status', 'unfilled');
          observer.disconnect();
        }
      }, 6000);
    } catch (err) {
      wrap.setAttribute('data-sg-ad-status', 'error');
      wrap.querySelector<HTMLElement>('[data-sg-ad-fallback]')?.classList.remove('hidden');
      reportMonetisationEvent(
        'ad_slot_error',
        placement,
        err instanceof Error ? err.message : 'adsbygoogle push error',
      );
    }
  });
}
