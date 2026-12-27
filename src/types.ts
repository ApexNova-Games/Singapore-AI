export type ViewId =
  | 'home'
  | 'chat'
  | 'singapore'
  | 'biomes'
  | 'rewards'
  | 'research'
  | 'image'
  | 'video'
  | 'apps'
  | 'games'
  | 'documents'
  | 'shop'
  | 'xr'
  | 'pricing'
  | 'models'
  | 'api'
  | 'account'
  | 'admin'
  | 'about';

export type ThemeSkinId =
  | 'default'
  | 'marina-gold'
  | 'supertree-emerald'
  | 'orchid-rose'
  | 'cyber-sentosa'
  | 'mangrove-mist'
  | 'heritage-peranakan';

export type ResponseStyle =
  | 'quick'
  | 'detailed'
  | 'expert'
  | 'research'
  | 'academic'
  | 'professional'
  | 'creative';

export type LanguageCode = 'hi' | 'en' | 'zh' | 'ms' | 'ta' | 'auto';
export type CurrencyCode =
  | 'INR'
  | 'SGD'
  | 'USD'
  | 'GBP'
  | 'EUR'
  | 'MYR'
  | 'AED'
  | 'AUD'
  | 'JPY'
  | 'CAD';

export type ModelChoiceId =
  | 'singapore-auto'
  | 'singapore-max-1'
  | 'singapore-max-2'
  | 'gemini'
  | 'gemini-lite'
  | 'openrouter'
  | 'openai';

export interface ReferenceItem {
  title: string;
  url: string;
  snippet?: string;
  thumbnail?: string;
  domain?: string;
}

export interface RichReferences {
  query: string;
  maps: ReferenceItem[];
  videos: ReferenceItem[];
  images: ReferenceItem[];
  sites: ReferenceItem[];
}

export interface ChatSource {
  title?: string;
  url: string;
  type?: 'web' | 'place';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  model?: string;
  modelTier?: string;
  modelsCombined?: string[];
  latencyMs?: number;
  sources?: ChatSource[];
  references?: RichReferences;
  timestamp: string;
  feedback?: 'up' | 'down';
  usedFallback?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  style: ResponseStyle;
  language: LanguageCode;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface SavedProject {
  id: string;
  kind: 'app' | 'game' | 'document' | 'research' | 'svg';
  title: string;
  summary: string;
  payload: string;
  createdAt: string;
}

export interface ProviderStatus {
  id: string;
  provider: string;
  model: string;
  available: boolean;
  tier: 'standard' | 'guest' | 'paid-required';
  capabilities: string[];
  note: string;
}

export interface PublicConfig {
  brand: string;
  tagline: string;
  developer: string;
  merchantName: string;
  payments: {
    upiConfigured: boolean;
    upiDisplayHint: string;
    razorpayConfigured: boolean;
    stripeConfigured: boolean;
    googlePlayBillingNote: string;
  };
  mapsConfigured: boolean;
  adminConfigured: boolean;
  monetisation?: {
    adsenseClient: string;
    adsenseWebOnly: boolean;
    adsTxtPresent: boolean;
    gamRewardedConfigured: boolean;
    adsenseReportingConfigured: boolean;
  };
}

export interface ShopProduct {
  id: string;
  name: string;
  category:
    | 'AI Subscriptions'
    | 'AI Credits'
    | 'Creative Tools'
    | 'Development Tools'
    | 'Research Tools'
    | 'Professional Packages'
    | 'Digital Add-ons'
    | 'Enterprise Products';
  description: string;
  priceINR: number;
  priceSGD: number;
  billing: 'one-time' | 'monthly' | 'annual';
  entitlement: string;
  creditsIncluded?: number;
  featured?: boolean;
  availability: 'ready-after-gateway' | 'play-billing-android';
  honestNote?: string;
  deliverableNow?: string[];
  tags: string[];
}
