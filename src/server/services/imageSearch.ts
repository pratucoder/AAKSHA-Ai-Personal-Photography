import type {
  ImageSearchProvider,
  PoseSearchResponse,
  PoseSearchResult,
} from '../../shared/types.ts';

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length < 10 || raw.length > 590) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function cleanText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

const CATEGORY_QUERY_HINTS: Record<string, string> = {
  'Group Photos': 'friends group portrait posing together outdoors',
  'Friends Photos': 'friends laughing portrait candid outdoor',
  'Solo Portraits': 'solo portrait photography natural light pose',
  'Couple Photos': 'couple portrait photography candid romantic pose',
  'Family Photos': 'family portrait photography outdoor smiling',
  'College Photos': 'college students friends group portrait campus',
  'Traditional Photos': 'traditional festive portrait photography pose',
  'Birthday Photos': 'birthday celebration friends portrait candid',
  'Travel Photography': 'travel portrait viewpoint photography pose',
  'Professional Photography': 'corporate headshot portrait studio pose',
};

function buildPhotographySearchQuery(params: {
  q: string;
  category?: string;
  style?: string;
  groupSize?: string;
}): string {
  const tokens: string[] = [];
  const rawQ = params.q.trim();
  const mappedHint = CATEGORY_QUERY_HINTS[rawQ];

  if (mappedHint) {
    tokens.push(mappedHint);
  } else if (rawQ) {
    tokens.push(rawQ);
  } else if (params.category) {
    tokens.push(CATEGORY_QUERY_HINTS[params.category] || params.category);
  }

  if (params.style && params.style !== 'All Styles') {
    if (!rawQ.toLowerCase().includes(params.style.toLowerCase())) {
      tokens.push(params.style);
    }
  }

  if (params.groupSize && params.groupSize !== 'any') {
    if (params.groupSize === '2 people') {
      tokens.push('two people');
    } else if (params.groupSize === '3–4 people') {
      tokens.push('small group');
    } else if (params.groupSize === '5–6 people') {
      tokens.push('group friends');
    } else {
      tokens.push('large group');
    }
  }

  const joined = tokens.join(' ').trim();
  if (!/\b(photo|portrait|photography|pose|poses)\b/i.test(joined)) {
    return `${joined} photography pose`.trim();
  }
  return joined;
}

export function isGoogleCseConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CSE_API_KEY?.trim() && process.env.GOOGLE_CSE_CX?.trim(),
  );
}

interface GoogleCseItem {
  title?: string;
  link?: string;
  displayLink?: string;
  mime?: string;
  image?: {
    contextLink?: string;
    height?: number;
    width?: number;
    thumbnailLink?: string;
    thumbnailHeight?: number;
    thumbnailWidth?: number;
  };
}

async function searchWithGoogleCse(params: {
  query: string;
  category: string;
  style: string;
  page: number;
}): Promise<{ results: PoseSearchResult[]; totalEstimate: number }> {
  const apiKey = process.env.GOOGLE_CSE_API_KEY!.trim();
  const cx = process.env.GOOGLE_CSE_CX!.trim();
  const start = Math.min(91, (params.page - 1) * 10 + 1);

  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', params.query);
  url.searchParams.set('searchType', 'image');
  url.searchParams.set('safe', 'active');
  url.searchParams.set('imgType', 'photo');
  url.searchParams.set('num', '10');
  url.searchParams.set('start', String(start));

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('[AAKSHA Google CSE] Error:', res.status, errText.slice(0, 200));
    throw new Error(`GOOGLE_CSE_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    items?: GoogleCseItem[];
    searchInformation?: { totalResults?: string };
  };

  const results: PoseSearchResult[] = [];
  for (let idx = 0; idx < (data.items || []).length; idx++) {
    const item = data.items![idx];
    const imageUrl = item.link;
    const thumbnailUrl = item.image?.thumbnailLink || item.link;
    const contextUrl = item.image?.contextLink || item.link;
    if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(thumbnailUrl) || !isSafeHttpsUrl(contextUrl)) {
      continue;
    }

    const width = Number(item.image?.width) || 800;
    const height = Number(item.image?.height) || 1000;
    if (width < 220 || height < 220) continue;

    results.push({
      id: `cse_${params.page}_${idx}_${Buffer.from(imageUrl).toString('base64url').slice(0, 12)}`,
      title: cleanText(item.title, 140, 'Photography Pose Reference'),
      imageUrl,
      thumbnailUrl,
      sourcePageUrl: contextUrl,
      sourceName: cleanText(item.displayLink, 64, 'Web Reference'),
      creator: cleanText(item.displayLink, 80, ''),
      license: 'Source link attributed',
      width,
      height,
      aspectRatio: Number((width / Math.max(1, height)).toFixed(2)),
      category: params.category || 'Pose Reference',
      style: params.style && params.style !== 'All Styles' ? params.style : 'Photography',
    });
  }

  return {
    results,
    totalEstimate: Number(data.searchInformation?.totalResults || results.length) || results.length,
  };
}

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  alt?: string;
  src?: {
    large?: string;
    medium?: string;
    portrait?: string;
  };
}

async function searchWithPexels(params: {
  query: string;
  category: string;
  style: string;
  page: number;
}): Promise<{ results: PoseSearchResult[]; totalEstimate: number }> {
  const apiKey = process.env.PEXELS_API_KEY!.trim();
  const url = new URL('https://api.pexels.com/v1/search');
  url.searchParams.set('query', params.query);
  url.searchParams.set('per_page', '18');
  url.searchParams.set('page', String(params.page));

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: apiKey,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`PEXELS_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    total_results?: number;
    photos?: PexelsPhoto[];
  };

  const results: PoseSearchResult[] = [];
  for (const photo of data.photos || []) {
    const imageUrl = photo.src?.large || photo.src?.medium;
    const thumbnailUrl = photo.src?.medium || photo.src?.large;
    const sourcePageUrl = photo.url;
    if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(thumbnailUrl) || !isSafeHttpsUrl(sourcePageUrl)) {
      continue;
    }

    const width = Number(photo.width) || 800;
    const height = Number(photo.height) || 1000;
    results.push({
      id: `pexels_${photo.id}`,
      title: cleanText(photo.alt, 140, `${params.category || 'Pose'} Reference`),
      imageUrl,
      thumbnailUrl,
      sourcePageUrl,
      sourceName: 'Pexels',
      creator: cleanText(photo.photographer, 80, 'Pexels Photographer'),
      license: 'Pexels License',
      width,
      height,
      aspectRatio: Number((width / Math.max(1, height)).toFixed(2)),
      category: params.category || 'Pose Reference',
      style: params.style && params.style !== 'All Styles' ? params.style : 'Photography',
    });
  }

  return {
    results,
    totalEstimate: Number(data.total_results || results.length),
  };
}

interface OpenverseResult {
  id?: string;
  title?: string;
  url?: string;
  thumbnail?: string;
  foreign_landing_url?: string;
  creator?: string;
  license?: string;
  source?: string;
  width?: number | null;
  height?: number | null;
}

const ARCHIVE_NOISE_PATTERN = /\b(museum|18\d\d|19[0-7]\d|statue|painting|lithograph|engraving|postcard|illustration|contest|poster|flyer|banner|screenshot|diagram|chart|logo|text|nypl|nby|archive|dpla|bain news|page \d+)\b/i;

const WIKIMEDIA_CATEGORY_HINTS: Record<string, string> = {
  'Group Photos': 'group photo friends posing',
  'Friends Photos': 'friends smiling group',
  'Solo Portraits': 'fashion portrait photography',
  'Couple Photos': 'wedding couple portrait',
  'Family Photos': 'family picnic outdoor',
  'College Photos': 'college students posing photo',
  'Traditional Photos': 'traditional costume festival portrait',
  'Birthday Photos': 'birthday party celebration cake',
  'Travel Photography': 'tourist backpacker mountain view',
  'Professional Photography': 'business headshot portrait studio',
};

async function searchWithOpenverse(params: {
  query: string;
  category: string;
  style: string;
  page: number;
}): Promise<{ results: PoseSearchResult[]; totalEstimate: number }> {
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', params.query);
  url.searchParams.set('category', 'photograph');
  url.searchParams.set('mature', 'false');
  url.searchParams.set('extension', 'jpg,jpeg,png,webp');
  url.searchParams.set('page_size', '20');
  url.searchParams.set('page', String(params.page));

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(9000),
    headers: {
      'User-Agent': 'AAKSHA/1.0 (https://aaksha.app)',
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`OPENVERSE_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    result_count?: number;
    results?: OpenverseResult[];
  };

  const results: PoseSearchResult[] = [];
  for (const item of data.results || []) {
    const imageUrl = item.url;
    const thumbnailUrl = item.thumbnail || item.url;
    const sourcePageUrl = item.foreign_landing_url || item.url;
    if (
      !item.id ||
      !isSafeHttpsUrl(imageUrl) ||
      !isSafeHttpsUrl(thumbnailUrl) ||
      !isSafeHttpsUrl(sourcePageUrl)
    ) {
      continue;
    }

    const title = cleanText(item.title, 140, 'Photography Pose Reference');
    if (ARCHIVE_NOISE_PATTERN.test(title)) continue;

    const width = Number(item.width) || 800;
    const height = Number(item.height) || 1000;
    if (width < 250 || height < 250) continue;

    const sourceLabel = item.source === 'flickr' ? 'Flickr (Openverse)' : cleanText(item.source, 48, 'Openverse');

    results.push({
      id: `ov_${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
      title,
      imageUrl,
      thumbnailUrl,
      sourcePageUrl,
      sourceName: sourceLabel,
      creator: cleanText(item.creator, 80, 'Creative Commons Creator'),
      license: item.license ? `CC-${item.license.toUpperCase()}` : 'Creative Commons',
      width,
      height,
      aspectRatio: Number((width / Math.max(1, height)).toFixed(2)),
      category: params.category || 'Pose Reference',
      style: params.style && params.style !== 'All Styles' ? params.style : 'Photography',
    });
  }

  return {
    results,
    totalEstimate: Number(data.result_count || results.length),
  };
}

interface WikimediaPage {
  pageid?: number;
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
    };
  }>;
}

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function queryWikimediaPages(params: {
  searchTerm: string;
  category: string;
  style: string;
  page: number;
}): Promise<PoseSearchResult[]> {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', params.searchTerm);
  url.searchParams.set('gsrlimit', '20');
  url.searchParams.set('gsroffset', String(Math.max(0, (params.page - 1) * 20)));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '800');
  url.searchParams.set('format', 'json');

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(9000),
    headers: {
      'User-Agent': 'AAKSHA/1.0 (https://aaksha.app)',
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`WIKIMEDIA_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikimediaPage> };
  };

  const pages = Object.values(data.query?.pages || {});
  const results: PoseSearchResult[] = [];

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || '').toLowerCase();
    if (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp')) {
      continue;
    }

    const imageUrl = info.thumburl || info.url;
    const thumbnailUrl = info.thumburl || info.url;
    const sourcePageUrl = info.descriptionurl || info.url;
    if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(thumbnailUrl) || !isSafeHttpsUrl(sourcePageUrl)) {
      continue;
    }

    const rawTitle = (page.title || 'Photography Pose Reference')
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ');
    const title = cleanText(rawTitle, 140, 'Photography Pose Reference');
    if (ARCHIVE_NOISE_PATTERN.test(title)) continue;

    const width = Number(info.width) || 800;
    const height = Number(info.height) || 1000;
    if (width < 320 || height < 280) continue;

    const artistRaw = info.extmetadata?.Artist?.value
      ? stripHtmlTags(info.extmetadata.Artist.value)
      : 'Wikimedia Commons Creator';
    const licenseRaw = info.extmetadata?.LicenseShortName?.value
      ? stripHtmlTags(info.extmetadata.LicenseShortName.value)
      : 'Creative Commons';

    results.push({
      id: `wm_${page.pageid || results.length}`,
      title,
      imageUrl,
      thumbnailUrl,
      sourcePageUrl,
      sourceName: 'Wikimedia Commons',
      creator: cleanText(artistRaw, 80, 'Wikimedia Commons'),
      license: cleanText(licenseRaw, 40, 'Creative Commons'),
      width,
      height,
      aspectRatio: Number((width / Math.max(1, height)).toFixed(2)),
      category: params.category || 'Pose Reference',
      style: params.style && params.style !== 'All Styles' ? params.style : 'Photography',
    });
  }

  return results;
}

async function searchWithWikimediaCommons(params: {
  rawQuery: string;
  query: string;
  category: string;
  style: string;
  page: number;
}): Promise<{ results: PoseSearchResult[]; totalEstimate: number }> {
  const hint = WIKIMEDIA_CATEGORY_HINTS[params.rawQuery] || WIKIMEDIA_CATEGORY_HINTS[params.category];
  const conciseUserTerm = params.rawQuery
    .replace(/\b(photography|photos?|poses?|ideas?)\b/gi, '')
    .trim();

  const candidateTerms = [
    hint && params.rawQuery === params.category ? hint : null,
    conciseUserTerm ? `${conciseUserTerm} portrait` : null,
    hint || null,
    'group portrait photo',
  ].filter((t, i, arr): t is string => Boolean(t && t.length >= 3 && arr.indexOf(t) === i));

  for (const term of candidateTerms) {
    const results = await queryWikimediaPages({
      searchTerm: term,
      category: params.category,
      style: params.style,
      page: params.page,
    });
    if (results.length > 0) {
      return {
        results,
        totalEstimate: results.length,
      };
    }
  }

  return { results: [], totalEstimate: 0 };
}

export function buildGoogleImagesSearchUrl(query: string): string {
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('tbm', 'isch');
  url.searchParams.set('safe', 'active');
  url.searchParams.set('q', query);
  return url.toString();
}

const searchCache = new Map<string, { expiresAt: number; value: PoseSearchResponse }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export async function searchPoseReferenceImages(params: {
  q: string;
  category: string;
  style: string;
  groupSize: string;
  page: number;
  engine?: 'auto' | 'google_cse' | 'openverse';
}): Promise<PoseSearchResponse> {
  const queryUsed = buildPhotographySearchQuery(params);
  const googleConfigured = isGoogleCseConfigured();
  const googleSearchUrl = buildGoogleImagesSearchUrl(queryUsed);
  const preferredEngine = params.engine || 'auto';

  const cacheKey = `${preferredEngine}|${googleConfigured}|${queryUsed}|${params.category}|${params.style}|${params.page}`.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let provider: ImageSearchProvider = 'openverse';
  let payload: { results: PoseSearchResult[]; totalEstimate: number } | null = null;
  let fallbackNotice: string | undefined;

  if (preferredEngine !== 'openverse' && googleConfigured) {
    try {
      const csePayload = await searchWithGoogleCse({
        query: queryUsed,
        category: params.category,
        style: params.style,
        page: params.page,
      });
      if (csePayload.results.length > 0) {
        provider = 'google_cse';
        payload = csePayload;
      } else {
        fallbackNotice =
          'Google Search returned no photo matches for this exact filter; showing fallback pose photography.';
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GOOGLE_CSE_ERROR';
      console.warn('[AAKSHA imageSearch] Google CSE unavailable, falling back:', msg);
      fallbackNotice =
        'Google Programmable Search temporarily hit a limit or error; showing fallback pose photography.';
    }
  } else if (preferredEngine === 'google_cse' && !googleConfigured) {
    fallbackNotice =
      'Google Programmable Search keys (GOOGLE_CSE_API_KEY and GOOGLE_CSE_CX) are not set in Secrets yet; showing fallback results instead.';
  }

  if (!payload && preferredEngine !== 'openverse' && process.env.PEXELS_API_KEY?.trim()) {
    try {
      const pexelsPayload = await searchWithPexels({
        query: queryUsed,
        category: params.category,
        style: params.style,
        page: params.page,
      });
      if (pexelsPayload.results.length > 0) {
        provider = 'pexels';
        payload = pexelsPayload;
      }
    } catch (err) {
      console.warn('[AAKSHA imageSearch] Pexels fallback failed:', err);
    }
  }

  let sparseOpenversePayload: { results: PoseSearchResult[]; totalEstimate: number } | null = null;

  if (!payload) {
    try {
      const openversePayload = await searchWithOpenverse({
        query: queryUsed,
        category: params.category,
        style: params.style,
        page: params.page,
      });
      if (openversePayload.results.length >= 4) {
        provider = 'openverse';
        payload = openversePayload;
      } else if (openversePayload.results.length > 0) {
        sparseOpenversePayload = openversePayload;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OPENVERSE_ERROR';
      console.warn('[AAKSHA imageSearch] Openverse unavailable, using Wikimedia fallback:', msg);
    }
  }

  if (!payload) {
    const wikimediaPayload = await searchWithWikimediaCommons({
      rawQuery: params.q,
      query: queryUsed,
      category: params.category,
      style: params.style,
      page: params.page,
    });
    if (wikimediaPayload.results.length > 0 || !sparseOpenversePayload) {
      provider = 'wikimedia';
      payload = wikimediaPayload;
    } else {
      provider = 'openverse';
      payload = sparseOpenversePayload;
    }
  }

  const finalResponse: PoseSearchResponse = {
    provider,
    googleCseConfigured: googleConfigured,
    googleSearchUrl,
    ...(fallbackNotice ? { fallbackNotice } : {}),
    queryUsed,
    totalEstimate: payload.totalEstimate,
    results: payload.results,
  };

  if (finalResponse.results.length > 0) {
    if (searchCache.size > 100) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }
    searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: finalResponse });
  }

  return finalResponse;
}
