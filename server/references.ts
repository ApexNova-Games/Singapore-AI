import { SINGAPORE_DOMAINS } from './singaporeKnowledge.js';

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

function isSafeHttpsUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Extracts a concise search topic from a user prompt (multilingual safe).
 */
export function extractSearchTopic(rawPrompt: string): string {
  const cleaned = rawPrompt
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Singapore';

  // Keep it compact and clean for URLs and Wikipedia lookups
  const trimmed = cleaned
    .replace(/[?!।.,;:]+$/g, '')
    .replace(/^(tell me about|what is|who is|where is|explain|give me|show me|please|कृपया|मुझे|आप)\s+/i, '')
    .replace(/\s+(के बारे में बताओ|के बारे में बताएँ|के बारे में पूरी जानकारी दें|क्या है|कहाँ है|बताओ|बताएँ)$/i, '')
    .trim();

  const candidate = trimmed || cleaned;
  return candidate.length > 90 ? candidate.slice(0, 90).trim() : candidate;
}

/**
 * Matches curated official Singapore portals if the prompt touches Singapore topics.
 */
function findRelevantSingaporeSites(rawPrompt: string): ReferenceItem[] {
  const lower = rawPrompt.toLowerCase();
  const matches: ReferenceItem[] = [];
  const seen = new Set<string>();

  const keywordMap: Array<{ re: RegExp; domainId: string }> = [
    { re: /mrt|bus|train|lta|changi|airport|transport|road|metro|परिवहन|हवाई अड्डा|ट्रेन/, domainId: 'transport' },
    { re: /visa|mom|work pass|job|economy|gdp|startup|business|acra|finance|बैंक|व्यापार|अर्थव्यवस्था|स्टार्टअप|नौकरी/, domainId: 'economy' },
    { re: /school|university|nus|ntu|moe|study|education|exam|शिक्षा|स्कूल|विश्वविद्यालय/, domainId: 'education' },
    { re: /tourist|travel|trip|itinerary|marina bay|sentosa|gardens|hotel|attractions|यात्रा|घूमने|मरीना बे|सेंटोसा|सिंगापुर/, domainId: 'tourism' },
    { re: /food|hawker|culture|festival|language|heritage|खाना|संस्कृति|त्योहार/, domainId: 'culture' },
    { re: /history|1965|temasek|heritage|इतिहास|आज़ादी/, domainId: 'history' },
    { re: /gov|law|policy|cpf|hdb|parliament|tax|सरकार|कानून|नीति/, domainId: 'government' },
    { re: /map|region|ura|island|climate|weather|भूगोल|नक्शा|मौसम/, domainId: 'geography' },
    { re: /tech|ai|smart nation|cyber|robot|तकनीक|एआई/, domainId: 'technology' },
    { re: /green|water|newater|nea|park|nparks|nature|पर्यावरण|पानी|हरियाली/, domainId: 'environment' },
  ];

  for (const entry of keywordMap) {
    if (!entry.re.test(lower)) continue;
    const dom = SINGAPORE_DOMAINS.find((d) => d.id === entry.domainId);
    if (!dom) continue;
    for (const src of dom.officialSources) {
      if (!seen.has(src.url) && isSafeHttpsUrl(src.url)) {
        seen.add(src.url);
        matches.push({
          title: src.name,
          url: src.url,
          snippet: src.scope,
          domain: new URL(src.url).hostname.replace(/^www\./, ''),
        });
      }
    }
    if (matches.length >= 4) break;
  }

  return matches.slice(0, 4);
}

/**
 * Fetches real Wikipedia/Wikimedia images & article link in parallel with a tight 1.6s timeout.
 * Zero API key needed; degrades gracefully to empty arrays on timeout or error.
 */
async function fetchWikimediaReferences(topic: string): Promise<{ images: ReferenceItem[]; sites: ReferenceItem[] }> {
  const images: ReferenceItem[] = [];
  const sites: ReferenceItem[] = [];

  try {
    const latinWords = topic.match(/[A-Za-z0-9][A-Za-z0-9\-']*/g) || [];
    const hasDevanagari = /[\u0900-\u097F]/.test(topic);
    const wikiHost = hasDevanagari && latinWords.length < 2 ? 'hi.wikipedia.org' : 'en.wikipedia.org';
    const wikiQuery =
      latinWords.length >= 2
        ? latinWords.slice(0, 6).join(' ')
        : topic
            .replace(/के बारे में|मुख्य बातें|बताएँ|बताओ|पूरी जानकारी|दें|क्या है|कहाँ है/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || topic;

    const searchUrl = new URL(`https://${wikiHost}/w/api.php`);
    searchUrl.searchParams.set('action', 'query');
    searchUrl.searchParams.set('format', 'json');
    searchUrl.searchParams.set('generator', 'search');
    searchUrl.searchParams.set('gsrsearch', wikiQuery);
    searchUrl.searchParams.set('gsrlimit', '4');
    searchUrl.searchParams.set('prop', 'pageimages|info|extracts');
    searchUrl.searchParams.set('piprop', 'thumbnail');
    searchUrl.searchParams.set('pithumbsize', '360');
    searchUrl.searchParams.set('inprop', 'url');
    searchUrl.searchParams.set('exintro', '1');
    searchUrl.searchParams.set('explaintext', '1');
    searchUrl.searchParams.set('exsentences', '1');

    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'SingaporeAI-ApexNova/1.0 (https://apexnova-ai.ai.studio)' },
      signal: AbortSignal.timeout(1800),
    });
    if (!res.ok) return { images, sites };

    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            fullurl?: string;
            extract?: string;
            index?: number;
            thumbnail?: { source?: string };
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages || {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99),
    );

    for (const p of pages) {
      if (p.title && isSafeHttpsUrl(p.fullurl)) {
        sites.push({
          title: p.title,
          url: p.fullurl,
          snippet: p.extract?.slice(0, 140),
          domain: wikiHost,
        });
      }
      if (p.title && isSafeHttpsUrl(p.thumbnail?.source) && isSafeHttpsUrl(p.fullurl)) {
        images.push({
          title: p.title,
          url: p.fullurl,
          thumbnail: p.thumbnail.source,
          domain: 'wikimedia.org',
        });
      }
    }
  } catch {
    // Non-blocking fallback
  }

  return { images: images.slice(0, 4), sites: sites.slice(0, 3) };
}

/**
 * Generates rich, safe, zero-hallucination reference links (Google Maps, YouTube Videos,
 * Google Images, Official Sites & Wikipedia) for EVERY chat question.
 */
export async function buildRichReferences(rawPrompt: string): Promise<RichReferences> {
  const topic = extractSearchTopic(rawPrompt);
  const enc = encodeURIComponent(topic);
  const isSingaporeRelated = /singapore|marina bay|sentosa|changi|merlion|orchard|mrt|सिंगापुर|मरीना बे|新加坡|சிங்கப்பூர்/i.test(
    rawPrompt,
  );
  const mapsQuery = isSingaporeRelated && !/singapore|सिंगापुर/i.test(topic) ? `${topic} Singapore` : topic;

  // Run Wikipedia / Wikimedia live photo lookup quickly in parallel with AI call
  const wiki = await fetchWikimediaReferences(topic);
  const sgSites = findRelevantSingaporeSites(rawPrompt);

  const maps: ReferenceItem[] = [
    {
      title: `Google Maps: ${mapsQuery}`,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
      snippet: 'Open interactive map, reviews & directions',
      domain: 'google.com/maps',
    },
  ];
  if (isSingaporeRelated) {
    maps.push({
      title: 'Singapore Live Transit & Map',
      url: 'https://www.google.com/maps/search/?api=1&query=Singapore+attractions+MRT',
      snippet: 'MRT lines, hawker centres & landmarks',
      domain: 'google.com/maps',
    });
  }

  const videos: ReferenceItem[] = [
    {
      title: `YouTube: ${topic}`,
      url: `https://www.youtube.com/results?search_query=${enc}`,
      snippet: 'Watch video guides, explainers & tours',
      domain: 'youtube.com',
    },
    {
      title: `Shorts & Reels: ${topic}`,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${topic} guide`)}`,
      snippet: 'Quick visual overviews',
      domain: 'youtube.com',
    },
  ];

  const images: ReferenceItem[] = [
    ...wiki.images,
    {
      title: `Google Images: ${topic}`,
      url: `https://www.google.com/search?tbm=isch&q=${enc}`,
      snippet: 'Browse high-resolution photos & diagrams',
      domain: 'google.com/images',
    },
  ];

  const sites: ReferenceItem[] = [
    ...sgSites,
    ...wiki.sites,
    {
      title: `Web Search: ${topic}`,
      url: `https://www.google.com/search?q=${enc}`,
      snippet: 'Latest articles & verified web sources',
      domain: 'google.com',
    },
  ];

  // Deduplicate sites by URL
  const seenSites = new Set<string>();
  const dedupSites = sites.filter((s) => {
    if (seenSites.has(s.url)) return false;
    seenSites.add(s.url);
    return true;
  });

  return {
    query: topic,
    maps: maps.slice(0, 4),
    videos: videos.slice(0, 3),
    images: images.slice(0, 5),
    sites: dedupSites.slice(0, 6),
  };
}

/**
 * Merges live grounded citations (from Gemini google_search / google_maps) into RichReferences.
 */
export function mergeGroundedSources(
  refs: RichReferences,
  sources: Array<{ title?: string; url: string; type?: 'web' | 'place' }>,
): RichReferences {
  const seenMaps = new Set(refs.maps.map((m) => m.url));
  const seenSites = new Set(refs.sites.map((s) => s.url));
  const extraMaps: ReferenceItem[] = [];
  const extraSites: ReferenceItem[] = [];

  for (const s of sources) {
    if (!isSafeHttpsUrl(s.url)) continue;
    let domain = '';
    try {
      domain = new URL(s.url).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    if (s.type === 'place') {
      if (!seenMaps.has(s.url)) {
        seenMaps.add(s.url);
        extraMaps.push({ title: s.title || 'Google Maps Place', url: s.url, snippet: 'Verified place result', domain });
      }
    } else if (!seenSites.has(s.url)) {
      seenSites.add(s.url);
      extraSites.push({ title: s.title || domain || s.url, url: s.url, snippet: 'Live grounded source', domain });
    }
  }

  return {
    ...refs,
    maps: [...extraMaps, ...refs.maps].slice(0, 6),
    sites: [...extraSites, ...refs.sites].slice(0, 8),
  };
}
