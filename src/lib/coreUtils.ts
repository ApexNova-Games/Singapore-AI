import type { CurrencyCode } from '../types';

export const SUPPORTED_CURRENCIES: Array<{
  code: CurrencyCode;
  symbol: string;
  label: string;
  country: string;
}> = [
  { code: 'INR', symbol: '₹', label: 'INR (₹)', country: 'India' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)', country: 'Singapore' },
  { code: 'USD', symbol: 'US$', label: 'USD (US$)', country: 'United States / Global' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)', country: 'United Kingdom' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)', country: 'Europe' },
  { code: 'MYR', symbol: 'RM', label: 'MYR (RM)', country: 'Malaysia' },
  { code: 'AED', symbol: 'AED ', label: 'AED', country: 'United Arab Emirates' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', country: 'Australia' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)', country: 'Japan' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$)', country: 'Canada' },
];

const RATES_FROM_SGD: Record<CurrencyCode, number> = {
  SGD: 1,
  USD: 0.74,
  INR: 62.5,
  GBP: 0.58,
  EUR: 0.68,
  MYR: 3.25,
  AED: 2.72,
  AUD: 1.13,
  JPY: 114,
  CAD: 1.03,
};

const SYMBOLS: Record<CurrencyCode, string> = {
  SGD: 'S$',
  USD: 'US$',
  INR: '₹',
  GBP: '£',
  EUR: '€',
  MYR: 'RM',
  AED: 'AED ',
  AUD: 'A$',
  JPY: '¥',
  CAD: 'C$',
};

export function detectUserCurrency(): CurrencyCode {
  try {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    const lang = (typeof navigator !== 'undefined' ? navigator.language : '').toLowerCase();
    if (tz.includes('kolkata') || tz.includes('calcutta') || tz.includes('india') || lang.endsWith('-in') || lang === 'hi') return 'INR';
    if (tz.includes('singapore') || lang.endsWith('-sg')) return 'SGD';
    if (tz.includes('kuala_lumpur') || tz.includes('kuching') || lang.endsWith('-my')) return 'MYR';
    if (tz.includes('dubai') || tz.includes('abu_dhabi') || lang.endsWith('-ae')) return 'AED';
    if (tz.includes('london') || lang.endsWith('-gb')) return 'GBP';
    if (tz.includes('tokyo') || lang.endsWith('-jp') || lang === 'ja') return 'JPY';
    if (tz.includes('sydney') || tz.includes('melbourne') || tz.includes('perth') || tz.includes('brisbane') || lang.endsWith('-au')) return 'AUD';
    if (tz.includes('toronto') || tz.includes('vancouver') || tz.includes('montreal') || lang.endsWith('-ca')) return 'CAD';
    if (
      tz.startsWith('europe/') &&
      !tz.includes('london') &&
      !tz.includes('zurich') &&
      !tz.includes('oslo') &&
      !tz.includes('stockholm')
    ) {
      return 'EUR';
    }
    if (tz.startsWith('america/')) return 'USD';
    return 'INR';
  } catch {
    return 'INR';
  }
}

export function formatMoney(amountSGD: number, currency: CurrencyCode): string {
  if (amountSGD === 0) return 'Free';
  const converted = amountSGD * (RATES_FROM_SGD[currency] ?? 1);
  if (currency === 'INR') {
    return `${SYMBOLS.INR}${Math.round(converted).toLocaleString('en-IN')}`;
  }
  if (currency === 'JPY') {
    return `${SYMBOLS.JPY}${Math.round(converted).toLocaleString('en-US')}`;
  }
  return `${SYMBOLS[currency]}${converted.toFixed(2)}`;
}

/**
 * Formats an exact INR base price into the user's detected/selected currency,
 * preserving exact integer ₹ amounts (e.g. ₹50, ₹8,000) when currency is INR.
 */
export function formatMoneyFromINR(amountINR: number, currency: CurrencyCode): string {
  if (amountINR <= 0) return 'Free';
  if (currency === 'INR') {
    return `₹${Math.round(amountINR).toLocaleString('en-IN')}`;
  }
  const sgd = amountINR / RATES_FROM_SGD.INR;
  return formatMoney(sgd, currency);
}

export function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'singapore-ai-export'
  );
}

export function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function calculateCreditCost(action: 'chat' | 'search' | 'document' | 'app' | 'game' | 'image' | 'video' | 'tts'): number {
  const costs: Record<typeof action, number> = {
    chat: 1,
    search: 2,
    document: 4,
    app: 8,
    game: 10,
    image: 6,
    video: 25,
    tts: 2,
  };
  return costs[action];
}

export function extractMarkdownTables(markdown: string): string[][][] {
  const tables: string[][][] = [];
  const lines = markdown.split('\n');
  let current: string[][] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        continue;
      }
      current.push(cells);
    } else {
      if (current.length >= 2) tables.push(current);
      current = [];
    }
  }
  if (current.length >= 2) tables.push(current);
  return tables;
}

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-SG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
