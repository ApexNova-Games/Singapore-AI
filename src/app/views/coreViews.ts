import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { escapeHtml, formatShortTime, uid } from '../../lib/coreUtils';
import { exportChatArchiveZip, exportChatToPDF, exportTextFile } from '../../lib/exportDoc';
import {
  createNewConversation,
  getActiveConversation,
  savePersisted,
  type AppState,
  type ChatModeTier,
  type ExploreTabId,
  type HomeAIMode,
} from '../state';
import { BRAND_ICON_URL } from '../icons';
import { SUPPORTED_LANGUAGES, t } from '../i18n';
import { UI_ICONS } from '../uiIcons';
import { hydrateAdSlots, renderAdSlotMarkup } from '../../lib/adsense';
import type { LanguageCode, ModelChoiceId, ResponseStyle, RichReferences, ViewId } from '../../types';

export interface ViewContext {
  state: AppState;
  render: () => void;
  navigate: (view: ViewId) => void;
  toast: (msg: string, tone?: 'info' | 'ok' | 'err') => void;
  openFounderModal: () => void;
  forceFounderLogout: (reason: string) => Promise<void>;
  launchChatPrompt: (
    prompt: string,
    opts?: {
      useSearch?: boolean;
      useMaps?: boolean;
      style?: ResponseStyle;
      attachment?: { name: string; mimeType: string; data: string } | null;
    },
  ) => void;
}

function safeHttpsHref(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function renderModelOptionsHtml(state: AppState, tr: ReturnType<typeof t>): string {
  const max1Label = state.isFounder || state.plan === 'sovereign'
    ? 'Singapore Max 1 (Sovereign ✓)'
    : 'Singapore Max 1 🔒 Sovereign';
  const max2Label = state.isFounder
    ? 'Singapore Max 2 (Founder ★)'
    : 'Singapore Max 2 🔒 Founder';

  const opts: Array<{ value: ModelChoiceId; label: string }> = [
    { value: 'singapore-auto', label: `${tr.autoModel} (Singapore Auto)` },
    { value: 'singapore-max-1', label: max1Label },
    { value: 'singapore-max-2', label: max2Label },
    { value: 'gemini-lite', label: 'Gemini Flash Lite (Fastest)' },
    { value: 'gemini', label: 'Gemini Helium (Deep)' },
    { value: 'openrouter', label: 'OpenRouter Multi-Model' },
    { value: 'openai', label: 'OpenAI (gpt-4o-mini)' },
  ];
  return opts
    .map(
      (o) =>
        `<option value="${o.value}" class="bg-[#0b1326] text-white" ${state.chatModel === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`,
    )
    .join('');
}

function handleModelSelectionChange(
  newModel: ModelChoiceId,
  ctx: ViewContext,
  selectEl: HTMLSelectElement | null,
) {
  const { state } = ctx;
  if (newModel === 'singapore-max-2' && !state.isFounder) {
    if (selectEl) selectEl.value = state.chatModel;
    ctx.toast(
      state.language === 'hi'
        ? 'Singapore Max 2 केवल सत्यापित संस्थापक (Founder) खाते के लिए है।'
        : 'Singapore Max 2 is exclusive to verified Founder accounts.',
      'info',
    );
    ctx.openFounderModal();
    return;
  }
  if (newModel === 'singapore-max-1' && !state.isFounder && state.plan !== 'sovereign') {
    if (selectEl) selectEl.value = state.chatModel;
    ctx.toast(
      state.language === 'hi'
        ? 'Singapore Max 1 के लिए Sovereign प्लान या Founder खाता आवश्यक है।'
        : 'Singapore Max 1 requires the Sovereign plan or a verified Founder account.',
      'info',
    );
    ctx.navigate('pricing');
    return;
  }
  state.chatModel = newModel;
  ctx.render();
}

function renderRichReferencesHtml(refs: RichReferences | undefined, lang: LanguageCode): string {
  if (!refs) return '';
  const isHi = lang === 'hi';
  const thumbItems = refs.images.filter((i) => safeHttpsHref(i.thumbnail) && safeHttpsHref(i.url));
  const mapChips = refs.maps
    .map((m) => {
      const href = safeHttpsHref(m.url);
      if (!href) return '';
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 text-[11px] font-medium transition whitespace-nowrap"><span>📍</span><span class="truncate max-w-[180px]">${escapeHtml(m.title)}</span></a>`;
    })
    .filter(Boolean);
  const videoChips = refs.videos
    .map((v) => {
      const href = safeHttpsHref(v.url);
      if (!href) return '';
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-[11px] font-medium transition whitespace-nowrap"><span>▶</span><span class="truncate max-w-[180px]">${escapeHtml(v.title)}</span></a>`;
    })
    .filter(Boolean);
  const imageChip = refs.images
    .filter((i) => !i.thumbnail)
    .map((img) => {
      const href = safeHttpsHref(img.url);
      if (!href) return '';
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-fuchsia-500/12 border border-fuchsia-500/30 text-fuchsia-300 hover:bg-fuchsia-500/20 text-[11px] font-medium transition whitespace-nowrap"><span>🖼</span><span class="truncate max-w-[180px]">${escapeHtml(img.title)}</span></a>`;
    })
    .filter(Boolean);
  const siteChips = refs.sites
    .map((s) => {
      const href = safeHttpsHref(s.url);
      if (!href) return '';
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/12 border border-sky-500/30 text-sky-300 hover:bg-sky-500/20 text-[11px] font-medium transition whitespace-nowrap"><span>🌐</span><span class="truncate max-w-[180px]">${escapeHtml(s.title)}</span></a>`;
    })
    .filter(Boolean);

  if (!thumbItems.length && !mapChips.length && !videoChips.length && !siteChips.length && !imageChip.length) {
    return '';
  }

  return `
    <div class="mt-3 pt-3 border-t border-[var(--border-subtle)]/80 space-y-2.5">
      <div class="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        <span>${isHi ? 'संदर्भ: मैप्स · वीडियो · चित्र · वेबसाइटें' : 'References: Maps · Videos · Images · Sites'}</span>
      </div>
      ${
        thumbItems.length > 0
          ? `<div class="flex gap-2 overflow-x-auto sg-scrollbar-x pb-1">
              ${thumbItems
                .map((it) => {
                  const href = safeHttpsHref(it.url)!;
                  const src = safeHttpsHref(it.thumbnail)!;
                  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="shrink-0 w-28 sm:w-32 rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-sky-400/60 bg-[var(--bg-canvas)] transition group">
                    <div class="h-18 sm:h-20 w-full overflow-hidden bg-slate-900">
                      <img src="${escapeHtml(src)}" alt="${escapeHtml(it.title)}" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover group-hover:scale-105 transition" />
                    </div>
                    <div class="px-2 py-1 text-[10px] text-[var(--text-secondary)] truncate">${escapeHtml(it.title)}</div>
                  </a>`;
                })
                .join('')}
            </div>`
          : ''
      }
      <div class="flex gap-1.5 overflow-x-auto sg-scrollbar-x pb-1">
        ${mapChips.join('')}
        ${videoChips.join('')}
        ${imageChip.join('')}
        ${siteChips.join('')}
      </div>
    </div>
  `;
}

export function renderMarkdownSafe(md: string): string {
  const html = marked.parse(md, { async: false }) as string;
  return DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'rel'] });
}

function getSingaporeTimeLabel(): string {
  try {
    return new Intl.DateTimeFormat('en-SG', {
      timeZone: 'Asia/Singapore',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return 'SGT';
  }
}

function mapHomeModeToStyle(mode: HomeAIMode, tier: ChatModeTier): ResponseStyle {
  if (tier === 'plan' || tier === 'max') return 'expert';
  if (tier === 'hyper') return 'research';
  switch (mode) {
    case 'instant':
      return 'quick';
    case 'thinking':
      return 'expert';
    case 'research':
      return 'research';
    case 'coding':
      return 'professional';
    case 'study':
      return 'academic';
    case 'creative':
      return 'creative';
    case 'data':
      return 'detailed';
  }
}

function speechLangFor(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'hi-IN';
    case 'zh':
      return 'zh-SG';
    case 'ms':
      return 'ms-MY';
    case 'ta':
      return 'ta-SG';
    default:
      return 'en-SG';
  }
}

let activeRecognition: SpeechRecognition | null = null;
let mobileHistoryOpen = false;
let homeShowTemplates = false;
let homeShowControls = false;

function startVoiceDictation(
  lang: LanguageCode,
  inputEl: HTMLTextAreaElement,
  btnEl: HTMLElement,
  toast: ViewContext['toast'],
  tr: ReturnType<typeof t>,
) {
  const SpeechCtor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

  if (!SpeechCtor) {
    toast(tr.dictate + ' unavailable on this browser', 'info');
    return;
  }

  if (activeRecognition) {
    activeRecognition.stop();
    activeRecognition = null;
    btnEl.classList.remove('text-rose-400', 'bg-rose-500/20');
    return;
  }

  try {
    const rec = new SpeechCtor();
    activeRecognition = rec;
    rec.lang = speechLangFor(lang);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    btnEl.classList.add('text-rose-400', 'bg-rose-500/20');
    toast(tr.listening, 'info');

    rec.onresult = (ev: SpeechRecognitionEvent) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        inputEl.value = inputEl.value ? `${inputEl.value} ${transcript}` : transcript;
        inputEl.focus();
      }
    };
    rec.onerror = () => {
      toast('Mic permission or speech recognition unavailable.', 'err');
    };
    rec.onend = () => {
      activeRecognition = null;
      btnEl.classList.remove('text-rose-400', 'bg-rose-500/20');
    };
    rec.start();
  } catch {
    activeRecognition = null;
    btnEl.classList.remove('text-rose-400', 'bg-rose-500/20');
  }
}

function readAttachedFile(
  file: File,
  state: AppState,
  ctx: ViewContext,
) {
  if (file.size > 10 * 1024 * 1024) {
    ctx.toast('File exceeds 10 MB limit.', 'err');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const resStr = String(reader.result || '');
    const base64 = resStr.split(',')[1] || '';
    state.chatAttachment = {
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      data: base64,
    };
    ctx.toast(`${file.name} ✓`, 'ok');
    ctx.render();
  };
  reader.readAsDataURL(file);
}

interface ToolCardItem {
  view: ViewId;
  title: string;
  sub: string;
  icon: string;
  tone: string;
}

function buildExploreTools(tab: ExploreTabId, tr: ReturnType<typeof t>): ToolCardItem[] {
  if (tab === 'studios') {
    return [
      { view: 'apps', title: tr.toolBuildTitle, sub: tr.toolBuildSub, icon: UI_ICONS.code('w-4 h-4'), tone: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
      { view: 'games', title: tr.toolGamesTitle, sub: tr.toolGamesSub, icon: UI_ICONS.gamepad('w-4 h-4'), tone: 'bg-violet-500/15 text-violet-400 border-violet-500/30' },
      { view: 'image', title: tr.toolImageTitle, sub: tr.toolImageSub, icon: UI_ICONS.image('w-4 h-4'), tone: 'bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/30' },
      { view: 'video', title: tr.toolVideoTitle, sub: tr.toolVideoSub, icon: UI_ICONS.video('w-4 h-4'), tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
      { view: 'xr', title: tr.toolXrTitle, sub: tr.toolXrSub, icon: UI_ICONS.cube('w-4 h-4'), tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
    ];
  }
  if (tab === 'discover') {
    return [
      { view: 'singapore', title: tr.toolSgTitle, sub: tr.toolSgSub, icon: UI_ICONS.globe('w-4 h-4'), tone: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' },
      { view: 'biomes', title: 'Biomes & Wildlife', sub: '6 habitats & 16 native species', icon: UI_ICONS.sparkles('w-4 h-4'), tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
      { view: 'rewards', title: 'Rewards Centre', sub: '300+ real XP rewards & themes', icon: UI_ICONS.crown('w-4 h-4'), tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
      { view: 'shop', title: tr.toolShopTitle, sub: tr.toolShopSub, icon: UI_ICONS.bag('w-4 h-4'), tone: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
      { view: 'pricing', title: tr.toolPricingTitle, sub: tr.toolPricingSub, icon: UI_ICONS.tag('w-4 h-4'), tone: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
      { view: 'models', title: tr.toolModelsTitle, sub: tr.toolModelsSub, icon: UI_ICONS.cpu('w-4 h-4'), tone: 'bg-teal-500/15 text-teal-400 border-teal-500/30' },
      { view: 'account', title: tr.toolAccountTitle, sub: tr.toolAccountSub, icon: UI_ICONS.settings('w-4 h-4'), tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
      { view: 'about', title: tr.toolAboutTitle, sub: tr.toolAboutSub, icon: UI_ICONS.info('w-4 h-4'), tone: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
      { view: 'admin', title: tr.toolAdminTitle, sub: tr.toolAdminSub, icon: UI_ICONS.lock('w-4 h-4'), tone: 'bg-pink-500/15 text-pink-400 border-pink-500/30' },
    ];
  }
  return [
    { view: 'chat', title: tr.toolAskTitle, sub: tr.toolAskSub, icon: UI_ICONS.chat('w-4 h-4'), tone: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
    { view: 'singapore', title: tr.toolSgTitle, sub: tr.toolSgSub, icon: UI_ICONS.globe('w-4 h-4'), tone: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' },
    { view: 'biomes', title: 'Biomes & Wildlife', sub: 'Habitats, species & NParks', icon: UI_ICONS.sparkles('w-4 h-4'), tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
    { view: 'rewards', title: 'Rewards Centre', sub: 'XP, themes, badges & packs', icon: UI_ICONS.crown('w-4 h-4'), tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
    { view: 'research', title: tr.toolResearchTitle, sub: tr.toolResearchSub, icon: UI_ICONS.search('w-4 h-4'), tone: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
    { view: 'apps', title: tr.toolBuildTitle, sub: tr.toolBuildSub, icon: UI_ICONS.code('w-4 h-4'), tone: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
    { view: 'documents', title: tr.toolDocsTitle, sub: tr.toolDocsSub, icon: UI_ICONS.doc('w-4 h-4'), tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
    { view: 'image', title: tr.toolImageTitle, sub: tr.toolImageSub, icon: UI_ICONS.image('w-4 h-4'), tone: 'bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/30' },
    { view: 'video', title: tr.toolVideoTitle, sub: tr.toolVideoSub, icon: UI_ICONS.video('w-4 h-4'), tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
    { view: 'xr', title: tr.toolXrTitle, sub: tr.toolXrSub, icon: UI_ICONS.cube('w-4 h-4'), tone: 'bg-teal-500/15 text-teal-400 border-teal-500/30' },
  ];
}

export function renderHomeView(container: HTMLElement, ctx: ViewContext) {
  const { state } = ctx;
  const tr = t(state.language);
  const tools = buildExploreTools(state.exploreTab, tr);
  const firstName = state.user?.displayName?.split(' ')[0] || '';
  const heroTitle = firstName
    ? tr.welcomeNamed.replace('{name}', firstName)
    : tr.welcomeTitle;
  const activeCount = state.providers.filter((p) => p.available && p.tier !== 'paid-required').length;

  const modeTiers: Array<{ id: ChatModeTier; label: string; icon: string }> = [
    { id: 'default', label: tr.modeDefault, icon: UI_ICONS.sparkles('w-3 h-3') },
    { id: 'plan', label: tr.modePlan, icon: UI_ICONS.doc('w-3 h-3') },
    { id: 'max', label: tr.modeMax, icon: UI_ICONS.rocket('w-3 h-3') },
    { id: 'hyper', label: tr.modeHyper, icon: UI_ICONS.bolt('w-3 h-3') },
  ];

  const aiTabs: Array<{ id: HomeAIMode; label: string; icon: string }> = [
    { id: 'instant', label: tr.tabInstant, icon: UI_ICONS.bolt('w-3.5 h-3.5') },
    { id: 'thinking', label: tr.tabThinking, icon: UI_ICONS.brain('w-3.5 h-3.5') },
    { id: 'research', label: tr.tabResearch, icon: UI_ICONS.search('w-3.5 h-3.5') },
    { id: 'coding', label: tr.tabCoding, icon: UI_ICONS.code('w-3.5 h-3.5') },
    { id: 'study', label: tr.tabStudy, icon: UI_ICONS.book('w-3.5 h-3.5') },
    { id: 'creative', label: tr.tabCreative, icon: UI_ICONS.palette('w-3.5 h-3.5') },
    { id: 'data', label: tr.tabData, icon: UI_ICONS.chart('w-3.5 h-3.5') },
  ];

  const templates =
    state.language === 'hi'
      ? [
          { label: 'सिंगापुर गाइड', prompt: 'सिंगापुर के बारे में पूरी जानकारी दें — इतिहास, संस्कृति, अर्थव्यवस्था और प्रमुख स्थान।' },
          { label: 'MRT यात्रा', prompt: '4-दिन की सिंगापुर MRT यात्रा योजना बनाएँ जिसमें हॉकर फ़ूड स्टॉप हों।' },
          { label: 'स्टार्टअप नियम', prompt: 'सिंगापुर में स्टार्टअप शुरू करने के नियम और ACRA प्रक्रिया समझाएँ।' },
          { label: 'ईमेल लिखें', prompt: 'एक साफ-सुथरा और पेशेवर व्यावसायिक ईमेल ड्राफ्ट लिखें।' },
          { label: 'कोडिंग मदद', prompt: 'एक साफ-सुथरा रेस्पॉन्सिव HTML/CSS/JS लैंडिंग पेज कोड लिखें।' },
          { label: 'अध्ययन नोट्स', prompt: 'Artificial Intelligence के मुख्य सिद्धांत आसान हिन्दी में बुलेट पॉइंट्स में समझाएँ।' },
        ]
      : [
          { label: 'Singapore Guide', prompt: 'Tell me everything important about Singapore: history, culture, economy, and top landmarks.' },
          { label: 'MRT Itinerary', prompt: 'Plan a 4-day Singapore MRT itinerary with hawker food stops.' },
          { label: 'Startup Setup', prompt: 'Explain launching a tech startup in Singapore and ACRA steps.' },
          { label: 'Pro Email', prompt: 'Write a crisp, executive follow-up email.' },
          { label: 'Code Helper', prompt: 'Build a clean responsive HTML/CSS/JS landing page card.' },
          { label: 'Study Notes', prompt: 'Explain core Artificial Intelligence concepts in clear bullet points.' },
        ];

  container.innerHTML = `
    <div class="an-hero-glow min-h-full">
      <div class="max-w-[980px] mx-auto px-3 sm:px-5 pt-4 sm:pt-9 pb-10 space-y-5 sg-fade-up">
        <!-- Hero matching ApexNova AI screenshot 2 + official 4th image logo -->
        <section class="flex flex-col items-center text-center gap-3">
          <div class="flex items-center justify-center gap-3 sm:gap-4 w-full">
            <div class="an-logo-glow w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shrink-0 border border-sky-400/40 bg-[#040814]">
              <img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover" />
            </div>
            <h1 class="font-display text-[22px] sm:text-[36px] font-bold tracking-tight leading-[1.18] text-left sm:text-center text-[var(--text-primary)]">
              ${escapeHtml(heroTitle)}
            </h1>
          </div>

          <p class="text-xs sm:text-[15px] text-[var(--text-muted)] max-w-xl leading-relaxed">
            ${escapeHtml(tr.welcomeSub)}
          </p>

          <!-- Sovereign Max + Live Singapore Time Pulse -->
          <div class="flex flex-wrap items-center justify-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/12 border border-sky-400/30 text-sky-300 text-xs font-semibold">
              ${UI_ICONS.crown('w-3.5 h-3.5 text-sky-400')}
              <span>${escapeHtml(tr.sovereignBadge)}${activeCount ? ` (${activeCount})` : ''}</span>
            </span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
              ${UI_ICONS.clock('w-3 h-3 text-emerald-400')}
              <span>SG ${escapeHtml(getSingaporeTimeLabel())}</span>
            </span>
          </div>
        </section>

        <!-- Signature Aurora Composer (Screenshot 2 exact feel + superior controls) -->
        <section class="max-w-[780px] mx-auto w-full">
          <form id="home-quick-chat" class="an-composer">
            <div class="an-composer-inner p-3 sm:p-4 space-y-2.5">
              <!-- Tier pills row -->
              <div class="flex items-center justify-between gap-2 overflow-x-auto sg-scrollbar-x">
                <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                  ${modeTiers
                    .map(
                      (m) => `<button type="button" data-tier="${m.id}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        state.chatMode === m.id
                          ? 'bg-[#2e7bff] text-white shadow-sm shadow-blue-600/40'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }">${m.icon}<span>${escapeHtml(m.label)}</span></button>`,
                    )
                    .join('')}
                </div>
                <button type="button" data-nav="apps" class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 transition cursor-pointer shrink-0">
                  ${UI_ICONS.code('w-3.5 h-3.5')}
                  <span>${escapeHtml(tr.buildApp)}</span>
                </button>
              </div>

              <!-- Model Selector Pill Row -->
              <div class="flex flex-wrap items-center gap-2">
                <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-500/10 border border-sky-400/25 text-sky-300 text-xs font-medium">
                  ${UI_ICONS.cpu('w-3.5 h-3.5 shrink-0')}
                  <select id="home-model-select" aria-label="Model" class="bg-transparent text-xs font-medium focus:outline-none cursor-pointer pr-1">
                    ${renderModelOptionsHtml(state, tr)}
                  </select>
                </div>
                ${
                  state.chatAttachment
                    ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px]">
                        <span class="truncate max-w-[140px]">${escapeHtml(state.chatAttachment.name)}</span>
                        <button type="button" id="home-clear-att" class="cursor-pointer hover:text-white">×</button>
                      </span>`
                    : ''
                }
              </div>

              <!-- Optional Inline Templates Strip -->
              ${
                homeShowTemplates
                  ? `<div class="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]/60">
                      ${templates
                        .map(
                          (tpl) => `<button type="button" data-tpl="${escapeHtml(tpl.prompt)}" class="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-sky-400/60 text-[11px] text-[var(--text-secondary)] cursor-pointer">${escapeHtml(tpl.label)}</button>`,
                        )
                        .join('')}
                    </div>`
                  : ''
              }

              <!-- Optional Inline Grounding Controls -->
              ${
                homeShowControls
                  ? `<div class="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]/60 text-xs">
                      <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer">
                        <input id="home-web-chk" type="checkbox" ${state.chatUseSearch ? 'checked' : ''} class="accent-[#2e7bff]" />
                        <span>${escapeHtml(tr.webSearch)}</span>
                      </label>
                      <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer">
                        <input id="home-maps-chk" type="checkbox" ${state.chatUseMaps ? 'checked' : ''} class="accent-[#2e7bff]" />
                        <span>${escapeHtml(tr.mapsLabel)}</span>
                      </label>
                      <button type="button" data-nav="account" class="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sky-400 cursor-pointer">${escapeHtml(tr.settings)}</button>
                    </div>`
                  : ''
              }

              <!-- Prompt Input -->
              <textarea
                id="home-prompt-input"
                rows="2"
                placeholder="${escapeHtml(tr.composerPlaceholder)}"
                class="w-full bg-transparent text-[var(--text-primary)] placeholder-[var(--text-muted)] text-[15px] sm:text-base leading-relaxed resize-none focus:outline-none px-1 min-h-[54px]"
              ></textarea>

              <!-- Full Action Toolbar matching Screenshot 2 -->
              <div class="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/60">
                <div class="flex items-center gap-0.5 sm:gap-1">
                  <label title="${escapeHtml(tr.attach)}" class="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition">
                    ${UI_ICONS.paperclip('w-4 h-4')}
                    <input id="home-file-input" type="file" class="hidden" accept="image/*,application/pdf,text/*,.csv,.md,.json,audio/*" />
                  </label>
                  <label title="${escapeHtml(tr.camera)}" class="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition">
                    ${UI_ICONS.camera('w-4 h-4')}
                    <input id="home-camera-input" type="file" class="hidden" accept="image/*" capture="environment" />
                  </label>
                  <button type="button" id="home-tpl-btn" title="${escapeHtml(tr.templates)}" class="p-2 rounded-xl ${homeShowTemplates ? 'bg-blue-500/20 text-sky-400' : 'text-[var(--text-secondary)]'} hover:bg-[var(--bg-subtle)] cursor-pointer transition">
                    ${UI_ICONS.smile('w-4 h-4')}
                  </button>
                  <button type="button" id="home-ctrl-btn" title="${escapeHtml(tr.controls)}" class="p-2 rounded-xl ${homeShowControls ? 'bg-blue-500/20 text-sky-400' : 'text-[var(--text-secondary)]'} hover:bg-[var(--bg-subtle)] cursor-pointer transition">
                    ${UI_ICONS.sliders('w-4 h-4')}
                  </button>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" id="home-mic-btn" title="${escapeHtml(tr.dictate)}" class="p-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition">
                    ${UI_ICONS.mic('w-4 h-4')}
                  </button>
                  <button type="button" data-nav="video" title="${escapeHtml(tr.liveVoice)}" class="an-voice-pill w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition">
                    ${UI_ICONS.waveform('w-4 h-4')}
                  </button>
                  <button type="submit" aria-label="${escapeHtml(tr.send)}" class="an-btn-primary w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition">
                    ${UI_ICONS.arrowUp('w-4 h-4')}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>

        <!-- 3 Core Workspace Cards (Stacked on mobile like Screenshot 2, 3-col on desktop) -->
        <section class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 max-w-[920px] mx-auto">
          <button type="button" data-nav="chat" class="sg-surface rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-[#2e7bff]/60 transition cursor-pointer group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">${UI_ICONS.chat('w-5 h-5')}</div>
              <div class="min-w-0">
                <div class="font-display font-semibold text-sm truncate group-hover:text-[#38bdf8] transition">${escapeHtml(tr.wsChatTitle)}</div>
                <div class="text-xs text-[var(--text-muted)] truncate">${escapeHtml(tr.wsChatSub)}</div>
              </div>
            </div>
            <span class="text-[var(--text-muted)] group-hover:text-[#38bdf8] transition shrink-0">${UI_ICONS.arrowRight('w-4 h-4')}</span>
          </button>

          <button type="button" data-nav="apps" class="sg-surface rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-[#2e7bff]/60 transition cursor-pointer group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-400 flex items-center justify-center shrink-0">${UI_ICONS.code('w-5 h-5')}</div>
              <div class="min-w-0">
                <div class="font-display font-semibold text-sm truncate group-hover:text-[#a78bfa] transition">${escapeHtml(tr.wsStudioTitle)}</div>
                <div class="text-xs text-[var(--text-muted)] truncate">${escapeHtml(tr.wsStudioSub)}</div>
              </div>
            </div>
            <span class="text-[var(--text-muted)] group-hover:text-[#a78bfa] transition shrink-0">${UI_ICONS.arrowRight('w-4 h-4')}</span>
          </button>

          <button type="button" data-nav="xr" class="sg-surface rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-[#2e7bff]/60 transition cursor-pointer group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-pink-500/15 border border-pink-500/30 text-pink-400 flex items-center justify-center shrink-0">${UI_ICONS.cube('w-5 h-5')}</div>
              <div class="min-w-0">
                <div class="font-display font-semibold text-sm truncate group-hover:text-pink-400 transition">${escapeHtml(tr.wsXrTitle)}</div>
                <div class="text-xs text-[var(--text-muted)] truncate">${escapeHtml(tr.wsXrSub)}</div>
              </div>
            </div>
            <span class="text-[var(--text-muted)] group-hover:text-pink-400 transition shrink-0">${UI_ICONS.arrowRight('w-4 h-4')}</span>
          </button>
        </section>

        <!-- 7 AI Mode Pill Tabs (horizontal scrollbar-ready on small screens) -->
        <section class="flex items-center sm:justify-center gap-2 overflow-x-auto sg-scrollbar-x max-w-[920px] mx-auto pb-1">
          ${aiTabs
            .map(
              (tab) => `<button type="button" data-ai-mode="${tab.id}" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer border shrink-0 ${
                state.aiMode === tab.id
                  ? 'bg-[#2e7bff] text-white border-[#2e7bff] shadow-md shadow-blue-600/30'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#2e7bff]/50'
              }">${tab.icon}<span>${escapeHtml(tab.label)}</span></button>`,
            )
            .join('')}
        </section>

        <!-- 3 Quick Prompt Pill Buttons -->
        <section class="flex flex-wrap items-center justify-center gap-2 max-w-[920px] mx-auto">
          ${[tr.qp1, tr.qp2, tr.qp3]
            .map(
              (p) => `<button type="button" data-quick="${escapeHtml(p)}" class="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#2e7bff]/60 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer text-left">
                <span>${escapeHtml(p)}</span>
                <span class="text-[var(--text-muted)] shrink-0">${UI_ICONS.arrowRight('w-3 h-3')}</span>
              </button>`,
            )
            .join('')}
        </section>

        <!-- 3-Tab Explore Strip + Tool Grid -->
        <section class="space-y-3.5 pt-2">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto sg-scrollbar-x max-w-full w-fit">
              ${(
                [
                  ['quick', tr.exploreQuick],
                  ['studios', tr.exploreStudios],
                  ['discover', tr.exploreDiscover],
                ] as Array<[ExploreTabId, string]>
              )
                .map(
                  ([id, label]) => `<button type="button" data-explore-tab="${id}" class="px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    state.exploreTab === id
                      ? 'bg-[#2e7bff] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }">${escapeHtml(label)}</button>`,
                )
                .join('')}
            </div>
            <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span class="font-semibold text-[var(--text-secondary)]">${escapeHtml(tr.startInstantly)}</span>
              <span>·</span>
              <button type="button" data-nav="account" class="text-[#38bdf8] hover:underline cursor-pointer">${escapeHtml(tr.settings)}</button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            ${tools
              .map(
                (item) => `<button type="button" data-nav="${item.view}" class="sg-surface rounded-2xl p-3.5 flex flex-col items-start gap-2 text-left hover:border-[#2e7bff]/55 transition cursor-pointer group">
                  <div class="w-full flex items-center justify-between gap-2">
                    <span class="w-8 h-8 rounded-xl border ${item.tone} inline-flex items-center justify-center">${item.icon}</span>
                    <span class="text-[var(--text-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[#38bdf8] transition">${UI_ICONS.arrowRight('w-3.5 h-3.5')}</span>
                  </div>
                  <div class="min-w-0 w-full">
                    <div class="font-display font-semibold text-[13px] leading-snug text-[var(--text-primary)] truncate">${escapeHtml(item.title)}</div>
                    <div class="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed line-clamp-2">${escapeHtml(item.sub)}</div>
                  </div>
                </button>`,
              )
              .join('')}
          </div>
        </section>

        <!-- Non-intrusive web-only AdSense placement (excluded from Android/iOS builds) -->
        ${renderAdSlotMarkup('home', 'Sponsored · Web Only')}

        <!-- Compact Footer -->
        <footer class="pt-5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-[var(--text-muted)]">
          <div class="text-center sm:text-left">
            <strong class="text-[var(--text-primary)]">${escapeHtml(tr.appName)}</strong> · ${escapeHtml(tr.footerRights)}<br/>
            <span>${escapeHtml(tr.footerIndependent)}</span>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-4 font-medium shrink-0">
            <a href="/privacy" target="_blank" rel="noopener noreferrer" class="hover:text-[#38bdf8] transition">${escapeHtml(tr.privacyPolicy)}</a>
            <a href="/terms" target="_blank" rel="noopener noreferrer" class="hover:text-[#38bdf8] transition">${escapeHtml(tr.termsOfService)}</a>
            <button type="button" data-nav="about" class="hover:text-[#38bdf8] transition cursor-pointer">${escapeHtml(tr.aboutLabel)}</button>
            <button type="button" data-nav="admin" class="hover:text-[#38bdf8] transition cursor-pointer">${escapeHtml(tr.ownerConsole)}</button>
          </div>
        </footer>
      </div>
    </div>
  `;

  const promptInput = container.querySelector('#home-prompt-input') as HTMLTextAreaElement | null;
  const submitHome = () => {
    const val = (promptInput?.value || '').trim();
    if (!val) return;
    ctx.launchChatPrompt(val, {
      style: mapHomeModeToStyle(state.aiMode, state.chatMode),
      useSearch: state.chatUseSearch || state.aiMode === 'research',
      useMaps: state.chatUseMaps,
      attachment: state.chatAttachment,
    });
    state.chatAttachment = null;
  };

  promptInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitHome();
    }
  });
  container.querySelector('#home-quick-chat')?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitHome();
  });

  container.querySelector('#home-model-select')?.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement;
    handleModelSelectionChange(sel.value as ModelChoiceId, ctx, sel);
  });

  container.querySelector('#home-file-input')?.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) readAttachedFile(f, state, ctx);
  });
  container.querySelector('#home-camera-input')?.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) readAttachedFile(f, state, ctx);
  });
  container.querySelector('#home-clear-att')?.addEventListener('click', () => {
    state.chatAttachment = null;
    ctx.render();
  });
  container.querySelector('#home-tpl-btn')?.addEventListener('click', () => {
    homeShowTemplates = !homeShowTemplates;
    if (homeShowTemplates) homeShowControls = false;
    ctx.render();
  });
  container.querySelector('#home-ctrl-btn')?.addEventListener('click', () => {
    homeShowControls = !homeShowControls;
    if (homeShowControls) homeShowTemplates = false;
    ctx.render();
  });
  container.querySelector('#home-web-chk')?.addEventListener('change', (e) => {
    state.chatUseSearch = (e.target as HTMLInputElement).checked;
    if (state.chatUseSearch) state.chatUseMaps = false;
  });
  container.querySelector('#home-maps-chk')?.addEventListener('change', (e) => {
    state.chatUseMaps = (e.target as HTMLInputElement).checked;
    if (state.chatUseMaps) state.chatUseSearch = false;
  });
  container.querySelector('#home-mic-btn')?.addEventListener('click', (e) => {
    if (promptInput) startVoiceDictation(state.language, promptInput, e.currentTarget as HTMLElement, ctx.toast, tr);
  });

  container.querySelectorAll('[data-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (promptInput) {
        promptInput.value = btn.getAttribute('data-tpl') || '';
        promptInput.focus();
      }
      homeShowTemplates = false;
    });
  });

  container.querySelectorAll('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chatMode = (btn.getAttribute('data-tier') as ChatModeTier) || 'default';
      ctx.render();
    });
  });
  container.querySelectorAll('[data-ai-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.aiMode = (btn.getAttribute('data-ai-mode') as HomeAIMode) || 'instant';
      state.chatStyle = mapHomeModeToStyle(state.aiMode, state.chatMode);
      ctx.render();
    });
  });
  container.querySelectorAll('[data-explore-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exploreTab = (btn.getAttribute('data-explore-tab') as ExploreTabId) || 'quick';
      ctx.render();
    });
  });
  container.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prompt = btn.getAttribute('data-quick') || '';
      if (prompt) ctx.launchChatPrompt(prompt, { useSearch: false });
    });
  });
  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.getAttribute('data-nav') as ViewId;
      if (v) ctx.navigate(v);
    });
  });

  hydrateAdSlots(container);
}

function renderHistoryListHtml(state: AppState, convId: string): string {
  return state.conversations
    .map(
      (c) => `
      <div class="flex items-center gap-1 rounded-xl ${
        c.id === convId
          ? 'bg-[#2e7bff]/15 border border-[#2e7bff]/40 text-[#38bdf8]'
          : 'hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
      }">
        <button data-conv-id="${c.id}" class="flex-1 text-left px-3 py-2 text-xs sm:text-sm truncate cursor-pointer font-medium">
          ${escapeHtml(c.title)}
        </button>
        <button data-del-conv="${c.id}" aria-label="Delete conversation" class="px-2 py-1.5 text-sm text-[var(--text-muted)] hover:text-rose-400 cursor-pointer">×</button>
      </div>`,
    )
    .join('');
}

export function renderChatView(container: HTMLElement, ctx: ViewContext) {
  const { state } = ctx;
  const tr = t(state.language);
  const conv = getActiveConversation(state);
  const quickPrompts = [tr.qp1, tr.qp2, tr.qp3];

  container.innerHTML = `
    <div class="relative flex h-full min-h-0 w-full overflow-hidden sg-fade-up">
      <!-- History Slide-Over Drawer (all screen sizes — avoids duplicating main sidebar on desktop) -->
      ${
        mobileHistoryOpen
          ? `<div id="chat-hist-backdrop" class="absolute inset-0 z-40 bg-black/70 flex">
              <div class="w-[82vw] max-w-[300px] h-full bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] p-3 flex flex-col gap-2.5 shadow-2xl">
                <div class="flex items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)]">
                  <span class="font-display font-bold text-sm">${escapeHtml(tr.historyLabel)} (${state.user ? 'Cloud' : escapeHtml(tr.guest)})</span>
                  <button id="chat-hist-close" class="p-1.5 rounded-lg sg-subtle text-[var(--text-secondary)] cursor-pointer">${UI_ICONS.close('w-4 h-4')}</button>
                </div>
                <button id="chat-new-btn-mob" class="an-btn-primary w-full py-2.5 px-3 rounded-xl text-sm font-semibold cursor-pointer flex items-center justify-center gap-2 shrink-0">
                  ${UI_ICONS.plus('w-4 h-4')}
                  <span>${escapeHtml(tr.newChat)}</span>
                </button>
                <div class="flex-1 min-h-0 sg-scrollbar space-y-1 pr-1">
                  ${renderHistoryListHtml(state, conv.id)}
                </div>
              </div>
              <div id="chat-hist-dismiss" class="flex-1"></div>
            </div>`
          : ''
      }

      <!-- Main Chat Thread (Uses FULL available width and height!) -->
      <section class="flex-1 min-w-0 min-h-0 h-full lg:sg-surface lg:rounded-2xl bg-[var(--bg-canvas)] flex flex-col overflow-hidden">
        <!-- Single Compact Horizontal Toolbar (Never crushes answer area!) -->
        <div class="px-2.5 sm:px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/80 shrink-0 flex items-center gap-1.5 overflow-x-auto sg-scrollbar-x">
          <button id="chat-hist-open" type="button" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg sg-subtle hover:border-[#2e7bff]/50 text-xs font-medium shrink-0 cursor-pointer">
            ${UI_ICONS.history('w-3.5 h-3.5 text-sky-400')}
            <span>${escapeHtml(tr.historyLabel)}</span>
          </button>
          <button id="chat-new-quick" type="button" title="${escapeHtml(tr.newChat)}" class="inline-flex items-center justify-center p-1.5 rounded-lg bg-[#2e7bff] hover:bg-[#3b82f6] text-white shrink-0 cursor-pointer">
            ${UI_ICONS.plus('w-3.5 h-3.5')}
          </button>
          <select id="chat-model-select" aria-label="Model Router" class="px-2.5 py-1.5 rounded-lg sg-subtle font-medium text-xs text-[var(--text-primary)] shrink-0">
            ${renderModelOptionsHtml(state, tr)}
          </select>
          <select id="chat-style-select" aria-label="Style" class="px-2.5 py-1.5 rounded-lg sg-subtle font-medium text-xs text-[var(--text-primary)] shrink-0">
            ${(
              [
                ['quick', tr.tabInstant],
                ['detailed', tr.modeDefault],
                ['expert', tr.tabThinking],
                ['research', tr.tabResearch],
                ['academic', tr.tabStudy],
                ['professional', tr.tabCoding],
                ['creative', tr.tabCreative],
              ] as Array<[ResponseStyle, string]>
            )
              .map(
                ([val, label]) =>
                  `<option value="${val}" ${state.chatStyle === val ? 'selected' : ''}>${escapeHtml(label)}</option>`,
              )
              .join('')}
          </select>
          <select id="chat-lang-select" aria-label="Language" class="px-2.5 py-1.5 rounded-lg sg-subtle font-medium text-xs text-[var(--text-primary)] shrink-0">
            ${SUPPORTED_LANGUAGES.map(
              (l) =>
                `<option value="${l.code}" ${state.language === l.code ? 'selected' : ''}>${escapeHtml(l.nativeName)}</option>`,
            ).join('')}
            <option value="auto" ${state.language === 'auto' ? 'selected' : ''}>Auto</option>
          </select>
          <label class="inline-flex items-center gap-1 cursor-pointer px-2.5 py-1.5 rounded-lg sg-subtle text-xs shrink-0 whitespace-nowrap">
            <input id="chat-search-toggle" type="checkbox" ${state.chatUseSearch ? 'checked' : ''} class="accent-[#2e7bff] w-3.5 h-3.5" />
            <span>${escapeHtml(tr.webSearch)}</span>
          </label>
          <label class="inline-flex items-center gap-1 cursor-pointer px-2.5 py-1.5 rounded-lg sg-subtle text-xs shrink-0 whitespace-nowrap">
            <input id="chat-maps-toggle" type="checkbox" ${state.chatUseMaps ? 'checked' : ''} class="accent-[#2e7bff] w-3.5 h-3.5" />
            <span>${escapeHtml(tr.mapsLabel)}</span>
          </label>
          <button id="chat-export-md" class="px-2.5 py-1.5 rounded-lg sg-subtle hover:border-[#2e7bff]/50 cursor-pointer text-xs font-medium shrink-0 inline-flex items-center gap-1">${UI_ICONS.download('w-3 h-3')}<span>${escapeHtml(tr.exportMd)}</span></button>
          <button id="chat-export-pdf" class="px-2.5 py-1.5 rounded-lg sg-subtle hover:border-[#2e7bff]/50 cursor-pointer text-xs font-medium shrink-0 inline-flex items-center gap-1">${UI_ICONS.download('w-3 h-3')}<span>PDF</span></button>
          <button id="chat-export-zip" title="Export chat & extracted code blocks as ZIP" class="px-2.5 py-1.5 rounded-lg bg-[#2e7bff]/15 hover:bg-[#2e7bff]/25 border border-[#2e7bff]/40 text-sky-400 cursor-pointer text-xs font-semibold shrink-0 inline-flex items-center gap-1">${UI_ICONS.archive('w-3 h-3')}<span>ZIP</span></button>
        </div>

        <!-- Messages Scroll Area (Gets 75%+ of viewport height with always-visible aurora scrollbar!) -->
        <div id="chat-messages" class="flex-1 min-h-0 sg-scrollbar px-3 sm:px-6 lg:px-8 py-4">
          <div class="max-w-4xl mx-auto w-full min-h-full flex flex-col gap-4">
          ${
            conv.messages.length === 0
              ? `<div class="flex-1 flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4 py-6">
                  <div class="an-logo-glow w-16 h-16 rounded-2xl overflow-hidden border border-sky-400/40">
                    <img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover" />
                  </div>
                  <h2 class="font-display text-lg sm:text-xl font-bold">${escapeHtml(tr.chatEmptyTitle)}</h2>
                  <p class="text-xs sm:text-sm text-[var(--text-muted)]">${escapeHtml(tr.chatEmptySub)}</p>
                  <div class="grid grid-cols-1 gap-2 w-full pt-1">
                    ${quickPrompts
                      .map(
                        (p) => `<button type="button" data-seed-prompt="${escapeHtml(p)}" class="text-left text-xs px-3.5 py-2.5 rounded-xl sg-subtle hover:border-[#2e7bff]/60 cursor-pointer transition flex items-center justify-between gap-2"><span>${escapeHtml(p)}</span>${UI_ICONS.arrowRight('w-3.5 h-3.5 text-[var(--text-muted)] shrink-0')}</button>`,
                      )
                      .join('')}
                  </div>
                </div>`
              : conv.messages
                  .map(
                    (m, idx) => `
                  <div class="flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} w-full" data-msg-row="${idx}">
                    ${
                      m.role === 'assistant'
                        ? `<div class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl overflow-hidden border border-sky-400/35 shrink-0 mr-2.5 mt-0.5 an-logo-glow-sm hidden sm:block">
                            <img src="${BRAND_ICON_URL}" alt="AI" class="w-full h-full object-cover" />
                          </div>`
                        : ''
                    }
                    <div class="${
                      m.role === 'user'
                        ? 'max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-md px-3.5 py-2.5 bg-[#2e7bff] text-white shadow-md shadow-blue-900/30 text-sm sm:text-[15px]'
                        : 'flex-1 min-w-0 max-w-full sm:max-w-[90%] lg:max-w-[78ch] rounded-2xl rounded-bl-md px-3.5 sm:px-5 py-3 sm:py-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)]'
                    }">
                      <div class="${m.role === 'assistant' ? 'sg-prose' : 'whitespace-pre-wrap leading-relaxed'}">${
                        m.role === 'assistant' ? renderMarkdownSafe(m.content) : escapeHtml(m.content)
                      }</div>
                      ${
                        m.sources && m.sources.length > 0
                          ? `<div class="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                              ${m.sources
                                .map(
                                  (s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] px-2.5 py-1 rounded-full bg-blue-500/10 text-sky-400 border border-sky-500/30 hover:underline">${s.type === 'place' ? '📍 ' : '🔗 '}${escapeHtml(s.title || s.url)}</a>`,
                                )
                                .join('')}
                            </div>`
                          : ''
                      }
                      ${m.role === 'assistant' ? renderRichReferencesHtml(m.references, state.language) : ''}
                      <div class="mt-2.5 pt-2 border-t ${m.role === 'user' ? 'border-white/15 text-blue-100' : 'border-[var(--border-subtle)]/70 text-[var(--text-muted)]'} flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span class="truncate max-w-[220px] sm:max-w-none">
                          ${m.provider ? escapeHtml(`${m.provider}`) : ''}${m.modelsCombined && m.modelsCombined.length > 1 ? ` · ${m.modelsCombined.length} models` : ''}${typeof m.latencyMs === 'number' ? ` · ${(m.latencyMs / 1000).toFixed(1)}s` : ''} · ${formatShortTime(m.timestamp)}
                        </span>
                        ${
                          m.role === 'assistant'
                            ? `<div class="flex items-center gap-2 shrink-0">
                                <button data-copy-msg="${idx}" class="inline-flex items-center gap-1 hover:text-[#38bdf8] cursor-pointer">${UI_ICONS.copy('w-3 h-3')}<span>${escapeHtml(tr.copy)}</span></button>
                                <button data-tts-msg="${idx}" class="inline-flex items-center gap-1 hover:text-[#38bdf8] cursor-pointer">${UI_ICONS.volume('w-3 h-3')}<span>${escapeHtml(tr.speak)}</span></button>
                                <button data-regen-msg="${idx}" class="inline-flex items-center gap-1 hover:text-[#38bdf8] cursor-pointer">${UI_ICONS.refresh('w-3 h-3')}<span>${escapeHtml(tr.regenerate)}</span></button>
                              </div>`
                            : ''
                        }
                      </div>
                    </div>
                  </div>`,
                  )
                  .join('')
          }
          ${
            state.chatBusy
              ? `<div class="flex justify-start items-center gap-2">
                  <div class="w-7 h-7 rounded-xl overflow-hidden border border-sky-400/40 shrink-0 hidden sm:block"><img src="${BRAND_ICON_URL}" alt="AI" class="w-full h-full object-cover" /></div>
                  <div class="sg-surface rounded-2xl px-4 py-3 text-sm text-[var(--text-muted)] flex items-center gap-2.5">
                    <span class="w-2.5 h-2.5 rounded-full bg-[#38bdf8] animate-pulse"></span>
                    <span>${escapeHtml(tr.generating)}</span>
                  </div>
                </div>`
              : ''
          }
          </div>
        </div>

        <!-- Compact Pinned Aurora Composer -->
        <div class="px-2.5 sm:px-6 lg:px-8 py-2 sm:py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/90 shrink-0">
          <div class="max-w-4xl mx-auto w-full space-y-1.5">
          ${
            state.chatAttachment
              ? `<div class="flex items-center justify-between px-3 py-1.5 rounded-xl bg-blue-500/12 border border-blue-500/30 text-xs">
                  <span class="truncate">${escapeHtml(tr.attachedLabel)}: ${escapeHtml(state.chatAttachment.name)}</span>
                  <button type="button" id="chat-clear-att" class="text-sky-400 hover:underline cursor-pointer font-bold pl-2">×</button>
                </div>`
              : ''
          }
          <form id="chat-composer" class="an-composer">
            <div class="an-composer-inner px-2 sm:px-3 py-1.5 sm:py-2 flex gap-1.5 items-end">
              <label class="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer shrink-0" title="${escapeHtml(tr.attach)}">
                ${UI_ICONS.paperclip('w-4 h-4')}
                <input id="chat-file-input" type="file" class="hidden" accept="image/*,application/pdf,text/*,.csv,.md,.json,audio/*" />
              </label>
              <label class="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer shrink-0 hidden sm:inline-flex" title="${escapeHtml(tr.camera)}">
                ${UI_ICONS.camera('w-4 h-4')}
                <input id="chat-camera-input" type="file" class="hidden" accept="image/*" capture="environment" />
              </label>
              <textarea
                id="chat-input"
                rows="1"
                placeholder="${escapeHtml(tr.composerPlaceholder)}"
                class="flex-1 min-w-0 py-1.5 bg-transparent text-[var(--text-primary)] placeholder-[var(--text-muted)] text-sm sm:text-[15px] resize-none focus:outline-none max-h-28"
              ></textarea>
              <button type="button" id="chat-mic-btn" title="${escapeHtml(tr.dictate)}" class="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer shrink-0">
                ${UI_ICONS.mic('w-4 h-4')}
              </button>
              <button
                type="submit"
                ${state.chatBusy ? 'disabled' : ''}
                aria-label="${escapeHtml(tr.send)}"
                class="an-btn-primary w-9 h-9 rounded-full disabled:opacity-50 cursor-pointer shrink-0 inline-flex items-center justify-center transition"
              >
                ${UI_ICONS.arrowUp('w-4 h-4')}
              </button>
            </div>
          </form>
          </div>
        </div>
      </section>
    </div>
  `;

  // Scroll smartly so the user sees the START of the latest assistant answer (or bottom when busy)
  const msgBox = container.querySelector('#chat-messages') as HTMLElement | null;
  if (msgBox && conv.messages.length > 0) {
    const lastIdx = conv.messages.length - 1;
    const lastMsg = conv.messages[lastIdx];
    if (lastMsg.role === 'assistant' && !state.chatBusy) {
      const row = msgBox.querySelector(`[data-msg-row="${lastIdx}"]`) as HTMLElement | null;
      if (row) {
        msgBox.scrollTop = Math.max(0, row.offsetTop - msgBox.offsetTop - 8);
      } else {
        msgBox.scrollTop = msgBox.scrollHeight;
      }
    } else {
      msgBox.scrollTop = msgBox.scrollHeight;
    }
  }

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || state.chatBusy) return;
    conv.messages.push({
      id: uid('m'),
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    });
    if (conv.messages.length === 1) conv.title = clean.slice(0, 42);
    conv.updatedAt = new Date().toISOString();
    state.chatBusy = true;
    const attachment = state.chatAttachment;
    state.chatAttachment = null;
    ctx.render();

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (state.founderToken) {
        headers.Authorization = `Bearer ${state.founderToken}`;
      }
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: conv.messages.map((m) => ({ role: m.role, content: m.content })),
          style: state.chatStyle,
          language: state.language,
          model: state.chatModel,
          plan: state.plan,
          useSearch: state.chatUseSearch,
          useMaps: state.chatUseMaps,
          isGuest: !state.user && !state.isFounder,
          attachments: attachment
            ? [{ mimeType: attachment.mimeType, data: attachment.data, name: attachment.name }]
            : undefined,
        }),
      });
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
        requiresSovereign?: boolean;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        if (data.requiresFounder) {
          state.chatModel = 'singapore-auto';
          ctx.openFounderModal();
        }
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      conv.messages.push({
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      conv.messages.push({
        id: uid('m'),
        role: 'assistant',
        content: `**Provider Status:** ${msg}`,
        provider: 'Model Router',
        timestamp: new Date().toISOString(),
      });
      ctx.toast(msg, 'err');
    } finally {
      state.chatBusy = false;
      ctx.render();
    }
  };

  const makeNewConv = () => {
    const c = createNewConversation(tr.newChat, state.language);
    state.conversations.unshift(c);
    state.activeConvId = c.id;
    mobileHistoryOpen = false;
    savePersisted(state);
    ctx.render();
  };

  container.querySelector('#chat-new-btn')?.addEventListener('click', makeNewConv);
  container.querySelector('#chat-new-btn-mob')?.addEventListener('click', makeNewConv);
  container.querySelector('#chat-new-quick')?.addEventListener('click', makeNewConv);

  container.querySelector('#chat-hist-open')?.addEventListener('click', () => {
    mobileHistoryOpen = true;
    ctx.render();
  });
  container.querySelector('#chat-hist-close')?.addEventListener('click', () => {
    mobileHistoryOpen = false;
    ctx.render();
  });
  container.querySelector('#chat-hist-dismiss')?.addEventListener('click', () => {
    mobileHistoryOpen = false;
    ctx.render();
  });

  container.querySelectorAll('[data-conv-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeConvId = btn.getAttribute('data-conv-id') || '';
      mobileHistoryOpen = false;
      ctx.render();
    });
  });

  container.querySelectorAll('[data-del-conv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-conv');
      state.conversations = state.conversations.filter((c) => c.id !== id);
      if (state.conversations.length === 0) {
        state.conversations.push(createNewConversation(tr.newChat, state.language));
      }
      if (state.activeConvId === id) state.activeConvId = state.conversations[0].id;
      savePersisted(state);
      ctx.render();
    });
  });

  container.querySelector('#chat-model-select')?.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement;
    handleModelSelectionChange(sel.value as ModelChoiceId, ctx, sel);
  });
  container.querySelector('#chat-style-select')?.addEventListener('change', (e) => {
    state.chatStyle = (e.target as HTMLSelectElement).value as ResponseStyle;
  });
  container.querySelector('#chat-lang-select')?.addEventListener('change', (e) => {
    state.language = (e.target as HTMLSelectElement).value as LanguageCode;
    savePersisted(state);
    ctx.render();
  });
  container.querySelector('#chat-search-toggle')?.addEventListener('change', (e) => {
    state.chatUseSearch = (e.target as HTMLInputElement).checked;
    if (state.chatUseSearch) state.chatUseMaps = false;
    ctx.render();
  });
  container.querySelector('#chat-maps-toggle')?.addEventListener('change', (e) => {
    state.chatUseMaps = (e.target as HTMLInputElement).checked;
    if (state.chatUseMaps) state.chatUseSearch = false;
    ctx.render();
  });

  container.querySelector('#chat-export-md')?.addEventListener('click', () => {
    const md = conv.messages.map((m) => `### ${m.role.toUpperCase()}\n\n${m.content}`).join('\n\n---\n\n');
    exportTextFile(`# ${conv.title}\n\n${md}`, conv.title, 'md');
    ctx.toast('Exported Markdown (.md)', 'ok');
  });
  container.querySelector('#chat-export-pdf')?.addEventListener('click', () => {
    exportChatToPDF(conv.title, conv.messages);
    ctx.toast('Exported PDF (.pdf)', 'ok');
  });
  container.querySelector('#chat-export-zip')?.addEventListener('click', async () => {
    await exportChatArchiveZip(conv.title, conv.messages);
    ctx.toast('Exported Chat + Code ZIP (.zip)', 'ok');
  });

  container.querySelectorAll('[data-seed-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => sendMessage(btn.getAttribute('data-seed-prompt') || ''));
  });

  container.querySelectorAll('[data-copy-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-copy-msg'));
      const m = conv.messages[idx];
      if (m) {
        navigator.clipboard?.writeText(m.content);
        ctx.toast(tr.copy + ' ✓', 'ok');
      }
    });
  });

  container.querySelectorAll('[data-tts-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.getAttribute('data-tts-msg'));
      const m = conv.messages[idx];
      if (!m) return;
      ctx.toast('TTS...', 'info');
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: m.content.slice(0, 1200), voice: 'Kore' }),
        });
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };
        if (!res.ok || !data.audioBase64) throw new Error(data.error || 'TTS failed');
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        await audio.play();
      } catch (err) {
        ctx.toast(err instanceof Error ? err.message : 'TTS unavailable', 'err');
      }
    });
  });

  container.querySelectorAll('[data-regen-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-regen-msg'));
      const prevUser = [...conv.messages.slice(0, idx)].reverse().find((m) => m.role === 'user');
      if (prevUser) {
        conv.messages = conv.messages.slice(0, idx);
        sendMessage(prevUser.content);
      }
    });
  });

  container.querySelector('#chat-file-input')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) readAttachedFile(file, state, ctx);
  });
  container.querySelector('#chat-camera-input')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) readAttachedFile(file, state, ctx);
  });
  container.querySelector('#chat-clear-att')?.addEventListener('click', () => {
    state.chatAttachment = null;
    ctx.render();
  });

  const inputEl = container.querySelector('#chat-input') as HTMLTextAreaElement | null;
  container.querySelector('#chat-mic-btn')?.addEventListener('click', (e) => {
    if (inputEl) startVoiceDictation(state.language, inputEl, e.currentTarget as HTMLElement, ctx.toast, tr);
  });

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputEl.value);
    }
  });
  container.querySelector('#chat-composer')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (inputEl) sendMessage(inputEl.value);
  });
}

interface SGDomainData {
  id: string;
  title: string;
  summary: string;
  topics: string[];
  officialSources: Array<{ name: string; url: string; scope: string }>;
  samplePrompt: string;
  lastVerifiedNote: string;
}

let cachedDomains: SGDomainData[] = [];

export async function renderSingaporeView(container: HTMLElement, ctx: ViewContext) {
  const tr = t(ctx.state.language);
  if (cachedDomains.length === 0) {
    container.innerHTML = `<div class="p-6 text-sm text-[var(--text-muted)]">${escapeHtml(tr.loadingText)}</div>`;
    try {
      const res = await fetch('/api/singapore/domains');
      const data = (await res.json()) as { domains: SGDomainData[] };
      cachedDomains = data.domains || [];
    } catch {
      cachedDomains = [];
    }
  }

  container.innerHTML = `
    <div class="max-w-6xl mx-auto p-3 sm:p-5 space-y-5 sg-fade-up pb-10">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">${escapeHtml(tr.appName)} · Knowledge Engine</div>
          <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">${escapeHtml(tr.toolSgTitle)}</h1>
          <p class="text-sm text-[var(--text-muted)] mt-1 max-w-2xl">${escapeHtml(tr.toolSgSub)}</p>
        </div>
        <div class="flex flex-wrap gap-2 shrink-0">
          <button id="sg-open-biomes" type="button" class="px-3.5 py-2.5 rounded-xl sg-subtle border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer">
            Biomes &amp; Wildlife
          </button>
          <button id="sg-open-rewards" type="button" class="px-3.5 py-2.5 rounded-xl sg-subtle border-amber-500/40 text-amber-300 text-xs font-semibold cursor-pointer">
            Rewards Centre
          </button>
          <button id="sg-maps-query" class="an-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0">
            ${escapeHtml(tr.mapsLabel)} · Marina Bay
          </button>
        </div>
      </div>

      <form id="sg-semantic-form" class="sg-surface rounded-2xl p-3.5 flex flex-col sm:flex-row gap-2.5">
        <input id="sg-semantic-input" type="text" placeholder="${escapeHtml(tr.searchChats)}" class="flex-1 px-3.5 py-2.5 rounded-xl sg-subtle text-sm" />
        <button type="submit" class="an-btn-primary px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer">
          ${escapeHtml(tr.tabResearch)}
        </button>
      </form>
      <div id="sg-semantic-results" class="hidden sg-surface rounded-2xl p-4 text-sm"></div>

      <div class="grid md:grid-cols-2 gap-3.5">
        ${cachedDomains
          .map(
            (d) => `
            <article class="sg-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
              <div>
                <h2 class="font-display font-bold text-base sm:text-lg">${escapeHtml(d.title)}</h2>
                <p class="text-xs sm:text-sm text-[var(--text-muted)] mt-1">${escapeHtml(d.summary)}</p>
              </div>
              <ul class="text-xs text-[var(--text-secondary)] grid grid-cols-1 gap-1 list-disc list-inside">
                ${d.topics.map((tp) => `<li>${escapeHtml(tp)}</li>`).join('')}
              </ul>
              <div class="flex flex-wrap gap-1.5 pt-1">
                ${d.officialSources
                  .map(
                    (s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] px-2.5 py-1 rounded-md sg-subtle hover:border-[#2e7bff]/60 text-sky-400 font-medium">${escapeHtml(s.name)} ↗</a>`,
                  )
                  .join('')}
              </div>
              <div class="pt-2 mt-auto border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span class="text-[11px] text-[var(--text-muted)] truncate">${escapeHtml(d.lastVerifiedNote)}</span>
                <button data-ask-domain="${escapeHtml(d.samplePrompt)}" class="an-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0">
                  ${escapeHtml(tr.toolAskTitle)}
                </button>
              </div>
            </article>`,
          )
          .join('')}
      </div>

      ${renderAdSlotMarkup('singapore', 'Sponsored · Web Only')}
    </div>
  `;

  container.querySelector('#sg-open-biomes')?.addEventListener('click', () => ctx.navigate('biomes'));
  container.querySelector('#sg-open-rewards')?.addEventListener('click', () => ctx.navigate('rewards'));
  container.querySelector('#sg-maps-query')?.addEventListener('click', () => {
    ctx.launchChatPrompt(
      ctx.state.language === 'hi'
        ? 'सिंगापुर में मरीना बे के पास शीर्ष दर्शनीय स्थल, हॉकर सेंटर और वॉटरफ्रंट स्थानों की सूची मैप्स लोकेशन के साथ दें।'
        : 'Recommend top cultural landmarks, hawker centres, and waterfront spots near Marina Bay, Singapore with Maps locations.',
      { useMaps: true },
    );
  });

  container.querySelectorAll('[data-ask-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.launchChatPrompt(btn.getAttribute('data-ask-domain') || '', { useSearch: true, style: 'expert' });
    });
  });

  container.querySelector('#sg-semantic-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = (container.querySelector('#sg-semantic-input') as HTMLInputElement).value.trim();
    const box = container.querySelector('#sg-semantic-results') as HTMLElement;
    if (!q) return;
    box.classList.remove('hidden');
    box.textContent = tr.generating;
    try {
      const res = await fetch('/api/embed-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          items: cachedDomains.map((d) => ({ id: d.id, title: d.title, text: `${d.summary} ${d.topics.join(' ')}` })),
        }),
      });
      const data = (await res.json()) as { results?: Array<{ id: string; title: string; score: number }>; error?: string };
      if (!res.ok || !data.results) throw new Error(data.error || 'Semantic search unavailable');
      box.innerHTML = `<div class="font-semibold mb-2">Ranked Matches</div><div class="grid sm:grid-cols-3 gap-2">${data.results
        .slice(0, 6)
        .map(
          (r) => `<div class="sg-subtle rounded-lg p-2.5 flex justify-between text-xs"><span>${escapeHtml(r.title)}</span><strong class="text-sky-400 tabular-nums">${(r.score * 100).toFixed(1)}%</strong></div>`,
        )
        .join('')}</div>`;
    } catch (err) {
      box.textContent = err instanceof Error ? err.message : 'Semantic search failed.';
    }
  });

  hydrateAdSlots(container);
}
