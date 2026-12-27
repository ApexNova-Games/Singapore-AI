import { escapeHtml } from '../../lib/coreUtils';
import { SINGAPORE_BIOMES, SINGAPORE_WILDLIFE, type SingaporeSpecies } from '../../lib/biomesData';
import {
  REWARDS_CATALOG,
  REWARD_CATEGORIES,
  searchRewards,
  type RewardCategory,
  type RewardItem,
} from '../../lib/rewardsCatalog';
import { hydrateAdSlots, renderAdSlotMarkup } from '../../lib/adsense';
import { getRewardedAdStatus, launchVerifiedRewardedAd } from '../../lib/rewardedAds';
import { getAppPlatform, getPlatformPolicySummary, isWebAdSenseAllowed } from '../../lib/platform';
import type { ThemeSkinId } from '../../types';
import type { AppState } from '../state';
import type { ViewContext } from './coreViews';

const WALLET_KEY = 'sg_ai_wallet_id_v1';

export interface RewardsWallet {
  accountId: string;
  xp: number;
  totalXpEarned: number;
  bonusCredits: number;
  streakDays: number;
  canCheckInToday: boolean;
  nextCheckInXp: number;
  adRewardsToday: number;
  adRewardsRemaining: number;
  dailyAdCap: number;
  dailyClaims: Record<string, number>;
  activeThemeSkin: ThemeSkinId;
  equippedBadge: string | null;
  unlocked: Array<{
    rewardId: string;
    title: string;
    category: string;
    grantedAt: string;
    expiresAt: string | null;
    source: string;
    usedCount: number;
    lastUsedAt?: string;
  }>;
  history: Array<{
    id: string;
    time: string;
    action: string;
    rewardId?: string;
    detail: string;
    xpDelta?: number;
  }>;
}

export function getOrCreateGuestWalletId(): string {
  try {
    const existing = localStorage.getItem(WALLET_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) return existing;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const created = `w_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    localStorage.setItem(WALLET_KEY, created);
    return created;
  } catch {
    return 'w_session_guest_01';
  }
}

export function getWalletHeaders(state: AppState): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Wallet-Id': getOrCreateGuestWalletId(),
  };
  if (state.founderToken) {
    headers.Authorization = `Bearer ${state.founderToken}`;
  }
  return headers;
}

export function syncWalletIntoState(state: AppState, wallet: RewardsWallet | null) {
  if (!wallet) return;
  const prevSkin = state.activeThemeSkin;
  state.activeThemeSkin = wallet.activeThemeSkin || 'default';
  state.equippedBadge = wallet.equippedBadge || null;
  state.bonusCredits = wallet.bonusCredits || 0;
  state.rewardXp = wallet.xp || 0;
  applyThemeSkinAttribute(state.activeThemeSkin);
  if (prevSkin !== state.activeThemeSkin) {
    // attribute already applied immediately
  }
}

export function applyThemeSkinAttribute(skin: ThemeSkinId | string | undefined) {
  if (typeof document === 'undefined') return;
  const clean = skin && skin !== 'default' ? skin : '';
  if (clean) {
    document.documentElement.setAttribute('data-sg-theme-skin', clean);
  } else {
    document.documentElement.removeAttribute('data-sg-theme-skin');
  }
}

export async function hydrateRewardsWallet(state: AppState): Promise<RewardsWallet | null> {
  try {
    const res = await fetch('/api/rewards/state', { headers: getWalletHeaders(state) });
    if (!res.ok) return null;
    const data = (await res.json()) as { wallet?: RewardsWallet };
    if (data.wallet) {
      syncWalletIntoState(state, data.wallet);
      return data.wallet;
    }
  } catch {
    // Non-blocking
  }
  return null;
}

function safeHttps(raw: string | undefined): string {
  if (!raw) return '#';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.href : '#';
  } catch {
    return '#';
  }
}

function formatExpiryShort(expiresAt: string | null): string {
  if (!expiresAt) return 'Permanent';
  const ms = Date.parse(expiresAt) - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return 'Expired';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h left`;
  const mins = Math.max(1, Math.floor((ms % 3_600_000) / 60_000));
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

function statusBadgeClass(status: SingaporeSpecies['status']): string {
  switch (status) {
    case 'Critically Endangered':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'Endangered':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
    case 'Vulnerable':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'Near Threatened':
      return 'bg-yellow-500/15 text-yellow-300 border-yellow-500/35';
    case 'Native Protected':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
    default:
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  }
}

let selectedBiomeId = SINGAPORE_BIOMES[0].id;
let selectedSpeciesGroup = 'All';

export function renderBiomesView(container: HTMLElement, ctx: ViewContext) {
  const { state } = ctx;
  const activeBiome = SINGAPORE_BIOMES.find((b) => b.id === selectedBiomeId) || SINGAPORE_BIOMES[0];
  const groups = ['All', 'Mammal', 'Bird', 'Marine', 'Reptile', 'Amphibian', 'Insect', 'Flora'];
  const filteredSpecies =
    selectedSpeciesGroup === 'All'
      ? SINGAPORE_WILDLIFE
      : SINGAPORE_WILDLIFE.filter((s) => s.group === selectedSpeciesGroup);

  container.innerHTML = `
    <div class="max-w-7xl mx-auto space-y-6 sg-fade-up pb-12">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div class="text-xs uppercase tracking-widest text-emerald-400 font-semibold">Singapore Ecosystems · Free Public Explorer</div>
          <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Wildlife, Ecosystems &amp; Biomes</h1>
          <p class="text-sm text-[var(--text-muted)] mt-1 max-w-2xl">
            Explore <strong>${SINGAPORE_BIOMES.length} authentic Singapore habitats</strong> and <strong>${SINGAPORE_WILDLIFE.length} real local species</strong> with NParks references, Google Maps links, and biodiversity data. Essential reading is 100% free — no ads required to access.
          </p>
        </div>
        <button type="button" id="bio-open-rewards" class="an-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0">
          ★ Rewards Centre (${state.rewardXp} XP)
        </button>
      </div>

      <!-- Biome Selector Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${SINGAPORE_BIOMES.map((b) => {
          const isSel = b.id === activeBiome.id;
          return `<button type="button" data-select-biome="${escapeHtml(b.id)}" class="sg-surface rounded-2xl p-4 text-left transition cursor-pointer border ${
            isSel ? 'border-emerald-400/70 bg-emerald-500/8 shadow-lg' : 'hover:border-sky-400/50'
          }">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="text-[10px] uppercase tracking-wider font-semibold" style="color:${escapeHtml(b.accent)}">${escapeHtml(b.habitatType)}</span>
                <h2 class="font-display font-bold text-sm sm:text-base mt-0.5">${escapeHtml(b.name)}</h2>
              </div>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--bg-input)] border border-[var(--border-subtle)] tabular-nums">${b.biodiversityScore}/100</span>
            </div>
            <p class="text-xs text-[var(--text-muted)] mt-2 line-clamp-2">${escapeHtml(b.summary)}</p>
            <div class="mt-3 h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
              <div class="h-full rounded-full" style="width:${b.biodiversityScore}%;background:${escapeHtml(b.accent)}"></div>
            </div>
          </button>`;
        }).join('')}
      </div>

      <!-- Active Biome Deep Briefing -->
      <section class="sg-surface rounded-2xl p-5 sm:p-6 space-y-4 border-emerald-400/35">
        <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div class="space-y-1.5 max-w-3xl">
            <div class="text-xs font-semibold uppercase tracking-wider" style="color:${escapeHtml(activeBiome.accent)}">${escapeHtml(activeBiome.habitatType)} · ${escapeHtml(activeBiome.location)}</div>
            <h2 class="font-display text-xl sm:text-2xl font-bold">${escapeHtml(activeBiome.name)}</h2>
            <p class="text-sm text-[var(--text-secondary)] leading-relaxed">${escapeHtml(activeBiome.summary)}</p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            <button type="button" id="bio-claim-xp" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
              ✓ Log Field Study (+10 XP)
            </button>
            <button type="button" id="bio-ask-ai" class="an-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer">
              Ask AI Deep Dive
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="sg-subtle rounded-xl p-3"><div class="text-[11px] text-[var(--text-muted)]">Protected Area</div><div class="font-display font-bold text-lg tabular-nums mt-0.5">${activeBiome.areaHa.toLocaleString()} ha</div></div>
          <div class="sg-subtle rounded-xl p-3"><div class="text-[11px] text-[var(--text-muted)]">Canopy Temp</div><div class="font-display font-bold text-lg tabular-nums mt-0.5">${activeBiome.canopyTempC}°C</div></div>
          <div class="sg-subtle rounded-xl p-3"><div class="text-[11px] text-[var(--text-muted)]">Humidity</div><div class="font-display font-bold text-lg tabular-nums mt-0.5">${activeBiome.humidityPct}%</div></div>
          <div class="sg-subtle rounded-xl p-3"><div class="text-[11px] text-[var(--text-muted)]">Rainfall / Year</div><div class="font-display font-bold text-lg tabular-nums mt-0.5">${activeBiome.rainfallMmYr.toLocaleString()} mm</div></div>
        </div>

        <div class="grid md:grid-cols-2 gap-4 text-xs">
          <div class="sg-subtle rounded-xl p-4 space-y-2">
            <div class="font-semibold text-[var(--text-primary)]">Keystone &amp; Indicator Species</div>
            <div class="flex flex-wrap gap-1.5">
              ${activeBiome.keySpecies.map((sp) => `<span class="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]">${escapeHtml(sp)}</span>`).join('')}
            </div>
            <div class="pt-2 text-[var(--text-muted)]"><strong>Protection:</strong> ${escapeHtml(activeBiome.threatsAndProtection)}</div>
          </div>
          <div class="sg-subtle rounded-xl p-4 space-y-2">
            <div class="font-semibold text-[var(--text-primary)]">Ecosystem Services &amp; Official Links</div>
            <ul class="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
              ${activeBiome.ecosystemServices.map((es) => `<li>${escapeHtml(es)}</li>`).join('')}
            </ul>
            <div class="flex flex-wrap gap-2 pt-2">
              <a href="${escapeHtml(safeHttps(activeBiome.mapsUrl))}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold">Open Google Maps ↗</a>
              <a href="${escapeHtml(safeHttps(activeBiome.nparksUrl))}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-300 font-semibold">Official NParks Guide ↗</a>
            </div>
          </div>
        </div>
      </section>

      <!-- Web-only non-intrusive responsive AdSense placement -->
      ${renderAdSlotMarkup('biomes', 'Sponsored · Web Only')}

      <!-- Singapore Wildlife Field Guide -->
      <section class="space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 class="font-display text-xl font-bold">Singapore Wildlife Field Guide (${filteredSpecies.length})</h2>
          <div class="flex items-center gap-1.5 overflow-x-auto sg-scrollbar-x pb-1">
            ${groups
              .map(
                (g) => `<button type="button" data-species-group="${g}" class="px-3 py-1 rounded-full text-xs font-medium border cursor-pointer shrink-0 transition ${
                  selectedSpeciesGroup === g
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'sg-subtle text-[var(--text-secondary)] hover:border-emerald-400/50'
                }">${g}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          ${filteredSpecies
            .map(
              (sp) => `<article class="sg-surface rounded-2xl p-4 flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="font-display font-bold text-sm leading-snug">${escapeHtml(sp.commonName)}</h3>
                    <div class="text-[11px] italic text-[var(--text-muted)] truncate">${escapeHtml(sp.scientificName)}</div>
                  </div>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${statusBadgeClass(sp.status)}">${escapeHtml(sp.group)}</span>
                </div>
                <div class="text-[10px] font-semibold px-2 py-0.5 rounded w-fit border ${statusBadgeClass(sp.status)}">${escapeHtml(sp.status)}</div>
                <p class="text-xs text-[var(--text-secondary)] leading-relaxed">${escapeHtml(sp.fact)}</p>
                <div class="text-[11px] text-[var(--text-muted)] space-y-0.5 mt-auto pt-2 border-t border-[var(--border-subtle)]">
                  <div><strong>Diet:</strong> ${escapeHtml(sp.diet)} · <strong>Active:</strong> ${escapeHtml(sp.activePeriod)}</div>
                  <div><strong>Tip:</strong> ${escapeHtml(sp.conservationTip)}</div>
                </div>
                <button type="button" data-species-ai="${escapeHtml(sp.commonName)}" class="mt-1 w-full py-1.5 rounded-lg sg-subtle hover:border-sky-400/60 text-xs font-semibold text-sky-400 cursor-pointer">
                  Explore with AI →
                </button>
              </article>`,
            )
            .join('')}
        </div>
      </section>
    </div>
  `;

  container.querySelector('#bio-open-rewards')?.addEventListener('click', () => ctx.navigate('rewards'));
  container.querySelectorAll('[data-select-biome]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBiomeId = btn.getAttribute('data-select-biome') || SINGAPORE_BIOMES[0].id;
      renderBiomesView(container, ctx);
    });
  });
  container.querySelectorAll('[data-species-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSpeciesGroup = btn.getAttribute('data-species-group') || 'All';
      renderBiomesView(container, ctx);
    });
  });
  container.querySelector('#bio-ask-ai')?.addEventListener('click', () => {
    ctx.launchChatPrompt(activeBiome.fieldDossierPrompt, { useSearch: true, style: 'expert' });
  });
  container.querySelectorAll('[data-species-ai]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.getAttribute('data-species-ai') || '';
      ctx.launchChatPrompt(
        `Provide an educational Singapore wildlife dossier for ${name}: habitat, diet, conservation status, ethical viewing tips, and where to learn more on NParks.`,
        { useSearch: true, style: 'detailed' },
      );
    });
  });
  container.querySelector('#bio-claim-xp')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/rewards/explore-xp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getWalletHeaders(state) },
        body: JSON.stringify({ activity: `Biome: ${activeBiome.name}`, amount: 10 }),
      });
      const data = (await res.json()) as { ok?: boolean; xpEarned?: number; error?: string; wallet?: RewardsWallet };
      if (data.wallet) syncWalletIntoState(state, data.wallet);
      if (!res.ok) {
        ctx.toast(data.error || 'Could not award exploration XP.', 'info');
        return;
      }
      ctx.toast(`+${data.xpEarned || 10} exploration XP logged!`, 'ok');
      renderBiomesView(container, ctx);
    } catch {
      ctx.toast('Network error while logging field study XP.', 'err');
    }
  });

  hydrateAdSlots(container);
}

let rwQuery = '';
let rwCategory: RewardCategory | 'all' = 'all';
let rwPage = 1;
const RW_PAGE_SIZE = 24;
let rwWalletCache: RewardsWallet | null = null;
let rwGamConfigured = false;
let rwAdsTxtPresent = false;
let rwTab: 'catalog' | 'unlocked' | 'history' = 'catalog';

function executeRewardAction(reward: RewardItem, ctx: ViewContext) {
  const { actionKind, actionPayload } = reward;
  switch (actionKind) {
    case 'apply_theme':
      if (actionPayload.themeSkin) {
        ctx.state.activeThemeSkin = actionPayload.themeSkin;
        applyThemeSkinAttribute(actionPayload.themeSkin);
        ctx.toast(`Theme applied: ${reward.title}`, 'ok');
        ctx.render();
      }
      break;
    case 'equip_badge':
      if (actionPayload.badgeEmoji) {
        ctx.state.equippedBadge = actionPayload.badgeEmoji;
        ctx.toast(`Badge equipped: ${actionPayload.badgeEmoji} ${reward.title}`, 'ok');
        ctx.render();
      }
      break;
    case 'grant_credits':
      ctx.toast(`+${actionPayload.credits || 5} bonus AI requests active in your wallet!`, 'ok');
      ctx.navigate('chat');
      break;
    case 'open_biome':
      if (actionPayload.biomeId) selectedBiomeId = actionPayload.biomeId;
      ctx.navigate('biomes');
      break;
    case 'open_wildlife':
      ctx.launchChatPrompt(
        actionPayload.prompt || `Give a detailed wildlife field card for ${reward.title} in Singapore.`,
        { useSearch: true, style: 'detailed' },
      );
      break;
    case 'launch_study':
      ctx.launchChatPrompt(
        actionPayload.prompt || `Create an educational Singapore study briefing for ${reward.title}.`,
        { useSearch: true, style: 'academic' },
      );
      break;
    case 'open_map': {
      const safe = safeHttps(actionPayload.mapsUrl);
      if (safe !== '#') {
        ctx.launchChatPrompt(
          actionPayload.prompt || `Guide me around ${reward.title} in Singapore with transit routes and map highlights.`,
          { useMaps: true, style: 'detailed' },
        );
      } else {
        ctx.navigate('singapore');
      }
      break;
    }
    case 'open_xr_preset':
      ctx.navigate('xr');
      ctx.toast(`Opened 3D XR showcase — try the ${actionPayload.xrTod || 'dusk'} preset!`, 'ok');
      break;
    case 'open_studio_preset':
      ctx.navigate(actionPayload.view || 'image');
      ctx.toast(`Preset ready in Studio: ${reward.title}`, 'ok');
      break;
    case 'activate_pass':
      ctx.toast(`${reward.title} active! Core features and bonus pass unlocked.`, 'ok');
      ctx.navigate('chat');
      break;
  }
}

export async function renderRewardsView(container: HTMLElement, ctx: ViewContext) {
  const { state } = ctx;
  const policy = getPlatformPolicySummary();
  const rewardedStatus = getRewardedAdStatus();
  const webAllowed = isWebAdSenseAllowed();

  // Fetch live wallet + catalogue status from backend
  if (!rwWalletCache) {
    container.innerHTML = `<div class="p-6 text-sm text-[var(--text-muted)]">Loading Rewards Centre...</div>`;
  }
  try {
    const [walletRes, catRes] = await Promise.all([
      fetch('/api/rewards/state', { headers: getWalletHeaders(state) }),
      fetch('/api/rewards/catalog'),
    ]);
    if (walletRes.ok) {
      const wd = (await walletRes.json()) as { wallet?: RewardsWallet };
      if (wd.wallet) {
        rwWalletCache = wd.wallet;
        syncWalletIntoState(state, wd.wallet);
      }
    }
    if (catRes.ok) {
      const cd = (await catRes.json()) as {
        adConfig?: { gamRewardedConfigured?: boolean; adsTxtPresent?: boolean };
      };
      rwGamConfigured = Boolean(cd.adConfig?.gamRewardedConfigured);
      rwAdsTxtPresent = Boolean(cd.adConfig?.adsTxtPresent);
    }
  } catch {
    // Keep cached state gracefully
  }

  const wallet = rwWalletCache;
  const ownedPermanent = new Set(
    (wallet?.unlocked || [])
      .filter((u) => u.expiresAt === null)
      .map((u) => u.rewardId),
  );
  const activeUnlockedIds = new Set((wallet?.unlocked || []).map((u) => u.rewardId));

  const drawContent = () => {
    const matches = searchRewards({ query: rwQuery, category: rwCategory });
    const totalPages = Math.max(1, Math.ceil(matches.length / RW_PAGE_SIZE));
    if (rwPage > totalPages) rwPage = totalPages;
    const slice = matches.slice((rwPage - 1) * RW_PAGE_SIZE, rwPage * RW_PAGE_SIZE);
    const w = rwWalletCache;
    const gamReady = webAllowed && (rewardedStatus.gamConfigured || rwGamConfigured);

    container.innerHTML = `
      <div class="max-w-7xl mx-auto space-y-5 sg-fade-up pb-12">
        <!-- Header -->
        <div class="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div class="text-xs uppercase tracking-widest text-amber-400 font-semibold">ApexNova Games · Honest Rewards Ecosystem</div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Rewards Centre (${REWARDS_CATALOG.length.toLocaleString()} Real Rewards)</h1>
            <p class="text-sm text-[var(--text-muted)] mt-1 max-w-2xl">
              Every single reward unlocks a real working feature — live CSS theme skins, extra AI requests, biome dossiers, wildlife field cards, study packs, advanced Singapore map guides, 3D presets, and profile badges. Essential features remain free without watching ads.
            </p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            <button type="button" id="rw-btn-checkin" ${w && !w.canCheckInToday ? 'disabled' : ''} class="an-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
              ${w?.canCheckInToday ? `Claim Daily Check-In (+${w.nextCheckInXp} XP)` : '✓ Checked In Today'}
            </button>
            <button type="button" id="rw-btn-biomes" class="px-3.5 py-2.5 rounded-xl sg-subtle hover:border-emerald-400/60 text-xs font-semibold text-emerald-300 cursor-pointer">
              Explore Biomes (+XP)
            </button>
          </div>
        </div>

        <!-- Wallet KPI Strip -->
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
          <div class="sg-surface rounded-2xl p-3.5">
            <div class="text-[11px] text-[var(--text-muted)]">Exploration XP</div>
            <div class="font-display text-xl sm:text-2xl font-bold text-amber-300 tabular-nums mt-0.5">${(w?.xp ?? state.rewardXp).toLocaleString()}</div>
          </div>
          <div class="sg-surface rounded-2xl p-3.5">
            <div class="text-[11px] text-[var(--text-muted)]">Bonus AI Credits</div>
            <div class="font-display text-xl sm:text-2xl font-bold text-sky-400 tabular-nums mt-0.5">+${(w?.bonusCredits ?? state.bonusCredits).toLocaleString()}</div>
          </div>
          <div class="sg-surface rounded-2xl p-3.5">
            <div class="text-[11px] text-[var(--text-muted)]">Check-In Streak</div>
            <div class="font-display text-xl sm:text-2xl font-bold text-emerald-300 tabular-nums mt-0.5">${w?.streakDays ?? 0}d</div>
          </div>
          <div class="sg-surface rounded-2xl p-3.5">
            <div class="text-[11px] text-[var(--text-muted)]">Unlocked Items</div>
            <div class="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">${w?.unlocked.length ?? 0}</div>
          </div>
          <div class="sg-surface rounded-2xl p-3.5 col-span-2 sm:col-span-1">
            <div class="text-[11px] text-[var(--text-muted)]">Active Skin / Badge</div>
            <div class="text-xs font-semibold truncate mt-1.5 flex items-center gap-1.5">
              <span>${escapeHtml(w?.equippedBadge || '—')}</span>
              <span class="truncate text-sky-300">${escapeHtml(w?.activeThemeSkin || 'default')}</span>
            </div>
            ${w?.activeThemeSkin && w.activeThemeSkin !== 'default' ? `<button type="button" id="rw-reset-theme" class="text-[10px] text-rose-400 hover:underline mt-1 cursor-pointer">Reset theme</button>` : ''}
          </div>
        </div>

        <!-- Honest Rewarded-Ads Policy & Availability Card -->
        <section class="sg-surface rounded-2xl p-4 sm:p-5 border ${gamReady ? 'border-emerald-400/40' : 'border-amber-400/35'} flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="space-y-1 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${gamReady ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}">
                ${!webAllowed ? 'Excluded on Native Build' : gamReady ? 'GAM Rewarded Ready' : 'Rewarded Ads Not Configured'}
              </span>
              <span class="text-[var(--text-muted)]">Platform: <strong>${escapeHtml(getAppPlatform().toUpperCase())}</strong> · Daily ad cap: <strong>${w?.adRewardsToday ?? 0}/${w?.dailyAdCap ?? 5}</strong></span>
            </div>
            <p class="text-[var(--text-secondary)] leading-relaxed max-w-3xl">
              ${
                !webAllowed
                  ? escapeHtml(policy.rewardedAdsPolicy)
                  : gamReady
                    ? 'Optional Google Ad Manager rewarded video ads are configured with server-side verification (SSV). Rewards are only granted after verified completion.'
                    : 'Ordinary Google AdSense display ads and clicks CANNOT be used to grant rewards. Optional rewarded video ads are honestly disabled until Google Ad Manager (<code>VITE_GAM_REWARDED_AD_UNIT</code>) and server-side verification (<code>GAM_REWARDED_SSV_SECRET</code>) are configured. Use free daily check-ins and Singapore biome exploration to earn XP right now!'
              }
            </p>
            <div class="text-[11px] text-[var(--text-muted)]">
              Web AdSense (<code>ca-pub-3576465233830947</code>): <strong>${rwAdsTxtPresent ? 'ads.txt live ✓' : 'ads.txt missing'}</strong> · Simulated completions: <strong>Never allowed</strong>
            </div>
          </div>
          <div class="flex gap-2 shrink-0">
            <button type="button" data-open-consent="1" class="px-3 py-2 rounded-xl sg-subtle text-xs font-semibold cursor-pointer hover:border-sky-400/60">Ad Privacy</button>
          </div>
        </section>

        <!-- Section Tabs -->
        <div class="flex items-center gap-1.5 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto sg-scrollbar-x">
          <button type="button" data-rw-tab="catalog" class="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${rwTab === 'catalog' ? 'bg-[#2e7bff] text-white' : 'sg-subtle text-[var(--text-secondary)]'}">
            Reward Catalogue (${REWARDS_CATALOG.length})
          </button>
          <button type="button" data-rw-tab="unlocked" class="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${rwTab === 'unlocked' ? 'bg-[#2e7bff] text-white' : 'sg-subtle text-[var(--text-secondary)]'}">
            My Unlocked (${w?.unlocked.length ?? 0})
          </button>
          <button type="button" data-rw-tab="history" class="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${rwTab === 'history' ? 'bg-[#2e7bff] text-white' : 'sg-subtle text-[var(--text-secondary)]'}">
            Reward History (${w?.history.length ?? 0})
          </button>
        </div>

        ${
          rwTab === 'unlocked'
            ? `<section class="space-y-3">
                ${
                  !w || w.unlocked.length === 0
                    ? `<div class="sg-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">No rewards unlocked yet. Claim your daily check-in XP or explore Singapore biomes, then redeem any item in the catalogue!</div>`
                    : `<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${w.unlocked
                        .map((u) => {
                          const cat = REWARDS_CATALOG.find((r) => r.id === u.rewardId);
                          return `<article class="sg-surface rounded-2xl p-4 flex flex-col gap-2">
                            <div class="flex items-center justify-between gap-2 text-[10px]">
                              <span class="uppercase tracking-wider font-semibold text-emerald-300">${escapeHtml(u.category.replace('_', ' '))}</span>
                              <span class="px-2 py-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">${escapeHtml(formatExpiryShort(u.expiresAt))}</span>
                            </div>
                            <h3 class="font-display font-bold text-sm">${escapeHtml(u.title)}</h3>
                            <div class="text-[11px] text-[var(--text-muted)]">Source: ${escapeHtml(u.source)} · Used ${u.usedCount}×</div>
                            ${cat ? `<button type="button" data-use-reward="${escapeHtml(u.rewardId)}" class="mt-auto an-btn-primary py-2 rounded-xl text-xs font-semibold cursor-pointer">Use / Activate Now</button>` : ''}
                          </article>`;
                        })
                        .join('')}</div>`
                }
              </section>`
            : rwTab === 'history'
              ? `<section class="sg-surface rounded-2xl p-4 space-y-2">
                  <h2 class="font-display font-bold text-base">Account-Bound Reward History</h2>
                  ${
                    !w || w.history.length === 0
                      ? `<div class="text-xs text-[var(--text-muted)]">No reward activity yet.</div>`
                      : `<div class="overflow-x-auto sg-scrollbar-x"><table class="w-full text-left text-xs"><thead class="border-b border-[var(--border-subtle)] text-[var(--text-muted)]"><tr><th class="p-2">Time (UTC)</th><th class="p-2">Action</th><th class="p-2">Detail</th><th class="p-2 text-right">XP</th></tr></thead><tbody class="divide-y divide-[var(--border-subtle)]/50">${w.history
                          .map(
                            (h) => `<tr>
                              <td class="p-2 font-mono-code text-[11px] whitespace-nowrap">${escapeHtml(h.time.slice(0, 19).replace('T', ' '))}</td>
                              <td class="p-2 uppercase font-semibold text-sky-400">${escapeHtml(h.action)}</td>
                              <td class="p-2">${escapeHtml(h.detail)}</td>
                              <td class="p-2 text-right tabular-nums font-semibold ${typeof h.xpDelta === 'number' && h.xpDelta > 0 ? 'text-emerald-300' : typeof h.xpDelta === 'number' && h.xpDelta < 0 ? 'text-amber-300' : 'text-[var(--text-muted)]'}">${typeof h.xpDelta === 'number' ? (h.xpDelta > 0 ? `+${h.xpDelta}` : h.xpDelta) : '—'}</td>
                            </tr>`,
                          )
                          .join('')}</tbody></table></div>`
                  }
                </section>`
              : `
                <!-- Search & Category Filters -->
                <div class="space-y-3">
                  <div class="flex flex-col sm:flex-row gap-2.5">
                    <input id="rw-search" type="text" value="${escapeHtml(rwQuery)}" placeholder="Search themes, wildlife cards, study packs, maps, badges..." class="flex-1 px-3.5 py-2.5 rounded-xl sg-subtle text-sm focus:outline-none focus:border-[#2e7bff]" />
                    <select id="rw-cat-select" class="px-3 py-2.5 rounded-xl sg-subtle text-xs font-semibold">
                      ${REWARD_CATEGORIES.map((c) => `<option value="${c.id}" ${rwCategory === c.id ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.label)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="flex items-center gap-1.5 overflow-x-auto sg-scrollbar-x pb-1">
                    ${REWARD_CATEGORIES.map(
                      (c) => `<button type="button" data-rw-cat="${c.id}" class="px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer shrink-0 transition ${
                        rwCategory === c.id
                          ? 'bg-[#2e7bff] text-white border-[#2e7bff]'
                          : 'sg-subtle text-[var(--text-secondary)] hover:border-sky-400/50'
                      }">${escapeHtml(c.icon)} ${escapeHtml(c.label)}</button>`,
                    ).join('')}
                  </div>
                  <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Showing ${matches.length.toLocaleString()} rewards · Page ${rwPage} of ${totalPages}</span>
                    <div class="flex gap-2">
                      <button type="button" id="rw-prev" ${rwPage <= 1 ? 'disabled' : ''} class="px-3 py-1 rounded-lg sg-subtle cursor-pointer disabled:opacity-40">← Prev</button>
                      <button type="button" id="rw-next" ${rwPage >= totalPages ? 'disabled' : ''} class="px-3 py-1 rounded-lg sg-subtle cursor-pointer disabled:opacity-40">Next →</button>
                    </div>
                  </div>
                </div>

                <!-- Rewards Grid -->
                <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  ${slice
                    .map((item) => {
                      const isOwnedPerm = ownedPermanent.has(item.id);
                      const isUnlockedActive = activeUnlockedIds.has(item.id);
                      const usedToday = Number(w?.dailyClaims?.[item.id] || 0);
                      const limitHit = usedToday >= item.dailyLimit;
                      return `<article class="sg-surface rounded-2xl p-4 flex flex-col gap-2.5 justify-between">
                        <div class="space-y-1.5">
                          <div class="flex items-center justify-between gap-2 text-[10px]">
                            <span class="uppercase tracking-wider text-sky-400 font-semibold truncate">${escapeHtml(item.category.replace('_', ' '))}</span>
                            <span class="px-1.5 py-0.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0">${item.expiresHours ? `${item.expiresHours}h` : 'Perm'}</span>
                          </div>
                          <h3 class="font-display font-bold text-sm leading-snug">${escapeHtml(item.title)}</h3>
                          <p class="text-xs text-[var(--text-muted)] leading-relaxed">${escapeHtml(item.description)}</p>
                          ${item.honestNote ? `<div class="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">${escapeHtml(item.honestNote)}</div>` : ''}
                        </div>
                        <div class="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                          <div class="flex items-center justify-between text-[11px]">
                            <span class="font-bold text-amber-300 tabular-nums">${item.xpCost} XP</span>
                            <span class="text-[var(--text-muted)]">Cap: ${usedToday}/${item.dailyLimit} today</span>
                          </div>
                          <div class="flex gap-1.5">
                            ${
                              isOwnedPerm
                                ? `<button type="button" data-use-reward="${escapeHtml(item.id)}" class="flex-1 py-2 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">✓ Use / Equip</button>`
                                : `<button type="button" data-redeem-xp="${escapeHtml(item.id)}" ${limitHit ? 'disabled' : ''} class="flex-1 py-2 rounded-lg an-btn-primary text-xs font-semibold cursor-pointer disabled:opacity-40">${limitHit ? 'Daily Cap' : `Unlock (${item.xpCost} XP)`}</button>`
                            }
                            ${
                              !isOwnedPerm && isUnlockedActive
                                ? `<button type="button" data-use-reward="${escapeHtml(item.id)}" class="px-2.5 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer">Use</button>`
                                : ''
                            }
                            ${
                              item.requiresWebOnlyAdOption && webAllowed && !isOwnedPerm
                                ? `<button type="button" data-watch-ad="${escapeHtml(item.id)}" title="${gamReady ? 'Watch optional verified rewarded ad' : 'Google Ad Manager SSV not configured yet'}" class="px-2.5 py-2 rounded-lg sg-subtle border ${gamReady ? 'border-emerald-400/40 text-emerald-300' : 'border-amber-400/30 text-amber-300/90'} text-[11px] font-semibold cursor-pointer shrink-0">${gamReady ? 'Ad' : 'Ad?'}</button>`
                                : ''
                            }
                          </div>
                        </div>
                      </article>`;
                    })
                    .join('')}
                </div>
              `
        }

        <!-- Web-only non-intrusive responsive AdSense placement -->
        ${renderAdSlotMarkup('explore', 'Sponsored · Web Only')}
      </div>
    `;

    container.querySelector('#rw-btn-biomes')?.addEventListener('click', () => ctx.navigate('biomes'));
    container.querySelector('#rw-btn-checkin')?.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/rewards/checkin', {
          method: 'POST',
          headers: getWalletHeaders(state),
        });
        const data = (await res.json()) as { ok?: boolean; xpEarned?: number; error?: string; wallet?: RewardsWallet };
        if (data.wallet) {
          rwWalletCache = data.wallet;
          syncWalletIntoState(state, data.wallet);
        }
        if (!res.ok) {
          ctx.toast(data.error || 'Check-in already claimed today.', 'info');
        } else {
          ctx.toast(`+${data.xpEarned} XP daily check-in claimed!`, 'ok');
        }
        drawContent();
      } catch {
        ctx.toast('Network error claiming check-in.', 'err');
      }
    });

    container.querySelector('#rw-reset-theme')?.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/rewards/reset-theme', {
          method: 'POST',
          headers: getWalletHeaders(state),
        });
        const data = (await res.json()) as { wallet?: RewardsWallet };
        if (data.wallet) {
          rwWalletCache = data.wallet;
          syncWalletIntoState(state, data.wallet);
          ctx.toast('Reset to default Singapore AI theme.', 'info');
          ctx.render();
        }
      } catch {
        ctx.toast('Could not reset theme.', 'err');
      }
    });

    container.querySelectorAll('[data-rw-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rwTab = (btn.getAttribute('data-rw-tab') as typeof rwTab) || 'catalog';
        drawContent();
      });
    });

    container.querySelector('#rw-search')?.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      const caret = el.selectionStart || 0;
      rwQuery = el.value;
      rwPage = 1;
      drawContent();
      const restored = container.querySelector('#rw-search') as HTMLInputElement | null;
      restored?.focus();
      restored?.setSelectionRange(caret, caret);
    });
    container.querySelector('#rw-cat-select')?.addEventListener('change', (e) => {
      rwCategory = ((e.target as HTMLSelectElement).value as RewardCategory | 'all') || 'all';
      rwPage = 1;
      drawContent();
    });
    container.querySelectorAll('[data-rw-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rwCategory = (btn.getAttribute('data-rw-cat') as RewardCategory | 'all') || 'all';
        rwPage = 1;
        drawContent();
      });
    });
    container.querySelector('#rw-prev')?.addEventListener('click', () => { rwPage -= 1; drawContent(); });
    container.querySelector('#rw-next')?.addEventListener('click', () => { rwPage += 1; drawContent(); });

    container.querySelectorAll('[data-redeem-xp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rewardId = btn.getAttribute('data-redeem-xp') || '';
        try {
          const res = await fetch('/api/rewards/redeem-xp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getWalletHeaders(state) },
            body: JSON.stringify({ rewardId }),
          });
          const data = (await res.json()) as { ok?: boolean; reward?: RewardItem; error?: string; wallet?: RewardsWallet };
          if (data.wallet) {
            rwWalletCache = data.wallet;
            syncWalletIntoState(state, data.wallet);
          }
          if (!res.ok || !data.reward) {
            ctx.toast(data.error || 'Could not redeem reward.', 'err');
            drawContent();
            return;
          }
          ctx.toast(`Unlocked: ${data.reward.title}!`, 'ok');
          drawContent();
        } catch {
          ctx.toast('Network error redeeming reward.', 'err');
        }
      });
    });

    container.querySelectorAll('[data-use-reward]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rewardId = btn.getAttribute('data-use-reward') || '';
        const item = REWARDS_CATALOG.find((r) => r.id === rewardId);
        if (!item) return;
        try {
          const res = await fetch('/api/rewards/use', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getWalletHeaders(state) },
            body: JSON.stringify({ rewardId }),
          });
          const data = (await res.json()) as { ok?: boolean; error?: string; wallet?: RewardsWallet };
          if (data.wallet) {
            rwWalletCache = data.wallet;
            syncWalletIntoState(state, data.wallet);
          }
          if (!res.ok) {
            ctx.toast(data.error || 'Could not activate reward.', 'err');
            return;
          }
          executeRewardAction(item, ctx);
        } catch {
          ctx.toast('Network error activating reward.', 'err');
        }
      });
    });

    container.querySelectorAll('[data-watch-ad]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rewardId = btn.getAttribute('data-watch-ad') || '';
        const result = await launchVerifiedRewardedAd(rewardId, getWalletHeaders(state));
        ctx.toast(result.message, result.ok ? 'ok' : 'info');
      });
    });

    hydrateAdSlots(container);
  };

  drawContent();
}
