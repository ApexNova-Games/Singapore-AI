import OpenAI from 'openai';
import { createGeminiClients, hasAnyGeminiKey, hasGuestGeminiKey, hasPrimaryGeminiKey } from './geminiClients.js';

export type ProviderId =
  | 'singapore-auto'
  | 'singapore-max-1'
  | 'singapore-max-2'
  | 'auto'
  | 'gemini'
  | 'gemini-lite'
  | 'openrouter'
  | 'openai';

export interface ProviderStatus {
  id: string;
  provider: string;
  model: string;
  available: boolean;
  tier: 'standard' | 'guest' | 'paid-required' | 'sovereign' | 'founder';
  capabilities: string[];
  note: string;
}

export interface ChatTurnInput {
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  systemInstruction: string;
  requestedModel?: ProviderId;
  useSearch?: boolean;
  useMaps?: boolean;
  latitude?: number;
  longitude?: number;
  isGuest?: boolean;
  referencesContext?: string;
  attachments?: Array<{ mimeType: string; data: string; name?: string }>;
}

export interface RoutedChatResult {
  text: string;
  provider: string;
  model: string;
  modelTier: 'Singapore Auto' | 'Singapore Max 1' | 'Singapore Max 2' | 'Direct';
  modelsCombined: string[];
  latencyMs: number;
  usedFallback: boolean;
  sources: Array<{ title?: string; url: string; type?: 'web' | 'place' }>;
  attempts: Array<{ provider: string; model: string; status: 'ok' | 'failed'; reason?: string; ms?: number }>;
}

function getOpenRouterKeys(): Array<{ label: string; key: string }> {
  const keys: Array<{ label: string; key: string }> = [];
  const seen = new Set<string>();
  const add = (label: string, val: string | undefined) => {
    const k = val?.trim();
    if (k && !seen.has(k)) {
      seen.add(k);
      keys.push({ label, key: k });
    }
  };
  add('openrouter', process.env.OPENROUTER_API_KEY);
  add('openrouter-secondary', process.env.MY_OPENROUTER_API_KEY);
  add('guest-openrouter', process.env.GUEST_OPENROUTER_API_KEY);
  return keys;
}

function getOpenAIKey(): string {
  return process.env.OPENAI_API_KEY?.trim() || '';
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export function getPublicProviderStatuses(): ProviderStatus[] {
  const primaryGemini = hasPrimaryGeminiKey();
  const guestGemini = hasGuestGeminiKey();
  const anyGemini = hasAnyGeminiKey();
  const openRouterKeys = getOpenRouterKeys();
  const hasOpenAI = Boolean(getOpenAIKey());
  const readyEngines = (primaryGemini ? 1 : 0) + (guestGemini ? 1 : 0) + openRouterKeys.length + (hasOpenAI ? 1 : 0);

  return [
    {
      id: 'singapore-auto',
      provider: 'Singapore AI Flagship',
      model: 'Singapore Auto',
      available: readyEngines > 0,
      tier: 'standard',
      capabilities: ['All Configured Engines', 'Fast Smart Routing', 'Maps/Videos/Images/Sites Refs', 'Guest Enabled'],
      note: readyEngines > 0 ? `Routes intelligently across ${readyEngines} active API key pool(s) with low-latency failover.` : 'Add API keys in Settings > Secrets.',
    },
    {
      id: 'singapore-max-1',
      provider: 'Singapore AI Flagship',
      model: 'Singapore Max 1',
      available: readyEngines > 0,
      tier: 'sovereign',
      capabilities: ['Parallel Multi-Model Ensemble', 'Cross-Verified Synthesis', 'Deep Accuracy'],
      note: 'Requires Sovereign subscription plan (or verified Founder account).',
    },
    {
      id: 'singapore-max-2',
      provider: 'Singapore AI Flagship',
      model: 'Singapore Max 2',
      available: readyEngines > 0,
      tier: 'founder',
      capabilities: ['ALL Models Combined', 'Executive Fusion Engine', 'Deepest Reasoning + Rich Refs'],
      note: 'Exclusive to verified Founder accounts (Founder Code sign-in required).',
    },
    {
      id: 'gemini-3.5-flash-lite',
      provider: 'Google Gemini',
      model: 'gemini-3.5-flash-lite',
      available: anyGemini,
      tier: primaryGemini ? 'standard' : 'guest',
      capabilities: ['Ultra-Low Latency (~0.6s–4s)', 'Multilingual Chat', 'Fast Synthesis'],
      note: anyGemini ? 'Active fast engine via configured Gemini key.' : 'Not configured in Secrets.',
    },
    {
      id: 'gemini-helium',
      provider: 'Google Gemini',
      model: 'gemini-helium',
      available: primaryGemini || guestGemini,
      tier: primaryGemini ? 'standard' : 'guest',
      capabilities: ['Deep Reasoning', 'Multimodal Docs', 'Search & Maps Grounding'],
      note: primaryGemini
        ? 'Configured via GEMINI_API_KEY (thinking_level=low for speed).'
        : guestGemini
          ? 'Configured via GUEST_GEMINI_API_KEY.'
          : 'Not configured in Secrets.',
    },
    {
      id: 'openrouter',
      provider: 'OpenRouter',
      model: 'Multi-Model Pool (Llama / Gemma / Mistral / Gemini / GPT)',
      available: openRouterKeys.length > 0,
      tier: openRouterKeys.some((k) => k.label === 'openrouter') ? 'standard' : 'guest',
      capabilities: ['Multi-Model Ensemble', 'Fast Failover', 'Code & Reasoning'],
      note:
        openRouterKeys.length > 0
          ? `${openRouterKeys.length} key(s) active for parallel routing & fusion.`
          : 'Add OPENROUTER_API_KEY or GUEST_OPENROUTER_API_KEY in Settings > Secrets.',
    },
    {
      id: 'openai',
      provider: 'OpenAI',
      model: 'gpt-4o-mini',
      available: hasOpenAI,
      tier: 'standard',
      capabilities: ['Ensemble Cross-Check', 'Code & Analysis', 'Fast Failover'],
      note: hasOpenAI ? 'Configured via OPENAI_API_KEY.' : 'Add OPENAI_API_KEY in Settings > Secrets.',
    },
    {
      id: 'gemini-decision-2',
      provider: 'Google Gemini Decisions',
      model: 'gemini-decision-2',
      available: anyGemini,
      tier: 'standard',
      capabilities: ['Yes/No Probability', 'Classification', 'Rubric Scoring'],
      note: anyGemini ? 'Routed via v1beta Decisions API.' : 'Requires Gemini key.',
    },
    {
      id: 'gemini-embedding-2',
      provider: 'Google Gemini Embeddings',
      model: 'gemini-embedding-2',
      available: anyGemini,
      tier: 'standard',
      capabilities: ['Semantic Search', 'Multimodal Similarity'],
      note: anyGemini ? 'Available via embedContent.' : 'Requires Gemini key.',
    },
    {
      id: 'gemini-3.8-flash-lite-tts',
      provider: 'Google Gemini Speech',
      model: 'gemini-3.8-flash-lite-tts',
      available: anyGemini,
      tier: 'standard',
      capabilities: ['Text-to-Speech (WAV)', 'Multilingual Narration'],
      note: anyGemini ? 'Routed via v1beta audio client.' : 'Requires Gemini key.',
    },
    {
      id: 'gemini-live-suite',
      provider: 'Google Gemini Live',
      model: 'gemini-4-live / translate / transcribe-live',
      available: anyGemini,
      tier: 'standard',
      capabilities: ['Live Voice', 'Speech-to-Speech Translation', 'Live STT'],
      note: anyGemini ? 'WebSocket bridge active at /ws/live.' : 'Requires Gemini key.',
    },
    {
      id: 'gemini-nano-banana-3',
      provider: 'Google Gemini Image',
      model: 'gemini-nano-banana-3',
      available: primaryGemini,
      tier: 'paid-required',
      capabilities: ['1K/2K/4K Images', '8 Aspect Ratios', 'Editable Layered SVG'],
      note: 'Paid billing-enabled Gemini API key required.',
    },
    {
      id: 'gemini-omni-1.2-flash',
      provider: 'Google Gemini Video',
      model: 'gemini-omni-1.2-flash',
      available: primaryGemini,
      tier: 'paid-required',
      capabilities: ['Text-to-Video', 'Image-to-Video (16:9 / 9:16)'],
      note: 'Paid billing-enabled Gemini API key required.',
    },
  ];
}

function buildConversationTranscript(messages: ChatTurnInput['messages']): string {
  // Keep only the last 10 turns for speed & tighter context focus
  const recent = messages.slice(-10);
  return recent
    .map((m) => `${m.role === 'user' ? 'User' : m.role === 'assistant' ? 'Assistant' : 'Context'}: ${m.content}`)
    .join('\n\n');
}

async function callGemini(
  input: ChatTurnInput,
  model: 'gemini-helium' | 'gemini-3.5-flash-lite',
  preferGuest: boolean,
  allowTools = false,
  thinkingLevel: 'low' | 'medium' | undefined = 'low',
  timeoutMs = 15_000,
): Promise<{ text: string; sources: Array<{ title?: string; url: string; type?: 'web' | 'place' }> }> {
  const clients = createGeminiClients(preferGuest);
  if (!clients) throw new Error('No Gemini API key configured.');

  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user')?.content || '';
  const prior = input.messages.slice(0, -1);

  const tools: Array<Record<string, unknown>> = [];
  if (allowTools) {
    if (input.useMaps) {
      const mapsTool: Record<string, unknown> = { type: 'google_maps' };
      if (typeof input.latitude === 'number' && typeof input.longitude === 'number') {
        mapsTool.latitude = input.latitude;
        mapsTool.longitude = input.longitude;
      }
      tools.push(mapsTool);
    } else if (input.useSearch) {
      tools.push({ type: 'google_search' });
    }
  }

  const contentBlocks: Array<Record<string, unknown>> = [];
  const contextNote = input.referencesContext ? `\n\n${input.referencesContext}` : '';
  if (prior.length > 0) {
    contentBlocks.push({
      type: 'text',
      text: `Previous conversation:\n${buildConversationTranscript(prior)}\n\nLatest user message:\n${lastUser}${contextNote}`,
    });
  } else {
    contentBlocks.push({ type: 'text', text: `${lastUser}${contextNote}` });
  }

  for (const att of input.attachments || []) {
    if (att.mimeType.startsWith('image/')) {
      contentBlocks.push({ type: 'image', mime_type: att.mimeType, data: att.data });
    } else if (att.mimeType.startsWith('audio/')) {
      contentBlocks.push({ type: 'audio', mime_type: att.mimeType, data: att.data });
    } else if (att.mimeType.startsWith('video/')) {
      contentBlocks.push({ type: 'video', mime_type: att.mimeType, data: att.data });
    } else {
      contentBlocks.push({ type: 'document', mime_type: att.mimeType, data: att.data });
    }
  }

  const payload: Record<string, unknown> = {
    model,
    input: contentBlocks.length === 1 && contentBlocks[0].type === 'text' ? contentBlocks[0].text : contentBlocks,
    system_instruction: input.systemInstruction,
    store: false,
  };

  if (tools.length > 0) {
    payload.tools = tools;
  }
  if (thinkingLevel && model === 'gemini-helium') {
    payload.generation_config = { thinking_level: thinkingLevel };
  }

  const interaction = await withTimeout(
    clients.ai.interactions.create(payload as never),
    timeoutMs,
    model,
  );
  const text = interaction.output_text?.trim() || '';
  if (!text) {
    throw new Error(`Empty response from ${model} (status: ${interaction.status ?? 'unknown'})`);
  }

  const sources: Array<{ title?: string; url: string; type?: 'web' | 'place' }> = [];
  const seen = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'google_maps_result') {
      const resList = (step as { result?: Array<{ places?: Array<{ name?: string; url?: string }> }> }).result ?? [];
      for (const r of resList) {
        for (const place of r.places ?? []) {
          if (place.url && !seen.has(place.url)) {
            seen.add(place.url);
            sources.push({ title: place.name, url: place.url, type: 'place' });
          }
        }
      }
    } else if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of (block as { annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }> }).annotations ?? []) {
            if ((ann.type === 'url_citation' || ann.type === 'place_citation') && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({
                title: ann.title || ann.name || ann.url,
                url: ann.url,
                type: ann.type === 'place_citation' ? 'place' : 'web',
              });
            }
          }
        }
      }
    }
  }

  return { text, sources };
}

async function callOpenRouter(
  input: ChatTurnInput,
  apiKey: string,
  timeoutPerModel = 6_500,
): Promise<{ text: string; model: string }> {
  // Prioritise fastest, highest-quality models with tight timeouts (no 126s stalls!)
  const candidateModels = [
    'google/gemini-2.0-flash-001',
    'openai/gpt-4o-mini',
    'meta-llama/llama-3.3-70b-instruct:free',
    'google/gemma-3-27b-it:free',
  ];

  let lastErr = '';
  for (const model of candidateModels) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'Singapore AI by ApexNova Games',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: input.systemInstruction },
            ...input.messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          ],
          max_tokens: 1800,
        }),
        signal: AbortSignal.timeout(timeoutPerModel),
      });

      if (!res.ok) {
        lastErr = `HTTP ${res.status} on ${model}`;
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return { text, model: data.model || model };
      lastErr = `Empty response from ${model}`;
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastErr || 'OpenRouter request failed.');
}

async function callOpenAI(input: ChatTurnInput, apiKey: string, timeoutMs = 9_500): Promise<{ text: string; model: string }> {
  const client = new OpenAI({ apiKey });
  const completion = await withTimeout(
    client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: input.systemInstruction },
        ...input.messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    timeoutMs,
    'OpenAI',
  );
  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty response from OpenAI.');
  return { text, model: completion.model || 'gpt-4o-mini' };
}

type EngineCandidate = {
  label: string;
  run: () => Promise<{ text: string; model: string; sources?: RoutedChatResult['sources'] }>;
};

function buildEnginePool(input: ChatTurnInput, preferFast = true): EngineCandidate[] {
  const pool: EngineCandidate[] = [];
  const openRouterKeys = getOpenRouterKeys();
  const openAIKey = getOpenAIKey();

  const pushGemini = (
    model: 'gemini-helium' | 'gemini-3.5-flash-lite',
    preferGuest: boolean,
    allowTools = false,
    thinkingLevel: 'low' | 'medium' | undefined = 'low',
    timeoutMs = 15_000,
  ) => {
    if (preferGuest && !hasGuestGeminiKey()) return;
    if (!preferGuest && !hasPrimaryGeminiKey()) return;
    pool.push({
      label: preferGuest ? `Guest Gemini (${model})` : `Google Gemini (${model})`,
      run: async () => {
        const res = await callGemini(input, model, preferGuest, allowTools, thinkingLevel, timeoutMs);
        return { text: res.text, model, sources: res.sources };
      },
    });
  };

  if (preferFast) {
    // Blazing fast primary path: flash-lite measured ~0.6s–5s vs helium's 71s default!
    if (input.isGuest) {
      pushGemini('gemini-3.5-flash-lite', true, false, undefined, 10_000);
      pushGemini('gemini-3.5-flash-lite', false, false, undefined, 10_000);
    } else {
      pushGemini('gemini-3.5-flash-lite', false, false, undefined, 10_000);
      pushGemini('gemini-3.5-flash-lite', true, false, undefined, 10_000);
    }
    if (openAIKey) {
      pool.push({ label: 'OpenAI (gpt-4o-mini)', run: () => callOpenAI(input, openAIKey, 9_500) });
    }
    for (const k of openRouterKeys) {
      pool.push({ label: `OpenRouter (${k.label})`, run: () => callOpenRouter(input, k.key, 6_500) });
    }
    // Helium (low thinking) as deep backup
    pushGemini('gemini-helium', false, false, 'low', 18_000);
    pushGemini('gemini-helium', true, false, 'low', 18_000);
  } else {
    // Quality/ensemble pool across all distinct providers
    if (hasPrimaryGeminiKey()) {
      pushGemini('gemini-3.5-flash-lite', false, false, undefined, 10_000);
      pushGemini('gemini-helium', false, false, 'low', 18_000);
    } else if (hasGuestGeminiKey()) {
      pushGemini('gemini-3.5-flash-lite', true, false, undefined, 10_000);
      pushGemini('gemini-helium', true, false, 'low', 18_000);
    }
    if (openAIKey) {
      pool.push({ label: 'OpenAI (gpt-4o-mini)', run: () => callOpenAI(input, openAIKey, 9_500) });
    }
    for (const k of openRouterKeys.slice(0, 2)) {
      pool.push({ label: `OpenRouter (${k.label})`, run: () => callOpenRouter(input, k.key, 7_500) });
    }
  }

  return pool;
}

/**
 * Synthesizes drafts from multiple AI engines into one superior, cross-checked response.
 * Used by Singapore Max 1 (Sovereign/Founder) and Singapore Max 2 (Founder exclusive).
 */
async function runEnsembleFusion(
  input: ChatTurnInput,
  tier: 'Singapore Max 1' | 'Singapore Max 2',
  maxEngines: number,
): Promise<RoutedChatResult> {
  const start = Date.now();
  const attempts: RoutedChatResult['attempts'] = [];
  const pool = buildEnginePool(input, false).slice(0, maxEngines);

  if (pool.length === 0) {
    throw Object.assign(
      new Error('No AI provider keys configured in Settings > Secrets.'),
      { statusCode: 503, attempts },
    );
  }

  const settled = await Promise.allSettled(
    pool.map(async (c) => {
      const t0 = Date.now();
      try {
        const res = await c.run();
        const ms = Date.now() - t0;
        attempts.push({ provider: c.label, model: res.model, status: 'ok', ms });
        return { label: c.label, model: res.model, text: res.text, sources: res.sources || [], ms };
      } catch (err) {
        const ms = Date.now() - t0;
        const msg = err instanceof Error ? err.message : String(err);
        attempts.push({ provider: c.label, model: 'auto', status: 'failed', reason: msg.slice(0, 140), ms });
        throw err;
      }
    }),
  );

  const winners = settled
    .filter((s): s is PromiseFulfilledResult<{ label: string; model: string; text: string; sources: RoutedChatResult['sources']; ms: number }> => s.status === 'fulfilled')
    .map((s) => s.value);

  if (winners.length === 0) {
    throw Object.assign(
      new Error(`All ensemble models failed for ${tier}.`),
      { statusCode: 502, attempts },
    );
  }

  const combinedSources = winners.flatMap((w) => w.sources);
  const modelsCombined = [...new Set(winners.map((w) => w.model))];

  // If only 1 engine succeeded, return it directly with no extra synthesis wait
  if (winners.length === 1) {
    return {
      text: winners[0].text,
      provider: `${tier} · ${winners[0].label}`,
      model: winners[0].model,
      modelTier: tier,
      modelsCombined,
      latencyMs: Date.now() - start,
      usedFallback: false,
      sources: combinedSources,
      attempts,
    };
  }

  // Cross-verify and fuse all winning drafts using fast Gemini Flash Lite (or best winner)
  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user')?.content || '';
  const fusionDepth =
    tier === 'Singapore Max 2'
      ? 'Produce an extraordinary, deeply verified, executive-grade synthesis that combines the strongest facts, removes any inaccuracies or contradictions, adds practical steps, and mentions relevant official portals, places, videos, and visual references.'
      : 'Produce a clear, accurate, unified synthesis combining the strongest insights from all model drafts and resolving any contradictions.';

  const synthesisPrompt = `Original Question: ${lastUser}\n\n` +
    winners.map((w, i) => `--- Draft ${i + 1} (${w.label}) ---\n${w.text.slice(0, 4500)}`).join('\n\n') +
    `\n\nTask: ${fusionDepth} Respond cleanly in the same language requested by the system directive. Do NOT mention "Draft 1/2" — present a single seamless, authoritative answer.`;

  try {
    const fused = await callGemini(
      {
        messages: [{ role: 'user', content: synthesisPrompt }],
        systemInstruction: input.systemInstruction,
        isGuest: input.isGuest,
      },
      'gemini-3.5-flash-lite',
      !hasPrimaryGeminiKey(),
      false,
      undefined,
      9_000,
    );
    return {
      text: fused.text,
      provider: `${tier} (${winners.length} models fused)`,
      model: tier === 'Singapore Max 2' ? 'singapore-max-2' : 'singapore-max-1',
      modelTier: tier,
      modelsCombined,
      latencyMs: Date.now() - start,
      usedFallback: false,
      sources: [...combinedSources, ...fused.sources],
      attempts,
    };
  } catch {
    // Graceful fast fallback: return the longest, richest winning draft
    const best = [...winners].sort((a, b) => b.text.length - a.text.length)[0];
    return {
      text: best.text,
      provider: `${tier} · ${best.label}`,
      model: best.model,
      modelTier: tier,
      modelsCombined,
      latencyMs: Date.now() - start,
      usedFallback: true,
      sources: combinedSources,
      attempts,
    };
  }
}

export async function routeChatRequest(input: ChatTurnInput): Promise<RoutedChatResult> {
  const start = Date.now();
  const rawReq = input.requestedModel || 'singapore-auto';
  const requested: ProviderId = rawReq === 'auto' ? 'singapore-auto' : rawReq;

  // Flagship Ensemble Tiers
  if (requested === 'singapore-max-2') {
    return runEnsembleFusion(input, 'Singapore Max 2', 5);
  }
  if (requested === 'singapore-max-1') {
    return runEnsembleFusion(input, 'Singapore Max 1', 3);
  }

  const attempts: RoutedChatResult['attempts'] = [];
  const openRouterKeys = getOpenRouterKeys();
  const openAIKey = getOpenAIKey();
  const candidates: EngineCandidate[] = [];

  const pushGemini = (
    model: 'gemini-helium' | 'gemini-3.5-flash-lite',
    preferGuest: boolean,
    allowTools = false,
    thinkingLevel: 'low' | 'medium' | undefined = 'low',
    timeoutMs = 15_000,
  ) => {
    if (preferGuest && !hasGuestGeminiKey()) return;
    if (!preferGuest && !hasPrimaryGeminiKey()) return;
    candidates.push({
      label: preferGuest ? `Guest Gemini (${model})` : `Google Gemini (${model})`,
      run: async () => {
        const res = await callGemini(input, model, preferGuest, allowTools, thinkingLevel, timeoutMs);
        return { text: res.text, model, sources: res.sources };
      },
    });
  };

  let tierLabel: RoutedChatResult['modelTier'] = 'Direct';

  if (requested === 'gemini-lite') {
    pushGemini('gemini-3.5-flash-lite', Boolean(input.isGuest && hasGuestGeminiKey()), false, undefined, 10_000);
    pushGemini('gemini-3.5-flash-lite', !input.isGuest, false, undefined, 10_000);
  } else if (requested === 'gemini') {
    pushGemini('gemini-helium', Boolean(input.isGuest && hasGuestGeminiKey()), Boolean(input.useSearch || input.useMaps), 'low', 18_000);
    pushGemini('gemini-helium', !input.isGuest, false, 'low', 18_000);
    pushGemini('gemini-3.5-flash-lite', !hasPrimaryGeminiKey(), false, undefined, 10_000);
  } else if (requested === 'openrouter') {
    for (const k of openRouterKeys) {
      candidates.push({ label: `OpenRouter (${k.label})`, run: () => callOpenRouter(input, k.key, 6_500) });
    }
    pushGemini('gemini-3.5-flash-lite', !hasPrimaryGeminiKey(), false, undefined, 10_000);
  } else if (requested === 'openai') {
    if (openAIKey) candidates.push({ label: 'OpenAI (gpt-4o-mini)', run: () => callOpenAI(input, openAIKey, 9_500) });
    pushGemini('gemini-3.5-flash-lite', !hasPrimaryGeminiKey(), false, undefined, 10_000);
  } else {
    // Singapore Auto — Blazing fast smart router across ALL configured API keys!
    tierLabel = 'Singapore Auto';

    // Only attempt Gemini live search/maps tool with a tight 5.5s guard if explicitly checked
    if (input.useSearch || input.useMaps) {
      pushGemini('gemini-helium', Boolean(input.isGuest && hasGuestGeminiKey()), true, 'low', 5_500);
    }

    candidates.push(...buildEnginePool(input, true));
  }

  // Always append remaining configured providers as seamless failover
  if (requested !== 'singapore-auto') {
    for (const k of openRouterKeys) {
      if (!candidates.some((c) => c.label === `OpenRouter (${k.label})`)) {
        candidates.push({ label: `OpenRouter (${k.label})`, run: () => callOpenRouter(input, k.key, 6_500) });
      }
    }
    if (openAIKey && !candidates.some((c) => c.label.startsWith('OpenAI'))) {
      candidates.push({ label: 'OpenAI (gpt-4o-mini)', run: () => callOpenAI(input, openAIKey, 9_500) });
    }
  }

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const t0 = Date.now();
    try {
      const res = await c.run();
      const ms = Date.now() - t0;
      attempts.push({ provider: c.label, model: res.model, status: 'ok', ms });
      return {
        text: res.text,
        provider: tierLabel === 'Singapore Auto' ? `Singapore Auto · ${c.label}` : c.label,
        model: res.model,
        modelTier: tierLabel,
        modelsCombined: [res.model],
        latencyMs: Date.now() - start,
        usedFallback: i > 0,
        sources: res.sources || [],
        attempts,
      };
    } catch (err) {
      const ms = Date.now() - t0;
      const msg = err instanceof Error ? err.message : String(err);
      attempts.push({ provider: c.label, model: 'auto', status: 'failed', reason: msg.slice(0, 160), ms });
    }
  }

  const error = new Error(
    candidates.length === 0
      ? 'No AI provider keys are currently configured in Settings > Secrets. Add GEMINI_API_KEY, GUEST_GEMINI_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY.'
      : `All configured AI providers failed. Details: ${attempts.map((a) => `${a.provider}: ${a.reason}`).join(' | ')}`,
  );
  (error as Error & { statusCode?: number; attempts?: RoutedChatResult['attempts'] }).statusCode =
    candidates.length === 0 ? 503 : 502;
  (error as Error & { statusCode?: number; attempts?: RoutedChatResult['attempts'] }).attempts = attempts;
  throw error;
}
