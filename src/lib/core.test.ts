import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMoney,
  formatMoneyFromINR,
  sanitizeFilename,
  escapeCsvCell,
  cosineSimilarity,
  calculateCreditCost,
  extractMarkdownTables,
} from './coreUtils';
import { MARKETPLACE_CATALOG, SHOP_CATEGORIES, searchMarketplace } from './marketplace';

test('formatMoney converts SGD, USD, INR accurately', () => {
  assert.equal(formatMoney(0, 'SGD'), 'Free');
  assert.equal(formatMoney(10, 'SGD'), 'S$10.00');
  assert.equal(formatMoney(10, 'USD'), 'US$7.40');
  assert.equal(formatMoney(10, 'INR'), '₹625');
});

test('formatMoneyFromINR preserves exact INR prices and converts globally', () => {
  assert.equal(formatMoneyFromINR(0, 'INR'), 'Free');
  assert.equal(formatMoneyFromINR(50, 'INR'), '₹50');
  assert.equal(formatMoneyFromINR(8000, 'INR'), '₹8,000');
  assert.match(formatMoneyFromINR(50, 'SGD'), /^S\$/);
  assert.match(formatMoneyFromINR(8000, 'USD'), /^US\$/);
});

test('sanitizeFilename removes unsafe characters', () => {
  assert.equal(sanitizeFilename('Singapore Report: 2026/Q4!'), 'singapore-report-2026-q4');
  assert.equal(sanitizeFilename('   '), 'singapore-ai-export');
});

test('escapeCsvCell handles commas and quotes', () => {
  assert.equal(escapeCsvCell('Marina Bay'), 'Marina Bay');
  assert.equal(escapeCsvCell('Lion, "City"'), '"Lion, ""City"""');
});

test('cosineSimilarity computes exact similarity scores', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
});

test('calculateCreditCost returns positive costs per action', () => {
  assert.equal(calculateCreditCost('chat'), 1);
  assert.ok(calculateCreditCost('video') > calculateCreditCost('image'));
  assert.ok(calculateCreditCost('game') > calculateCreditCost('chat'));
});

test('extractMarkdownTables parses structured tables', () => {
  const md = `
| Hub | Focus |
| --- | --- |
| one-north | AI & Biotech |
| Marina Bay | Finance |
`;
  const tables = extractMarkdownTables(md);
  assert.equal(tables.length, 1);
  assert.equal(tables[0].length, 3);
  assert.equal(tables[0][1][0], 'one-north');
});

test('marketplace catalog contains 1,000+ unique valid products across all 8 categories and ₹25-₹8000 subs', () => {
  assert.ok(MARKETPLACE_CATALOG.length >= 1000, `Expected >=1000 SKUs, got ${MARKETPLACE_CATALOG.length}`);
  const ids = new Set(MARKETPLACE_CATALOG.map((p) => p.id));
  assert.equal(ids.size, MARKETPLACE_CATALOG.length, 'Product IDs must be unique');
  for (const cat of SHOP_CATEGORIES) {
    assert.ok(
      MARKETPLACE_CATALOG.some((p) => p.category === cat),
      `Missing items in category ${cat}`,
    );
  }
  const monthlyPaid = MARKETPLACE_CATALOG.filter((p) => p.category === 'AI Subscriptions' && p.billing === 'monthly' && p.priceINR > 0);
  assert.ok(monthlyPaid.length >= 12, `Expected >=12 paid monthly tiers, got ${monthlyPaid.length}`);
  assert.equal(Math.min(...monthlyPaid.map((p) => p.priceINR)), 25);
  assert.equal(Math.max(...monthlyPaid.map((p) => p.priceINR)), 8000);
});

test('searchMarketplace filters by query, category, and sorts properly', () => {
  const subs = searchMarketplace(MARKETPLACE_CATALOG, '', 'AI Subscriptions', 'price-asc');
  assert.ok(subs.length >= 10);
  assert.ok(subs[0].priceINR <= subs[1].priceINR);

  const fintech = searchMarketplace(MARKETPLACE_CATALOG, 'FinTech', 'all', 'name');
  assert.ok(fintech.length > 0);
  assert.ok(fintech.every((p) => `${p.name} ${p.description} ${p.id} ${p.tags.join(' ')}`.toLowerCase().includes('fintech')));
});

test('extractCodeBlocks extracts typed snippets for ZIP export', async () => {
  const { extractCodeBlocks } = await import('./exportDoc');
  const sample = 'Here is code:\n```ts\nconst x = 1;\n```\nAnd CSS:\n```css\nbody { margin: 0; }\n```';
  const blocks = extractCodeBlocks(sample);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].filename, 'snippet-1.ts');
  assert.equal(blocks[1].filename, 'snippet-2.css');
  assert.equal(blocks[0].code, 'const x = 1;');
});

test('rewards catalog has 250+ unique real rewards across all categories with zero duplicates', async () => {
  const { REWARDS_CATALOG, REWARD_CATEGORIES, searchRewards } = await import('./rewardsCatalog');
  assert.ok(REWARDS_CATALOG.length >= 250, `Expected >=250 rewards, got ${REWARDS_CATALOG.length}`);
  const ids = new Set(REWARDS_CATALOG.map((r) => r.id));
  assert.equal(ids.size, REWARDS_CATALOG.length, 'Reward IDs must be strictly unique');
  for (const cat of REWARD_CATEGORIES) {
    if (cat.id === 'all') continue;
    assert.ok(REWARDS_CATALOG.some((r) => r.category === cat.id), `Missing reward category ${cat.id}`);
  }
  const themes = searchRewards({ query: '', category: 'themes' });
  assert.equal(themes.length, 6);
  assert.ok(themes.every((t) => t.actionKind === 'apply_theme' && Boolean(t.actionPayload.themeSkin)));
});

test('biomes dataset contains authentic Singapore habitats and wildlife with valid https links', async () => {
  const { SINGAPORE_BIOMES, SINGAPORE_WILDLIFE } = await import('./biomesData');
  assert.equal(SINGAPORE_BIOMES.length, 6);
  assert.ok(SINGAPORE_WILDLIFE.length >= 16);
  for (const b of SINGAPORE_BIOMES) {
    assert.ok(b.mapsUrl.startsWith('https://'));
    assert.ok(b.nparksUrl.startsWith('https://'));
  }
});

test('rewards logic enforces duplicate check-in prevention, streaks, expiry, and daily caps', async () => {
  const {
    DAILY_AD_REWARD_CAP,
    computeCheckInReward,
    isRewardExpired,
    computeExpiryIso,
    canClaimRewardToday,
    canClaimAdRewardToday,
  } = await import('./rewardsLogic');

  const day1 = Date.parse('2026-12-27T10:00:00Z');
  const first = computeCheckInReward(null, 0, day1);
  assert.equal(first.allowed, true);
  assert.equal(first.newStreak, 1);
  assert.equal(first.xpEarned, 25);

  const dup = computeCheckInReward(first.today, first.newStreak, day1 + 3600_000);
  assert.equal(dup.allowed, false);
  assert.equal(dup.xpEarned, 0);

  const day2 = day1 + 24 * 3600_000;
  const streak2 = computeCheckInReward(first.today, first.newStreak, day2);
  assert.equal(streak2.allowed, true);
  assert.equal(streak2.newStreak, 2);
  assert.equal(streak2.xpEarned, 30);

  const resetStreak = computeCheckInReward('2026-12-20', 5, day1);
  assert.equal(resetStreak.newStreak, 1);

  assert.equal(isRewardExpired(null, day1), false);
  const exp = computeExpiryIso(2, day1);
  assert.equal(isRewardExpired(exp, day1 + 3600_000), false);
  assert.equal(isRewardExpired(exp, day1 + 3 * 3600_000), true);

  assert.equal(canClaimRewardToday('2026-12-27', { r1: 1 }, 'r1', 1, day1).allowed, false);
  assert.equal(canClaimRewardToday('2026-12-26', { r1: 5 }, 'r1', 1, day1).allowed, true);

  assert.equal(canClaimAdRewardToday('2026-12-27', DAILY_AD_REWARD_CAP, DAILY_AD_REWARD_CAP, day1).allowed, false);
  assert.equal(canClaimAdRewardToday('2026-12-27', 2, DAILY_AD_REWARD_CAP, day1).remaining, 3);
});

test('platform policy excludes AdSense on Android and iOS builds', async () => {
  const { getPlatformPolicySummary } = await import('./platform');
  assert.match(getPlatformPolicySummary('web').adsenseStatus, /ca-pub-3576465233830947/);
  assert.match(getPlatformPolicySummary('android').adsenseStatus, /Excluded/);
  assert.match(getPlatformPolicySummary('ios').adsenseStatus, /Excluded/);
});

