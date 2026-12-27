import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import OpenAI from 'openai';
import { z } from 'zod';
import { createGeminiClients, hasPrimaryGeminiKey } from './geminiClients.js';
import { getPublicProviderStatuses, routeChatRequest, type ProviderId } from './modelRouter.js';
import { RESPONSE_STYLE_INSTRUCTIONS, SINGAPORE_DOMAINS, SINGAPORE_SYSTEM_PROMPT } from './singaporeKnowledge.js';
import { buildRichReferences, mergeGroundedSources } from './references.js';
import {
  getDbSummary,
  hashApiKey,
  hashPassword,
  loadDb,
  persistDbNow,
  recordAudit,
  recordUsageEvent,
  schedulePersistDb,
  toPublicApiKey,
  toPublicUser,
  verifyPassword,
} from './db.js';
import { attachRewardsRoutes } from './rewardsRoutes.js';
import { MARKETPLACE_CATALOG } from '../src/lib/marketplace.js';

function maskUpiId(upiId: string): string {
  const [user, handle] = upiId.split('@');
  if (!user || !handle) return 'configured';
  const visible = user.slice(0, Math.min(3, user.length));
  return `${visible}***@${handle}`;
}

function getAspectDimensions(ratio: string): { width: number; height: number } {
  switch (ratio) {
    case '16:9': return { width: 1280, height: 720 };
    case '9:16': return { width: 720, height: 1280 };
    case '4:3': return { width: 1024, height: 768 };
    case '3:4': return { width: 768, height: 1024 };
    case '3:2': return { width: 1200, height: 800 };
    case '2:3': return { width: 800, height: 1200 };
    case '21:9': return { width: 1470, height: 630 };
    default: return { width: 1024, height: 1024 };
  }
}

function raceTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// Runtime-only HMAC secret for founder/user sessions (never hardcoded)
const SESSION_SECRET = crypto.randomBytes(32);

// Lightweight in-memory rate limiter for guest & API key monitoring
const ipBuckets = new Map<string, { count: number; resetAt: number }>();
const keyBuckets = new Map<string, { count: number; resetAt: number }>();

function getBucketInfo(map: Map<string, { count: number; resetAt: number }>, id: string, maxPerMin: number) {
  const now = Date.now();
  let bucket = map.get(id);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + 60_000 };
    map.set(id, bucket);
  }
  return {
    used: bucket.count,
    limit: maxPerMin,
    remaining: Math.max(0, maxPerMin - bucket.count),
    resetAt: bucket.resetAt,
    resetInSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

function checkRateLimit(req: Request, maxPerMin = 60): { allowed: boolean; info: ReturnType<typeof getBucketInfo> } {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = ipBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    const fresh = { count: 1, resetAt: now + 60_000 };
    ipBuckets.set(ip, fresh);
    return {
      allowed: true,
      info: { used: 1, limit: maxPerMin, remaining: Math.max(0, maxPerMin - 1), resetAt: fresh.resetAt, resetInSec: 60 },
    };
  }
  if (bucket.count >= maxPerMin) {
    return {
      allowed: false,
      info: {
        used: bucket.count,
        limit: maxPerMin,
        remaining: 0,
        resetAt: bucket.resetAt,
        resetInSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      },
    };
  }
  bucket.count += 1;
  return {
    allowed: true,
    info: {
      used: bucket.count,
      limit: maxPerMin,
      remaining: Math.max(0, maxPerMin - bucket.count),
      resetAt: bucket.resetAt,
      resetInSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    },
  };
}

function checkApiKeyLimit(keyId: string, maxPerMin: number) {
  const now = Date.now();
  const bucket = keyBuckets.get(keyId);
  if (!bucket || now > bucket.resetAt) {
    const fresh = { count: 1, resetAt: now + 60_000 };
    keyBuckets.set(keyId, fresh);
    return {
      allowed: true,
      used: 1,
      limit: maxPerMin,
      remaining: Math.max(0, maxPerMin - 1),
      resetInSec: 60,
    };
  }
  if (bucket.count >= maxPerMin) {
    return {
      allowed: false,
      used: bucket.count,
      limit: maxPerMin,
      remaining: 0,
      resetInSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return {
    allowed: true,
    used: bucket.count,
    limit: maxPerMin,
    remaining: Math.max(0, maxPerMin - bucket.count),
    resetInSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

// Persistent operational metrics & audit log backed by server/db.ts
const initialDb = loadDb();
export const serverMetrics = {
  startedAt: initialDb.createdAt,
  get requestsTotal() { return loadDb().metrics.requestsTotal; },
  set requestsTotal(v: number) { loadDb().metrics.requestsTotal = v; schedulePersistDb(); },
  get chatRequests() { return loadDb().metrics.chatRequests; },
  set chatRequests(v: number) { loadDb().metrics.chatRequests = v; schedulePersistDb(); },
  get researchRequests() { return loadDb().metrics.researchRequests; },
  set researchRequests(v: number) { loadDb().metrics.researchRequests = v; schedulePersistDb(); },
  get studioRequests() { return loadDb().metrics.studioRequests; },
  set studioRequests(v: number) { loadDb().metrics.studioRequests = v; schedulePersistDb(); },
  get errorsTotal() { return loadDb().metrics.errorsTotal; },
  set errorsTotal(v: number) { loadDb().metrics.errorsTotal = v; schedulePersistDb(); },
  get auditEvents() { return loadDb().auditEvents; },
  get realOrders() { return loadDb().verifiedOrders; },
  get pendingUpiOrders() { return loadDb().pendingUpiOrders; },
};

function logAudit(action: string, detail: string) {
  recordAudit(action, detail);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function createSessionToken(role: 'founder' | 'owner'): string {
  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role, exp, entitlements: 'all' })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function createUserToken(userId: string, email: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ kind: 'user', uid: userId, email, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyUserToken(token: string | undefined): { uid: string; email: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      kind?: string;
      uid?: string;
      email?: string;
      exp?: number;
    };
    if (parsed.kind === 'user' && parsed.uid && parsed.email && typeof parsed.exp === 'number' && parsed.exp > Date.now()) {
      return { uid: parsed.uid, email: parsed.email };
    }
    return null;
  } catch {
    return null;
  }
}

function verifyRoleToken(token: string | undefined, allowedRoles: Array<'founder' | 'owner'>): 'founder' | 'owner' | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number; role?: string };
    if (
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now() &&
      (parsed.role === 'founder' || parsed.role === 'owner') &&
      allowedRoles.includes(parsed.role)
    ) {
      return parsed.role;
    }
    return null;
  } catch {
    return null;
  }
}

function verifyAdminToken(token: string | undefined): boolean {
  return verifyRoleToken(token, ['founder', 'owner']) !== null;
}

function verifyFounderToken(token: string | undefined): boolean {
  return verifyRoleToken(token, ['founder', 'owner']) !== null;
}

// Separate stricter rate limiter for founder passcode verification
const founderAttempts = new Map<string, { count: number; resetAt: number }>();
function checkFounderRateLimit(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = founderAttempts.get(ip);
  if (!bucket || now > bucket.resetAt) {
    founderAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 10) return false;
  bucket.count += 1;
  return true;
}

function cosineSimilarity(a: number[], b: number[]): number {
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

function extractErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const statusFromErr = (err as { statusCode?: number; status?: number })?.statusCode ||
    (err as { status?: number })?.status;

  if (statusFromErr === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
    return {
      status: 429,
      message: 'This model requires higher quota or a billing-enabled Gemini API key in Settings > Secrets.',
    };
  }
  if (statusFromErr === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API key rejected or lacks permission for this model. Verify your key in Settings > Secrets.',
    };
  }
  return {
    status: statusFromErr && statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 500,
    message: msg,
  };
}

export function createApiRouter() {
  const router = express.Router();

  router.use((req, res, next) => {
    const start = Date.now();
    const isPoll = req.path === '/developer/overview' || req.path === '/monetisation/event';
    if (!isPoll) {
      serverMetrics.requestsTotal += 1;
    }
    const rl = checkRateLimit(req, 60);
    res.setHeader('X-RateLimit-Limit', String(rl.info.limit));
    res.setHeader('X-RateLimit-Remaining', String(rl.info.remaining));
    res.setHeader('X-RateLimit-Reset', String(rl.info.resetInSec));
    if (!rl.allowed) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
      return;
    }
    res.on('finish', () => {
      if (!isPoll) {
        recordUsageEvent({
          time: new Date().toISOString(),
          endpoint: req.path.slice(0, 60),
          method: req.method,
          status: res.statusCode,
          latencyMs: Math.max(1, Date.now() - start),
          apiKeyId: (req as Request & { apiKeyId?: string }).apiKeyId,
        });
      }
    });
    next();
  });

  // Public non-secret config
  router.get('/config/public', (_req, res) => {
    const payeeName = process.env.UPI_PAYEE_NAME?.trim() || 'ApexNova Games';
    const upiConfigured = Boolean(process.env.UPI_ID?.trim());
    res.json({
      brand: 'Singapore AI',
      tagline: 'Intelligence Beyond Boundaries.',
      developer: 'ApexNova Games',
      merchantName: payeeName,
      payments: {
        upiConfigured,
        upiDisplayHint: upiConfigured
          ? `Live UPI QR active — paying to ${payeeName}`
          : 'Add UPI_ID in Secrets to enable live QR code',
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()),
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
        googlePlayBillingNote: 'Android Play Store builds use Google Play Billing for digital purchases.',
      },
      mapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim()),
      adminConfigured: Boolean(
        process.env.FOUNDER_CODE?.trim() || process.env.OWNER_CODE?.trim() || process.env.PLATFORM_CODE?.trim(),
      ),
      monetisation: {
        adsenseClient: 'ca-pub-3576465233830947',
        adsenseWebOnly: true,
        adsTxtPresent: fs.existsSync(path.resolve(process.cwd(), 'public', 'ads.txt')),
        gamRewardedConfigured: Boolean(
          process.env.VITE_GAM_REWARDED_AD_UNIT?.trim() && process.env.GAM_REWARDED_SSV_SECRET?.trim(),
        ),
        adsenseReportingConfigured: Boolean(
          process.env.ADSENSE_REPORTING_API_KEY?.trim() || process.env.ADSENSE_OAUTH_REFRESH_TOKEN?.trim(),
        ),
      },
    });
  });

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      startedAt: serverMetrics.startedAt,
      providersReady: getPublicProviderStatuses().filter((p) => p.available && p.tier !== 'paid-required').length,
    });
  });

  router.get('/models/status', (_req, res) => {
    res.json({
      providers: getPublicProviderStatuses(),
      metrics: {
        startedAt: serverMetrics.startedAt,
        requestsTotal: serverMetrics.requestsTotal,
        chatRequests: serverMetrics.chatRequests,
        researchRequests: serverMetrics.researchRequests,
        studioRequests: serverMetrics.studioRequests,
        errorsTotal: serverMetrics.errorsTotal,
      },
    });
  });

  router.get('/singapore/domains', (_req, res) => {
    res.json({ domains: SINGAPORE_DOMAINS });
  });

  // Main multi-model AI Chat endpoint (Guest Mode enabled on Singapore Auto!)
  const chatSchema = z.object({
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant', 'system']),
          content: z.string().min(1).max(30000),
        }),
      )
      .min(1)
      .max(40),
    style: z.enum(['quick', 'detailed', 'expert', 'research', 'academic', 'professional', 'creative']).optional(),
    language: z.enum(['hi', 'en', 'zh', 'ms', 'ta', 'auto']).optional(),
    model: z
      .enum([
        'singapore-auto',
        'singapore-max-1',
        'singapore-max-2',
        'auto',
        'gemini',
        'gemini-lite',
        'openrouter',
        'openai',
      ])
      .optional(),
    plan: z.string().max(40).optional(),
    useSearch: z.boolean().optional(),
    useMaps: z.boolean().optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    isGuest: z.boolean().optional(),
    attachments: z
      .array(
        z.object({
          mimeType: z.string().max(120),
          data: z.string().max(15_000_000),
          name: z.string().max(200).optional(),
        }),
      )
      .max(4)
      .optional(),
  });

  router.post('/chat', async (req: Request, res: Response) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request payload.', details: parsed.error.flatten() });
      return;
    }
    serverMetrics.chatRequests += 1;

    const {
      messages,
      style = 'detailed',
      language = 'hi',
      model = 'singapore-auto',
      plan = 'free',
      useSearch,
      useMaps,
      latitude,
      longitude,
      isGuest = true,
      attachments,
    } = parsed.data;

    const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const isFounder = verifyFounderToken(bearer);
    const verifiedUser = verifyUserToken(bearer);
    const userHasSovereign = verifiedUser
      ? loadDb().users.some((u) => u.id === verifiedUser.uid && u.plan === 'sovereign')
      : false;

    // Server-side model tier enforcement (never trust client-supplied plan strings)
    if (model === 'singapore-max-2' && !isFounder) {
      res.status(403).json({
        error: 'Singapore Max 2 is exclusive to verified Founder accounts. Sign in with your Founder Code to unlock.',
        requiresFounder: true,
      });
      return;
    }
    if (model === 'singapore-max-1' && !isFounder && !userHasSovereign) {
      res.status(403).json({
        error: 'Singapore Max 1 requires a verified Sovereign subscription or Founder account. Use Singapore Auto for free access.',
        requiresSovereign: true,
      });
      return;
    }

    const lastUserPrompt = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    const langHint =
      language === 'hi'
        ? 'Respond in clear, natural Hindi (हिन्दी). Keep code snippets, URLs, and official Singapore portal names accurate.'
        : language === 'zh'
          ? 'Respond in Simplified Chinese (简体中文).'
          : language === 'ms'
            ? 'Respond in Malay (Bahasa Melayu).'
            : language === 'ta'
              ? 'Respond in Tamil (தமிழ்).'
              : language === 'auto'
                ? 'Match the user’s language automatically.'
                : 'Respond in clear international English.';

    const refInstruction =
      'Whenever helpful, suggest relevant places (Google Maps), videos, images, and official websites the user can explore — interactive reference cards for Maps, Videos, Images, and Sites are attached automatically below your response, so keep your answer crisp, well-structured, and never invent fake URLs.';

    const systemInstruction = `${SINGAPORE_SYSTEM_PROMPT}\n\n${refInstruction}\nStyle directive: ${RESPONSE_STYLE_INSTRUCTIONS[style] || RESPONSE_STYLE_INSTRUCTIONS.detailed}\nLanguage directive: ${langHint}`;

    try {
      // Run AI generation AND rich multimedia references (Wikipedia photos, Maps, Videos, Images, Official Sites) in parallel!
      const [result, baseRefs] = await Promise.all([
        routeChatRequest({
          messages,
          systemInstruction,
          requestedModel: model as ProviderId,
          useSearch,
          useMaps,
          latitude,
          longitude,
          isGuest: isFounder ? false : isGuest,
          attachments,
        }),
        buildRichReferences(lastUserPrompt),
      ]);

      const references = mergeGroundedSources(baseRefs, result.sources);

      res.json({
        reply: result.text,
        provider: result.provider,
        model: result.model,
        modelTier: result.modelTier,
        modelsCombined: result.modelsCombined,
        latencyMs: result.latencyMs,
        usedFallback: result.usedFallback,
        sources: result.sources,
        references,
        attempts: result.attempts,
      });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({
        error: message,
        attempts: (err as { attempts?: unknown })?.attempts ?? [],
      });
    }
  });

  // Search-grounded Singapore & Web Research
  router.post('/research', async (req: Request, res: Response) => {
    const schema = z.object({
      query: z.string().min(3).max(2000),
      mode: z.enum(['quick', 'singapore', 'academic', 'business', 'news', 'deep']).default('singapore'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a research query (3–2000 characters).' });
      return;
    }
    serverMetrics.researchRequests += 1;

    const { query, mode } = parsed.data;
    if (mode === 'deep') {
      const clients = createGeminiClients(false);
      if (!clients || !hasPrimaryGeminiKey()) {
        res.status(402).json({
          error: 'Deep Research Agent (deep-research-preview-04-2026) requires a paid billing-enabled GEMINI_API_KEY in Settings > Secrets. Use Singapore / Quick Search modes for grounded research right now.',
        });
        return;
      }
      try {
        const interaction = await clients.ai.interactions.create({
          agent: 'deep-research-preview-04-2026',
          input: query,
          background: true,
        } as never);
        res.json({ status: 'in_progress', interactionId: interaction.id, agent: 'deep-research-preview-04-2026' });
      } catch (err) {
        serverMetrics.errorsTotal += 1;
        const { status, message } = extractErrorMessage(err);
        res.status(status).json({ error: message });
      }
      return;
    }

    const scopeMap: Record<string, string> = {
      quick: 'Provide a concise, well-cited briefing summarizing verified facts and key takeaways.',
      singapore:
        'Prioritize official Singapore sources (gov.sg, data.gov.sg, singstat.gov.sg, mti.gov.sg, mom.gov.sg, moe.gov.sg, ura.gov.sg, lta.gov.sg, nparks.gov.sg, nea.gov.sg, enterprise.gov.sg, visitsingapore.com). Separate official policy from commentary and note verification dates.',
      academic: 'Provide an academic literature-style synthesis with methodology notes, key debates, and verified citations.',
      business: 'Produce a business and market research brief with opportunities, risks, regulatory notes, and data points.',
      news: 'Summarize recent developments with publication/context dates and note any conflicting reports.',
    };

    try {
      const result = await routeChatRequest({
        messages: [{ role: 'user', content: query }],
        systemInstruction: `${SINGAPORE_SYSTEM_PROMPT}\n\nResearch Mode (${mode}): ${scopeMap[mode]} Never invent citations or URLs.`,
        useSearch: true,
        isGuest: true,
      });
      res.json({
        report: result.text,
        sources: result.sources,
        provider: result.provider,
        model: result.model,
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Poll Deep Research job
  router.get('/research/:id', async (req: Request, res: Response) => {
    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'Gemini client not configured.' });
      return;
    }
    try {
      const id = String(req.params.id);
      const result = await clients.ai.interactions.get(id);
      let report = '';
      for (const step of result.steps ?? []) {
        if (step.type === 'model_output') {
          for (const c of step.content ?? []) {
            if (c.type === 'text' && c.text) report += c.text;
          }
        }
      }
      res.json({ status: result.status, report });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Decisions API (gemini-decision-2)
  router.post('/decide', async (req: Request, res: Response) => {
    const schema = z.object({
      input: z.string().min(1).max(20000),
      mode: z.enum(['classify-sg', 'rubric', 'custom']).default('classify-sg'),
      customQuestion: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide text input to evaluate.' });
      return;
    }

    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'Decisions API (gemini-decision-2) requires a configured GEMINI_API_KEY.' });
      return;
    }

    try {
      const { input, mode, customQuestion } = parsed.data;
      const questions: Record<string, unknown> =
        mode === 'rubric'
          ? {
              clarity_score: {
                type: 'score',
                instructions: 'How clear, professional, and actionable is this text?',
                criteria: [
                  'Unclear or incomplete.',
                  'Partially clear; needs significant editing.',
                  'Readable and useful with minor gaps.',
                  'Well-structured, clear, and professional.',
                  'Publication-ready executive quality.',
                ],
              },
              is_singapore_related: {
                type: 'noul',
                instructions: 'Does this text reference Singapore, its institutions, geography, culture, or economy?',
              },
            }
          : mode === 'custom' && customQuestion
            ? {
                check_yes_no: {
                  type: 'noul',
                  instructions: customQuestion,
                },
              }
            : {
                domain_category: {
                  type: 'choice',
                  instructions: 'Which Singapore Intelligence category best matches this text?',
                  criteria: {
                    geography: 'Maps, planning areas, islands, climate, urban design.',
                    history: 'Temasek, colonial era, independence, heritage.',
                    government: 'Parliament, ministries, policies, laws, public services.',
                    economy: 'Finance, trade, startups, jobs, business.',
                    education: 'Schools, universities, exams, scholarships.',
                    culture: 'Food, festivals, languages, arts, communities.',
                    tourism: 'Attractions, hotels, itineraries, dining.',
                    transport: 'MRT, buses, roads, Changi Airport, ports.',
                    technology: 'Smart Nation, AI, robotics, cybersecurity.',
                    environment: 'Sustainability, water, energy, waste, biodiversity.',
                    other: 'General topic unrelated to the categories above.',
                  },
                },
                needs_official_verification: {
                  type: 'noul',
                  instructions: 'Does this text mention time-sensitive policy, prices, dates, or statistics that should be verified on an official source?',
                },
                urgency: {
                  type: 'score',
                  instructions: 'How urgent or high-priority is the request described in this text?',
                  criteria: [
                    'Informational / no urgency.',
                    'Low urgency.',
                    'Moderate priority.',
                    'High priority / time-sensitive.',
                  ],
                },
              };

      const result = await clients.decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input,
        questions: questions as never,
      });

      if (!result.answers) {
        res.status(400).json({ error: 'Input was blocked or produced no decision answers.', feedback: result.prompt_feedback });
        return;
      }

      res.json({ model: 'gemini-decision-2', answers: result.answers });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Semantic Search & Cosine Similarity (gemini-embedding-2)
  router.post('/embed-search', async (req: Request, res: Response) => {
    const schema = z.object({
      query: z.string().min(1).max(1000),
      items: z.array(z.object({ id: z.string(), title: z.string(), text: z.string() })).min(1).max(30),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid semantic search request.' });
      return;
    }

    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'Semantic embedding search requires a configured GEMINI_API_KEY.' });
      return;
    }

    try {
      const { query, items } = parsed.data;
      const contents = [query, ...items.map((i) => `${i.title}: ${i.text}`)];
      const result = await clients.ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents,
      });

      const embeddings = result.embeddings ?? [];
      if (embeddings.length < 2 || !embeddings[0].values) {
        res.status(502).json({ error: 'Embedding provider returned incomplete vectors.' });
        return;
      }

      const qVec = embeddings[0].values;
      const ranked = items
        .map((item, idx) => ({
          id: item.id,
          title: item.title,
          score: embeddings[idx + 1]?.values ? cosineSimilarity(qVec, embeddings[idx + 1].values!) : 0,
        }))
        .sort((a, b) => b.score - a.score);

      res.json({ model: 'gemini-embedding-2', results: ranked });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Document & Media Analysis (gemini-helium / gemini-4-neon)
  router.post('/analyze-file', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(1).max(4000),
      mimeType: z.string().min(3).max(120),
      dataBase64: z.string().min(4).max(20_000_000),
      fileName: z.string().max(200).optional(),
      model: z.enum(['gemini-helium', 'gemini-4-neon']).default('gemini-helium'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please upload a valid file (max ~15MB) and prompt.' });
      return;
    }

    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'File analysis requires a configured GEMINI_API_KEY in Settings > Secrets.' });
      return;
    }

    const { prompt, mimeType, dataBase64, fileName, model } = parsed.data;
    const blockType = mimeType.startsWith('image/')
      ? 'image'
      : mimeType.startsWith('video/')
        ? 'video'
        : mimeType.startsWith('audio/')
          ? 'audio'
          : 'document';

    try {
      const interaction = await clients.ai.interactions.create({
        model,
        input: [
          { type: blockType, mime_type: mimeType, data: dataBase64 },
          {
            type: 'text',
            text: `Uploaded file: ${fileName || 'attachment'}\n\nTask: ${prompt}\n\nClearly separate facts extracted directly from the uploaded file vs external background knowledge.`,
          },
        ] as never,
        system_instruction: SINGAPORE_SYSTEM_PROMPT,
        store: false,
      });

      res.json({ analysis: interaction.output_text || 'No text output returned.', model });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Text-to-Speech (gemini-3.8-flash-lite-tts, unary WAV)
  router.post('/tts', async (req: Request, res: Response) => {
    const schema = z.object({
      text: z.string().min(1).max(3000),
      voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).default('Kore'),
      language: z.string().max(16).default('en-US'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid TTS input.' });
      return;
    }
    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'Text-to-speech requires a configured GEMINI_API_KEY.' });
      return;
    }

    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [{ type: 'text', text: parsed.data.text }],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: parsed.data.language, voice: parsed.data.voice }],
        },
        store: false,
      } as never);

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned by TTS model.' });
        return;
      }
      res.json({ audioBase64: audio.data, mimeType: audio.mime_type || 'audio/wav', model: 'gemini-3.8-flash-lite-tts' });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Audio Transcription (gemini-3.5-transcribe)
  router.post('/transcribe', async (req: Request, res: Response) => {
    const schema = z.object({
      dataBase64: z.string().min(10).max(20_000_000),
      mimeType: z.string().min(3).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }
    const clients = createGeminiClients(false);
    if (!clients) {
      res.status(503).json({ error: 'Transcription requires a configured GEMINI_API_KEY.' });
      return;
    }
    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          { type: 'audio', data: parsed.data.dataBase64, mime_type: parsed.data.mimeType },
          { type: 'text', text: 'Transcribe this audio accurately.' },
        ] as never,
        store: false,
      });
      res.json({ transcript: interaction.output_text || '', model: 'gemini-3.5-transcribe' });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Instant AI Vector Visual / Poster Generator (works right now via fast gemini-3.5-flash-lite!)
  router.post('/generate-svg-visual', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(3).max(1500),
      aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3', '3:2']).default('16:9'),
      style: z.string().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a clear prompt (3–1500 chars).' });
      return;
    }
    serverMetrics.studioRequests += 1;
    const { width, height } = getAspectDimensions(parsed.data.aspectRatio);
    const styleNote = parsed.data.style?.trim() || 'cinematic layered digital illustration, atmospheric lighting, glowing neon highlights, deep perspective, crisp vector shapes';

    const start = Date.now();
    const promptText = `Design a stunning, rich, gallery-grade layered vector illustration SVG for: "${parsed.data.prompt}".
Style: ${styleNote}.
Canvas: <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">.
Quality Rules:
- Richly illustrated (60–140 crisp SVG elements, complete and cleanly closed — never truncated!).
- Rich <defs> with multi-stop linearGradient, radialGradient atmosphere blooms, and subtle glow filters.
- Organize into 4 semantic groups: <g id="background"> (sky, moon/sun, nebula/stars), <g id="midground"> (distant horizon/landmarks), <g id="hero-subject"> (detailed hero architecture/subject with lights & reflections), <g id="headline"> (minimal tasteful title only if relevant, positioned cleanly without blocking the hero subject).
- Output ONLY raw <svg>...</svg> markup with zero prose and zero markdown fences.
- No <script>, no external links, no foreignObject.`;

    try {
      const clients = createGeminiClients(false) || createGeminiClients(true);
      let raw = '';
      let modelUsed = 'gemini-3.5-flash-lite';
      if (clients) {
        const interaction = await raceTimeout(
          clients.ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: promptText,
            system_instruction: 'Return ONLY a complete, valid, self-contained, richly detailed <svg>...</svg> illustration.',
            store: false,
          } as never),
          30_000,
          'SVG Visual Generator',
        );
        raw = interaction.output_text || '';
      } else {
        const fallback = await routeChatRequest({
          messages: [{ role: 'user', content: promptText }],
          systemInstruction: 'Return ONLY valid <svg>...</svg> markup.',
          requestedModel: 'singapore-auto',
          isGuest: true,
        });
        raw = fallback.text || '';
        modelUsed = fallback.model;
      }

      const svgMatch = raw.match(/<svg[\s\S]*?<\/svg>/i);
      if (!svgMatch) {
        res.status(502).json({ error: 'Vector generator did not return a complete <svg> graphic. Try a shorter prompt.' });
        return;
      }
      const latencyMs = Date.now() - start;
      logAudit('generate-svg', `Generated SVG (${parsed.data.aspectRatio}) in ${latencyMs}ms`);
      res.json({
        svgCode: svgMatch[0],
        width,
        height,
        provider: 'Google Gemini',
        model: modelUsed,
        latencyMs,
      });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Instant AI Animated Motion Clip Builder (safe JSON scene rendered on Canvas + real .webm export!)
  router.post('/generate-motion-clip', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(3).max(1500),
      aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
      duration: z.enum(['5s', '10s', '15s']).default('10s'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a clear motion scene prompt (3–1500 chars).' });
      return;
    }
    serverMetrics.studioRequests += 1;
    const durationSec = parsed.data.duration === '5s' ? 5 : parsed.data.duration === '15s' ? 15 : 10;

    try {
      const result = await routeChatRequest({
        messages: [
          {
            role: 'user',
            content: `Create a cinematic animated motion-graphics scene specification for: "${parsed.data.prompt}".
Aspect ratio: ${parsed.data.aspectRatio}. Duration: ${durationSec} seconds.
Return ONLY strictly valid JSON (no markdown fences) matching this exact schema:
{
  "title": "Short punchy title (max 34 chars, matches prompt language)",
  "subtitle": "Short cinematic subtitle (max 56 chars)",
  "palette": ["#030612", "#0a1f45", "#173873", "#38bdf8", "#f43f5e"],
  "theme": "futuristic-city" | "aurora" | "cosmos" | "ocean" | "sunrise",
  "particleCount": 80,
  "speed": 1.15,
  "captions": [
    { "at": 0.0, "text": "Opening caption" },
    { "at": 0.4, "text": "Mid-scene caption" },
    { "at": 0.75, "text": "Closing caption" }
  ],
  "cameraZoom": true
}`,
          },
        ],
        systemInstruction: 'You are a cinematic motion director at ApexNova Games. For any city, Singapore, neon, futuristic, or skyline prompt ALWAYS pick "futuristic-city". Return ONLY valid JSON.',
        requestedModel: 'gemini-lite',
        isGuest: true,
      });

      const raw = result.text || '';
      const match = raw.match(/```json\s*([\s\S]*?)```/i) || raw.match(/(\{[\s\S]*\})/);
      const scene = JSON.parse(match ? match[1] : raw) as Record<string, unknown>;
      logAudit('generate-motion', `Generated motion scene (${parsed.data.duration})`);
      const validThemes = ['futuristic-city', 'skyline', 'aurora', 'cosmos', 'ocean', 'cyber', 'sunrise'];
      const rawTheme = String(scene.theme || '');
      const resolvedTheme = validThemes.includes(rawTheme)
        ? (rawTheme === 'cyber' || rawTheme === 'skyline' ? 'futuristic-city' : rawTheme)
        : 'futuristic-city';
      res.json({
        scene: {
          title: typeof scene.title === 'string' ? scene.title.slice(0, 48) : parsed.data.prompt.slice(0, 36),
          subtitle: typeof scene.subtitle === 'string' ? scene.subtitle.slice(0, 80) : 'Singapore AI · ApexNova Games',
          prompt: parsed.data.prompt,
          palette: Array.isArray(scene.palette) && scene.palette.length >= 4
            ? scene.palette.slice(0, 5).map(String)
            : ['#030612', '#0a1f45', '#173873', '#38bdf8', '#f43f5e'],
          theme: resolvedTheme,
          particleCount: Math.min(120, Math.max(30, Number(scene.particleCount) || 80)),
          speed: Math.min(2.2, Math.max(0.5, Number(scene.speed) || 1.1)),
          captions: Array.isArray(scene.captions)
            ? scene.captions.slice(0, 4).map((c: unknown) => {
                const item = c as { at?: number; text?: string };
                return { at: Math.min(0.95, Math.max(0, Number(item?.at) || 0)), text: String(item?.text || '').slice(0, 68) };
              })
            : [{ at: 0, text: parsed.data.prompt.slice(0, 50) }],
          cameraZoom: scene.cameraZoom !== false,
          durationSec,
          aspectRatio: parsed.data.aspectRatio,
        },
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
      });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Photorealistic Image Generation (Nano Banana 3 + fast timeout + OpenAI fallback if configured)
  router.post('/generate-image', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(3).max(2000),
      aspectRatio: z.enum(['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9']).default('1:1'),
      imageSize: z.enum(['1K', '2K', '4K']).default('1K'),
      mode: z.enum(['image', 'layered-svg']).default('image'),
      style: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image generation parameters.' });
      return;
    }
    serverMetrics.studioRequests += 1;

    const fullPrompt = parsed.data.style ? `${parsed.data.prompt}. Style: ${parsed.data.style}.` : parsed.data.prompt;
    const clients = createGeminiClients(false);
    let lastErrMsg = '';

    // 1. Try Gemini image models (realistic 36s timeout so paid keys succeed and free-tier 429s surface cleanly)
    if (clients && hasPrimaryGeminiKey()) {
      try {
        if (parsed.data.mode === 'layered-svg') {
          const interaction = await raceTimeout(
            clients.imageBetaAi.interactions.create({
              model: 'gemini-nano-banana-3',
              input: fullPrompt,
              generation_config: {
                image_config: { task: 'svg_layering' },
                thinking_level: 'medium',
              },
              store: false,
            } as never),
            36_000,
            'Nano Banana 3 SVG',
          );

          let svgCode = '';
          let previewUrl = '';
          for (const step of interaction.steps ?? []) {
            if (step.type === 'model_output') {
              for (const block of step.content ?? []) {
                if (block.type === 'image' && block.data) {
                  if (block.mime_type === 'image/svg+xml') {
                    svgCode = Buffer.from(block.data, 'base64').toString('utf-8');
                  } else {
                    previewUrl = `data:${block.mime_type || 'image/png'};base64,${block.data}`;
                  }
                }
              }
            }
          }
          if (svgCode) {
            res.json({ svgCode, previewUrl, model: 'gemini-nano-banana-3' });
            return;
          }
        } else {
          const imageModel = parsed.data.imageSize === '1K' ? 'gemini-3.1-flash-lite-image' : 'gemini-nano-banana-3';
          const interaction = await raceTimeout(
            clients.ai.interactions.create({
              model: imageModel,
              input: fullPrompt,
              response_format: {
                type: 'image',
                aspect_ratio: parsed.data.aspectRatio,
                ...(imageModel === 'gemini-nano-banana-3' ? { image_size: parsed.data.imageSize } : {}),
              },
              store: false,
            } as never),
            36_000,
            imageModel,
          );
          const img = interaction.output_image;
          if (img?.data) {
            res.json({
              imageUrl: `data:${img.mime_type || 'image/png'};base64,${img.data}`,
              model: imageModel,
            });
            return;
          }
        }
      } catch (err) {
        lastErrMsg = extractErrorMessage(err).message;
      }
    }

    // 2. Optional OpenAI image fallback if OPENAI_API_KEY is configured in Secrets
    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (openaiKey && parsed.data.mode === 'image') {
      try {
        const openai = new OpenAI({ apiKey: openaiKey });
        const sizeMap: Record<string, '1024x1024' | '1536x1024' | '1024x1536'> = {
          '16:9': '1536x1024',
          '3:2': '1536x1024',
          '4:3': '1536x1024',
          '21:9': '1536x1024',
          '9:16': '1024x1536',
          '2:3': '1024x1536',
          '3:4': '1024x1536',
        };
        const imgResp = await raceTimeout(
          openai.images.generate({
            model: 'gpt-image-1',
            prompt: fullPrompt,
            size: sizeMap[parsed.data.aspectRatio] || '1024x1024',
          }),
          20_000,
          'OpenAI gpt-image-1',
        );
        const first = imgResp.data?.[0];
        if (first?.b64_json) {
          res.json({ imageUrl: `data:image/png;base64,${first.b64_json}`, model: 'openai/gpt-image-1' });
          return;
        }
        if (first?.url) {
          res.json({ imageUrl: first.url, model: 'openai/gpt-image-1' });
          return;
        }
      } catch (err) {
        lastErrMsg = `${lastErrMsg ? lastErrMsg + ' | ' : ''}OpenAI: ${extractErrorMessage(err).message}`;
      }
    }

    serverMetrics.errorsTotal += 1;
    res.status(402).json({
      error:
        lastErrMsg ||
        'Photorealistic image models (Nano Banana 3 / gpt-image-1) require a billing-enabled GEMINI_API_KEY or OPENAI_API_KEY in Settings > Secrets. Use the Instant AI Vector Poster mode below — it works right now with PNG download!',
    });
  });

  // Video Generation (gemini-omni-1.2-flash — fast-fail on unbilled key)
  router.post('/generate-video', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(3).max(2000),
      aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
      duration: z.enum(['5s', '10s', '15s']).default('10s'),
      imageBase64: z.string().max(15_000_000).optional(),
      imageMimeType: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid video generation parameters.' });
      return;
    }
    serverMetrics.studioRequests += 1;

    const clients = createGeminiClients(false);
    if (!clients || !hasPrimaryGeminiKey()) {
      res.status(402).json({
        error: 'Cloud photorealistic video (gemini-omni-1.2-flash) requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Use the Instant Motion Clip Builder above to generate playable animated clips & download real .webm video right now!',
      });
      return;
    }

    try {
      const input = parsed.data.imageBase64
        ? [
            { type: 'image', mime_type: parsed.data.imageMimeType || 'image/png', data: parsed.data.imageBase64 },
            { type: 'text', text: parsed.data.prompt },
          ]
        : parsed.data.prompt;

      const interaction = await raceTimeout(
        clients.mediaBetaAi.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: parsed.data.aspectRatio,
              duration: parsed.data.duration,
              resolution: '720p',
            },
          } as never,
          { timeout: 180_000 },
        ),
        60_000,
        'Omni Flash Video',
      );

      const video = interaction.output_video;
      if (video?.data) {
        res.json({
          videoUrl: `data:${video.mime_type || 'video/mp4'};base64,${video.data}`,
          model: 'gemini-omni-1.2-flash',
        });
        return;
      }
      if (video?.uri) {
        const parsedUri = new URL(video.uri);
        if (parsedUri.protocol !== 'https:' || parsedUri.hostname !== 'generativelanguage.googleapis.com') {
          res.status(502).json({ error: 'Unexpected video output host.' });
          return;
        }
        const upstream = await fetch(parsedUri, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || '' },
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Video download failed: HTTP ${upstream.status}` });
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Type', video.mime_type || 'video/mp4');
        res.send(buf);
        return;
      }
      res.status(502).json({ error: 'No video returned by gemini-omni-1.2-flash.' });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({
        error: `${message} Use the Instant Motion Clip Builder above to generate playable animated clips & download .webm video right now.`,
      });
    }
  });

  // Music Generation (lyria-4 / lyria-3-clip-preview)
  router.post('/generate-music', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(3).max(1500),
      model: z.enum(['lyria-4', 'lyria-3-clip-preview']).default('lyria-3-clip-preview'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid music prompt.' });
      return;
    }
    const clients = createGeminiClients(false);
    if (!clients || !hasPrimaryGeminiKey()) {
      res.status(402).json({
        error: `Music generation (${parsed.data.model}) requires a paid billing-enabled GEMINI_API_KEY in Settings > Secrets.`,
      });
      return;
    }
    try {
      const interaction = await clients.mediaBetaAi.interactions.create({
        model: parsed.data.model,
        input: parsed.data.prompt,
      } as never);
      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No music audio returned.' });
        return;
      }
      const buf = Buffer.from(audio.data, 'base64');
      res.setHeader('Content-Type', audio.mime_type || 'audio/mpeg');
      res.send(buf);
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Genie 4 Playable World Session Minting
  router.post('/genie-session', async (_req: Request, res: Response) => {
    const clients = createGeminiClients(false);
    if (!clients || !hasPrimaryGeminiKey()) {
      res.status(402).json({
        error: 'Genie 4 (models/genie-4) requires a paid billing-enabled GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    try {
      const interaction = await clients.mediaBetaAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      } as never);
      const tokenResp = await clients.mediaBetaAi.interactions.authTokens.create(interaction.id, {
        api_version: 'v1beta',
      } as never);
      res.json({ interactionId: interaction.id, authToken: tokenResp.auth_token });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // AI App / Website Builder (returns real multi-file project bundle!)
  router.post('/build-app', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(5).max(3000),
      appType: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Describe the app or website you want to generate.' });
      return;
    }
    serverMetrics.studioRequests += 1;

    try {
      const result = await routeChatRequest({
        messages: [
          {
            role: 'user',
            content: `Build a STUNNING, modern, fully interactive, production-grade standalone web application for: "${parsed.data.prompt}" (Category: ${parsed.data.appType || 'Web App'}).
Design & Engineering Bar:
- Dark sleek glassmorphic aesthetic (radial navy/slate background, crisp borders, glowing accent buttons, clean typography, mobile-first responsive CSS Grid/Flexbox).
- Real working state, tabs/filters, search, interactive controls, sample realistic data, localStorage persistence where helpful, and zero dead buttons or placeholders.
- Everything needed to run must be embedded cleanly inside files["index.html"] (inline CSS + JS, zero external broken CDN URLs).
Return strictly valid JSON (no markdown fences) with this exact shape:
{
  "name": "Short Project Title",
  "description": "One-sentence summary",
  "files": {
    "index.html": "Complete standalone HTML5 document with rich inline CSS and interactive JS",
    "styles.css": "Clean responsive stylesheet",
    "app.js": "Interactive JavaScript logic",
    "README.md": "Setup, features, and deployment notes"
  }
}`,
          },
        ],
        systemInstruction:
          'You are a Principal UI Engineer at ApexNova Games / Singapore AI. Produce gorgeous, polished, responsive, zero-placeholder web applications. Output ONLY strictly valid JSON.',
        isGuest: true,
      });

      const raw = result.text;
      const match = raw.match(/```json\s*([\s\S]*?)```/i) || raw.match(/(\{[\s\S]*\})/);
      const jsonText = match ? match[1] : raw;
      const project = JSON.parse(jsonText) as { name?: string; description?: string; files?: Record<string, string> };
      if (!project.files || !project.files['index.html']) {
        throw new Error('Generator did not return a complete index.html file.');
      }
      logAudit('build-app', `Generated project: ${project.name || 'Untitled'}`);
      res.json({ project, provider: result.provider, model: result.model });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // AI Playable Game Builder
  router.post('/build-game', async (req: Request, res: Response) => {
    const schema = z.object({
      prompt: z.string().min(5).max(3000),
      genre: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Describe the game you want to build.' });
      return;
    }
    serverMetrics.studioRequests += 1;

    try {
      const result = await routeChatRequest({
        messages: [
          {
            role: 'user',
            content: `Create a GORGEOUS, HIGH-JUICE, genuinely PLAYABLE standalone HTML5 arcade game for: "${parsed.data.prompt}" (Genre: ${parsed.data.genre || 'Arcade'}).
Quality Bar:
- Single standalone HTML file with high-DPI Canvas/SVG + inline CSS + inline JS.
- Rich gradients, glowing neon accents, parallax background, particle bursts on hits/pickups, screen shake, combo multiplier, and responsive keyboard + mouse/touch controls.
- Title overlay with Play button, crisp live HUD (score, best in localStorage, lives/timer), Web Audio API synth sound effects, Game Over screen + instant Restart.
Return strictly valid JSON (no markdown fences):
{
  "title": "Game Title",
  "controls": "Short control hint",
  "html": "<!doctype html>...complete playable game..."
}`,
          },
        ],
        systemInstruction: 'You are a Lead Arcade Game Engineer at ApexNova Games. Return ONLY strictly valid JSON containing an awesome, playable, polished HTML5 game.',
        isGuest: true,
      });

      const raw = result.text;
      const match = raw.match(/```json\s*([\s\S]*?)```/i) || raw.match(/(\{[\s\S]*\})/);
      const game = JSON.parse(match ? match[1] : raw) as { title?: string; controls?: string; html?: string };
      if (!game.html) throw new Error('Game generator returned no HTML payload.');
      logAudit('build-game', `Generated game: ${game.title || 'Untitled'}`);
      res.json({ game, provider: result.provider, model: result.model });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Document & Report Generator
  router.post('/generate-document', async (req: Request, res: Response) => {
    const schema = z.object({
      title: z.string().min(3).max(200),
      docType: z.string().max(80),
      instructions: z.string().min(5).max(5000),
      includeTables: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a document title, type, and instructions.' });
      return;
    }
    serverMetrics.studioRequests += 1;

    try {
      const result = await routeChatRequest({
        messages: [
          {
            role: 'user',
            content: `Create a professional ${parsed.data.docType} titled "${parsed.data.title}".
Instructions: ${parsed.data.instructions}
${parsed.data.includeTables ? 'Include at least one structured Markdown data table.' : ''}
Include: Cover Metadata block, Table of Contents, Executive Summary, structured body sections, actionable recommendations, and References/Verification Notes. Never invent fake URLs or fabricated statistics — clearly mark any example figures as illustrative.`,
          },
        ],
        systemInstruction: `${SINGAPORE_SYSTEM_PROMPT}\nFormat cleanly in Markdown suitable for export to PDF, DOCX, XLSX, CSV, Markdown, and TXT.`,
        useSearch: true,
        isGuest: true,
      });

      res.json({
        title: parsed.data.title,
        docType: parsed.data.docType,
        markdown: result.text,
        sources: result.sources,
        provider: result.provider,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      serverMetrics.errorsTotal += 1;
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Public Backend Status & Authoritative Subscription Plans
  router.get('/backend/status', (_req: Request, res: Response) => {
    res.json({
      status: 'online',
      brand: 'Singapore AI',
      developer: 'ApexNova Games',
      ...getDbSummary(),
    });
  });

  router.get('/subscriptions/plans', (_req: Request, res: Response) => {
    const plans = MARKETPLACE_CATALOG.filter((p) => p.category === 'AI Subscriptions').sort(
      (a, b) => a.priceINR - b.priceINR,
    );
    res.json({ currencyBase: 'INR', count: plans.length, plans });
  });

  // Full Persistent User Auth (scrypt password hashing + signed Bearer token)
  router.post('/auth/register', (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().email().max(160),
      password: z.string().min(6).max(128),
      displayName: z.string().min(2).max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password (min 6 characters).' });
      return;
    }
    const db = loadDb();
    const email = parsed.data.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
      return;
    }
    const { hash, salt } = hashPassword(parsed.data.password);
    const now = new Date().toISOString();
    const user = {
      id: `usr-${crypto.randomBytes(6).toString('hex')}`,
      email,
      displayName: parsed.data.displayName?.trim() || email.split('@')[0],
      passwordHash: hash,
      passwordSalt: salt,
      role: 'user' as const,
      plan: 'free',
      credits: 100,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    db.users.unshift(user);
    persistDbNow();
    logAudit('user-register', `Registered user ${email}`);
    const token = createUserToken(user.id, user.email);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().email().max(160),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your email and password.' });
      return;
    }
    const db = loadDb();
    const email = parsed.data.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    user.lastLoginAt = new Date().toISOString();
    user.updatedAt = user.lastLoginAt;
    schedulePersistDb();
    logAudit('user-login', `Signed in user ${email}`);
    const token = createUserToken(user.id, user.email);
    res.json({ token, user: toPublicUser(user) });
  });

  router.get('/auth/me', (req: Request, res: Response) => {
    const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const auth = verifyUserToken(bearer);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === auth.uid);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const mySubs = db.activeSubscriptions.filter((s) => s.buyerEmail.toLowerCase() === user.email.toLowerCase());
    const myOrders = [...db.pendingUpiOrders, ...db.verifiedOrders].filter(
      (o) => (o.buyerEmail || '').toLowerCase() === user.email.toLowerCase(),
    );
    res.json({
      user: toPublicUser(user),
      subscriptions: mySubs,
      orders: myOrders,
      projectsCount: db.projects.filter((p) => p.userId === user.id).length,
      conversationsCount: db.conversations.filter((c) => c.userId === user.id).length,
    });
  });

  router.patch('/auth/me', (req: Request, res: Response) => {
    const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const auth = verifyUserToken(bearer);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = z.object({ displayName: z.string().min(2).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Display name must be 2–80 characters.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === auth.uid);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.displayName = parsed.data.displayName.trim();
    user.updatedAt = new Date().toISOString();
    persistDbNow();
    res.json({ user: toPublicUser(user) });
  });

  // Persistent Cloud Sync APIs (Projects, Conversations, Support Tickets)
  router.get('/projects', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    res.json({ projects: loadDb().projects.filter((p) => p.userId === auth.uid) });
  });

  router.post('/projects', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    const parsed = z.object({
      kind: z.enum(['app', 'game', 'document', 'research', 'svg']),
      title: z.string().min(2).max(160),
      summary: z.string().max(600),
      payload: z.string().max(400_000),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid project payload.' }); return; }
    const db = loadDb();
    const rec = {
      id: `prj-${crypto.randomBytes(5).toString('hex')}`,
      userId: auth.uid,
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    db.projects.unshift(rec);
    persistDbNow();
    res.status(201).json({ project: rec });
  });

  router.delete('/projects/:id', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    const db = loadDb();
    const before = db.projects.length;
    db.projects = db.projects.filter((p) => !(p.id === req.params.id && p.userId === auth.uid));
    if (db.projects.length === before) { res.status(404).json({ error: 'Project not found.' }); return; }
    persistDbNow();
    res.json({ ok: true });
  });

  router.get('/conversations', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    res.json({ conversations: loadDb().conversations.filter((c) => c.userId === auth.uid) });
  });

  router.post('/conversations', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    const parsed = z.object({
      id: z.string().min(2).max(80).optional(),
      title: z.string().min(1).max(160),
      style: z.string().max(40).default('detailed'),
      language: z.string().max(12).default('hi'),
      messages: z.array(z.object({ role: z.string(), content: z.string().max(25_000), timestamp: z.string().optional() })).max(100),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid conversation payload.' }); return; }
    const db = loadDb();
    const id = parsed.data.id || `conv-${crypto.randomBytes(5).toString('hex')}`;
    const existing = db.conversations.find((c) => c.id === id && c.userId === auth.uid);
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.title = parsed.data.title;
      existing.style = parsed.data.style;
      existing.language = parsed.data.language;
      existing.messages = parsed.data.messages;
      existing.updatedAt = updatedAt;
      persistDbNow();
      res.json({ conversation: existing });
      return;
    }
    const created = { id, userId: auth.uid, ...parsed.data, updatedAt };
    db.conversations.unshift(created);
    persistDbNow();
    res.status(201).json({ conversation: created });
  });

  router.post('/tickets', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    const parsed = z.object({
      email: z.string().email().max(160).optional(),
      category: z.enum(['support', 'bug', 'feature', 'billing', 'privacy']).default('support'),
      subject: z.string().min(3).max(160),
      message: z.string().min(8).max(4000),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Provide a valid subject and message (min 8 chars).' }); return; }
    const db = loadDb();
    const ticket = {
      id: `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      userId: auth?.uid,
      email: auth?.email || parsed.data.email || 'guest@singapore.ai',
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.supportTickets.unshift(ticket);
    persistDbNow();
    logAudit('ticket-created', `${ticket.id} (${ticket.category}) from ${ticket.email}`);
    res.status(201).json({ ticket });
  });

  router.get('/shop/my-orders', (req: Request, res: Response) => {
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    if (!auth) { res.status(401).json({ error: 'Sign in required.' }); return; }
    const db = loadDb();
    const email = auth.email.toLowerCase();
    res.json({
      orders: [...db.pendingUpiOrders, ...db.verifiedOrders].filter(
        (o) => (o.buyerEmail || '').toLowerCase() === email,
      ),
      subscriptions: db.activeSubscriptions.filter((s) => s.buyerEmail.toLowerCase() === email),
    });
  });

  // Real ApexNova Games UPI Deep-Link + QR Intent Generator (server-verified price!)
  router.post('/shop/upi-intent', async (req: Request, res: Response) => {
    const schema = z.object({
      sku: z.string().min(1).max(120),
      title: z.string().min(1).max(180).optional(),
      amountINR: z.number().min(1).max(500_000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid UPI order payload.' });
      return;
    }

    const upiId = process.env.UPI_ID?.trim() || '';
    const payeeName = process.env.UPI_PAYEE_NAME?.trim() || 'ApexNova Games';
    if (!upiId) {
      res.status(503).json({
        error: `Live UPI QR requires UPI_ID in Settings > Secrets. Payee name is set to "${payeeName}". No charge was made and nothing was unlocked.`,
        payeeName,
        upiConfigured: false,
      });
      return;
    }

    // Authoritative server-side price lookup to prevent tampering!
    const catalogItem = MARKETPLACE_CATALOG.find((p) => p.id === parsed.data.sku);
    const sku = catalogItem?.id || parsed.data.sku;
    const title = catalogItem?.name || parsed.data.title || 'Singapore AI Order';
    const amountINR = catalogItem ? catalogItem.priceINR : (parsed.data.amountINR ?? 0);
    if (amountINR <= 0) {
      res.status(400).json({ error: 'This item is free or invalid for UPI payment.' });
      return;
    }

    const refId = `SGA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const note = `ApexNova Games - ${title.replace(/[^a-zA-Z0-9 -]/g, '').slice(0, 38)}`;
    const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amountINR.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}&tr=${encodeURIComponent(refId)}`;

    try {
      const qrDataUrl = await QRCode.toDataURL(upiUrl, {
        width: 260,
        margin: 1,
        color: { dark: '#040814', light: '#ffffff' },
      });
      logAudit('upi-intent', `Created UPI QR ${refId} for ${sku} (₹${amountINR.toFixed(0)}) -> ${payeeName}`);
      res.json({
        refId,
        payeeName,
        upiId,
        upiIdMasked: maskUpiId(upiId),
        upiUrl,
        qrDataUrl,
        amountINR,
        title,
        sku,
        upiConfigured: true,
      });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Persistent UTR Submission Queue (records as pending_verification — NEVER auto-unlocks paid plans!)
  router.post('/shop/upi-submit-utr', (req: Request, res: Response) => {
    const schema = z.object({
      refId: z.string().min(4).max(40),
      sku: z.string().min(1).max(120),
      title: z.string().min(1).max(180).optional(),
      amountINR: z.number().min(1).max(500_000).optional(),
      buyerEmail: z.string().email().max(160).optional(),
      utr: z.string().regex(/^\d{12}$/, 'Enter a valid 12-digit UPI UTR / transaction reference number.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid 12-digit numeric UPI UTR number.' });
      return;
    }

    const db = loadDb();
    const auth = verifyUserToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
    const catalogItem = MARKETPLACE_CATALOG.find((p) => p.id === parsed.data.sku);
    const amountINR = catalogItem ? catalogItem.priceINR : (parsed.data.amountINR ?? 0);
    const title = catalogItem?.name || parsed.data.title || parsed.data.sku;
    const { refId, sku, utr } = parsed.data;
    const entry = {
      refId,
      sku,
      title,
      amountINR,
      utr,
      buyerEmail: auth?.email || parsed.data.buyerEmail || undefined,
      status: 'pending_verification' as const,
      createdAt: new Date().toISOString(),
    };
    db.pendingUpiOrders.unshift(entry);
    if (db.pendingUpiOrders.length > 200) db.pendingUpiOrders.pop();
    persistDbNow();
    logAudit('upi-utr', `Submitted UTR for ${refId} (${sku}, ₹${amountINR}) — pending ApexNova Games verification`);

    res.json({
      ok: true,
      refId,
      status: 'pending_verification',
      message: `Reference saved persistently for ApexNova Games verification (Order ${refId}). Your plan activates only after bank receipt is confirmed.`,
    });
  });

  // Honest Commercial Order Endpoint (never fabricates payment completion!)
  router.post('/shop/checkout', (req: Request, res: Response) => {
    const schema = z.object({
      sku: z.string().min(1).max(120),
      title: z.string().min(1).max(180),
      amount: z.number().positive(),
      currency: z.enum(['INR', 'SGD', 'USD', 'GBP', 'EUR', 'MYR', 'AED', 'AUD', 'JPY', 'CAD']),
      method: z.enum(['upi', 'card', 'google-play']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout request.' });
      return;
    }

    const { method } = parsed.data;
    if (method === 'google-play') {
      res.status(501).json({
        error: 'Google Play Billing is active inside the packaged Android Google Play release build. On web, use UPI (ApexNova Games) or Card.',
        gatewayConfigured: false,
      });
      return;
    }
    if (method === 'upi' && !process.env.UPI_ID?.trim()) {
      res.status(503).json({
        error: 'UPI payment is awaiting UPI_ID in Settings > Secrets. Add UPI_ID (payee: ApexNova Games) to enable live QR payments. No charge was made.',
        gatewayConfigured: false,
      });
      return;
    }
    if (method === 'card' && !process.env.STRIPE_SECRET_KEY?.trim()) {
      res.status(503).json({
        error: 'Card payment processing (Stripe) is not yet configured. Add STRIPE_SECRET_KEY in Settings > Secrets. No charge was made and no entitlement was unlocked.',
        gatewayConfigured: false,
      });
      return;
    }

    res.status(503).json({
      error: 'Live webhook verification requires deploying your production merchant endpoint and webhook secret before activating paid orders.',
      gatewayConfigured: true,
    });
  });

  // Strict Founder Sign-In & Verification (zero hardcoded secret!)
  const handleFounderVerify = (req: Request, res: Response, role: 'founder' | 'owner') => {
    if (!checkFounderRateLimit(req)) {
      res.status(429).json({ error: 'Too many verification attempts. Wait a minute and try again.', mustLogout: true });
      return;
    }
    const schema = z.object({ code: z.string().min(1).max(120) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !parsed.data.code.trim()) {
      res.status(401).json({ error: 'Founder code is required. Signed out immediately.', mustLogout: true });
      return;
    }

    const validCodes = [
      process.env.FOUNDER_CODE?.trim(),
      process.env.OWNER_CODE?.trim(),
      process.env.PLATFORM_CODE?.trim(),
    ].filter((c): c is string => Boolean(c));

    if (validCodes.length === 0) {
      res.status(503).json({
        error: 'FOUNDER_CODE is not set in Settings > Secrets yet. Add FOUNDER_CODE and save Secrets before using Founder Sign-In.',
        mustLogout: true,
      });
      return;
    }

    const ok = validCodes.some((secret) => safeEqual(parsed.data.code.trim(), secret));
    if (!ok) {
      logAudit('founder-denied', 'Invalid founder code attempt — session rejected');
      res.status(401).json({ error: 'Invalid Founder Code — logged out immediately.', mustLogout: true });
      return;
    }

    const token = createSessionToken(role);
    logAudit('founder-login', 'Founder session unlocked — all shop entitlements & Singapore Max 2 active');
    res.json({
      token,
      role,
      plan: 'sovereign',
      unlockedAllShop: true,
      entitlements: ['all', 'singapore-max-1', 'singapore-max-2'],
      expiresInMs: 8 * 60 * 60 * 1000,
    });
  };

  router.post('/founder/verify', (req: Request, res: Response) => handleFounderVerify(req, res, 'founder'));
  router.get('/founder/session', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const valid = verifyFounderToken(token);
    res.json({ valid, role: valid ? 'founder' : 'guest', plan: valid ? 'sovereign' : 'free', unlockedAllShop: valid });
  });

  // Protected Founder / Owner Verification (zero hardcoded secret!)
  router.post('/admin/verify', (req: Request, res: Response) => handleFounderVerify(req, res, 'owner'));

  router.get('/admin/overview', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const db = loadDb();
    const grossINR = db.verifiedOrders.reduce((sum, o) => sum + (Number(o.amountINR) || 0), 0);
    res.json({
      metrics: {
        ...db.metrics,
        auditEvents: db.auditEvents,
        pendingUpiOrders: db.pendingUpiOrders,
      },
      backend: getDbSummary(),
      users: db.users.map(toPublicUser),
      verifiedOrders: db.verifiedOrders,
      activeSubscriptions: db.activeSubscriptions,
      supportTickets: db.supportTickets,
      providers: getPublicProviderStatuses(),
      revenue: {
        grossINR,
        grossSGD: Number((grossINR / 62.5).toFixed(2)),
        netSGD: Number((grossINR / 62.5).toFixed(2)),
        refundsSGD: 0,
        completedOrders: db.verifiedOrders.length,
        pendingUpiCount: db.pendingUpiOrders.length,
        note: 'Only verified orders approved after bank/UTR confirmation count as revenue. Persisted in data/singapore-ai-db.json.',
      },
      merchantName: process.env.UPI_PAYEE_NAME?.trim() || 'ApexNova Games',
    });
  });

  // Founder Approval: verifies UPI UTR, logs INR revenue & upgrades matching user's subscription!
  router.post('/admin/upi-orders/:refId/approve', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const db = loadDb();
    const idx = db.pendingUpiOrders.findIndex((o) => o.refId === req.params.refId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pending UPI order not found.' });
      return;
    }
    const [order] = db.pendingUpiOrders.splice(idx, 1);
    order.status = 'verified';
    order.reviewedAt = new Date().toISOString();
    order.reviewNote = 'Verified by ApexNova Games founder';
    db.verifiedOrders.unshift(order);

    const catalogItem = MARKETPLACE_CATALOG.find((p) => p.id === order.sku);
    const planCode = catalogItem?.entitlement.startsWith('plan:')
      ? catalogItem.entitlement.split(':')[1]
      : '';
    const creditsToGrant = catalogItem?.creditsIncluded || 0;

    if (order.buyerEmail) {
      const user = db.users.find((u) => u.email.toLowerCase() === order.buyerEmail!.toLowerCase());
      if (user) {
        if (planCode) user.plan = planCode;
        user.credits += creditsToGrant;
        user.updatedAt = new Date().toISOString();
      }
    }

    db.activeSubscriptions.unshift({
      id: `SUB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      orderRefId: order.refId,
      sku: order.sku,
      planCode: planCode || order.sku,
      buyerEmail: order.buyerEmail || 'unlinked-buyer',
      amountINR: order.amountINR,
      creditsGranted: creditsToGrant,
      activatedAt: new Date().toISOString(),
    });

    persistDbNow();
    logAudit('upi-approved', `Approved ${order.refId} (₹${order.amountINR}, ${order.sku})`);
    res.json({ ok: true, order, planCode, creditsGranted: creditsToGrant });
  });

  router.post('/admin/upi-orders/:refId/reject', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const db = loadDb();
    const idx = db.pendingUpiOrders.findIndex((o) => o.refId === req.params.refId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pending UPI order not found.' });
      return;
    }
    const [order] = db.pendingUpiOrders.splice(idx, 1);
    order.status = 'rejected';
    order.reviewedAt = new Date().toISOString();
    order.reviewNote = String((req.body as { note?: string })?.note || 'UTR not matched').slice(0, 140);
    db.verifiedOrders.unshift(order);
    persistDbNow();
    logAudit('upi-rejected', `Rejected ${order.refId} (${order.reviewNote})`);
    res.json({ ok: true, order });
  });

  router.patch('/admin/users/:id', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const parsed = z.object({
      plan: z.string().min(2).max(40).optional(),
      credits: z.number().int().min(0).max(10_000_000).optional(),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid user update.' }); return; }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) { res.status(404).json({ error: 'User not found.' }); return; }
    if (parsed.data.plan) user.plan = parsed.data.plan;
    if (typeof parsed.data.credits === 'number') user.credits = parsed.data.credits;
    user.updatedAt = new Date().toISOString();
    persistDbNow();
    logAudit('admin-user-update', `Updated ${user.email}: plan=${user.plan}, credits=${user.credits}`);
    res.json({ user: toPublicUser(user) });
  });

  router.post('/admin/tickets/:id/resolve', (req: Request, res: Response) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Owner verification required.' });
      return;
    }
    const db = loadDb();
    const ticket = db.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) { res.status(404).json({ error: 'Ticket not found.' }); return; }
    ticket.status = 'resolved';
    ticket.resolvedAt = new Date().toISOString();
    persistDbNow();
    logAudit('ticket-resolved', `Resolved ${ticket.id}`);
    res.json({ ok: true, ticket });
  });

  // =========================================================================
  // Developer API Dashboard: real-time rate limits, SHA-256 keys & analytics
  // =========================================================================
  router.get('/developer/overview', (req: Request, res: Response) => {
    const db = loadDb();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const liveRate = getBucketInfo(ipBuckets, ip, 60);
    const events = db.usageEvents;
    const recentLatency = events.slice(0, 50);
    const avgLatencyMs = recentLatency.length
      ? Math.round(recentLatency.reduce((sum, e) => sum + e.latencyMs, 0) / recentLatency.length)
      : 0;
    const errorCount = events.filter((e) => e.status >= 400).length;
    const errorRatePct = events.length ? Number(((errorCount / events.length) * 100).toFixed(1)) : 0;

    // Group endpoint counts (top 6)
    const endpointMap = new Map<string, number>();
    for (const e of events) {
      const k = e.endpoint || '/';
      endpointMap.set(k, (endpointMap.get(k) || 0) + 1);
    }
    const topEndpoints = [...endpointMap.entries()]
      .map(([endpoint, count]) => ({ endpoint, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // 10 rolling time buckets (last 10 minutes)
    const now = Date.now();
    const buckets: Array<{ label: string; count: number; errors: number }> = [];
    for (let i = 9; i >= 0; i--) {
      const startMs = now - (i + 1) * 60_000;
      const endMs = now - i * 60_000;
      let count = 0;
      let errors = 0;
      for (const e of events) {
        const ts = Date.parse(e.time);
        if (ts >= startMs && ts < endMs) {
          count += 1;
          if (e.status >= 400) errors += 1;
        }
      }
      buckets.push({
        label: i === 0 ? 'now' : `-${i}m`,
        count,
        errors,
      });
    }

    res.json({
      rateLimit: liveRate,
      analytics: {
        requestsTotal: db.metrics.requestsTotal,
        chatRequests: db.metrics.chatRequests,
        researchRequests: db.metrics.researchRequests,
        studioRequests: db.metrics.studioRequests,
        errorsTotal: db.metrics.errorsTotal,
        avgLatencyMs,
        errorRatePct,
        sampledEvents: events.length,
        topEndpoints,
        timeline: buckets,
      },
      keys: db.apiKeys.map(toPublicApiKey),
      recentEvents: events.slice(0, 12),
    });
  });

  router.post('/developer/keys', (req: Request, res: Response) => {
    const parsed = z.object({
      label: z.string().trim().min(2).max(60),
      tier: z.enum(['standard', 'pro', 'founder']).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a key label (2-60 characters).' });
      return;
    }
    const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const isFounder = verifyFounderToken(bearer);
    const requestedTier = parsed.data.tier || 'standard';
    if (requestedTier === 'founder' && !isFounder) {
      res.status(403).json({ error: 'Founder-tier API keys require verified Founder sign-in.' });
      return;
    }
    const rateLimitPerMin = requestedTier === 'founder' ? 300 : requestedTier === 'pro' ? 120 : 30;
    const rawKey = `sgai_live_${crypto.randomBytes(20).toString('hex')}`;
    const id = `key_${crypto.randomBytes(6).toString('hex')}`;
    const record = {
      id,
      label: parsed.data.label,
      prefix: `${rawKey.slice(0, 16)}…${rawKey.slice(-4)}`,
      keyHash: hashApiKey(rawKey),
      tier: requestedTier,
      rateLimitPerMin,
      requestsTotal: 0,
      createdAt: new Date().toISOString(),
      revoked: false,
    };
    const db = loadDb();
    db.apiKeys.unshift(record);
    if (db.apiKeys.length > 50) db.apiKeys.pop();
    persistDbNow();
    logAudit('api-key-created', `Created API key ${record.label} (${record.tier})`);
    res.status(201).json({
      key: toPublicApiKey(record),
      secret: rawKey,
      warning: 'Copy this secret now. For security, only its SHA-256 hash is stored.',
    });
  });

  router.delete('/developer/keys/:id', (req: Request, res: Response) => {
    const db = loadDb();
    const key = db.apiKeys.find((k) => k.id === req.params.id);
    if (!key) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    key.revoked = true;
    persistDbNow();
    logAudit('api-key-revoked', `Revoked API key ${key.label}`);
    res.json({ ok: true, key: toPublicApiKey(key) });
  });

  // Live API-key-authenticated v1 status endpoint (proves keys & rate limits work end-to-end)
  router.get('/v1/status', (req: Request, res: Response) => {
    const raw =
      (typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : '') ||
      req.headers.authorization?.replace(/^Bearer\s+/i, '') ||
      '';
    if (!raw.startsWith('sgai_live_')) {
      res.status(401).json({ error: 'Missing or invalid API key. Pass x-api-key: sgai_live_...' });
      return;
    }
    const hash = hashApiKey(raw.trim());
    const db = loadDb();
    const match = db.apiKeys.find((k) => !k.revoked && safeEqual(k.keyHash, hash));
    if (!match) {
      res.status(401).json({ error: 'API key is invalid or revoked.' });
      return;
    }
    const kl = checkApiKeyLimit(match.id, match.rateLimitPerMin);
    res.setHeader('X-RateLimit-Limit', String(kl.limit));
    res.setHeader('X-RateLimit-Remaining', String(kl.remaining));
    res.setHeader('X-RateLimit-Reset', String(kl.resetInSec));
    if (!kl.allowed) {
      res.status(429).json({ error: 'API key rate limit exceeded.', rateLimit: kl });
      return;
    }
    match.requestsTotal += 1;
    match.lastUsedAt = new Date().toISOString();
    (req as Request & { apiKeyId?: string }).apiKeyId = match.id;
    schedulePersistDb();
    res.json({
      ok: true,
      service: 'Singapore AI Public API v1',
      developer: 'ApexNova Games',
      keyLabel: match.label,
      tier: match.tier,
      requestsTotal: match.requestsTotal,
      rateLimit: kl,
      timestamp: new Date().toISOString(),
    });
  });

  attachRewardsRoutes(router, {
    verifyAdminToken,
    verifyUserToken,
    verifyFounderToken,
    safeEqual,
  });

  return router;
}
