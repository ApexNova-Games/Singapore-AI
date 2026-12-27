import type { ShopProduct } from '../types';

export const SHOP_CATEGORIES: ShopProduct['category'][] = [
  'AI Subscriptions',
  'AI Credits',
  'Creative Tools',
  'Development Tools',
  'Research Tools',
  'Professional Packages',
  'Digital Add-ons',
  'Enterprise Products',
];

const INR_PER_SGD = 62.5;
const toSGD = (inr: number) => Number((inr / INR_PER_SGD).toFixed(2));

// Builds a 100% honest, transparent ApexNova Games / Singapore AI catalog.
// Every subscription (₹0 Starter, then ₹50 → ₹8,000 INR/month) lists ONLY capabilities
// the platform actually delivers right now — no fake reviews, fake sales, or fake unlocks.
// Items that depend on a billing-enabled media API key explicitly disclose that requirement.
export function buildMarketplaceCatalog(): ShopProduct[] {
  const items: ShopProduct[] = [];

  // A. Subscriptions: ₹0 Starter + 12 paid tiers from ₹50 INR up to ₹8,000 INR/month (plus Annual = 10x monthly)
  const tiers: Array<{
    code: string;
    name: string;
    monthlyINR: number;
    credits: number;
    featured?: boolean;
    badge?: string;
    ent: string;
    deliverableNow: string[];
    honestNote?: string;
  }> = [
    {
      code: 'starter',
      name: 'Starter',
      monthlyINR: 0,
      credits: 100,
      ent: 'Free forever guest access with Singapore Auto chat, live Wikipedia/Maps/YouTube/Image references, Hindi + 4 languages, SVG/Motion studios, and local exports.',
      deliverableNow: ['Singapore Auto AI chat', 'Live Maps/Videos/Images/Sites refs', 'Instant SVG & Motion Clip export', 'Local Markdown/PDF/TXT export'],
    },
    {
      code: 'nano',
      name: 'Nano',
      monthlyINR: 25,
      credits: 150,
      featured: true,
      ent: 'Ultra-affordable ₹25 starter subscription: extra daily AI credits, saved Studio drafts, and priority Hindi/EN/ZH/MS/TA responses.',
      deliverableNow: ['150 monthly AI credits', 'Fast Singapore Auto routing', 'SVG Poster downloads (PNG/SVG)', '3 saved Studio projects'],
    },
    {
      code: 'lite',
      name: 'Micro Lite',
      monthlyINR: 50,
      credits: 350,
      ent: 'Pocket-friendly monthly pack: higher daily chat quota, saved project slots, and priority Hindi/EN/ZH/MS/TA translations.',
      deliverableNow: ['350 monthly AI credits', 'Fast Singapore Auto routing', 'SVG Poster & Vector PNG exports', '5 saved Studio projects'],
    },
    {
      code: 'basic',
      name: 'Basic',
      monthlyINR: 99,
      credits: 800,
      ent: 'Everyday learner & traveler plan with expanded research summaries, structured Markdown/PDF document exports, and Motion Clip builder.',
      deliverableNow: ['800 monthly AI credits', 'Grounded web research briefs', 'DOCX/PDF/XLSX/CSV exports', 'Animated Motion Clip (.webm)'],
    },
    {
      code: 'student',
      name: 'Student',
      monthlyINR: 149,
      credits: 1400,
      ent: 'Designed for exams, study notes, coding help, and academic report generation with rich source links and citations.',
      deliverableNow: ['1,400 monthly AI credits', 'Academic & Study mode prompts', 'Citation & official portal lookup', 'Code explanation & App previews'],
    },
    {
      code: 'plus',
      name: 'Plus',
      monthlyINR: 249,
      credits: 2500,
      featured: true,
      ent: 'Balanced personal creator tier with larger App Builder & Game Studio allowances plus high-resolution SVG-to-PNG exports.',
      deliverableNow: ['2,500 monthly AI credits', 'App & Website Builder (ZIP export)', 'HTML5 Game Studio builder', '2K SVG-to-PNG visual export'],
    },
    {
      code: 'creator',
      name: 'Creator',
      monthlyINR: 399,
      credits: 4500,
      ent: 'Built for content creators: faster studio queues, poster/storyboard SVG packs, motion graphics clips with .webm export, and multi-language copy.',
      deliverableNow: ['4,500 monthly AI credits', 'Vector poster & brand SVG studio', 'Motion Clip .webm video recorder', 'Multilingual social copywriting'],
    },
    {
      code: 'pro',
      name: 'Pro',
      monthlyINR: 599,
      credits: 7500,
      featured: true,
      ent: 'Professional multi-model workflow with priority failover across Gemini, OpenRouter & OpenAI (when configured in Secrets) and bulk document generation.',
      deliverableNow: ['7,500 monthly AI credits', 'Multi-provider failover routing', 'Deep structured report exports', 'Full HTML5 game & app bundles'],
    },
    {
      code: 'studio',
      name: 'Studio',
      monthlyINR: 999,
      credits: 14000,
      ent: 'Heavy creative & dev capacity for solo studios crafting apps, HTML5 games for itch.io, SVG brand kits, and client reports.',
      deliverableNow: ['14,000 monthly AI credits', 'Unlimited local SVG layer editing', 'Priority App & Game Studio runs', 'Client-ready DOCX/XLSX/PDF packs'],
    },
    {
      code: 'premium',
      name: 'Premium',
      monthlyINR: 1499,
      credits: 24000,
      featured: true,
      ent: 'High-throughput commercial workspace with priority routing, extended context research synthesis, and priority email/ticket support.',
      deliverableNow: ['24,000 monthly AI credits', 'Priority multi-model synthesis', 'Extended research dossier exports', 'Commercial deliverable rights'],
    },
    {
      code: 'ultra',
      name: 'Ultra',
      monthlyINR: 2499,
      credits: 45000,
      ent: 'Power-user tier combining high studio generation quotas, Decisions API rubric scoring, and semantic embedding search.',
      deliverableNow: ['45,000 monthly AI credits', 'Decisions API scoring & routing', 'Semantic cosine search workspace', 'Priority SVG/Motion generation'],
      honestNote: 'Photorealistic Nano Banana 3 / Omni Flash video require a billing-enabled media API key on the server.',
    },
    {
      code: 'business',
      name: 'Business',
      monthlyINR: 3999,
      credits: 80000,
      ent: 'For small businesses and agencies producing Singapore market briefs, multi-language customer docs, web apps, and interactive demos.',
      deliverableNow: ['80,000 monthly AI credits', 'Commercial agency usage rights', '10-domain Singapore research packs', 'Centralized audit log summary'],
      honestNote: 'Photorealistic video/image cloud models require billing-enabled server API keys.',
    },
    {
      code: 'enterprise',
      name: 'Enterprise',
      monthlyINR: 5999,
      credits: 150000,
      ent: 'Organisation-scale quota with dedicated governance checklists, custom workflow presets, and onboarding support from ApexNova Games.',
      deliverableNow: ['150,000 monthly AI credits', 'Enterprise governance checklists', 'Bulk document & ZIP exports', 'Direct founder support queue'],
      honestNote: 'Paid external media API usage (Nano Banana 3 / Omni Flash / Lyria) is billed separately if enabled.',
    },
    {
      code: 'sovereign',
      name: 'Sovereign',
      monthlyINR: 8000,
      credits: 300000,
      featured: true,
      badge: 'MAX 1',
      ent: 'Top subscription tier — unlocks Singapore Max 1 (multi-model ensemble fusion combining available configured providers), maximum studio capacity, and VIP ApexNova Games support.',
      deliverableNow: ['Unlocks Singapore Max 1 fusion', '300,000 monthly AI credits', 'Priority all-studio capacity', 'VIP ApexNova Games support'],
      honestNote: 'Singapore Max 2 remains exclusive to verified Founder accounts. Cloud photorealistic media requires billing-enabled API keys.',
    },
  ];

  for (const t of tiers) {
    items.push({
      id: `sub-${t.code}-monthly`,
      name: `Singapore AI ${t.name} (Monthly)`,
      category: 'AI Subscriptions',
      description: t.ent,
      priceINR: t.monthlyINR,
      priceSGD: toSGD(t.monthlyINR),
      billing: 'monthly',
      entitlement: `plan:${t.code}`,
      creditsIncluded: t.credits,
      featured: t.featured,
      availability: 'ready-after-gateway',
      deliverableNow: t.deliverableNow,
      honestNote: t.honestNote,
      tags: ['subscription', t.code, 'monthly', t.badge?.toLowerCase() || 'plan'],
    });
    if (t.monthlyINR > 0) {
      const annualINR = t.monthlyINR * 10; // 2 months free
      items.push({
        id: `sub-${t.code}-annual`,
        name: `Singapore AI ${t.name} (Annual — 2 months free)`,
        category: 'AI Subscriptions',
        description: `${t.ent} Billed once yearly (save 2 months).`,
        priceINR: annualINR,
        priceSGD: toSGD(annualINR),
        billing: 'annual',
        entitlement: `plan:${t.code}:annual`,
        creditsIncluded: t.credits * 12,
        featured: t.code === 'plus',
        availability: 'ready-after-gateway',
        deliverableNow: t.deliverableNow,
        honestNote: t.honestNote,
        tags: ['subscription', t.code, 'annual'],
      });
    }
  }

  // B. AI Credit Packs (honestly labeled by which models actually run today)
  const creditTypes = [
    {
      key: 'universal',
      label: 'Universal AI Credits',
      unitINR: 0.5,
      desc: 'Usable right now across chat, research, documents, apps, games, SVG posters, and motion clips.',
    },
    {
      key: 'dev',
      label: 'App & Game Studio Credits',
      unitINR: 0.6,
      desc: 'Usable right now for generating standalone HTML5 games and multi-file web app ZIP bundles.',
    },
    {
      key: 'research',
      label: 'Research & Citation Credits',
      unitINR: 0.55,
      desc: 'Usable right now for grounded briefs, Decisions API rubric scoring, and semantic search.',
    },
    {
      key: 'svg-motion',
      label: 'SVG Poster & Motion Clip Credits',
      unitINR: 0.45,
      desc: 'Usable right now for AI-designed layered SVG graphics (PNG export) and animated Canvas motion clips (.webm).',
    },
    {
      key: 'voice',
      label: 'Voice & Live Translation Credits',
      unitINR: 0.65,
      desc: 'Allocated for TTS narration, transcription, and live WebSocket translation sessions.',
      honestNote: 'Live audio models may require higher Gemini API quota.',
    },
    {
      key: 'media-api',
      label: 'Photorealistic Image/Video API Reserve',
      unitINR: 1.5,
      desc: 'Reserved balance for Nano Banana 3 / Omni Flash / OpenAI image generation once billing-enabled server keys are active.',
      honestNote: 'Requires billing-enabled GEMINI_API_KEY or OPENAI_API_KEY in Secrets.',
    },
  ];
  const quantities = [100, 250, 500, 1000, 2500, 5000, 10000];
  for (const ct of creditTypes) {
    for (const qty of quantities) {
      const bulkFactor = qty >= 10000 ? 0.72 : qty >= 5000 ? 0.78 : qty >= 2500 ? 0.85 : qty >= 1000 ? 0.92 : 1;
      const priceINR = Math.max(50, Math.round(qty * ct.unitINR * bulkFactor));
      items.push({
        id: `cr-${ct.key}-${qty}`,
        name: `${qty.toLocaleString('en-IN')} ${ct.label}`,
        category: 'AI Credits',
        description: ct.desc,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'one-time',
        entitlement: `credits:${ct.key}:${qty}`,
        creditsIncluded: qty,
        featured: ct.key === 'universal' && qty === 500,
        availability: 'ready-after-gateway',
        honestNote: ct.honestNote,
        tags: ['credits', ct.key, String(qty)],
      });
    }
  }

  // C–G. Domain-specific prompt kits, blueprints, templates & digital add-ons (100% deliverable via in-app studios!)
  const domains = [
    'Singapore Tourism', 'FinTech & Banking', 'Smart Nation Tech', 'Education & MOE',
    'Maritime & Logistics', 'Biotech & Healthcare', 'Green Plan Sustainability', 'Real Estate & URA',
    'E-Commerce & Retail', 'Hawker & F&B', 'Aviation & Changi', 'Media & Content',
    'Startups & Venture', 'Legal & Compliance', 'Architecture & Design', 'Public Policy Study',
    'Cybersecurity', 'Data Analytics', 'HR & Workforce', 'Manufacturing & Robotics',
  ];

  const creativeFormats = [
    'SVG Banner Kit', 'Layered Poster Preset', 'Social Vector Set', 'Editable SVG Icon Pack',
    'Presentation Visual Kit', 'Brand Guideline Prompt Kit', 'Infographic Layout Pack', 'Isometric Vector Suite',
    'Storyboard Motion Preset', 'Motion Clip Title Pack', 'Newsletter Visual Set', 'Landing Hero SVG Pack',
  ];
  for (const domain of domains) {
    for (const fmt of creativeFormats) {
      const idSlug = `${domain}-${fmt}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const priceINR = 99 + (domain.length % 6) * 50 + (fmt.length % 4) * 50;
      items.push({
        id: `crt-${idSlug}`,
        name: `${domain} — ${fmt}`,
        category: 'Creative Tools',
        description: `Editable SVG & Motion Clip preset pack for ${domain} (${fmt}), ready to customize and export inside Image & Video Studios.`,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'one-time',
        entitlement: `creative-pack:${idSlug}`,
        availability: 'ready-after-gateway',
        tags: ['creative', 'svg', domain.toLowerCase(), fmt.toLowerCase()],
      });
    }
  }

  const devTemplates = [
    'Responsive Web App Blueprint', 'Admin Dashboard Blueprint', 'Booking System Blueprint',
    'E-Commerce Storefront Prompt Pack', 'SaaS Landing Kit', '2D Arcade Game Engine Kit',
    '3D XR Showcase Starter', 'REST API Schema Kit', 'Mobile PWA Shell', 'Interactive Quiz Engine',
  ];
  for (const domain of domains) {
    for (const tpl of devTemplates) {
      const idSlug = `${domain}-${tpl}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const priceINR = 149 + (domain.length % 6) * 100 + (tpl.length % 4) * 50;
      items.push({
        id: `dev-${idSlug}`,
        name: `${domain} ${tpl}`,
        category: 'Development Tools',
        description: `App Builder / Game Studio starter blueprint for ${domain}. Customize with AI and export runnable HTML/CSS/JS ZIP bundles.`,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'one-time',
        entitlement: `dev-template:${idSlug}`,
        availability: 'ready-after-gateway',
        tags: ['dev', 'template', domain.toLowerCase()],
      });
    }
  }

  const researchTypes = [
    'Market Entry Brief', 'Policy Comparison Dossier', 'Literature Synthesis Kit',
    'Competitor Benchmark Pack', 'Grant Application Outline', 'Annual Industry Outlook',
    'Regulatory Checklist Pack', 'Data Extraction Schema', 'Feasibility Study Template', 'Executive Deck Outline',
  ];
  for (const domain of domains) {
    for (const rtype of researchTypes) {
      const idSlug = `${domain}-${rtype}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const priceINR = 129 + (domain.length % 5) * 70 + (rtype.length % 5) * 40;
      items.push({
        id: `res-${idSlug}`,
        name: `${domain} ${rtype}`,
        category: 'Research Tools',
        description: `Structured multi-step research brief & citation workflow built for ${domain}, exportable to PDF, DOCX, CSV, and Markdown.`,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'one-time',
        entitlement: `research-kit:${idSlug}`,
        availability: 'ready-after-gateway',
        tags: ['research', domain.toLowerCase()],
      });
    }
  }

  const personas = [
    'Student', 'Educator', 'Researcher', 'Indie Game Dev', 'Full-Stack Dev',
    'Startup Founder', 'Product Manager', 'Marketer', 'Designer', 'Data Analyst',
    'Content Creator', 'Consultant', 'SME Owner', 'Legal Ops', 'Travel Planner',
  ];
  const bundleLevels = [
    { name: 'Essential', priceINR: 199, credits: 600 },
    { name: 'Accelerated', priceINR: 499, credits: 1800 },
    { name: 'Studio', priceINR: 1499, credits: 6500 },
    { name: 'Complete', priceINR: 3999, credits: 20000 },
  ];
  for (const p of personas) {
    for (const lvl of bundleLevels) {
      const idSlug = `${p}-${lvl.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      items.push({
        id: `pkg-${idSlug}`,
        name: `${p} ${lvl.name} Bundle`,
        category: 'Professional Packages',
        description: `Curated credits, document templates, and studio prompt kits built for ${p} workflows (${lvl.name} bundle).`,
        priceINR: lvl.priceINR,
        priceSGD: toSGD(lvl.priceINR),
        billing: 'one-time',
        entitlement: `bundle:${idSlug}`,
        creditsIncluded: lvl.credits,
        featured: p === 'Startup Founder' && lvl.name === 'Studio',
        availability: 'ready-after-gateway',
        tags: ['bundle', p.toLowerCase(), lvl.name.toLowerCase()],
      });
    }
  }

  const addonFormats = [
    'DOCX Report Theme', 'PDF Executive Layout', 'XLSX Financial Workbook', 'Markdown Knowledge Kit',
    'Pitch Deck Outline', 'Website Section Kit', 'Game HUD & Web Audio Preset', 'Prompt Engineering Handbook',
    'Multilingual HI/EN/ZH/MS/TA Glossary', 'PDPA Readiness Checklist',
  ];
  for (const domain of domains) {
    for (const addon of addonFormats) {
      const idSlug = `${domain}-${addon}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const priceINR = 50 + (domain.length % 5) * 30 + (addon.length % 4) * 25;
      items.push({
        id: `add-${idSlug}`,
        name: `${domain}: ${addon}`,
        category: 'Digital Add-ons',
        description: `Honest digital template add-on tailored for ${domain} deliverables and exports.`,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'one-time',
        entitlement: `addon:${idSlug}`,
        availability: 'ready-after-gateway',
        tags: ['addon', domain.toLowerCase()],
      });
    }
  }

  // H. Enterprise Seats & Org Packs (priced cleanly up to ₹8,000–₹49,999/mo for teams)
  const seatCounts = [2, 5, 10, 25, 50, 100];
  const orgPacks = [
    'Team Workspace', 'Academic Lab', 'SME Digital Suite', 'Agency Creative Desk',
    'Security & Audit Extension', 'Custom Router Support', 'Onboarding & Training',
    'Multilingual Localization Desk', 'Dedicated Export Templates', 'Governance Pack',
  ];
  for (const org of orgPacks) {
    for (const seats of seatCounts) {
      const idSlug = `${org}-${seats}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const priceINR = seats * 499 + org.length * 40;
      items.push({
        id: `ent-${idSlug}`,
        name: `${org} (${seats} seats)`,
        category: 'Enterprise Products',
        description: `Team licensing for ${org} covering ${seats} seats with centralized ApexNova Games billing & onboarding.`,
        priceINR,
        priceSGD: toSGD(priceINR),
        billing: 'monthly',
        entitlement: `enterprise:${idSlug}`,
        availability: 'ready-after-gateway',
        honestNote: 'Activated after ApexNova Games invoice / UPI verification.',
        tags: ['enterprise', String(seats)],
      });
    }
  }

  return items;
}

export const MARKETPLACE_CATALOG: ShopProduct[] = buildMarketplaceCatalog();

export function searchMarketplace(
  catalog: ShopProduct[],
  query: string,
  category: string,
  sortBy: 'featured' | 'price-asc' | 'price-desc' | 'name',
): ShopProduct[] {
  const q = query.trim().toLowerCase();
  const filtered = catalog.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.tags.some((t) => t.includes(q))
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'price-asc') return a.priceINR - b.priceINR;
    if (sortBy === 'price-desc') return b.priceINR - a.priceINR;
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    return a.priceINR - b.priceINR;
  });
}
