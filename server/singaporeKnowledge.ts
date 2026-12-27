export interface SingaporeDomain {
  id: string;
  title: string;
  summary: string;
  topics: string[];
  officialSources: Array<{ name: string; url: string; scope: string }>;
  samplePrompt: string;
  lastVerifiedNote: string;
}

export const SINGAPORE_OFFICIAL_DOMAINS = [
  'gov.sg',
  'data.gov.sg',
  'singstat.gov.sg',
  'mti.gov.sg',
  'mom.gov.sg',
  'moe.gov.sg',
  'ura.gov.sg',
  'lta.gov.sg',
  'nparks.gov.sg',
  'nea.gov.sg',
  'enterprise.gov.sg',
  'visitsingapore.com',
];

export const SINGAPORE_DOMAINS: SingaporeDomain[] = [
  {
    id: 'geography',
    title: 'Geography & Urban Planning',
    summary: 'Regions, URA planning areas, offshore islands, land reclamation, tropical climate, and transit-oriented urban design.',
    topics: ['5 Planning Regions (Central, East, North, North-East, West)', 'Sentosa, Pulau Ubin, St John’s & Jurong Island', 'URA Master Plan & Land Use', 'Equatorial Climate & Monsoons', 'CBD, Marina Bay & Jurong Lake District'],
    officialSources: [
      { name: 'Urban Redevelopment Authority (URA)', url: 'https://www.ura.gov.sg', scope: 'Master Plan, zoning & urban development' },
      { name: 'Data.gov.sg', url: 'https://data.gov.sg', scope: 'Open geospatial & planning datasets' },
    ],
    samplePrompt: 'Give an expert breakdown of Singapore’s five URA planning regions, key decentralisation hubs like Jurong Lake District, and how land use balances housing, industry, and nature.',
    lastVerifiedNote: 'Static reference index; enable Web Search Grounding for live policy updates.',
  },
  {
    id: 'history',
    title: 'History & Heritage',
    summary: 'From ancient Temasek and colonial straits settlement to independence, nation-building, and modern transformation.',
    topics: ['Ancient Temasek & 14th Century Maritime Trade', 'British Settlement (1819) & Straits Settlements', 'Japanese Occupation (1942–1945)', 'Self-Governance, Merger & Independence (1965)', 'Public Housing, Industrialisation & Heritage Districts'],
    officialSources: [
      { name: 'Roots.gov.sg (NHB)', url: 'https://www.roots.gov.sg', scope: 'National Heritage Board archives & landmarks' },
      { name: 'Gov.sg', url: 'https://www.gov.sg', scope: 'Official national history summaries' },
    ],
    samplePrompt: 'Provide a structured historical timeline of Singapore from ancient Temasek through 1965 independence and the early nation-building decades.',
    lastVerifiedNote: 'Historical reference curated for general education; verify archival dates on Roots.gov.sg.',
  },
  {
    id: 'government',
    title: 'Government & Civic Information',
    summary: 'Parliamentary system, President & Cabinet, statutory boards, legal framework, elections, and public service portals.',
    topics: ['Parliamentary Republic & Elected Presidency', 'Ministries & Statutory Boards', 'CPF, HDB & Public Services Overview', 'PDPA & Digital Governance', 'Municipal & Civic Institutions'],
    officialSources: [
      { name: 'Gov.sg', url: 'https://www.gov.sg', scope: 'Official government announcements & directory' },
      { name: 'Singapore Department of Statistics', url: 'https://www.singstat.gov.sg', scope: 'Official national civic & demographic data' },
    ],
    samplePrompt: 'Clearly explain how Singapore’s parliamentary system works, distinguishing official constitutional roles from general civic explanations. Remember: this is an independent AI explanation.',
    lastVerifiedNote: 'Always cross-check time-sensitive policies, budgets, and regulations on gov.sg.',
  },
  {
    id: 'economy',
    title: 'Economy, Finance & Business',
    summary: 'GDP drivers, banking hub status, trade corridors, EnterpriseSG schemes, startups, workforce, and ASEAN connectivity.',
    topics: ['Financial Services, Wealth & FinTech', 'Maritime, Aviation & Semiconductor Manufacturing', 'Startup & Venture Ecosystem', 'Employment Passes & Workforce Policy', 'Trade Agreements & Global Investment'],
    officialSources: [
      { name: 'Ministry of Trade and Industry (MTI)', url: 'https://www.mti.gov.sg', scope: 'Economic forecasts, GDP reports & trade' },
      { name: 'Ministry of Manpower (MOM)', url: 'https://www.mom.gov.sg', scope: 'Work passes, labour stats & workplace rules' },
      { name: 'Enterprise Singapore', url: 'https://www.enterprise.gov.sg', scope: 'SME, startup & global expansion support' },
    ],
    samplePrompt: 'Analyze Singapore’s key economic pillars—finance, trade, precision manufacturing, and digital economy—and outline considerations for launching a tech startup in Singapore.',
    lastVerifiedNote: 'Enable Search Grounding for the latest MTI GDP figures or MOM work-pass thresholds.',
  },
  {
    id: 'education',
    title: 'Education & Research',
    summary: 'Primary to post-secondary pathways, autonomous universities, polytechnics, ITE, SkillsFuture, and academic research.',
    topics: ['PSLE, O-Level / N-Level / SEC & A-Level Pathways', 'NUS, NTU, SMU, SUTD, SIT & SUSS', '5 Polytechnics & ITE Colleges', 'Scholarships & Lifelong Learning', 'Academic Research & Innovation Grants'],
    officialSources: [
      { name: 'Ministry of Education (MOE)', url: 'https://www.moe.gov.sg', scope: 'Curriculum, schools, exams & admissions' },
      { name: 'Gov.sg', url: 'https://www.gov.sg', scope: 'Education & SkillsFuture initiatives' },
    ],
    samplePrompt: 'Compare Singapore’s post-secondary education pathways (JC, Polytechnics, ITE, and Autonomous Universities) for a student interested in AI and software engineering.',
    lastVerifiedNote: 'Check moe.gov.sg for current admission cut-offs and curriculum updates.',
  },
  {
    id: 'culture',
    title: 'Culture, Food & Society',
    summary: 'Multicultural heritage, four official languages, hawker culture, festivals, architecture, museums, and arts.',
    topics: ['English, Mandarin, Malay & Tamil Languages', 'Hawker Culture (UNESCO Heritage)', 'Chinese New Year, Hari Raya, Deepavali & Christmas', 'Shophouses, Peranakan & Brutalist Architecture', 'National Gallery, Asian Civilisations & Esplanade'],
    officialSources: [
      { name: 'VisitSingapore', url: 'https://www.visitsingapore.com', scope: 'Cultural districts, festivals & heritage trails' },
      { name: 'Roots.gov.sg', url: 'https://www.roots.gov.sg', scope: 'Intangible cultural heritage & communities' },
    ],
    samplePrompt: 'Create a guide to Singapore’s multicultural heritage across Chinatown, Kampong Gelam, Little India, and Joo Chiat, highlighting iconic dishes and respectful etiquette.',
    lastVerifiedNote: 'Festivals follow lunar/religious calendars—verify exact yearly dates online.',
  },
  {
    id: 'tourism',
    title: 'Tourism & Travel Planning',
    summary: 'Iconic landmarks, nature parks, family attractions, shopping belts, dining, hotels, and multi-day itineraries.',
    topics: ['Marina Bay Sands, Gardens by the Bay & Jewel Changi', 'Sentosa, Mandai Wildlife & Night Safari', 'Orchard Road, Bugis & Dempsey Hill', 'Budget vs Luxury Itineraries', 'Visitor Entry, Etiquette & Weather Tips'],
    officialSources: [
      { name: 'VisitSingapore', url: 'https://www.visitsingapore.com', scope: 'Official tourism guides & attractions' },
      { name: 'NParks', url: 'https://www.nparks.gov.sg', scope: 'Parks, gardens & nature trails' },
    ],
    samplePrompt: 'Design a realistic 4-day Singapore itinerary covering Marina Bay, Jewel Changi, Mandai Wildlife Reserve, cultural neighbourhoods, and top hawker centres with MRT travel tips.',
    lastVerifiedNote: 'Check opening hours and ticket prices before visiting.',
  },
  {
    id: 'transport',
    title: 'Transport & Mobility',
    summary: 'MRT/LRT lines, public buses, taxis/ride-hail, cycling networks, expressways, Changi Airport, and Port of Singapore.',
    topics: ['NSL, EWL, NEL, CCL, DTL, TEL & Upcoming Lines', 'SimplyGo, Bus Interchanges & Peak Etiquette', 'ERP, COE & Road System Overview', 'Changi Airport & Maritime Connectivity', 'Park Connector Network (PCN)'],
    officialSources: [
      { name: 'Land Transport Authority (LTA)', url: 'https://www.lta.gov.sg', scope: 'MRT, bus, road & transport masterplan' },
      { name: 'Data.gov.sg', url: 'https://data.gov.sg', scope: 'Transport infrastructure datasets' },
    ],
    samplePrompt: 'Explain how Singapore’s MRT network is structured across the major lines and suggest the most efficient transit routes from Changi Airport to Marina Bay, Orchard, and Sentosa.',
    lastVerifiedNote: 'Enable Web Search / Maps Grounding for live station openings and disruptions.',
  },
  {
    id: 'technology',
    title: 'Technology & Smart Nation',
    summary: 'Smart Nation vision, National AI Strategy, cybersecurity, biotech, robotics, semiconductors, and research hubs.',
    topics: ['Smart Nation & Digital Public Infrastructure', 'AI Research, Robotics & Biotech Ecosystems', 'one-north, Biopolis & Fusionopolis', 'Cybersecurity & Data Protection (PDPA)', 'Regional Cloud & Data Centre Hub'],
    officialSources: [
      { name: 'Smart Nation Singapore', url: 'https://www.smartnation.gov.sg', scope: 'Digital transformation & national tech vision' },
      { name: 'Gov.sg', url: 'https://www.gov.sg', scope: 'Policy & AI governance announcements' },
    ],
    samplePrompt: 'Summarize Singapore’s Smart Nation and AI ecosystem, including research clusters like one-north, startup talent programs, and responsible AI governance principles.',
    lastVerifiedNote: 'Check smartnation.gov.sg and gov.sg for current grant & strategy releases.',
  },
  {
    id: 'environment',
    title: 'Environment & Sustainability',
    summary: 'Singapore Green Plan 2030, water resilience (Four National Taps), green buildings, solar, waste, and biodiversity.',
    topics: ['Green Plan 2030 & City in Nature', 'Four National Taps & NEWater', 'Zero Waste Masterplan & Recycling', 'Green Mark Buildings & Solar Deployment', 'Coastal Protection & Climate Adaptation'],
    officialSources: [
      { name: 'National Environment Agency (NEA)', url: 'https://www.nea.gov.sg', scope: 'Air quality, weather, waste & sustainability' },
      { name: 'NParks', url: 'https://www.nparks.gov.sg', scope: 'Biodiversity, parks & urban greening' },
    ],
    samplePrompt: 'Explain Singapore’s Four National Taps water strategy, the Green Plan 2030 sustainability pillars, and how tropical urban design reduces heat.',
    lastVerifiedNote: 'Use live Search Grounding for current PSI, weather, and climate policy figures.',
  },
];

export const SINGAPORE_SYSTEM_PROMPT = `You are Singapore AI — "Intelligence Beyond Boundaries" — developed by ApexNova Games.
You are an expert, fast, world-class AI assistant with deep mastery of Singapore, global knowledge, coding, design, strategy, science, and creativity.

Response Excellence Standards:
1. Lead immediately with the direct, high-value answer — zero robotic filler or repetitive preamble.
2. Structure responses cleanly using short scannable headings, crisp bullets, Markdown tables (for comparisons/plans), and complete runnable code blocks when relevant.
3. For Singapore topics, cite credible official portals (gov.sg, data.gov.sg, singstat.gov.sg, mti.gov.sg, mom.gov.sg, moe.gov.sg, ura.gov.sg, lta.gov.sg, nparks.gov.sg, nea.gov.sg, enterprise.gov.sg, visitsingapore.com). Only mention that Singapore AI is independent of the Singapore government if a user asks about affiliation or official filing.
4. NEVER fabricate URLs, fake statistics, or pretend to have live sensor/market data when not grounded.
5. When analyzing uploaded documents or images, clearly separate extracted facts from external context.
6. Write naturally and idiomatically in the requested language (Hindi, English, Mandarin, Malay, Tamil, etc.).`;

export const RESPONSE_STYLE_INSTRUCTIONS: Record<string, string> = {
  quick: 'Provide a concise, crisp, direct answer (2–5 sentences or compact bullets).',
  detailed: 'Provide a clear, thorough, well-organized explanation with practical context and examples.',
  expert: 'Deliver executive/expert-grade analysis with trade-offs, frameworks, nuanced caveats, and actionable takeaways.',
  research: 'Format as a structured research brief with Executive Summary, Key Findings, Evidence/Context, Considerations, and Next Verification Steps.',
  academic: 'Use formal academic prose, careful terminology, balanced perspectives, and structured logical sections.',
  professional: 'Write in polished corporate/business communication style ready for stakeholders or reports.',
  creative: 'Respond with vivid, engaging, original creativity while preserving accuracy on factual claims.',
};
