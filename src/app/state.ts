import type { User } from 'firebase/auth';
import type {
  Conversation,
  CurrencyCode,
  LanguageCode,
  ModelChoiceId,
  ProviderStatus,
  PublicConfig,
  ResponseStyle,
  SavedProject,
  ThemeSkinId,
  ViewId,
} from '../types';
import { detectUserCurrency, uid } from '../lib/coreUtils';

export type ChatModeTier = 'default' | 'plan' | 'max' | 'hyper';
export type HomeAIMode =
  | 'instant'
  | 'thinking'
  | 'research'
  | 'coding'
  | 'study'
  | 'creative'
  | 'data';
export type ExploreTabId = 'quick' | 'studios' | 'discover';

export interface AppState {
  view: ViewId;
  theme: 'dark' | 'light';
  language: LanguageCode;
  currency: CurrencyCode;
  sidebarOpen: boolean;
  mobileMenuOpen: boolean;
  sidebarQuery: string;
  recentExpanded: boolean;
  expandedNavGroup: string | null;
  modelPopoverOpen: boolean;
  createPopoverOpen: boolean;

  // Auth & Founder (tokens held strictly in JS memory, never localStorage!)
  user: User | null;
  authReady: boolean;
  credits: number;
  plan: string;
  isFounder: boolean;
  unlockedAllShop: boolean;
  founderToken: string | null;
  founderModalOpen: boolean;

  // Home & Composer state (ApexNova AI parity)
  chatMode: ChatModeTier;
  aiMode: HomeAIMode;
  exploreTab: ExploreTabId;

  // Chat
  conversations: Conversation[];
  activeConvId: string;
  chatStyle: ResponseStyle;
  chatModel: ModelChoiceId;
  chatUseSearch: boolean;
  chatUseMaps: boolean;
  chatBusy: boolean;
  chatAttachment: { name: string; mimeType: string; data: string } | null;

  // Backend metadata
  publicConfig: PublicConfig | null;
  providers: ProviderStatus[];
  adminToken: string | null;

  // Saved studio outputs
  projects: SavedProject[];
  toastMessage: string | null;
  toastTone: 'info' | 'ok' | 'err';

  // Rewards Centre live state (hydrated from /api/rewards/state)
  activeThemeSkin: ThemeSkinId;
  equippedBadge: string | null;
  bonusCredits: number;
  rewardXp: number;
}

// Bumped to v2 so fresh sessions start in Hindi ('hi') by default
const STORAGE_KEY = 'sg_ai_apexnova_state_v2';

interface PersistedSlice {
  theme: 'dark' | 'light';
  language: LanguageCode;
  currency: CurrencyCode;
  conversations: Conversation[];
  projects: SavedProject[];
  credits: number;
}

function loadPersisted(): Partial<PersistedSlice> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedSlice>;
  } catch {
    return {};
  }
}

export function savePersisted(state: AppState) {
  try {
    const slice: PersistedSlice = {
      theme: state.theme,
      language: state.language,
      currency: state.currency,
      conversations: state.conversations.slice(0, 30),
      projects: state.projects.slice(0, 25),
      credits: state.credits,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // Ignore storage quota errors
  }
}

export function createNewConversation(
  title = 'नया चैट',
  language: LanguageCode = 'hi',
): Conversation {
  return {
    id: uid('conv'),
    title,
    style: 'detailed',
    language,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createInitialState(): AppState {
  const saved = loadPersisted();
  const initialLang: LanguageCode = saved.language || 'hi';
  const defaultTitle =
    initialLang === 'hi'
      ? 'सिंगापुर एआई में आपका स्वागत है'
      : initialLang === 'zh'
        ? '欢迎使用新加坡 AI'
        : initialLang === 'ta'
          ? 'சிங்கப்பூர் AI-க்கு வரவேற்கிறோம்'
          : initialLang === 'ms'
            ? 'Selamat Datang ke Singapore AI'
            : 'Welcome to Singapore AI';

  const initialConv =
    saved.conversations && saved.conversations.length > 0
      ? saved.conversations
      : [createNewConversation(defaultTitle, initialLang)];

  return {
    view: 'home',
    theme: saved.theme || 'dark',
    language: initialLang,
    currency: saved.currency || detectUserCurrency(),
    sidebarOpen: true,
    mobileMenuOpen: false,
    sidebarQuery: '',
    recentExpanded: true,
    expandedNavGroup: null,
    modelPopoverOpen: false,
    createPopoverOpen: false,

    user: null,
    authReady: false,
    credits: typeof saved.credits === 'number' ? saved.credits : 100,
    plan: 'free',
    isFounder: false,
    unlockedAllShop: false,
    founderToken: null,
    founderModalOpen: false,

    chatMode: 'default',
    aiMode: 'instant',
    exploreTab: 'quick',

    conversations: initialConv,
    activeConvId: initialConv[0].id,
    chatStyle: 'detailed',
    chatModel: 'singapore-auto',
    chatUseSearch: false,
    chatUseMaps: false,
    chatBusy: false,
    chatAttachment: null,

    publicConfig: null,
    providers: [],
    adminToken: null,

    projects: saved.projects || [],
    toastMessage: null,
    toastTone: 'info',

    activeThemeSkin: 'default',
    equippedBadge: null,
    bonusCredits: 0,
    rewardXp: 0,
  };
}

export function getActiveConversation(state: AppState): Conversation {
  let conv = state.conversations.find((c) => c.id === state.activeConvId);
  if (!conv) {
    conv = createNewConversation(
      state.language === 'hi' ? 'नया चैट' : 'New Chat',
      state.language,
    );
    state.conversations.unshift(conv);
    state.activeConvId = conv.id;
  }
  return conv;
}
