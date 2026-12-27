import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  ensureUserProfile,
  signInWithGoogleAccount,
  signOutAccount,
  testConnection,
} from './lib/firebase';
import { escapeHtml, uid } from './lib/coreUtils';
import {
  createInitialState,
  createNewConversation,
  getActiveConversation,
  savePersisted,
} from './app/state';
import { BRAND_BANNER_URL, BRAND_ICON_URL } from './app/icons';
import { t } from './app/i18n';
import { UI_ICONS } from './app/uiIcons';
import {
  renderChatView,
  renderHomeView,
  renderSingaporeView,
  type ViewContext,
} from './app/views/coreViews';
import {
  renderImageView,
  renderResearchView,
  renderVideoView,
} from './app/views/studioViews';
import {
  renderAppsView,
  renderDocumentsView,
  renderGamesView,
} from './app/views/builderViews';
import {
  renderAboutView,
  renderAccountView,
  renderAdminView,
  renderModelsView,
  renderPricingView,
  renderShopView,
  renderXRView,
  unmountXRScene,
} from './app/views/commerceViews';
import { renderApiDashboardView, unmountApiView } from './app/views/apiView';
import {
  applyThemeSkinAttribute,
  hydrateRewardsWallet,
  renderBiomesView,
  renderRewardsView,
} from './app/views/rewardsViews';
import { getAdConsent, initAdSenseOnce, setAdConsent } from './lib/adsense';
import { isWebAdSenseAllowed } from './lib/platform';
import type { ModelChoiceId, PublicConfig, ProviderStatus, ResponseStyle, RichReferences, ViewId } from './types';

const VALID_VIEWS = new Set<ViewId>([
  'home',
  'chat',
  'singapore',
  'biomes',
  'rewards',
  'research',
  'documents',
  'apps',
  'games',
  'image',
  'video',
  'xr',
  'shop',
  'pricing',
  'models',
  'api',
  'account',
  'admin',
  'about',
]);

const state = createInitialState();
let toastTimer: number | undefined;
let rootEl: HTMLElement | null = null;
let lastView: ViewId = state.view;

function applyThemeAndLang() {
  document.documentElement.classList.toggle('dark', state.theme === 'dark');
  applyThemeSkinAttribute(state.activeThemeSkin);
  const htmlLang = state.language === 'auto' ? 'hi' : state.language;
  document.documentElement.lang = htmlLang;
  const tr = t(state.language);
  document.title = `${tr.appName} — ${tr.tagline} | ApexNova Games`;
}

function showToast(message: string, tone: 'info' | 'ok' | 'err' = 'info') {
  state.toastMessage = message;
  state.toastTone = tone;
  if (toastTimer) window.clearTimeout(toastTimer);
  renderToast();
  toastTimer = window.setTimeout(() => {
    state.toastMessage = null;
    renderToast();
  }, 3200);
}

function renderToast() {
  const host = document.getElementById('sg-toast-host');
  if (!host) return;
  if (!state.toastMessage) {
    host.innerHTML = '';
    return;
  }
  const color =
    state.toastTone === 'ok'
      ? 'bg-emerald-600/95 text-white border-emerald-400/50'
      : state.toastTone === 'err'
        ? 'bg-rose-700/95 text-white border-rose-400/50'
        : 'bg-[#0d1426] text-white border-[#2e7bff]/50';
  host.innerHTML = `<div role="status" class="px-3.5 py-2 rounded-xl border shadow-xl text-xs font-medium sg-fade-up ${color}">${escapeHtml(state.toastMessage)}</div>`;
}

function navigate(view: ViewId) {
  if (!VALID_VIEWS.has(view)) view = 'home';
  if (lastView === 'xr' && view !== 'xr') {
    unmountXRScene();
  }
  if (lastView === 'api' && view !== 'api') {
    unmountApiView();
  }
  state.view = view;
  lastView = view;
  state.mobileMenuOpen = false;
  state.modelPopoverOpen = false;
  state.createPopoverOpen = false;
  if (window.location.hash !== `#${view}`) {
    window.history.replaceState(null, '', `#${view}`);
  }
  renderApp();
  const mainScroll = document.getElementById('sg-main-scroll');
  if (mainScroll && view !== 'chat') mainScroll.scrollTop = 0;
}

function toggleThemeAnimated(originBtn?: HTMLElement | null) {
  const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
  const rect = originBtn?.getBoundingClientRect();
  const cx = rect ? rect.left + rect.width / 2 : window.innerWidth * 0.85;
  const cy = rect ? rect.top + rect.height / 2 : 32;
  const maxR = Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy),
  );
  const root = document.documentElement;
  root.style.setProperty('--theme-x', `${cx}px`);
  root.style.setProperty('--theme-y', `${cy}px`);
  root.style.setProperty('--theme-r', `${maxR}px`);

  const commit = () => {
    state.theme = nextTheme;
    savePersisted(state);
    renderApp();
    const newBtn = document.getElementById('sg-theme-toggle');
    newBtn?.classList.add('sg-theme-icon-anim');
  };

  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (typeof docWithVT.startViewTransition === 'function') {
    root.classList.add('sg-theme-switching');
    const vt = docWithVT.startViewTransition(commit);
    vt.finished.finally(() => root.classList.remove('sg-theme-switching'));
  } else {
    root.classList.add('sg-theme-switching');
    commit();
    window.setTimeout(() => root.classList.remove('sg-theme-switching'), 480);
  }
}

function selectModelGlobal(newModel: ModelChoiceId) {
  if (newModel === 'singapore-max-2' && !state.isFounder) {
    state.modelPopoverOpen = false;
    showToast(
      state.language === 'hi'
        ? 'Singapore Max 2 केवल सत्यापित संस्थापक (Founder) खाते के लिए है।'
        : 'Singapore Max 2 is exclusive to verified Founder accounts.',
      'info',
    );
    openFounderModal();
    return;
  }
  if (newModel === 'singapore-max-1' && !state.isFounder && state.plan !== 'sovereign') {
    state.modelPopoverOpen = false;
    showToast(
      state.language === 'hi'
        ? 'Singapore Max 1 के लिए Sovereign प्लान या Founder खाता आवश्यक है।'
        : 'Singapore Max 1 requires the Sovereign plan or a verified Founder account.',
      'info',
    );
    navigate('pricing');
    return;
  }
  state.chatModel = newModel;
  state.modelPopoverOpen = false;
  showToast(
    newModel === 'singapore-max-2'
      ? '★ Singapore Max 2 सक्रिय!'
      : newModel === 'singapore-max-1'
        ? 'Singapore Max 1 सक्रिय!'
        : `Model switched: ${newModel}`,
    'ok',
  );
  renderApp();
}

function launchChatPrompt(
  prompt: string,
  opts?: {
    useSearch?: boolean;
    useMaps?: boolean;
    style?: ResponseStyle;
    attachment?: { name: string; mimeType: string; data: string } | null;
  },
) {
  const clean = prompt.trim();
  if (!clean) return;
  const conv = createNewConversation(clean.slice(0, 42), state.language);
  conv.messages.push({
    id: uid('m'),
    role: 'user',
    content: clean,
    timestamp: new Date().toISOString(),
  });
  state.conversations.unshift(conv);
  state.activeConvId = conv.id;
  if (opts?.style) state.chatStyle = opts.style;
  if (typeof opts?.useSearch === 'boolean') state.chatUseSearch = opts.useSearch;
  if (typeof opts?.useMaps === 'boolean') state.chatUseMaps = opts.useMaps;
  state.chatBusy = true;
  savePersisted(state);
  navigate('chat');

  const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  if (state.founderToken) {
    reqHeaders.Authorization = `Bearer ${state.founderToken}`;
  }

  fetch('/api/chat', {
    method: 'POST',
    headers: reqHeaders,
    body: JSON.stringify({
      messages: conv.messages.map((m) => ({ role: m.role, content: m.content })),
      style: state.chatStyle,
      language: state.language,
      model: state.chatModel,
      plan: state.plan,
      useSearch: state.chatUseSearch,
      useMaps: state.chatUseMaps,
      isGuest: !state.user && !state.isFounder,
      attachments: opts?.attachment
        ? [{ mimeType: opts.attachment.mimeType, data: opts.attachment.data, name: opts.attachment.name }]
        : undefined,
    }),
  })
    .then(async (res) => {
      const data = (await res.json()) as {
        reply?: string;
        provider?: string;
        model?: string;
        modelTier?: string;
        modelsCombined?: string[];
        latencyMs?: number;
        usedFallback?: boolean;
        sources?: Array<{ title?: string; url: string; type?: 'web' | 'place' }>;
        references?: RichReferences;
        requiresFounder?: boolean;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        if (data.requiresFounder) {
          state.chatModel = 'singapore-auto';
          openFounderModal();
        }
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const target = state.conversations.find((c) => c.id === conv.id) || getActiveConversation(state);
      target.messages.push({
        id: uid('m'),
        role: 'assistant',
        content: data.reply,
        provider: data.provider,
        model: data.model,
        modelTier: data.modelTier,
        modelsCombined: data.modelsCombined,
        latencyMs: data.latencyMs,
        usedFallback: data.usedFallback,
        sources: data.sources,
        references: data.references,
        timestamp: new Date().toISOString(),
      });
      if (!state.isFounder) {
        state.credits = Math.max(0, state.credits - 1);
      }
      savePersisted(state);
    })
    .catch((err: unknown) => {
      const target = state.conversations.find((c) => c.id === conv.id) || getActiveConversation(state);
      target.messages.push({
        id: uid('m'),
        role: 'assistant',
        content: `**Provider Notice:** ${err instanceof Error ? err.message : String(err)}`,
        provider: 'Model Router',
        timestamp: new Date().toISOString(),
      });
      showToast('Check Model Router Status for configured keys.', 'err');
    })
    .finally(() => {
      state.chatBusy = false;
      if (state.view === 'chat') renderApp();
    });
}

function openFounderModal() {
  state.founderModalOpen = true;
  renderApp();
}

async function forceFounderLogout(reason: string) {
  state.founderModalOpen = false;
  state.isFounder = false;
  state.unlockedAllShop = false;
  state.founderToken = null;
  state.adminToken = null;
  state.plan = 'free';
  state.credits = 100;
  if (state.chatModel === 'singapore-max-2' || state.chatModel === 'singapore-max-1') {
    state.chatModel = 'singapore-auto';
  }
  savePersisted(state);
  try {
    await signOutAccount();
  } catch {
    // Ignore if already signed out
  }
  state.user = null;
  showToast(reason, 'err');
  navigate('home');
}

const ctx: ViewContext = {
  state,
  render: () => renderApp(),
  navigate,
  toast: showToast,
  openFounderModal,
  forceFounderLogout,
  launchChatPrompt,
};

interface SidebarSubItem {
  view: ViewId;
  label: string;
  sub: string;
  icon: string;
}

interface SidebarCategory {
  groupKey: string;
  id: ViewId;
  matchViews: ViewId[];
  title: string;
  sub: string;
  icon: string;
  tone: string;
  items: SidebarSubItem[];
}

function getSidebarCategories(tr: ReturnType<typeof t>): SidebarCategory[] {
  const isHi = state.language === 'hi';
  return [
    {
      groupKey: 'ai-tools',
      id: 'chat',
      matchViews: ['chat', 'singapore'],
      title: tr.catAiTools,
      sub: tr.catAiToolsSub,
      icon: UI_ICONS.sparkles('w-4 h-4'),
      tone: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      items: [
        { view: 'chat', label: isHi ? 'AI चैट' : 'AI Chat', sub: isHi ? 'मल्टी-मॉडल उत्तर और खोज' : 'Multi-model answers & refs', icon: UI_ICONS.chat('w-3.5 h-3.5 text-sky-400') },
        { view: 'singapore', label: isHi ? 'सिंगापुर इंटेलिजेंस' : 'Singapore Intelligence', sub: isHi ? '10 आधिकारिक ज्ञान क्षेत्र' : '10 official SG knowledge domains', icon: UI_ICONS.globe('w-3.5 h-3.5 text-emerald-400') },
        { view: 'biomes', label: isHi ? 'वन्यजीव व बायोम्स' : 'Biomes & Wildlife', sub: isHi ? '6 पारिस्थितिकी तंत्र व 16 जीव' : '6 SG habitats & 16 species', icon: UI_ICONS.sparkles('w-3.5 h-3.5 text-emerald-400') },
        { view: 'research', label: isHi ? 'डीप रिसर्च' : 'Deep Research', sub: isHi ? 'रिपोर्ट और स्रोत विश्लेषण' : 'Reports & cited synthesis', icon: UI_ICONS.search('w-3.5 h-3.5 text-cyan-400') },
        { view: 'video', label: isHi ? 'लाइव वॉइस और अनुवाद' : 'Live Voice & Translate', sub: isHi ? 'आवाज़ से आवाज़ अनुवाद' : 'Speech-to-speech bridge', icon: UI_ICONS.waveform('w-3.5 h-3.5 text-violet-400') },
      ],
    },
    {
      groupKey: 'create',
      id: 'image',
      matchViews: ['image', 'video', 'apps', 'games', 'xr'],
      title: tr.catCreate,
      sub: tr.catCreateSub,
      icon: UI_ICONS.palette('w-4 h-4'),
      tone: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
      items: [
        { view: 'image', label: isHi ? 'इमेज और SVG स्टूडियो' : 'Image & SVG Studio', sub: isHi ? 'AI पोस्टर, PNG 2K व SVG' : 'AI posters, PNG 2K & SVG', icon: UI_ICONS.image('w-3.5 h-3.5 text-pink-400') },
        { view: 'video', label: isHi ? 'वीडियो / मोशन क्लिप' : 'Video & Motion Studio', sub: isHi ? '60 FPS क्लिप व .webm' : '60 FPS clips & .webm export', icon: UI_ICONS.video('w-3.5 h-3.5 text-sky-400') },
        { view: 'apps', label: isHi ? 'वेब और ऐप बिल्डर' : 'Web & App Builder', sub: isHi ? 'लाइव कोड, प्रीव्यू व ZIP' : 'Live IDE, preview & ZIP', icon: UI_ICONS.code('w-3.5 h-3.5 text-violet-400') },
        { view: 'games', label: isHi ? 'गेम स्टूडियो' : 'Game Studio', sub: isHi ? 'HTML5 गेम्स बनाएँ व खेलें' : 'Play & build HTML5 games', icon: UI_ICONS.gamepad('w-3.5 h-3.5 text-emerald-400') },
        { view: 'xr', label: isHi ? '3D / मरीना बे XR' : '3D / Marina Bay XR', sub: isHi ? 'इंटरैक्टिव WebXR दृश्य' : 'Interactive 3D skyline', icon: UI_ICONS.cube('w-3.5 h-3.5 text-amber-400') },
      ],
    },
    {
      groupKey: 'research',
      id: 'research',
      matchViews: ['research'],
      title: tr.catResearch,
      sub: tr.catResearchSub,
      icon: UI_ICONS.search('w-4 h-4'),
      tone: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      items: [
        { view: 'research', label: isHi ? 'वेब और निर्णय रिसर्च' : 'Web & Decision Research', sub: isHi ? 'स्रोत-आधारित गहन रिपोर्ट' : 'Cited synthesis & analysis', icon: UI_ICONS.search('w-3.5 h-3.5 text-cyan-400') },
        { view: 'singapore', label: isHi ? 'सिंगापुर मैप्स व डेटा' : 'Singapore Maps & Data', sub: isHi ? 'परिवहन, वीज़ा व व्यापार' : 'Transit, visa & business', icon: UI_ICONS.globe('w-3.5 h-3.5 text-emerald-400') },
      ],
    },
    {
      groupKey: 'docs',
      id: 'documents',
      matchViews: ['documents'],
      title: tr.catProductivity,
      sub: tr.catProductivitySub,
      icon: UI_ICONS.doc('w-4 h-4'),
      tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      items: [
        { view: 'documents', label: isHi ? 'PDF / DOCX / XLSX / ZIP' : 'PDF / DOCX / XLSX / ZIP', sub: isHi ? 'रिपोर्ट और चैट एक्सपोर्ट' : 'Reports & chat archive export', icon: UI_ICONS.archive('w-3.5 h-3.5 text-emerald-400') },
        { view: 'chat', label: isHi ? 'सक्रिय चैट एक्सपोर्ट' : 'Open Chat Export', sub: isHi ? 'MD, PDF व कोड ZIP' : 'MD, PDF & code ZIP bundle', icon: UI_ICONS.download('w-3.5 h-3.5 text-sky-400') },
      ],
    },
    {
      groupKey: 'shop',
      id: 'shop',
      matchViews: ['shop', 'pricing', 'rewards'],
      title: tr.catProjects,
      sub: tr.catProjectsSub,
      icon: UI_ICONS.bag('w-4 h-4'),
      tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      items: [
        { view: 'rewards', label: isHi ? 'रिवार्ड्स सेंटर (300+)' : 'Rewards Centre (300+)', sub: isHi ? 'XP, थीम्स, बैज व पैक' : 'XP, themes, badges & packs', icon: UI_ICONS.crown('w-3.5 h-3.5 text-amber-400') },
        { view: 'pricing', label: isHi ? 'प्लान (₹25–₹8,000)' : 'Subscriptions (₹25–₹8,000)', sub: isHi ? 'UPI QR · ApexNova Games' : 'UPI QR · ApexNova Games', icon: UI_ICONS.tag('w-3.5 h-3.5 text-sky-400') },
        { view: 'shop', label: isHi ? 'मार्केटप्लेस (1,039)' : 'Marketplace (1,039 SKUs)', sub: isHi ? 'क्रेडिट व डिजिटल पैक' : 'Credits & digital packs', icon: UI_ICONS.bag('w-3.5 h-3.5 text-pink-400') },
      ],
    },
    {
      groupKey: 'developer',
      id: 'api',
      matchViews: ['api', 'models'],
      title: isHi ? 'API डैशबोर्ड और मॉडल्स' : 'API & Model Router',
      sub: isHi ? 'रेट लिमिट, की जनरेशन व स्थिति' : 'Rate limits, keys & health',
      icon: UI_ICONS.activity('w-4 h-4'),
      tone: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      items: [
        { view: 'api', label: isHi ? 'API डैशबोर्ड (लाइव)' : 'API Dashboard (Live)', sub: isHi ? 'की जनरेशन व एनालिटिक्स' : 'Key gen, limits & charts', icon: UI_ICONS.key('w-3.5 h-3.5 text-amber-400') },
        { view: 'models', label: isHi ? 'मॉडल राउटर स्थिति' : 'Model Router Status', sub: isHi ? 'Gemini, Max 1 & Max 2' : 'Gemini, Max 1 & Max 2', icon: UI_ICONS.cpu('w-3.5 h-3.5 text-sky-400') },
      ],
    },
    {
      groupKey: 'account',
      id: 'account',
      matchViews: ['account', 'admin'],
      title: tr.catAccount,
      sub: tr.catAccountSub,
      icon: UI_ICONS.settings('w-4 h-4'),
      tone: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
      items: [
        { view: 'account', label: isHi ? 'भाषा, थीम और मुद्रा' : 'Language, Theme & Currency', sub: isHi ? 'हिन्दी, EN, ZH, MS, TA' : 'HI, EN, ZH, MS, TA', icon: UI_ICONS.settings('w-3.5 h-3.5 text-indigo-400') },
        { view: 'admin', label: isHi ? 'ओनर / एडमिन कंसोल' : 'Owner / Admin Console', sub: isHi ? 'UPI ऑर्डर व यूज़र प्रबंधन' : 'UPI orders & user admin', icon: UI_ICONS.shield('w-3.5 h-3.5 text-amber-400') },
      ],
    },
    {
      groupKey: 'privacy',
      id: 'about',
      matchViews: ['about'],
      title: tr.catPrivacy,
      sub: tr.catPrivacySub,
      icon: UI_ICONS.shield('w-4 h-4'),
      tone: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
      items: [
        { view: 'about', label: isHi ? 'ApexNova Games के बारे में' : 'About ApexNova Games', sub: isHi ? 'नीतियाँ व गोपनीयता जानकारी' : 'Policies & legal details', icon: UI_ICONS.info('w-3.5 h-3.5 text-pink-400') },
      ],
    },
  ];
}

function renderSidebarInner(tr: ReturnType<typeof t>, prefix: string): string {
  const categories = getSidebarCategories(tr);
  const q = state.sidebarQuery.trim().toLowerCase();
  const filteredConvs = q
    ? state.conversations.filter((c) => c.title.toLowerCase().includes(q))
    : state.conversations;

  return `
    <!-- Brand with official glowing 4th-image logo -->
    <div class="h-14 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
      <button type="button" data-nav-item="home" class="flex items-center gap-2.5 cursor-pointer text-left min-w-0">
        <span class="w-9 h-9 rounded-xl overflow-hidden border border-sky-400/40 an-logo-glow-sm shrink-0 bg-[#040814]">
          <img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover" />
        </span>
        <span class="leading-tight min-w-0">
          <span class="block font-display font-bold text-[15px] tracking-tight truncate">${escapeHtml(tr.appName)}</span>
          <span class="block text-[10px] text-sky-400 font-medium truncate">ApexNova Games</span>
        </span>
      </button>
      ${
        prefix === 'mob'
          ? `<button id="sg-mobile-close" aria-label="Close navigation" class="p-1.5 rounded-lg sg-subtle text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">${UI_ICONS.close('w-4 h-4')}</button>`
          : ''
      }
    </div>

    <!-- Primary New Chat CTA -->
    <div class="px-3 pt-3 pb-2 space-y-2 shrink-0">
      <button type="button" data-new-chat="1" data-testid="sidebar-new-chat-${prefix}" class="an-btn-primary w-full py-2.5 px-3.5 rounded-xl text-sm font-semibold cursor-pointer transition flex items-center justify-center gap-2">
        ${UI_ICONS.plus('w-4 h-4')}
        <span>${escapeHtml(tr.newChat)}</span>
      </button>

      <!-- Conversation Search -->
      <div class="relative">
        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none">${UI_ICONS.search('w-3.5 h-3.5')}</span>
        <input
          type="text"
          data-sidebar-search="1"
          value="${escapeHtml(state.sidebarQuery)}"
          placeholder="${escapeHtml(tr.searchChats)}"
          class="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#2e7bff]"
        />
      </div>
    </div>

    <!-- Scrollable Category Accordions (clicking shows ALL sub-options!) + Recent Chats -->
    <div class="flex-1 min-h-0 sg-scrollbar px-3 py-2 space-y-1.5">
      ${categories
        .map((cat) => {
          const active = cat.matchViews.includes(state.view);
          const expanded = state.expandedNavGroup === cat.groupKey;
          return `<div class="rounded-xl border transition ${
            active || expanded
              ? 'bg-[#2e7bff]/8 border-[#2e7bff]/35'
              : 'border-transparent'
          }">
            <button
              type="button"
              data-toggle-group="${cat.groupKey}"
              aria-expanded="${expanded}"
              data-testid="nav-${cat.groupKey}-${prefix}"
              class="w-full text-left p-2.5 rounded-xl transition cursor-pointer flex items-center gap-2.5 group ${
                active || expanded ? '' : 'hover:bg-[var(--bg-input)]'
              }"
            >
              <span class="w-8 h-8 rounded-lg border ${cat.tone} inline-flex items-center justify-center shrink-0">${cat.icon}</span>
              <span class="min-w-0 flex-1">
                <span class="block font-semibold text-[13px] leading-tight truncate ${active || expanded ? 'text-[#38bdf8]' : 'text-[var(--text-primary)]'}">${escapeHtml(cat.title)}</span>
                <span class="block text-[11px] text-[var(--text-muted)] truncate mt-0.5">${escapeHtml(cat.sub)}</span>
              </span>
              <span class="text-[var(--text-muted)] transition-transform duration-200 ${expanded ? 'rotate-90 text-sky-400' : ''} shrink-0">${UI_ICONS.chevronRight('w-3.5 h-3.5')}</span>
            </button>
            ${
              expanded
                ? `<div class="px-2 pb-2 pt-0.5 space-y-1 sg-submenu-anim">
                    ${cat.items
                      .map((sub) => {
                        const subActive = state.view === sub.view;
                        return `<button type="button" data-nav-item="${sub.view}" data-testid="sub-${cat.groupKey}-${sub.view}-${prefix}" class="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2.5 cursor-pointer transition ${
                          subActive
                            ? 'bg-[#2e7bff]/20 border border-[#2e7bff]/50 text-sky-300'
                            : 'hover:bg-[var(--bg-input)] text-[var(--text-secondary)] border border-transparent'
                        }">
                          <span class="shrink-0">${sub.icon}</span>
                          <span class="min-w-0 flex-1">
                            <span class="block text-xs font-semibold leading-tight truncate">${escapeHtml(sub.label)}</span>
                            <span class="block text-[10px] text-[var(--text-muted)] truncate">${escapeHtml(sub.sub)}</span>
                          </span>
                        </button>`;
                      })
                      .join('')}
                  </div>`
                : ''
            }
          </div>`;
        })
        .join('')}

      <!-- Recent Chats Section -->
      <div class="pt-3 mt-2 border-t border-[var(--border-subtle)]">
        <button type="button" data-toggle-recent="1" class="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
          <span>${escapeHtml(tr.recentChats)} (${filteredConvs.length})</span>
          <span>${state.recentExpanded ? '▾' : '▸'}</span>
        </button>
        ${
          state.recentExpanded
            ? `<div class="mt-1 space-y-0.5">
                ${
                  filteredConvs.length === 0
                    ? `<div class="px-2 py-2 text-xs text-[var(--text-muted)]">${escapeHtml(tr.noChats)}</div>`
                    : filteredConvs
                        .slice(0, 10)
                        .map(
                          (c) => `<button type="button" data-open-conv="${c.id}" class="w-full text-left px-2.5 py-1.5 rounded-lg text-xs truncate cursor-pointer transition ${
                            state.view === 'chat' && state.activeConvId === c.id
                              ? 'bg-[#2e7bff]/15 text-[#38bdf8]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-input)]'
                          }">${escapeHtml(c.title)}</button>`,
                        )
                        .join('')
                }
              </div>`
            : ''
        }
      </div>
    </div>

    <!-- Bottom Auth / Sync + Founder Sign-In -->
    <div class="p-3 border-t border-[var(--border-subtle)] space-y-2 shrink-0">
      <button type="button" data-sidebar-auth="1" class="an-btn-primary w-full py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-2">
        ${state.user || state.isFounder ? UI_ICONS.user('w-3.5 h-3.5') : UI_ICONS.login('w-3.5 h-3.5')}
        <span class="truncate">${state.isFounder ? '★ Founder (Max 2)' : state.user ? escapeHtml(state.user.displayName || state.user.email || 'Account') : escapeHtml(tr.signInSync)}</span>
      </button>
      <button type="button" data-founder-trigger="1" class="w-full py-2 px-3 rounded-xl border ${state.isFounder ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'sg-subtle hover:border-amber-400/60 text-amber-300'} text-xs font-semibold cursor-pointer transition flex items-center justify-center gap-1.5">
        ${UI_ICONS.crown('w-3.5 h-3.5')}
        <span>${state.isFounder ? (state.language === 'hi' ? 'फ़ाउंडर सक्रिय (लॉगआउट)' : 'Founder Active (Sign Out)') : (state.language === 'hi' ? 'फ़ाउंडर साइन-इन' : 'Founder Sign-In')}</span>
      </button>
      <div class="flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
        <a href="/privacy" target="_blank" rel="noopener noreferrer" class="hover:text-[#38bdf8]">${escapeHtml(tr.privacyPolicy)}</a>
        <a href="/terms" target="_blank" rel="noopener noreferrer" class="hover:text-[#38bdf8]">${escapeHtml(tr.termsOfService)}</a>
      </div>
    </div>
  `;
}

function renderActiveView(viewHost: HTMLElement) {
  switch (state.view) {
    case 'home':
      renderHomeView(viewHost, ctx);
      break;
    case 'chat':
      renderChatView(viewHost, ctx);
      break;
    case 'singapore':
      void renderSingaporeView(viewHost, ctx);
      break;
    case 'biomes':
      renderBiomesView(viewHost, ctx);
      break;
    case 'rewards':
      void renderRewardsView(viewHost, ctx);
      break;
    case 'research':
      renderResearchView(viewHost, ctx);
      break;
    case 'image':
      renderImageView(viewHost, ctx);
      break;
    case 'video':
      renderVideoView(viewHost, ctx);
      break;
    case 'apps':
      renderAppsView(viewHost, ctx);
      break;
    case 'games':
      renderGamesView(viewHost, ctx);
      break;
    case 'documents':
      renderDocumentsView(viewHost, ctx);
      break;
    case 'shop':
      renderShopView(viewHost, ctx);
      break;
    case 'pricing':
      renderPricingView(viewHost, ctx);
      break;
    case 'models':
      void renderModelsView(viewHost, ctx);
      break;
    case 'api':
      void renderApiDashboardView(viewHost, ctx);
      break;
    case 'account':
      renderAccountView(viewHost, ctx);
      break;
    case 'admin':
      void renderAdminView(viewHost, ctx);
      break;
    case 'xr':
      renderXRView(viewHost);
      break;
    case 'about':
      renderAboutView(viewHost);
      break;
  }
}

function renderApp() {
  if (!rootEl) return;
  applyThemeAndLang();

  const tr = t(state.language);
  const isChat = state.view === 'chat';
  const modeLabelMap: Record<typeof state.aiMode, string> = {
    instant: tr.tabInstant,
    thinking: tr.tabThinking,
    research: tr.tabResearch,
    coding: tr.tabCoding,
    study: tr.tabStudy,
    creative: tr.tabCreative,
    data: tr.tabData,
  };

  rootEl.innerHTML = `
    <div class="h-[100dvh] w-screen flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <!-- Desktop Sidebar (272px) -->
      <aside class="${state.sidebarOpen ? 'hidden md:flex' : 'hidden'} w-[272px] shrink-0 flex-col h-full border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
        ${renderSidebarInner(tr, 'desk')}
      </aside>

      <!-- Mobile Drawer -->
      ${
        state.mobileMenuOpen
          ? `<div id="sg-mobile-backdrop" class="fixed inset-0 z-50 bg-black/70 md:hidden flex">
              <aside class="w-[280px] max-w-[85vw] h-full flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] shadow-2xl">
                ${renderSidebarInner(tr, 'mob')}
              </aside>
              <div class="flex-1" id="sg-mobile-dismiss"></div>
            </div>`
          : ''
      }

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
        <!-- Ultra-clean Top Bar matching Screenshot 2 on mobile & ApexNova on desktop -->
        <header class="relative z-40 h-12 sm:h-14 px-2.5 sm:px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button id="sg-mobile-open" aria-label="Open navigation" class="md:hidden p-2 rounded-xl sg-subtle text-[var(--text-primary)] cursor-pointer shrink-0">
              ${UI_ICONS.menu('w-4 h-4')}
            </button>
            <button id="sg-sidebar-toggle" aria-label="Toggle sidebar" class="hidden md:inline-flex p-2 rounded-xl sg-subtle text-[var(--text-secondary)] hover:border-[#2e7bff]/50 cursor-pointer shrink-0">
              ${UI_ICONS.menu('w-4 h-4')}
            </button>

            <!-- Interactive Model Switcher Pill + Popover -->
            <div class="relative">
              <button type="button" id="sg-model-popover-btn" aria-expanded="${state.modelPopoverOpen}" class="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-full bg-[var(--bg-input)] border ${state.isFounder ? 'border-amber-400/60' : 'border-sky-400/30'} hover:border-[#2e7bff] text-xs font-medium cursor-pointer min-w-0 max-w-[195px] sm:max-w-none">
                <span class="w-4 h-4 rounded-md overflow-hidden shrink-0 hidden sm:inline-block"><img src="${BRAND_ICON_URL}" alt="" class="w-full h-full object-cover" /></span>
                <span class="w-2 h-2 rounded-full ${state.isFounder ? 'bg-amber-400' : 'bg-emerald-400'} shrink-0 sm:hidden"></span>
                <span class="truncate">${escapeHtml(
                  state.chatModel === 'singapore-max-2'
                    ? 'Singapore Max 2'
                    : state.chatModel === 'singapore-max-1'
                      ? 'Singapore Max 1'
                      : state.chatModel === 'gemini-lite'
                        ? 'Gemini Flash Lite'
                        : state.chatModel === 'gemini'
                          ? 'Gemini Helium'
                          : state.chatModel === 'openrouter'
                            ? 'OpenRouter'
                            : state.chatModel === 'openai'
                              ? 'OpenAI'
                              : tr.autoModel,
                )}</span>
                <span class="hidden sm:inline px-1.5 py-0.5 rounded-full ${state.isFounder ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/15 text-sky-400'} text-[10px] font-semibold shrink-0">${state.isFounder ? 'FOUNDER' : state.plan === 'sovereign' ? 'SOVEREIGN' : state.user ? 'USER' : escapeHtml(tr.guest)}</span>
                <span class="text-[var(--text-muted)] shrink-0">${UI_ICONS.chevronDown('w-3 h-3')}</span>
              </button>
              ${
                state.modelPopoverOpen
                  ? `<div id="sg-model-popover" class="absolute left-0 top-[calc(100%+8px)] z-[90] w-[300px] sm:w-[320px] rounded-2xl bg-[var(--bg-sidebar)] border border-sky-400/45 shadow-2xl p-2 space-y-1 sg-submenu-anim">
                      <div class="px-2.5 py-1.5 text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] flex items-center justify-between">
                        <span>${state.language === 'hi' ? 'AI मॉडल चुनें' : 'Select AI Engine'}</span>
                        <button type="button" data-nav-item="models" class="text-sky-400 hover:underline cursor-pointer normal-case">${state.language === 'hi' ? 'राउटर स्थिति' : 'Router Status'}</button>
                      </div>
                      ${(
                        [
                          { id: 'singapore-auto', name: 'Singapore Auto', badge: 'Free', desc: state.language === 'hi' ? 'सभी मॉडल संयुक्त — स्वचालित स्मार्ट राउटिंग' : 'Best available engine automatically', locked: false },
                          { id: 'singapore-max-1', name: 'Singapore Max 1', badge: state.isFounder || state.plan === 'sovereign' ? 'Unlocked ✓' : 'Sovereign 🔒', desc: state.language === 'hi' ? 'उच्च सटीकता व गहरा विश्लेषण (₹8,000 प्लान)' : 'Deep flagship reasoning (Sovereign tier)', locked: !state.isFounder && state.plan !== 'sovereign' },
                          { id: 'singapore-max-2', name: 'Singapore Max 2', badge: state.isFounder ? 'Founder ★' : 'Founder 🔒', desc: state.language === 'hi' ? 'सभी मॉडल संयुक्त + सर्वोत्तम फ़ाउंडर इंजन' : 'All models combined — Founder exclusive', locked: !state.isFounder },
                          { id: 'gemini-lite', name: 'Gemini Flash Lite', badge: 'Fast', desc: state.language === 'hi' ? 'सबसे तेज़ उत्तर' : 'Lowest latency replies', locked: false },
                          { id: 'gemini', name: 'Gemini Helium', badge: 'Deep', desc: state.language === 'hi' ? 'उन्नत तर्क और कोडिंग' : 'Advanced reasoning & coding', locked: false },
                          { id: 'openrouter', name: 'OpenRouter Multi-Model', badge: 'Router', desc: state.language === 'hi' ? 'मल्टी-प्रोवाइडर फ़ॉलबैक' : 'Cross-provider fallback routing', locked: false },
                          { id: 'openai', name: 'OpenAI (gpt-4o-mini)', badge: 'Alt', desc: state.language === 'hi' ? 'वैकल्पिक तेज़ मॉडल' : 'Alternative OpenAI engine', locked: false },
                        ] as Array<{ id: ModelChoiceId; name: string; badge: string; desc: string; locked: boolean }>
                      )
                        .map((m) => {
                          const isSel = state.chatModel === m.id;
                          return `<button type="button" data-pick-model="${m.id}" class="w-full text-left px-2.5 py-2 rounded-xl border cursor-pointer transition flex items-start justify-between gap-2 ${
                            isSel
                              ? 'bg-[#2e7bff]/18 border-[#2e7bff]/50'
                              : 'border-transparent hover:bg-[var(--bg-input)]'
                          }">
                            <div class="min-w-0">
                              <div class="flex items-center gap-1.5">
                                <span class="text-xs font-bold ${isSel ? 'text-sky-300' : 'text-[var(--text-primary)]'}">${escapeHtml(m.name)}</span>
                                ${isSel ? UI_ICONS.check('w-3 h-3 text-emerald-400') : ''}
                              </div>
                              <div class="text-[10px] text-[var(--text-muted)] leading-snug mt-0.5">${escapeHtml(m.desc)}</div>
                            </div>
                            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                              m.locked ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/15 text-emerald-300'
                            }">${escapeHtml(m.badge)}</span>
                          </button>`;
                        })
                        .join('')}
                    </div>`
                  : ''
              }
            </div>

            <!-- Active Mode Pill (Desktop only) -->
            <button type="button" data-nav-item="chat" class="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:border-[#2e7bff]/50 cursor-pointer shrink-0">
              ${UI_ICONS.sparkles('w-3.5 h-3.5 text-sky-400')}
              <span>${escapeHtml(modeLabelMap[state.aiMode])}</span>
            </button>
          </div>

          <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <!-- Mobile Quick + New Chat button -->
            <button type="button" data-new-chat="1" title="${escapeHtml(tr.newChat)}" aria-label="${escapeHtml(tr.newChat)}" class="sm:hidden p-2 rounded-xl sg-subtle text-sky-400 cursor-pointer">
              ${UI_ICONS.plus('w-4 h-4')}
            </button>
            <button type="button" data-nav-item="video" class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-medium hover:border-[#2e7bff]/50 cursor-pointer">
              ${UI_ICONS.waveform('w-3.5 h-3.5 text-sky-400')}
              <span>${escapeHtml(tr.voice)}</span>
            </button>
            <!-- Header Create Studio Dropdown (Image, Video, Web/App, Games, 3D) -->
            <div class="relative hidden md:block">
              <button type="button" id="sg-create-popover-btn" aria-expanded="${state.createPopoverOpen}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-medium hover:border-[#2e7bff]/50 cursor-pointer">
                ${UI_ICONS.palette('w-3.5 h-3.5 text-violet-400')}
                <span>${escapeHtml(tr.studio)}</span>
                ${UI_ICONS.chevronDown('w-3 h-3 text-[var(--text-muted)]')}
              </button>
              ${
                state.createPopoverOpen
                  ? `<div id="sg-create-popover" class="absolute right-0 top-[calc(100%+8px)] z-[90] w-[250px] rounded-2xl bg-[var(--bg-sidebar)] border border-violet-400/45 shadow-2xl p-2 space-y-1 sg-submenu-anim">
                      <button type="button" data-nav-item="image" class="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-input)] flex items-center gap-2.5 cursor-pointer">
                        ${UI_ICONS.image('w-4 h-4 text-pink-400')}
                        <div><div class="text-xs font-semibold">${state.language === 'hi' ? 'इमेज व SVG स्टूडियो' : 'Image & SVG Studio'}</div><div class="text-[10px] text-[var(--text-muted)]">PNG 2K &amp; layered vector</div></div>
                      </button>
                      <button type="button" data-nav-item="video" class="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-input)] flex items-center gap-2.5 cursor-pointer">
                        ${UI_ICONS.video('w-4 h-4 text-sky-400')}
                        <div><div class="text-xs font-semibold">${state.language === 'hi' ? 'वीडियो / मोशन क्लिप' : 'Video & Motion Studio'}</div><div class="text-[10px] text-[var(--text-muted)]">60 FPS clips &amp; .webm</div></div>
                      </button>
                      <button type="button" data-nav-item="apps" class="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-input)] flex items-center gap-2.5 cursor-pointer">
                        ${UI_ICONS.code('w-4 h-4 text-violet-400')}
                        <div><div class="text-xs font-semibold">${state.language === 'hi' ? 'वेब व ऐप बिल्डर' : 'Web & App Builder'}</div><div class="text-[10px] text-[var(--text-muted)]">Code editor &amp; ZIP</div></div>
                      </button>
                      <button type="button" data-nav-item="games" class="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-input)] flex items-center gap-2.5 cursor-pointer">
                        ${UI_ICONS.gamepad('w-4 h-4 text-emerald-400')}
                        <div><div class="text-xs font-semibold">${state.language === 'hi' ? 'गेम स्टूडियो' : 'Game Studio'}</div><div class="text-[10px] text-[var(--text-muted)]">Playable HTML5 games</div></div>
                      </button>
                      <button type="button" data-nav-item="xr" class="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-input)] flex items-center gap-2.5 cursor-pointer">
                        ${UI_ICONS.cube('w-4 h-4 text-amber-400')}
                        <div><div class="text-xs font-semibold">${state.language === 'hi' ? '3D / मरीना बे XR' : '3D / Marina Bay XR'}</div><div class="text-[10px] text-[var(--text-muted)]">Interactive WebXR</div></div>
                      </button>
                    </div>`
                  : ''
              }
            </div>
            <button type="button" data-nav-item="api" class="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-medium hover:border-sky-400/60 cursor-pointer">
              ${UI_ICONS.activity('w-3.5 h-3.5 text-emerald-400')}
              <span>API</span>
            </button>
            <button type="button" data-nav-item="shop" class="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-medium hover:border-[#2e7bff]/50 cursor-pointer">
              ${UI_ICONS.bag('w-3.5 h-3.5 text-amber-400')}
              <span>${escapeHtml(tr.marketplace)}</span>
            </button>
            <button id="sg-theme-toggle" title="${escapeHtml(state.theme === 'dark' ? tr.lightTheme : tr.darkTheme)}" aria-label="Toggle theme" class="p-2 rounded-xl sg-subtle text-[var(--text-secondary)] hover:border-[#2e7bff]/50 cursor-pointer">
              ${state.theme === 'dark' ? UI_ICONS.sun('w-4 h-4') : UI_ICONS.moon('w-4 h-4')}
            </button>
            <button id="sg-fullscreen-toggle" title="${escapeHtml(tr.fullscreen)}" aria-label="Fullscreen" class="hidden sm:inline-flex p-2 rounded-xl sg-subtle text-[var(--text-secondary)] hover:border-[#2e7bff]/50 cursor-pointer">
              ${UI_ICONS.expand('w-4 h-4')}
            </button>
            <button type="button" data-nav-item="account" title="${escapeHtml(tr.settings)}" aria-label="${escapeHtml(tr.settings)}" class="p-2 rounded-xl sg-subtle text-[var(--text-secondary)] hover:border-[#2e7bff]/50 cursor-pointer">
              ${UI_ICONS.settings('w-4 h-4')}
            </button>
            <button id="sg-auth-btn" class="hidden sm:inline-flex px-3 py-1.5 rounded-xl ${state.user ? 'sg-subtle text-[var(--text-primary)]' : 'an-btn-primary'} text-xs font-semibold cursor-pointer transition shrink-0">
              ${state.user ? escapeHtml(state.user.displayName?.split(' ')[0] || state.user.email?.split('@')[0] || 'Account') : escapeHtml(tr.logIn)}
            </button>
          </div>
        </header>

        <!-- View Host: Edge-to-edge locked height for Chat, always-visible aurora scrollbar for all other views -->
        <main id="sg-main-scroll" class="flex-1 min-h-0 w-full ${isChat ? 'overflow-hidden p-0 lg:p-3' : 'sg-scrollbar p-2.5 sm:p-5'}">
          <div id="sg-view-host" class="${isChat ? 'h-full min-h-0 w-full' : 'min-h-full w-full'}"></div>
        </main>
      </div>
    </div>
    <div id="sg-toast-host" class="fixed bottom-4 right-4 z-50 max-w-xs"></div>
    ${
      isWebAdSenseAllowed() && getAdConsent() === 'unset'
        ? `<div id="sg-consent-banner" role="dialog" aria-label="Advertising privacy choices" class="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-[60] sg-surface rounded-2xl p-3.5 sm:p-4 border border-sky-400/45 shadow-2xl space-y-2.5">
            <div class="text-xs font-bold text-[var(--text-primary)]">Advertising &amp; Privacy Choices (Web Only)</div>
            <p class="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Singapore AI displays optional Google AdSense ads on public web pages only (excluded from Android/iOS apps). Choose how advertising cookies are used. <a href="/privacy" target="_blank" class="text-sky-400 underline">Privacy Policy</a>
            </p>
            <div class="flex flex-wrap gap-1.5">
              <button type="button" data-consent-pick="personalized" class="an-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer">Allow Personalized</button>
              <button type="button" data-consent-pick="non_personalized" class="px-3 py-1.5 rounded-lg sg-subtle text-[11px] font-semibold cursor-pointer">Non-Personalized</button>
              <button type="button" data-consent-pick="declined" class="px-3 py-1.5 rounded-lg sg-subtle text-[11px] font-semibold text-rose-300 cursor-pointer">Decline</button>
            </div>
          </div>`
        : ''
    }
    ${
      state.founderModalOpen
        ? `<div id="founder-modal-backdrop" class="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div class="sg-surface rounded-2xl max-w-md w-full p-6 space-y-4 border border-amber-400/40 shadow-2xl sg-fade-up">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                  <div class="an-logo-glow w-12 h-12 rounded-xl overflow-hidden border border-amber-400/50 shrink-0">
                    <img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover" />
                  </div>
                  <div>
                    <div class="text-[10px] uppercase tracking-widest text-amber-400 font-bold">Strict Founder Verification</div>
                    <h2 class="font-display font-bold text-lg">${state.language === 'hi' ? 'फ़ाउंडर साइन-इन' : 'Founder Sign-In'}</h2>
                  </div>
                </div>
                <button type="button" id="founder-modal-close" aria-label="Close" class="p-1.5 rounded-lg sg-subtle text-[var(--text-muted)] hover:text-rose-400 cursor-pointer">${UI_ICONS.close('w-4 h-4')}</button>
              </div>
              <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
                ${
                  state.language === 'hi'
                    ? 'अपना <strong>Founder Code</strong> दर्ज करें। सत्यापन होने पर मार्केटप्लेस के <strong>सभी 1,039+ उत्पाद</strong> और <strong>Singapore Max 2</strong> सक्रिय हो जाएँगे। <span class="text-rose-400 font-semibold">यदि छोड़ा गया, रद्द किया गया या गलत कोड डाला गया तो तुरंत लॉग आउट कर दिया जाएगा।</span>'
                    : 'Enter your <strong>Founder Code</strong> to unlock <strong>all 1,039+ Marketplace products</strong> and <strong>Singapore Max 2</strong>. <span class="text-rose-400 font-semibold">Skipping, cancelling, or entering the wrong code will log you out immediately.</span>'
                }
              </p>
              <form id="founder-verify-form" class="space-y-3">
                <input
                  id="founder-code-input"
                  type="password"
                  autocomplete="off"
                  placeholder="${state.language === 'hi' ? 'फ़ाउंडर कोड दर्ज करें' : 'Enter Founder Code'}"
                  class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm focus:outline-none focus:border-amber-400"
                />
                <div class="flex gap-2">
                  <button type="submit" class="an-btn-primary flex-1 py-2.5 rounded-xl text-xs font-semibold cursor-pointer">
                    ${state.language === 'hi' ? 'सत्यापित करें और अनलॉक करें' : 'Verify & Unlock All'}
                  </button>
                  <button type="button" id="founder-modal-skip" class="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer">
                    ${state.language === 'hi' ? 'छोड़ें (लॉगआउट)' : 'Skip (Log Out)'}
                  </button>
                </div>
              </form>
              <div id="founder-modal-status" class="text-xs text-rose-400 min-h-[16px]"></div>
            </div>
          </div>`
        : ''
    }
  `;

  rootEl.querySelectorAll('[data-nav-item]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-nav-item') as ViewId;
      if (target) navigate(target);
    });
  });

  rootEl.querySelectorAll('[data-new-chat]').forEach((el) => {
    el.addEventListener('click', () => {
      const c = createNewConversation(tr.newChat, state.language);
      state.conversations.unshift(c);
      state.activeConvId = c.id;
      savePersisted(state);
      navigate('chat');
    });
  });

  rootEl.querySelectorAll('[data-open-conv]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-open-conv');
      if (id) {
        state.activeConvId = id;
        navigate('chat');
      }
    });
  });

  rootEl.querySelectorAll('[data-toggle-recent]').forEach((el) => {
    el.addEventListener('click', () => {
      state.recentExpanded = !state.recentExpanded;
      renderApp();
    });
  });

  rootEl.querySelectorAll('[data-sidebar-search]').forEach((el) => {
    el.addEventListener('input', (e) => {
      state.sidebarQuery = (e.target as HTMLInputElement).value;
      const caret = (e.target as HTMLInputElement).selectionStart || 0;
      const isMob = el.closest('#sg-mobile-backdrop') !== null;
      renderApp();
      const restored = rootEl?.querySelector(
        isMob ? '#sg-mobile-backdrop [data-sidebar-search]' : 'aside:not(#sg-mobile-backdrop aside) [data-sidebar-search]',
      ) as HTMLInputElement | null;
      restored?.focus();
      restored?.setSelectionRange(caret, caret);
    });
  });

  rootEl.querySelectorAll('[data-sidebar-auth]').forEach((el) => {
    el.addEventListener('click', () => {
      if (state.user) navigate('account');
      else void triggerSignIn();
    });
  });

  rootEl.querySelector('#sg-sidebar-toggle')?.addEventListener('click', () => {
    state.sidebarOpen = !state.sidebarOpen;
    renderApp();
  });

  rootEl.querySelector('#sg-mobile-open')?.addEventListener('click', () => {
    state.mobileMenuOpen = true;
    renderApp();
  });

  rootEl.querySelector('#sg-mobile-close')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    renderApp();
  });

  rootEl.querySelector('#sg-mobile-dismiss')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    renderApp();
  });

  rootEl.querySelectorAll('[data-toggle-group]').forEach((el) => {
    el.addEventListener('click', () => {
      const key = el.getAttribute('data-toggle-group');
      state.expandedNavGroup = state.expandedNavGroup === key ? null : key;
      renderApp();
    });
  });

  rootEl.querySelector('#sg-model-popover-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.modelPopoverOpen = !state.modelPopoverOpen;
    state.createPopoverOpen = false;
    renderApp();
  });

  rootEl.querySelector('#sg-create-popover-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.createPopoverOpen = !state.createPopoverOpen;
    state.modelPopoverOpen = false;
    renderApp();
  });

  rootEl.querySelectorAll('[data-pick-model]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-pick-model') as ModelChoiceId;
      if (id) selectModelGlobal(id);
    });
  });

  rootEl.querySelector('#sg-theme-toggle')?.addEventListener('click', (e) => {
    toggleThemeAnimated(e.currentTarget as HTMLElement);
  });

  if (state.modelPopoverOpen || state.createPopoverOpen) {
    const closeMenus = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        rootEl?.querySelector('#sg-model-popover')?.contains(target) ||
        rootEl?.querySelector('#sg-model-popover-btn')?.contains(target) ||
        rootEl?.querySelector('#sg-create-popover')?.contains(target) ||
        rootEl?.querySelector('#sg-create-popover-btn')?.contains(target)
      ) {
        return;
      }
      state.modelPopoverOpen = false;
      state.createPopoverOpen = false;
      document.removeEventListener('click', closeMenus);
      renderApp();
    };
    window.setTimeout(() => document.addEventListener('click', closeMenus), 0);
  }

  rootEl.querySelector('#sg-fullscreen-toggle')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  rootEl.querySelector('#sg-auth-btn')?.addEventListener('click', () => {
    if (state.user) navigate('account');
    else void triggerSignIn();
  });

  rootEl.querySelectorAll('[data-founder-trigger]').forEach((el) => {
    el.addEventListener('click', () => {
      if (state.isFounder) {
        void forceFounderLogout(
          state.language === 'hi'
            ? 'फ़ाउंडर सत्र से लॉग आउट किया गया।'
            : 'Signed out from Founder session.',
        );
      } else {
        openFounderModal();
      }
    });
  });

  if (state.founderModalOpen) {
    const codeInput = rootEl.querySelector('#founder-code-input') as HTMLInputElement | null;
    codeInput?.focus();
    const abortLogout = () => {
      void forceFounderLogout(
        state.language === 'hi'
          ? 'फ़ाउंडर कोड छोड़ा गया — तुरंत लॉग आउट किया गया।'
          : 'Founder code skipped/cancelled — logged out immediately.',
      );
    };
    rootEl.querySelector('#founder-modal-close')?.addEventListener('click', abortLogout);
    rootEl.querySelector('#founder-modal-skip')?.addEventListener('click', abortLogout);
    rootEl.querySelector('#founder-modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) abortLogout();
    });
    rootEl.querySelector('#founder-verify-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = (codeInput?.value || '').trim();
      if (!code) {
        await forceFounderLogout(
          state.language === 'hi'
            ? 'खाली फ़ाउंडर कोड — तुरंत लॉग आउट किया गया।'
            : 'Founder code not entered — logged out immediately.',
        );
        return;
      }
      const statusEl = rootEl?.querySelector('#founder-modal-status') as HTMLElement | null;
      if (statusEl) statusEl.textContent = 'Verifying...';
      try {
        const res = await fetch('/api/founder/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        const data = (await res.json()) as {
          token?: string;
          plan?: string;
          unlockedAllShop?: boolean;
          error?: string;
        };
        if (!res.ok || !data.token) {
          await forceFounderLogout(data.error || 'Invalid Founder Code — logged out immediately.');
          return;
        }
        state.founderToken = data.token;
        state.adminToken = data.token;
        state.isFounder = true;
        state.unlockedAllShop = Boolean(data.unlockedAllShop);
        state.plan = data.plan || 'sovereign';
        state.credits = 999999;
        state.chatModel = 'singapore-max-2';
        state.founderModalOpen = false;
        savePersisted(state);
        showToast(
          state.language === 'hi'
            ? '★ फ़ाउंडर सत्यापित! सभी 1,039+ उत्पाद और Singapore Max 2 सक्रिय हैं।'
            : '★ Founder verified! All 1,039+ Shop items & Singapore Max 2 unlocked.',
          'ok',
        );
        renderApp();
      } catch (err) {
        await forceFounderLogout(err instanceof Error ? err.message : 'Founder verification failed — logged out immediately.');
      }
    });
  }

  rootEl.querySelectorAll('[data-consent-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      const choice = el.getAttribute('data-consent-pick') as 'personalized' | 'non_personalized' | 'declined';
      if (choice) {
        setAdConsent(choice);
        showToast(`Ad privacy preference saved (${choice.replace('_', ' ')}).`, 'ok');
        renderApp();
      }
    });
  });

  rootEl.querySelectorAll('[data-open-consent]').forEach((el) => {
    el.addEventListener('click', () => {
      navigate('account');
    });
  });

  const viewHost = rootEl.querySelector('#sg-view-host') as HTMLElement | null;
  if (viewHost) renderActiveView(viewHost);
  renderToast();
}

async function triggerSignIn() {
  try {
    await signInWithGoogleAccount();
    showToast('Signed in with Google', 'ok');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
    if (msg.includes('popup-closed')) {
      showToast(t(state.language).guestModeActive, 'info');
    } else {
      navigate('account');
    }
  }
}

function mountLoader(): HTMLElement {
  const tr = t(state.language);
  const loader = document.createElement('div');
  loader.id = 'sg-loader';
  loader.innerHTML = `
    <div class="flex flex-col items-center gap-4 px-6 text-center">
      <div class="an-logo-glow w-40 h-40 sm:w-48 sm:h-48 rounded-3xl overflow-hidden border border-sky-400/40 bg-[#040814]">
        <img src="${BRAND_BANNER_URL}" alt="Singapore AI by ApexNova Games" class="w-full h-full object-cover" />
      </div>
      <div>
        <div class="font-display text-2xl font-bold tracking-tight text-white">${escapeHtml(tr.appName)}</div>
        <div class="text-xs text-sky-400 tracking-wide mt-0.5">${escapeHtml(tr.tagline)}</div>
      </div>
      <div class="sg-loader-bar mt-1"><div class="sg-loader-bar-fill"></div></div>
      <div class="text-[11px] text-slate-400">${escapeHtml(tr.loadingText)}</div>
    </div>
  `;
  document.body.appendChild(loader);
  return loader;
}

async function fetchBackendBootstrap() {
  try {
    const [cfgRes, modRes] = await Promise.all([
      fetch('/api/config/public'),
      fetch('/api/models/status'),
    ]);
    if (cfgRes.ok) {
      state.publicConfig = (await cfgRes.json()) as PublicConfig;
    }
    if (modRes.ok) {
      const data = (await modRes.json()) as { providers?: ProviderStatus[] };
      state.providers = data.providers || [];
    }
  } catch {
    // Non-blocking
  }
}

function initApp() {
  applyThemeAndLang();
  rootEl = document.getElementById('root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'root';
    document.body.appendChild(rootEl);
  }

  const initialHash = window.location.hash.replace(/^#/, '') as ViewId;
  if (VALID_VIEWS.has(initialHash)) {
    state.view = initialHash;
    lastView = initialHash;
  }

  const params = new URLSearchParams(window.location.search);
  const skipLoader = params.get('autostart') === '1';

  const loader = skipLoader ? null : mountLoader();
  renderApp();

  if (loader) {
    window.setTimeout(() => {
      loader.classList.add('is-hidden');
      window.setTimeout(() => loader.remove(), 420);
    }, 650);
  }

  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace(/^#/, '') as ViewId;
    if (VALID_VIEWS.has(hash) && hash !== state.view) {
      navigate(hash);
    }
  });

  initAdSenseOnce();
  void fetchBackendBootstrap();
  void hydrateRewardsWallet(state).then((w) => {
    if (w) renderApp();
  });
  void testConnection();

  onAuthStateChanged(auth, async (user) => {
    state.user = user;
    state.authReady = true;
    if (user) {
      try {
        const profile = await ensureUserProfile(user);
        if (profile) {
          if (typeof profile.credits === 'number') state.credits = profile.credits;
          if (typeof profile.plan === 'string') state.plan = profile.plan;
        }
      } catch {
        // Keep local fallback gracefully
      }
    }
    renderApp();
  });

  void signOutAccount;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
