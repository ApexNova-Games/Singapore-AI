import { GoogleGenAI } from '@google/genai';

function pickGeminiKey(preferGuest = false): string {
  const primary = process.env.GEMINI_API_KEY?.trim() || '';
  const guest = process.env.GUEST_GEMINI_API_KEY?.trim() || '';
  if (preferGuest && guest) return guest;
  return primary || guest;
}

export function hasPrimaryGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function hasGuestGeminiKey(): boolean {
  return Boolean(process.env.GUEST_GEMINI_API_KEY?.trim());
}

export function hasAnyGeminiKey(): boolean {
  return Boolean(pickGeminiKey());
}

export function createGeminiClients(preferGuest = false) {
  const apiKey = pickGeminiKey(preferGuest);
  if (!apiKey) return null;

  const baseHeaders = { 'User-Agent': 'aistudio-build' };

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: baseHeaders },
  });

  const betaBase = {
    apiKey,
    apiVersion: 'v1beta' as const,
    httpOptions: { headers: baseHeaders },
  };

  const mediaBetaAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { timeout: 300_000, headers: baseHeaders },
  });

  return {
    ai,
    audioAi: new GoogleGenAI(betaBase),
    liveAi: new GoogleGenAI(betaBase),
    decisionsAi: new GoogleGenAI(betaBase),
    imageBetaAi: mediaBetaAi,
    mediaBetaAi,
  };
}

export function getGeminiKeyLabel(preferGuest = false): string {
  if (preferGuest && hasGuestGeminiKey()) return 'guest-gemini';
  if (hasPrimaryGeminiKey()) return 'gemini';
  if (hasGuestGeminiKey()) return 'guest-gemini';
  return 'none';
}
