import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  role: 'user' | 'founder';
  plan: string;
  credits: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'founder';
  plan: string;
  credits: number;
  createdAt: string;
  lastLoginAt: string;
}

export interface UpiOrderRecord {
  refId: string;
  sku: string;
  title: string;
  amountINR: number;
  utr: string;
  buyerEmail?: string;
  status: 'pending_verification' | 'verified' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface VerifiedSubscriptionRecord {
  id: string;
  orderRefId: string;
  sku: string;
  planCode: string;
  buyerEmail: string;
  amountINR: number;
  creditsGranted: number;
  activatedAt: string;
}

export interface SavedProjectRecord {
  id: string;
  userId: string;
  kind: 'app' | 'game' | 'document' | 'research' | 'svg';
  title: string;
  summary: string;
  payload: string;
  createdAt: string;
}

export interface SavedConversationRecord {
  id: string;
  userId: string;
  title: string;
  style: string;
  language: string;
  messages: Array<{ role: string; content: string; timestamp?: string }>;
  updatedAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId?: string;
  email: string;
  category: 'support' | 'bug' | 'feature' | 'billing' | 'privacy';
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditRecord {
  time: string;
  action: string;
  detail: string;
}

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  keyHash: string;
  tier: 'standard' | 'pro' | 'founder';
  rateLimitPerMin: number;
  requestsTotal: number;
  createdAt: string;
  lastUsedAt?: string;
  revoked: boolean;
}

export interface PublicApiKey {
  id: string;
  label: string;
  prefix: string;
  tier: 'standard' | 'pro' | 'founder';
  rateLimitPerMin: number;
  requestsTotal: number;
  createdAt: string;
  lastUsedAt?: string;
  revoked: boolean;
}

export interface UsageEventRecord {
  time: string;
  endpoint: string;
  method: string;
  status: number;
  latencyMs: number;
  apiKeyId?: string;
}

export interface UnlockedRewardEntry {
  rewardId: string;
  title: string;
  category: string;
  grantedAt: string;
  expiresAt: string | null;
  source: 'xp' | 'checkin' | 'rewarded_ad' | 'founder';
  usedCount: number;
  lastUsedAt?: string;
}

export interface RewardHistoryEntry {
  id: string;
  time: string;
  action: 'checkin' | 'earned_xp' | 'redeemed' | 'ad_reward' | 'used' | 'expired' | 'ad_rejected';
  rewardId?: string;
  detail: string;
  xpDelta?: number;
}

export interface RewardAccountRecord {
  accountId: string;
  email?: string;
  xp: number;
  totalXpEarned: number;
  bonusCredits: number;
  streakDays: number;
  lastCheckInDate: string | null; // YYYY-MM-DD (UTC)
  adRewardsDate: string | null;   // YYYY-MM-DD (UTC)
  adRewardsToday: number;
  dailyClaimsDate: string | null;
  dailyClaimsByReward: Record<string, number>;
  activeThemeSkin: string;
  equippedBadge: string | null;
  unlocked: UnlockedRewardEntry[];
  history: RewardHistoryEntry[];
  redeemedNonces: string[];
  updatedAt: string;
}

export interface RewardChallengeRecord {
  nonce: string;
  accountId: string;
  rewardId: string;
  platform: 'web' | 'android' | 'ios' | 'other';
  status: 'issued' | 'claimed' | 'rejected' | 'expired';
  createdAt: string;
  expiresAt: string;
  claimedAt?: string;
}

export interface MonetisationEventRecord {
  id: string;
  time: string;
  platform: 'web' | 'android' | 'ios' | 'other';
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
    | 'reward_expired';
  placement?: string;
  detail?: string;
}

export interface DatabaseSchema {
  version: number;
  createdAt: string;
  updatedAt: string;
  metrics: {
    requestsTotal: number;
    chatRequests: number;
    researchRequests: number;
    studioRequests: number;
    errorsTotal: number;
  };
  users: UserRecord[];
  pendingUpiOrders: UpiOrderRecord[];
  verifiedOrders: UpiOrderRecord[];
  activeSubscriptions: VerifiedSubscriptionRecord[];
  projects: SavedProjectRecord[];
  conversations: SavedConversationRecord[];
  supportTickets: SupportTicketRecord[];
  auditEvents: AuditRecord[];
  apiKeys: ApiKeyRecord[];
  usageEvents: UsageEventRecord[];
  rewardAccounts: RewardAccountRecord[];
  rewardChallenges: RewardChallengeRecord[];
  monetisationEvents: MonetisationEventRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'singapore-ai-db.json');

function defaultDb(): DatabaseSchema {
  const now = new Date().toISOString();
  return {
    version: 4,
    createdAt: now,
    updatedAt: now,
    metrics: {
      requestsTotal: 0,
      chatRequests: 0,
      researchRequests: 0,
      studioRequests: 0,
      errorsTotal: 0,
    },
    users: [],
    pendingUpiOrders: [],
    verifiedOrders: [],
    activeSubscriptions: [],
    projects: [],
    conversations: [],
    supportTickets: [],
    auditEvents: [],
    apiKeys: [],
    usageEvents: [],
    rewardAccounts: [],
    rewardChallenges: [],
    monetisationEvents: [],
  };
}

let cachedDb: DatabaseSchema | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  try {
    ensureDir();
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const base = defaultDb();
      cachedDb = {
        ...base,
        ...parsed,
        version: 4,
        metrics: { ...base.metrics, ...(parsed.metrics || {}) },
        users: Array.isArray(parsed.users) ? parsed.users : [],
        pendingUpiOrders: Array.isArray(parsed.pendingUpiOrders) ? parsed.pendingUpiOrders : [],
        verifiedOrders: Array.isArray(parsed.verifiedOrders) ? parsed.verifiedOrders : [],
        activeSubscriptions: Array.isArray(parsed.activeSubscriptions) ? parsed.activeSubscriptions : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets : [],
        auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
        apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
        usageEvents: Array.isArray(parsed.usageEvents) ? parsed.usageEvents : [],
        rewardAccounts: Array.isArray(parsed.rewardAccounts) ? parsed.rewardAccounts : [],
        rewardChallenges: Array.isArray(parsed.rewardChallenges) ? parsed.rewardChallenges : [],
        monetisationEvents: Array.isArray(parsed.monetisationEvents) ? parsed.monetisationEvents : [],
      };
      return cachedDb;
    }
  } catch {
    // Recover cleanly with fresh default store if unreadable
  }
  cachedDb = defaultDb();
  persistDbNow();
  return cachedDb;
}

export function persistDbNow() {
  if (!cachedDb) return;
  try {
    ensureDir();
    cachedDb.updatedAt = new Date().toISOString();
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cachedDb, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_FILE);
  } catch {
    // Keep serving from memory if filesystem is read-only
  }
}

export function schedulePersistDb() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    persistDbNow();
  }, 350);
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    plan: u.plan,
    credits: u.credits,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

export function recordAudit(action: string, detail: string) {
  const db = loadDb();
  db.auditEvents.unshift({
    time: new Date().toISOString(),
    action,
    detail: detail.slice(0, 180),
  });
  if (db.auditEvents.length > 120) db.auditEvents.pop();
  schedulePersistDb();
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function toPublicApiKey(k: ApiKeyRecord): PublicApiKey {
  return {
    id: k.id,
    label: k.label,
    prefix: k.prefix,
    tier: k.tier,
    rateLimitPerMin: k.rateLimitPerMin,
    requestsTotal: k.requestsTotal,
    createdAt: k.createdAt,
    lastUsedAt: k.lastUsedAt,
    revoked: k.revoked,
  };
}

export function recordUsageEvent(evt: UsageEventRecord) {
  const db = loadDb();
  db.usageEvents.unshift(evt);
  if (db.usageEvents.length > 200) db.usageEvents.pop();
  schedulePersistDb();
}

export function recordMonetisationEvent(evt: Omit<MonetisationEventRecord, 'id' | 'time'>) {
  const db = loadDb();
  db.monetisationEvents.unshift({
    id: `me_${crypto.randomBytes(5).toString('hex')}`,
    time: new Date().toISOString(),
    platform: evt.platform,
    event: evt.event,
    placement: evt.placement?.slice(0, 80),
    detail: evt.detail?.slice(0, 200),
  });
  if (db.monetisationEvents.length > 500) db.monetisationEvents.pop();
  schedulePersistDb();
}

export function getDbSummary() {
  const db = loadDb();
  const revenueINR = db.verifiedOrders.reduce((sum, o) => sum + (Number(o.amountINR) || 0), 0);
  return {
    storage: 'persistent-json-file',
    dbVersion: db.version,
    createdAt: db.createdAt,
    updatedAt: db.updatedAt,
    counts: {
      users: db.users.length,
      pendingUpiOrders: db.pendingUpiOrders.length,
      verifiedOrders: db.verifiedOrders.length,
      activeSubscriptions: db.activeSubscriptions.length,
      projects: db.projects.length,
      conversations: db.conversations.length,
      openTickets: db.supportTickets.filter((t) => t.status === 'open').length,
      auditEvents: db.auditEvents.length,
      apiKeys: db.apiKeys.filter((k) => !k.revoked).length,
    },
    revenueINR,
  };
}
