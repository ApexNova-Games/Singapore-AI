import type { ThemeSkinId, ViewId } from '../types';
import { SINGAPORE_BIOMES, SINGAPORE_WILDLIFE } from './biomesData';

export type RewardCategory =
  | 'ai_credits'
  | 'themes'
  | 'biomes'
  | 'wildlife'
  | 'education'
  | 'maps'
  | 'simulations'
  | 'studio_presets'
  | 'badges'
  | 'premium_passes';

export interface RewardItem {
  id: string;
  title: string;
  category: RewardCategory;
  description: string;
  xpCost: number;
  dailyLimit: number;
  expiresHours: number | null; // null = permanent once unlocked
  consumable: boolean;
  /** Real functional target executed when used/equipped */
  actionKind:
    | 'grant_credits'
    | 'apply_theme'
    | 'open_biome'
    | 'open_wildlife'
    | 'launch_study'
    | 'open_map'
    | 'open_xr_preset'
    | 'open_studio_preset'
    | 'equip_badge'
    | 'activate_pass';
  actionPayload: {
    credits?: number;
    themeSkin?: ThemeSkinId;
    view?: ViewId;
    biomeId?: string;
    speciesId?: string;
    prompt?: string;
    mapsUrl?: string;
    xrTod?: 'day' | 'dusk' | 'night';
    motionTheme?: string;
    badgeEmoji?: string;
    passCode?: string;
  };
  requiresWebOnlyAdOption: boolean;
  honestNote?: string;
}

export const REWARD_CATEGORIES: Array<{ id: RewardCategory | 'all'; label: string; icon: string }> = [
  { id: 'all', label: 'All Rewards', icon: '★' },
  { id: 'ai_credits', label: 'AI Requests', icon: '⚡' },
  { id: 'themes', label: 'Themes', icon: '🎨' },
  { id: 'premium_passes', label: 'Temp Passes', icon: '👑' },
  { id: 'biomes', label: 'Biomes', icon: '🌿' },
  { id: 'wildlife', label: 'Wildlife Cards', icon: '🦦' },
  { id: 'education', label: 'Study Packs', icon: '📘' },
  { id: 'maps', label: 'Advanced Maps', icon: '🗺' },
  { id: 'simulations', label: '3D / Sim Presets', icon: '🌐' },
  { id: 'studio_presets', label: 'Studio Presets', icon: '🎬' },
  { id: 'badges', label: 'Badges', icon: '🏅' },
];

function buildCatalog(): RewardItem[] {
  const items: RewardItem[] = [];

  // 1. Extra AI Exploration Requests (Strictly capped, never unlimited!)
  const creditBundles = [
    { id: 'credits-5', n: 5, xp: 25, limit: 3, desc: 'Adds 5 extra AI chat/exploration credits to your account balance.' },
    { id: 'credits-10', n: 10, xp: 45, limit: 2, desc: 'Adds 10 extra AI chat/exploration credits for research or Singapore queries.' },
    { id: 'credits-20', n: 20, xp: 85, limit: 1, desc: 'Adds 20 extra AI exploration credits (capped at 1 claim per day).' },
    { id: 'credits-35', n: 35, xp: 140, limit: 1, desc: 'Adds 35 extra AI exploration credits for deep project sessions.' },
  ];
  for (const b of creditBundles) {
    items.push({
      id: b.id,
      title: `+${b.n} Extra AI Requests`,
      category: 'ai_credits',
      description: b.desc,
      xpCost: b.xp,
      dailyLimit: b.limit,
      expiresHours: 72,
      consumable: true,
      actionKind: 'grant_credits',
      actionPayload: { credits: b.n },
      requiresWebOnlyAdOption: true,
      honestNote: 'Bonus credits apply to Singapore Auto & standard AI queries; paid cloud photo/video APIs remain governed by billing quota.',
    });
  }

  // 2. Real CSS Custom Themes (Actually changes live theme variables!)
  const themes: Array<{ id: ThemeSkinId; name: string; xp: number; desc: string }> = [
    { id: 'marina-gold', name: 'Marina Bay Gold Theme', xp: 60, desc: 'Warm architectural gold & deep midnight navy accent skin across Singapore AI.' },
    { id: 'supertree-emerald', name: 'Supertree Emerald Theme', xp: 55, desc: 'Biophilic Gardens by the Bay emerald & cyan glow palette.' },
    { id: 'orchid-rose', name: 'Vanda Orchid Rose Theme', xp: 65, desc: 'Inspired by Singapore’s national flower with refined violet-rose highlights.' },
    { id: 'cyber-sentosa', name: 'Cyber Sentosa Sunset Theme', xp: 70, desc: 'Electric coral, twilight indigo & sharp neon accents.' },
    { id: 'mangrove-mist', name: 'Mangrove Mist Theme', xp: 50, desc: 'Calm teal & coastal slate tones inspired by Sungei Buloh dawn.' },
    { id: 'heritage-peranakan', name: 'Peranakan Heritage Theme', xp: 75, desc: 'Rich jade, terracotta & warm porcelain accent styling.' },
  ];
  for (const th of themes) {
    items.push({
      id: `theme-${th.id}`,
      title: th.name,
      category: 'themes',
      description: th.desc,
      xpCost: th.xp,
      dailyLimit: 1,
      expiresHours: null,
      consumable: false,
      actionKind: 'apply_theme',
      actionPayload: { themeSkin: th.id },
      requiresWebOnlyAdOption: false,
    });
  }

  // 3. Temporary Premium Access Passes (Time-limited, honest scope!)
  const passes = [
    { id: 'pass-ecosystem-24h', title: '24h Ecosystem Analyst Pass', xp: 90, hrs: 24, code: 'ecosystem_analyst', desc: 'Unlocks guided deep biome dossier shortcuts & priority research layout for 24 hours.' },
    { id: 'pass-research-24h', title: '24h Deep Research Pass', xp: 100, hrs: 24, code: 'deep_research', desc: 'Unlocks structured citation research prompts and study synthesis tools for 24 hours.' },
    { id: 'pass-scholar-48h', title: '48h Singapore Scholar Pass', xp: 160, hrs: 48, code: 'sg_scholar', desc: '48-hour study pack booster with curated Singapore history, MOE & Green Plan briefings.' },
    { id: 'pass-explorer-72h', title: '72h Wildlife Explorer Pass', xp: 200, hrs: 72, code: 'wildlife_explorer', desc: 'Highlights field guides, species checklists, and advanced map trails for 72 hours.' },
    { id: 'pass-creator-24h', title: '24h Creator Studio Pass', xp: 110, hrs: 24, code: 'creator_studio', desc: 'Unlocks bonus local SVG/Motion/Synth creative preset kits for 24 hours (no unlimited cloud API spend).' },
  ];
  for (const p of passes) {
    items.push({
      id: p.id,
      title: p.title,
      category: 'premium_passes',
      description: p.desc,
      xpCost: p.xp,
      dailyLimit: 1,
      expiresHours: p.hrs,
      consumable: false,
      actionKind: 'activate_pass',
      actionPayload: { passCode: p.code },
      requiresWebOnlyAdOption: true,
      honestNote: 'Time-limited feature pass. Never grants unlimited access to metered paid third-party media APIs.',
    });
  }

  // 4. Deep Biome & Ecosystem Dossiers (6 biomes x 4 layers = 24 real distinct guides!)
  const biomeLayers = [
    { key: 'canopy', label: 'Canopy & Climate Profile', xp: 20, focus: 'microclimate, temperature regulation, humidity, and vertical habitat strata' },
    { key: 'foodweb', label: 'Food Web & Key Species', xp: 25, focus: 'trophic food web, keystone pollinators, apex predators, and decomposers' },
    { key: 'conservation', label: 'Conservation & Corridor Plan', xp: 30, focus: 'NParks protections, habitat fragmentation challenges, and restoration milestones' },
    { key: 'fieldvisit', label: 'Visitor Route & Eco-Etiquette', xp: 15, focus: 'best visiting times, boardwalk safety, MRT access, and wildlife etiquette' },
  ];
  for (const b of SINGAPORE_BIOMES) {
    for (const l of biomeLayers) {
      items.push({
        id: `biome-${b.id}-${l.key}`,
        title: `${b.name}: ${l.label}`,
        category: 'biomes',
        description: `Unlocks an instant AI ecological dossier focused on ${l.focus} in ${b.name}.`,
        xpCost: l.xp,
        dailyLimit: 1,
        expiresHours: null,
        consumable: false,
        actionKind: 'open_biome',
        actionPayload: {
          biomeId: b.id,
          view: 'biomes',
          prompt: `Provide a detailed ${l.label} for ${b.name} (${b.habitatType}) in Singapore covering ${l.focus}. Cite NParks official guidance where applicable.`,
        },
        requiresWebOnlyAdOption: false,
      });
    }
  }

  // 5. Wildlife Field Cards (16 real species x 5 study modules = 80 distinct wildlife rewards!)
  const spModules = [
    { key: 'profile', label: 'Field Identification', xp: 12, task: 'field identification traits, size, markings, and look-alike species' },
    { key: 'habitat', label: 'Habitat & Spotting Guide', xp: 15, task: 'where in Singapore it lives, tidal/seasonal timing, and ethical viewing distance' },
    { key: 'diet', label: 'Diet & Ecological Role', xp: 15, task: 'foraging behaviour, trophic role, and ecosystem dependencies' },
    { key: 'threats', label: 'Conservation Status Brief', xp: 18, task: 'why its conservation status matters and current NParks / local protection actions' },
    { key: 'quiz', label: '5-Question Wildlife Quiz', xp: 20, task: 'an interactive 5-question Singapore wildlife quiz with answers & explanations at the end' },
  ];
  for (const sp of SINGAPORE_WILDLIFE) {
    for (const m of spModules) {
      items.push({
        id: `wildlife-${sp.id}-${m.key}`,
        title: `${sp.commonName} — ${m.label}`,
        category: 'wildlife',
        description: `Interactive Singapore wildlife card (${sp.scientificName}): unlocks ${m.task}.`,
        xpCost: m.xp,
        dailyLimit: 1,
        expiresHours: null,
        consumable: false,
        actionKind: 'open_wildlife',
        actionPayload: {
          speciesId: sp.id,
          view: 'biomes',
          prompt: `Create a structured Singapore AI Wildlife Card on ${sp.commonName} (${sp.scientificName}, Status: ${sp.status}) focusing on ${m.task}.`,
        },
        requiresWebOnlyAdOption: false,
      });
    }
  }

  // 6. Educational Study Packs (12 topics x 4 depths = 48 meaningful study rewards!)
  const eduTopics = [
    'Singapore Green Plan 2030',
    'Four National Taps Water System',
    'MRT Civil Engineering & Lines',
    'Ancient Temasek to 1965 History',
    'Multicultural Festivals & Languages',
    'Hawker Culture (UNESCO Heritage)',
    'Smart Nation & AI Governance',
    'Tropical Monsoon Weather Science',
    'Coral Bleaching & Reef Recovery',
    'Blue Carbon & Mangrove Science',
    'PDPA Digital Privacy Literacy',
    'Sustainable Urban Cooling & Skyrise Greenery',
  ];
  const eduFormats = [
    { key: 'brief', label: 'Visual Summary', xp: 15, style: 'concise bullet summary with a structured table' },
    { key: 'flashcards', label: 'Flashcard Set', xp: 20, style: '10 Q&A flashcards for fast memorization' },
    { key: 'quiz', label: 'Mastery Quiz', xp: 22, style: '8 multiple-choice questions with full answer key' },
    { key: 'lesson', label: 'Classroom Lesson Plan', xp: 30, style: '45-minute interactive lesson plan for students' },
  ];
  for (let ti = 0; ti < eduTopics.length; ti++) {
    const topic = eduTopics[ti];
    for (const fmt of eduFormats) {
      items.push({
        id: `edu-${ti + 1}-${fmt.key}`,
        title: `${topic} — ${fmt.label}`,
        category: 'education',
        description: `Launches a tailored AI educational session producing a ${fmt.style} on ${topic}.`,
        xpCost: fmt.xp,
        dailyLimit: 1,
        expiresHours: null,
        consumable: false,
        actionKind: 'launch_study',
        actionPayload: {
          view: 'chat',
          prompt: `Topic: ${topic} (Singapore context). Produce a ${fmt.style}.`,
        },
        requiresWebOnlyAdOption: false,
      });
    }
  }

  // 7. Advanced Map & Route Layers (18 genuine curated Singapore Google Maps trails!)
  const mapTrails: Array<{ id: string; title: string; q: string; desc: string; xp: number }> = [
    { id: 'coast-to-coast', title: 'Coast-to-Coast Nature Trail', q: 'Coast-to-Coast+Trail+Singapore', desc: '36km cross-island route linking Jurong Lake Gardens to Coney Island.', xp: 25 },
    { id: 'rail-corridor', title: 'Rail Corridor Heritage Map', q: 'Rail+Corridor+Singapore', desc: 'Historic railway green spine running from Tanjong Pagar to Kranji.', xp: 20 },
    { id: 'southern-ridges', title: 'Southern Ridges Canopy Map', q: 'Henderson+Waves+Southern+Ridges+Singapore', desc: 'Elevated trail connecting Mount Faber, Telok Blangah & Kent Ridge.', xp: 25 },
    { id: 'pulau-ubin-bike', title: 'Pulau Ubin Cycling Loop', q: 'Pulau+Ubin+Cycling+Trail+Singapore', desc: 'Rustic kampung tracks, quarries, and Chek Jawa boardwalk access.', xp: 22 },
    { id: 'birding-north', title: 'Northern Birdwatching Hotspots', q: 'Sungei+Buloh+Wetland+Reserve+Bird+Hides', desc: 'Key bird hides across Kranji Marshes & Sungei Buloh.', xp: 28 },
    { id: 'otter-watch', title: 'Urban Otter Watching Map', q: 'Bishan+Ang+Mo+Kio+Park+Singapore', desc: 'Safe waterfront viewing zones along Marina Reservoir & Kallang River.', xp: 18 },
    { id: 'kampong-gelam', title: 'Kampong Gelam Heritage Walk', q: 'Kampong+Gelam+Sultan+Mosque+Singapore', desc: 'Historic shophouses, Arab Street murals, and Malay Heritage precinct.', xp: 15 },
    { id: 'little-india', title: 'Little India Cultural Route', q: 'Little+India+Heritage+Centre+Singapore', desc: 'Temples, spice markets, Tekka Centre & vibrant street architecture.', xp: 15 },
    { id: 'chinatown', title: 'Chinatown Dialect & Hawker Map', q: 'Buddha+Tooth+Relic+Temple+Chinatown+Singapore', desc: 'Historic temples, clan associations, Maxwell & Amoy food centres.', xp: 15 },
    { id: 'joo-chiat', title: 'Peranakan Shophouse Trail', q: 'Joo+Chiat+Road+Peranakan+Houses+Singapore', desc: 'Pastel Koon Seng Road terraces, Katong laksa & heritage bakeries.', xp: 18 },
    { id: 'marina-night', title: 'Marina Bay Night Photo Spots', q: 'Merlion+Park+Marina+Bay+Singapore', desc: 'Prime tripod angles covering MBS, ArtScience, Helix & Flyer.', xp: 20 },
    { id: 'green-mark', title: 'Biophilic Architecture Tour', q: 'PARKROYAL+COLLECTION+Pickering+Singapore', desc: 'Iconic vertical gardens, Oasia Hotel, Jewel & Kampung Admiralty.', xp: 28 },
    { id: 'mandai-zone', title: 'Mandai Wildlife District Map', q: 'Mandai+Wildlife+Reserve+Singapore', desc: 'Zoo, River Wonders, Night Safari & Bird Paradise connectors.', xp: 22 },
    { id: 'changi-connector', title: 'Jurassic Mile & Changi Bay', q: 'Changi+Bay+Point+Singapore', desc: 'Scenic coastal boardwalk connecting Airport Boulevard to East Coast.', xp: 20 },
    { id: 'hortpark', title: 'HortPark Native Nursery Map', q: 'HortPark+Singapore', desc: 'Theme gardens showcasing edible greens, pollinators & biodiversity.', xp: 16 },
    { id: 'labrador', title: 'Labrador Rocky Shore Map', q: 'Labrador+Nature+Reserve+Singapore', desc: 'Remaining coastal cliff forest and WWII sea-facing batteries.', xp: 20 },
    { id: 'coney-island', title: 'Coney Island Eco-Loop', q: 'Coney+Island+Park+Singapore', desc: 'Rustic casuarina coastal park powered by solar and rainwater systems.', xp: 20 },
    { id: 'macritchie-loop', title: 'MacRitchie TreeTop Walk Map', q: 'TreeTop+Walk+MacRitchie+Singapore', desc: 'Suspension bridge spanning the Central Catchment forest canopy.', xp: 25 },
  ];
  for (const mt of mapTrails) {
    items.push({
      id: `map-${mt.id}`,
      title: mt.title,
      category: 'maps',
      description: mt.desc,
      xpCost: mt.xp,
      dailyLimit: 1,
      expiresHours: null,
      consumable: false,
      actionKind: 'open_map',
      actionPayload: { mapsUrl: `https://www.google.com/maps/search/?api=1&query=${mt.q}` },
      requiresWebOnlyAdOption: false,
    });
  }

  // 8. 3D XR & Simulation Lighting Presets (12 real presets tied to XR & Motion Engine!)
  const xrPresets: Array<{ id: string; title: string; tod: 'day' | 'dusk' | 'night'; desc: string; xp: number }> = [
    { id: 'xr-golden-dusk', title: 'Marina Golden Dusk Lighting', tod: 'dusk', desc: 'Warm twilight atmosphere preset for the 3D Marina Bay XR showcase.', xp: 25 },
    { id: 'xr-neon-midnight', title: 'Cyber Midnight Harbor Lighting', tod: 'night', desc: 'High-contrast neon city reflections for Night XR viewing.', xp: 25 },
    { id: 'xr-equatorial-day', title: 'Equatorial Clear Day Lighting', tod: 'day', desc: 'Crisp sunlit tropical sky lighting for architectural XR inspection.', xp: 20 },
    { id: 'sim-monsoon-evening', title: 'Monsoon Evening Simulation', tod: 'night', desc: 'Moody blue-hour simulation framing Marina Bay light beams.', xp: 30 },
    { id: 'sim-sunrise-bay', title: 'East Coast Dawn Simulation', tod: 'dusk', desc: 'Soft amber sunrise tone for coastal horizon exploration.', xp: 30 },
    { id: 'sim-festival-night', title: 'National Day Harbor Glow', tod: 'night', desc: 'Vibrant red-cyan illuminated waterfront mood.', xp: 35 },
    { id: 'sim-botanic-morning', title: 'Botanic Morning Clarity', tod: 'day', desc: 'Bright daylight simulation tailored for green canopy contrast.', xp: 25 },
    { id: 'sim-f1-night', title: 'Grand Prix Night Track Mood', tod: 'night', desc: 'Dramatic dark-sky lighting inspired by Marina Bay night circuit.', xp: 40 },
    { id: 'sim-blue-hour', title: 'Blue Hour Photography Rig', tod: 'dusk', desc: 'Balanced cyan sky against warm interior skyline lights.', xp: 28 },
    { id: 'sim-arch-study', title: 'Architectural Elevation Light', tod: 'day', desc: 'Neutral bright illumination for studying landmark proportions.', xp: 22 },
    { id: 'sim-aurora-sci-fi', title: 'Futuristic 2188 Bay Mode', tod: 'night', desc: 'Deep sci-fi lighting aesthetic for ApexNova spatial showcases.', xp: 45 },
    { id: 'sim-cloud-mist', title: 'Cloud Forest Twilight Rig', tod: 'dusk', desc: 'Humid violet-teal dusk mood inspired by montane glass domes.', xp: 32 },
  ];
  for (const x of xrPresets) {
    items.push({
      id: `sim-${x.id}`,
      title: x.title,
      category: 'simulations',
      description: x.desc,
      xpCost: x.xp,
      dailyLimit: 1,
      expiresHours: null,
      consumable: false,
      actionKind: 'open_xr_preset',
      actionPayload: { view: 'xr', xrTod: x.tod },
      requiresWebOnlyAdOption: false,
    });
  }

  // 9. Creative Studio Presets (18 presets connecting to Image / Video / Synth!)
  const studioPresets = [
    { id: 'sg-cyber-skyline', title: 'Studio Preset: Neon Singapore 2188', view: 'image' as ViewId, theme: 'futuristic-city', xp: 20 },
    { id: 'sg-golden-skyline', title: 'Studio Preset: Golden Sunset Bay', view: 'image' as ViewId, theme: 'sunrise', xp: 20 },
    { id: 'sg-aurora-ridge', title: 'Studio Preset: Aurora Sanctuary', view: 'image' as ViewId, theme: 'aurora', xp: 20 },
    { id: 'sg-cosmos-ring', title: 'Studio Preset: Deep Cosmos Horizon', view: 'image' as ViewId, theme: 'cosmos', xp: 20 },
    { id: 'sg-twilight-sea', title: 'Studio Preset: Strait Twilight Waves', view: 'image' as ViewId, theme: 'ocean', xp: 20 },
    { id: 'vid-marina-fly', title: 'Video Kit: Marina Night Flythrough', view: 'video' as ViewId, theme: 'futuristic-city', xp: 25 },
    { id: 'vid-supertree-pulse', title: 'Video Kit: Supertree Light Pulse', view: 'video' as ViewId, theme: 'aurora', xp: 25 },
    { id: 'vid-harbor-dawn', title: 'Video Kit: Harbor Dawn Timelapse', view: 'video' as ViewId, theme: 'sunrise', xp: 25 },
    { id: 'vid-orbital-sg', title: 'Video Kit: Orbital Singapore Intro', view: 'video' as ViewId, theme: 'cosmos', xp: 25 },
    { id: 'vid-sentosa-tide', title: 'Video Kit: Sentosa Tide Loop', view: 'video' as ViewId, theme: 'ocean', xp: 25 },
    { id: 'wav-synth-drive', title: 'Audio Kit: Marina Synthwave 112BPM', view: 'video' as ViewId, theme: 'futuristic-city', xp: 22 },
    { id: 'wav-cinematic-rise', title: 'Audio Kit: Lion City Cinematic Rise', view: 'video' as ViewId, theme: 'sunrise', xp: 22 },
    { id: 'wav-lofi-rain', title: 'Audio Kit: Tropical Rain Lo-Fi', view: 'video' as ViewId, theme: 'ocean', xp: 22 },
    { id: 'wav-edm-pulse', title: 'Audio Kit: Night Festival EDM Pulse', view: 'video' as ViewId, theme: 'aurora', xp: 22 },
    { id: 'wav-ambient-dome', title: 'Audio Kit: Cloud Forest Ambient Pad', view: 'video' as ViewId, theme: 'cosmos', xp: 22 },
    { id: 'game-runner-kit', title: 'Game Studio: Merlion Dash Pack', view: 'games' as ViewId, theme: 'futuristic-city', xp: 30 },
    { id: 'game-defender-kit', title: 'Game Studio: Supertree Defender Pack', view: 'games' as ViewId, theme: 'aurora', xp: 30 },
    { id: 'app-mrt-kit', title: 'App Studio: MRT Explorer Pro Starter', view: 'apps' as ViewId, theme: 'futuristic-city', xp: 30 },
  ];
  for (const sp of studioPresets) {
    items.push({
      id: `studio-${sp.id}`,
      title: sp.title,
      category: 'studio_presets',
      description: `Opens ${sp.view.toUpperCase()} Studio pre-configured with this curated ApexNova creative preset.`,
      xpCost: sp.xp,
      dailyLimit: 1,
      expiresHours: null,
      consumable: false,
      actionKind: 'open_studio_preset',
      actionPayload: { view: sp.view, motionTheme: sp.theme },
      requiresWebOnlyAdOption: false,
    });
  }

  // 10. Real Achievement Badges (60+ distinct collectible profile emblems!)
  const badgeTracks: Array<{ group: string; emojis: string[]; titles: string[] }> = [
    {
      group: 'Exploration',
      emojis: ['🧭', '🗺', '🏙', '🌴', '🌊', '🌉', '🌅', '🚀', '🏛', '🗼', '🏝', '🔭'],
      titles: ['Trail Novice', 'Cartographer', 'Marina Scout', 'Rainforest Friend', 'Reef Diver', 'Helix Walker', 'Dawn Seeker', 'Future Pioneer', 'Civic Scholar', 'Skyline Watcher', 'Island Hopper', 'Star Navigator'],
    },
    {
      group: 'Wildlife',
      emojis: ['🦦', '🦜', '🐢', '🦀', '🦋', '🦎', '🌿', '🌺', '🦉', '🐾', '🐚', '🌱'],
      titles: ['Otter Guardian', 'Hornbill Spotter', 'Reef Protector', 'Mangrove Watcher', 'Pollinator Ally', 'Canopy Tracker', 'Botany Keeper', 'Orchid Curator', 'Night Ranger', 'Pangolin Ally', 'Tide Observer', 'Seed Planter'],
    },
    {
      group: 'Learning',
      emojis: ['📘', '🎓', '💡', '🧪', '📊', '⚙️', '📜', '🔬', '🧠', '✨', '🎯', '🏆'],
      titles: ['Quick Reader', 'SG Graduate', 'Insight Builder', 'Eco Scientist', 'Data Analyst', 'Transit Engineer', 'Archivist', 'Lab Thinker', 'Logic Master', 'Curiosity Spark', 'Quiz Ace', 'Honor Scholar'],
    },
    {
      group: 'Creative',
      emojis: ['🎨', '🎬', '🎵', '💻', '🎮', '🕶', '📸', '🪄', '💎', '🔥', '⚡', '👑'],
      titles: ['Vector Artist', 'Scene Director', 'Sound Architect', 'Web Craftsman', 'Arcade Creator', 'Spatial Pioneer', 'Night Lens', 'Prompt Wizard', 'ApexNova Gem', 'Streak Flame', 'Turbo Mind', 'Merlion Crown'],
    },
    {
      group: 'Sustainability',
      emojis: ['♻️', '💧', '☀️', '🍃', '🌍', '🚲', '🔋', '🌈', '🌳', '🌧', '🌤', '💚'],
      titles: ['Zero Waste Ally', 'Four Taps Steward', 'Solar Champion', 'Low-Carbon Rider', 'Green Plan 2030', 'PCN Cyclist', 'Clean Energy Fan', 'Biodiversity Hero', 'Urban Forester', 'Rain Harvester', 'Climate Aware', 'City in Nature'],
    },
  ];
  let bIdx = 1;
  for (const tr of badgeTracks) {
    for (let i = 0; i < tr.titles.length; i++) {
      items.push({
        id: `badge-${bIdx++}`,
        title: `${tr.titles[i]} Badge`,
        category: 'badges',
        description: `${tr.group} milestone emblem — equip to display on your Singapore AI profile & Rewards banner.`,
        xpCost: 10 + (i % 6) * 10,
        dailyLimit: 1,
        expiresHours: null,
        consumable: false,
        actionKind: 'equip_badge',
        actionPayload: { badgeEmoji: tr.emojis[i] },
        requiresWebOnlyAdOption: false,
      });
    }
  }

  // 11. Daily Regional Discovery Field Briefs (additional unique educational/geographic cards -> total 290+!)
  const sgPlanningAreas = [
    'Ang Mo Kio', 'Bedok', 'Bishan', 'Bukit Batok', 'Bukit Merah', 'Bukit Panjang', 'Choa Chu Kang',
    'Clementi', 'Geylang', 'Hougang', 'Jurong East', 'Jurong West', 'Kallang', 'Marine Parade',
    'Novena', 'Pasir Ris', 'Punggol', 'Queenstown', 'Sembawang', 'Sengkang', 'Serangoon',
    'Tampines', 'Tanglin', 'Toa Payoh', 'Woodlands', 'Yishun', 'Downtown Core', 'Orchard',
    'Sentosa', 'Rochor', 'Toa Payoh Central', 'Tiong Bahru',
  ];
  for (let i = 0; i < sgPlanningAreas.length; i++) {
    const area = sgPlanningAreas[i];
    items.push({
      id: `area-guide-${i + 1}`,
      title: `${area} — Smart District Guide`,
      category: 'maps',
      description: `Unlocks an interactive Google Maps link and AI neighbourhood briefing for ${area}, Singapore.`,
      xpCost: 14,
      dailyLimit: 1,
      expiresHours: null,
      consumable: false,
      actionKind: 'open_map',
      actionPayload: {
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${area} Singapore`)}`,
        prompt: `Give a crisp local guide to ${area}, Singapore: nearest MRT stations, parks, hawker food, heritage highlights, and sustainability initiatives.`,
      },
      requiresWebOnlyAdOption: false,
    });
  }

  return items;
}

export const REWARDS_CATALOG: RewardItem[] = buildCatalog();

export function getRewardById(id: string): RewardItem | undefined {
  return REWARDS_CATALOG.find((r) => r.id === id);
}

export function searchRewards(opts: {
  query?: string;
  category?: RewardCategory | 'all';
  limit?: number;
}): RewardItem[] {
  const q = (opts.query || '').trim().toLowerCase();
  const cat = opts.category || 'all';
  const filtered = REWARDS_CATALOG.filter((item) => {
    if (cat !== 'all' && item.category !== cat) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
  return typeof opts.limit === 'number' ? filtered.slice(0, opts.limit) : filtered;
}
