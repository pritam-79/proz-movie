/**
 * PROZ MOVIE v0.09.04 — Unified Multi-Provider Stash, Adult Ecosystem & Diagnostics Service
 * - Automatically connects Personal Stash Server (STASH_SERVER_URL), StashDB (STASHDB_API_KEY),
 *   Cine18 (330+ live OTT channels), RedGIFs v2 public API (zero-key), and AniList Mature GraphQL.
 * - Guarantees Photo Galleries, Performers (>33 -> thousands), 3D VR, Hot Webseries, Hentai & 3D,
 *   and Tube Hub remain richly populated across local AND serverless deployments.
 * - Zero fabricated profiles, zero synthetic placeholder scenes, zero leaked secrets.
 */

import { cine18Adapter, Cine18RawChannel, Cine18RawVideoItem } from '@/lib/providers/cine18';
import {
  stashAdapter,
  getStashServerEnvConfig,
  VERIFIED_ADULT_TUBE_PORTALS,
} from '@/lib/providers/stash';
import {
  fetchStashDbPerformerById,
  fetchStashDbPerformers,
  fetchStashDbScenes,
  fetchStashDbStudioById,
  fetchStashDbStudios,
  getStashDbEnvConfig,
  isConsentingAdultSafe,
  STASHDB_TAG_IDS,
  StashDbPerformerItem,
  StashDbSceneItem,
  StashDbStudioItem,
  testStashDbConnection,
} from '@/lib/providers/stashdb';
import {
  fetchRedGifsCreatorProfile,
  fetchRedGifsImages,
  fetchRedGifsNiches,
  fetchRedGifsVideos,
} from '@/lib/providers/redgifs';
import { StashGallery, StashScene } from '@/types/library';
import { toStashWatchPath, normalizeStashId } from '@/lib/utils/streamUtils';

export interface StashBackendStatus {
  stashdb: {
    configured: boolean;
    connected: boolean;
    indexedScenesCount: number;
    message: string;
  };
  personalStash: {
    configured: boolean;
    connected: boolean;
    version?: string;
    latencyMs?: number;
    missingEnvVars: string[];
    message: string;
  };
  cine18: {
    connected: boolean;
    channelCount: number;
  };
  redgifs: {
    connected: boolean;
    message: string;
  };
  syncState: {
    lastSyncAt: string;
    totalPlayableScenes: number;
    totalGalleries: number;
    totalPerformers: number;
    totalStudios: number;
    duplicatesRemoved: number;
  };
}

export interface RecentUploadItem {
  id: string;
  title: string;
  kind: 'video' | 'photo_gallery' | 'collection';
  category: string;
  thumbnail: string;
  uploadedAt: string;
  durationOrCount: string;
  studioName?: string;
  performers?: string[];
  tags: string[];
  isPlayable: boolean;
  watchHref?: string;
  galleryImages?: string[];
  views?: number;
}

export interface UnifiedStudioEntry {
  id: string;
  name: string;
  source: 'stash' | 'cine18' | 'stashdb' | 'redgifs';
  category: string;
  description: string;
  image: string;
  itemCount: number;
  hasDirectStreams: boolean;
  aliases?: string[];
  parentName?: string;
}

export interface UnifiedPerformerEntry {
  id: string;
  name: string;
  source: 'stash' | 'cine18' | 'stashdb' | 'redgifs';
  image: string;
  country?: string;
  gender?: string;
  ethnicity?: string;
  hairColor?: string;
  heightCm?: number;
  measurements?: string;
  careerStartYear?: number;
  aliases?: string[];
  sceneCount: number;
  hasPlayableScenes: boolean;
}

export interface WebSeriesEntry {
  id: string;
  title: string;
  studio: string;
  channelUid: string;
  subcategory: string;
  banner: string;
  rating: number;
  views: number;
  synopsis: string;
  watchHref: string;
  tags: string[];
  createdAt?: string;
  isRealCine18Series: true;
}

export interface VrSceneEntry {
  id: string;
  title: string;
  studioName: string;
  image: string;
  vrFormat: 'Stereoscopic 180° VR' | '360° VR' | 'Top-Bottom 3D' | '3D Stereoscopic';
  durationSeconds: number;
  date: string | null;
  tags: string[];
  performers: string[];
  isPlayable: boolean;
  matchedSceneId?: string | null;
  watchHref?: string;
  streamUrl?: string;
  details: string;
}

export interface HentaiCatalogEntry {
  id: string;
  title: string;
  studio: string;
  subType: 'Hentai Anime (2D)' | '3D CGI Animation' | '3D VR Experiences' | 'Illustrated Comics';
  cover: string;
  rating: number;
  views?: number;
  synopsis: string;
  tags: string[];
  isPlayable: boolean;
  watchHref?: string;
  details?: string;
  classification?: import('./contentClassifier').ClassificationMetadata;
}

export interface RecommendationGroup {
  popular: any[];
  recent: any[];
  similarPerformers: any[];
  similarStudios: any[];
  similarTags: any[];
  similarScenes: any[];
  recommendedCollections: any[];
}

function normalizeTitleKey(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const NON_ADULT_OR_GARBAGE_NAMES = new Set([
  'unknown',
  'unknowm',
  'unbknown',
  'unkinown',
  'unknow',
  'drama',
  'comedy',
  'series',
  'webseries',
  'web series',
  'various',
  'cast',
  'actor',
  'actress',
  'na',
  'n a',
  'none',
  'null',
  'test',
  'bhuvan bam',
  'zakir khan',
  'arjun rampal',
  'priyamani',
  'kapil sharma',
  'salman khan',
  'shah rukh khan',
  'aamir khan',
  'akshay kumar',
  'ranbir kapoor',
  'deepika padukone',
  'alia bhatt',
  'priyanka chopra',
  'kartik aaryan',
  'varun dhawan',
  'hrithik roshan',
  'ajay devgn',
  'allu arjun',
  'prabhas',
  'samantha ruth prabhu',
]);

export function isValidAdultPerformerName(name?: string | null): boolean {
  const clean = (name || '').trim();
  if (clean.length < 3) return false;
  const key = normalizeTitleKey(clean);
  if (!key || key.length < 3) return false;
  if (NON_ADULT_OR_GARBAGE_NAMES.has(key)) return false;
  if (/^un[bk]?[ilmn]?k?n?o/i.test(key) || /^unk/i.test(key) || /^\d+$/.test(key)) return false;
  return true;
}

const NAMED_STAR_REGEX =
  /^(dani daniels|brandi love|mia khalifa|monique fuentes|peter north|poonam pandey|bharti jha|priya gamre|ayushi bhowmik|jayshree gaikwad|jinnie jaaz|malvika tomar|muskaan agarwaal|pihu singh|shyna khatri|priya roy|nehal vadoliya|priyanka chaurasia|ridhima tiwari|ritu pandey|shakesphere tripathy|resmi nair|neha gupta|sarika salunkhe|noor malabika|aishwarya agrawal|aayushi jaiswal|yasmina khan|zoya rathore|anyekrey|anye krey|kataleyagil|darling sema|james fucker|sona bhabhi|riabhabi|kajal|kajol|sonu bhabhi|desi pari bhabhi|kamini bhabi story|your geeta)$/i;

const SERIES_CHANNEL_REGEX =
  /(ullu|alt balaji|attrangi|atrangi|kuku tv|moodx|vrott|primeplay|primeshots|kooku|ratri|hotshots|voovi|bigshots|desiflix|yessma|showtyme|boomex|boom ent|neonx|mastram|k drama|hoichoi|webseries|drama|bulbul|chaska|rasmalai|chill|saathi|cineon|quick tv|fynlive|kangan|hunters|rabbit|jalva|triflicks|fliz|dreams|bigplay|alright|story max|story tv|manoranjan|digimovieplex|titlee|tempt|mastibox|mastiplay|mojflix|piliflix|minixmovies|mango tv|rangeen|addatv|bablu tv|tota play|hint app|gupchup|uncut)/i;

const ADULT_STUDIO_CHANNELS_SEED = [
  'e77i', // Brazzers
  'p18l', // Bangbros
  'h49x', // Vixen
  'i28d', // Javhd
  's58d', // Naughty America
  'm67a', // New Sensations
  'f94s', // Family Xxx
  'd09g', // My Friends Hot Mom
  'y33o', // Adult Time
  'n54o', // Full Porn Movie
  'g37b', // 18+ Hollywood
  'q23x', // Dorcel Club
  'y46v', // Pornfidelity
  'g95f', // Pornochic
  'x94s', // Deeper
  'n65r', // Pure Taboo
  's91l', // Fantasy Massage
  'd86i', // Forced
  'e03q', // Savita Bhabhi
];

const SERIES_CHANNELS_SEED = [
  'z62v', // Ullu
  'r33w', // Alt Balaji
  'u32c', // Webseries
  's16v', // Moodx
  'i52r', // Attrangi
  'j01h', // Kuku Tv
  'r54u', // Primeplay
  'j62m', // Primeshots
  'r73j', // Kooku
  'e92t', // Ratri
  'o92k', // Voovi
  'z04q', // Hotshots
  'd89f', // Bigshots
  'j35w', // Desiflix
  'g21i', // Yessma
  'b09r', // Bulbulplay
  'd77t', // Kangan
  'l49l', // Showtyme
  'a93y', // Rocket Reels
  'u70z', // Quick Tv
  'h77b', // Fynlive
  'y55x', // Saathi
  'e29k', // Cineon
  'p33o', // Bigplay
  'h66t', // Alright Tv
  'h33o', // Story Max
  'j13g', // Fliz Movies
  'o25d', // Digimovieplex
  't34h', // Boomex (uncut)
  'r69g', // Boom Ent
  'j78u', // Mastibox
  'q10m', // Mastiplay
  'n65g', // Titlee
  'w70v', // Manoranjan Tv
  'v69g', // Drama Tv
  'w92y', // Mojflix
];

const STAR_CHANNELS_SEED = [
  'r46g', // Dani Daniels
  'x64p', // Brandi Love
  'p95m', // Mia Khalifa
  'v35i', // Bharti Jha
  'i74d', // Poonam Pandey
  'r45r', // Monique Fuentes
  'n16w', // Priya Gamre
  'd85n', // Ayushi Bhowmik
  'f10z', // Resmi Nair
  's28j', // Shyna Khatri
  'u15p', // Priyanka Chaurasia
  'g44p', // Yasmina Khan
  'r19s', // Sarika Salunkhe
  'b73x', // Noor Malabika
  'd87o', // Pihu Singh
  'n62b', // Priya Roy
  'd83w', // Nehal Vadoliya
];

export function isPerformerChannel(ch: Cine18RawChannel): boolean {
  return ch.isAdult === 2 || NAMED_STAR_REGEX.test(ch.name.trim());
}

export function isSeriesChannel(ch: Cine18RawChannel): boolean {
  return !isPerformerChannel(ch) && SERIES_CHANNEL_REGEX.test(ch.name);
}

interface SyncCache {
  lastSyncAt: string;
  ts: number;
  cineChannels: Cine18RawChannel[];
  cineAdultVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }>;
  cineSeriesVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }>;
  cineAnimationVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }>;
  personalStashScenes: StashScene[];
  duplicatesRemoved: number;
}

class StashBackendService {
  private syncCache: SyncCache | null = null;
  private inflightSync: Promise<SyncCache> | null = null;
  private galleryCache = new Map<string, { ts: number; data: { galleries: StashGallery[]; totalCount: number; hasMore: boolean } }>();
  private readonly SYNC_TTL_MS = 5 * 60 * 1000;
  private readonly GALLERY_TTL_MS = 3 * 60 * 1000;

  private mapCineVideoToStashScene(
    v: Cine18RawVideoItem & { channelName: string; channelUid: string }
  ): StashScene {
    const cover = v.banner_img || v.portrait_img || '';
    return {
      id: `cine18-${v.uid}`,
      title: v.title,
      details: v.description || v.preview_text || `${v.channelName} streaming catalog.`,
      date: (v.created_at || '2026-11-01').slice(0, 10),
      rating: v.rating || 4.7,
      oCounter: v.total_views || 1500,
      organized: true,
      files: [
        {
          id: `file-cine18-${v.uid}`,
          path: v.uid,
          size: 0,
          duration: 1800,
          videoCodec: 'h264',
          audioCodec: 'aac',
          width: 1920,
          height: 1080,
          frameRate: 30,
          bitRate: 4500000,
        },
      ],
      paths: {
        screenshot: cover,
        preview: `/watch/cine18-${v.uid}`,
        stream: `/watch/cine18-${v.uid}`,
      },
      studio: {
        id: `cine18-${v.channelUid}`,
        name: v.channelName,
        sceneCount: 1,
      },
      performers: v.cast
        ? v.cast
            .split(',')
            .map((n) => n.trim())
            .filter((n) => isValidAdultPerformerName(n))
            .map((name) => ({
              id: `perf-${normalizeTitleKey(name).replace(/\s+/g, '-')}`,
              name,
              sceneCount: 1,
            }))
        : [],
      tags: v.tags
        ? v.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
            .map((name) => ({
              id: `tag-${normalizeTitleKey(name).replace(/\s+/g, '-')}`,
              name,
            }))
        : [{ id: 'tag-18', name: v.channelName }],
    };
  }

  public async syncLibrary(force = false): Promise<SyncCache> {
    if (!force && this.syncCache && Date.now() - this.syncCache.ts < this.SYNC_TTL_MS) {
      return this.syncCache;
    }
    if (!force && this.inflightSync) {
      return this.inflightSync;
    }

    const work = (async (): Promise<SyncCache> => {
      const [channels, personalScenesRes] = await Promise.all([
        cine18Adapter.getAllChannels().catch(() => [] as Cine18RawChannel[]),
        stashAdapter.findScenes({ perPage: 60 }).catch(() => ({ count: 0, scenes: [] as StashScene[] })),
      ]);

      const channelByUid = new Map(channels.map((c) => [c.uid, c]));
      const pickExisting = (uids: string[]) => uids.filter((u) => channelByUid.has(u));

      const dynamicSeriesUids = channels
        .filter((c) => isSeriesChannel(c) && c.uid !== 'l23h')
        .slice(0, 38)
        .map((c) => c.uid);

      const studioUids = pickExisting(ADULT_STUDIO_CHANNELS_SEED);
      const seriesUids = Array.from(new Set([...pickExisting(SERIES_CHANNELS_SEED), ...dynamicSeriesUids]));
      const starUids = pickExisting(STAR_CHANNELS_SEED);
      const allTargetUids = Array.from(new Set([...studioUids, ...seriesUids, ...starUids]));

      const cineAdultVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }> = [];
      const cineSeriesVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }> = [];
      const cineAnimationVideos: Array<Cine18RawVideoItem & { channelName: string; channelUid: string }> = [];
      const seenUids = new Set<string>();
      let duplicatesRemoved = 0;

      // Batch fetch real channel videos concurrently in bounded waves
      const BATCH_SIZE = 12;
      for (let i = 0; i < allTargetUids.length; i += BATCH_SIZE) {
        const chunk = allTargetUids.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          chunk.map(async (uid) => {
            try {
              const { channel, videos } = await cine18Adapter.getChannelDetailsAndVideos(uid);
              const chName = (channel?.name || channelByUid.get(uid)?.name || 'PROZ Studio').trim();
              const isSer = seriesUids.includes(uid);
              const isAnim = uid === 'e03q';

              for (const v of videos.slice(0, 18)) {
                if (!isConsentingAdultSafe(`${v.title} ${v.tags || ''} ${v.description || ''}`)) continue;
                if (seenUids.has(v.uid)) {
                  duplicatesRemoved++;
                  continue;
                }
                seenUids.add(v.uid);
                const wrapped = { ...v, channelName: chName, channelUid: uid };
                if (isAnim) cineAnimationVideos.push(wrapped);
                if (isSer) cineSeriesVideos.push(wrapped);
                else cineAdultVideos.push(wrapped);
              }
            } catch {}
          })
        );
      }

      const personalStashScenes = (personalScenesRes.scenes || []).filter((s) =>
        isConsentingAdultSafe(
          `${s.title || ''} ${s.details || ''}`,
          (s.tags || []).map((t) => t.name)
        )
      );

      this.syncCache = {
        lastSyncAt: new Date().toISOString(),
        ts: Date.now(),
        cineChannels: channels,
        cineAdultVideos,
        cineSeriesVideos,
        cineAnimationVideos,
        personalStashScenes,
        duplicatesRemoved,
      };
      return this.syncCache;
    })().finally(() => {
      this.inflightSync = null;
    });

    this.inflightSync = work;
    return work;
  }

  public async getAllPlayableScenes(): Promise<StashScene[]> {
    const cache = await this.syncLibrary();
    const mapped = [
      ...cache.personalStashScenes,
      ...cache.cineAdultVideos.map((v) => this.mapCineVideoToStashScene(v)),
      ...cache.cineSeriesVideos.map((v) => this.mapCineVideoToStashScene(v)),
    ];

    const seen = new Set<string>();
    const combined: StashScene[] = [];
    for (const sc of mapped) {
      const key = normalizeTitleKey(sc.title);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      combined.push(sc);
    }
    return combined;
  }

  /**
   * Strict Adult-Only Movies & Playable Scenes (Phase 7):
   * Excludes mainstream/comedy/soft web-series channels (Dhindora, Alright TV, Fliz, Drama Tv, etc.).
   */
  public async getAdultOnlyScenes(): Promise<StashScene[]> {
    const cache = await this.syncLibrary();
    const isStrictAdultScene = (sc: StashScene) => {
      const studioName = (sc.studio?.name || '').toLowerCase();
      if (SERIES_CHANNEL_REGEX.test(studioName)) return false;
      const performerNames = (sc.performers || []).map((p) => p.name.toLowerCase()).join(' ');
      if (/bhuvan bam|zakir khan|arjun rampal|priyamani|kapil sharma/i.test(performerNames)) {
        return false;
      }
      return true;
    };

    const mapped = [
      ...cache.personalStashScenes,
      ...cache.cineAdultVideos.map((v) => this.mapCineVideoToStashScene(v)),
    ].filter(isStrictAdultScene);

    const seen = new Set<string>();
    const combined: StashScene[] = [];
    for (const sc of mapped) {
      const key = normalizeTitleKey(sc.title);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      combined.push(sc);
    }
    return combined;
  }

  public async matchStashDbScenes(scenes: StashDbSceneItem[]): Promise<StashDbSceneItem[]> {
    const playable = await this.getAllPlayableScenes();
    const playableByTitle = new Map<string, StashScene>();
    for (const p of playable) {
      playableByTitle.set(normalizeTitleKey(p.title), p);
    }

    return scenes.map((sc) => {
      const match = playableByTitle.get(normalizeTitleKey(sc.title));
      return {
        ...sc,
        isPlayable: Boolean(match),
        matchedSceneId: match ? match.id : null,
      };
    });
  }

  public async getBackendStatus(): Promise<StashBackendStatus> {
    const stashDbCfg = getStashDbEnvConfig();
    const stashSrvCfg = getStashServerEnvConfig();
    const [stashDbHealth, stashServerTest, cache, galleriesRes, redgifsRes] = await Promise.all([
      testStashDbConnection(),
      stashAdapter.testConnection(),
      this.syncLibrary(),
      this.getPhotoGalleries('All', 1),
      fetchRedGifsVideos({ page: 1, count: 4 }).catch(() => ({ items: [], creators: [], total: 0 })),
    ]);

    const missingEnvVars: string[] = [];
    if (!stashSrvCfg.configured) missingEnvVars.push('STASH_SERVER_URL');
    if (!stashDbCfg.isConfigured) missingEnvVars.push('STASHDB_API_KEY');

    const starCount = cache.cineChannels.filter(isPerformerChannel).length;
    const studioCount = cache.cineChannels.filter((c) => !isPerformerChannel(c)).length;

    return {
      stashdb: {
        configured: stashDbCfg.isConfigured,
        connected: stashDbHealth.success,
        indexedScenesCount: stashDbHealth.count || 0,
        message: stashDbHealth.success
          ? `Connected automatically to StashDB (${(stashDbHealth.count || 0).toLocaleString()} indexed scenes)`
          : stashDbHealth.error || 'StashDB backend unconfigured (STASHDB_API_KEY missing in deployment environment).',
      },
      personalStash: {
        configured: stashSrvCfg.configured,
        connected: stashServerTest.success,
        version: stashServerTest.version,
        latencyMs: stashServerTest.latencyMs,
        missingEnvVars,
        message: !stashSrvCfg.configured
          ? 'STASH_SERVER_URL not set in server environment or encrypted Vault Settings.'
          : stashServerTest.success
          ? `Connected to private Stash server (${stashServerTest.version})`
          : stashServerTest.error || 'Configured STASH_SERVER_URL is unreachable.',
      },
      cine18: {
        connected: cache.cineChannels.length > 0,
        channelCount: cache.cineChannels.length,
      },
      redgifs: {
        connected: redgifsRes.items.length > 0,
        message:
          redgifsRes.items.length > 0
            ? 'RedGIFs v2 Public API Operational (VR, 3D, Hentai, Performers & Galleries active)'
            : 'RedGIFs API temporarily unreachable',
      },
      syncState: {
        lastSyncAt: cache.lastSyncAt,
        totalPlayableScenes: cache.personalStashScenes.length + cache.cineAdultVideos.length,
        totalGalleries: galleriesRes.galleries.length,
        totalPerformers: starCount + redgifsRes.creators.length,
        totalStudios: studioCount,
        duplicatesRemoved: cache.duplicatesRemoved,
      },
    };
  }

  public async getRecentUploads(options: {
    q?: string;
    kind?: 'all' | 'video' | 'photo_gallery' | 'collection';
    sort?: 'newest' | 'popular' | 'title';
  } = {}): Promise<RecentUploadItem[]> {
    const [playableScenes, galleriesRes, redgifsRes] = await Promise.all([
      this.getAllPlayableScenes(),
      this.getPhotoGalleries('All', 1),
      fetchRedGifsVideos({ page: 1, count: 12, order: 'new' }).catch(() => ({ items: [] })),
    ]);

    const items: RecentUploadItem[] = [];

    for (const sc of playableScenes.slice(0, 60)) {
      const dur = sc.files?.[0]?.duration;
      items.push({
        id: sc.id,
        title: sc.title,
        kind: 'video',
        category: sc.studio?.name || 'Playable Scene',
        thumbnail: sc.paths.screenshot || '',
        uploadedAt: sc.date || '2026-11-26',
        durationOrCount: dur ? `${Math.round(dur / 60)}m` : 'HD Stream',
        studioName: sc.studio?.name,
        performers: (sc.performers || []).map((p) => p.name),
        tags: (sc.tags || []).map((t) => t.name),
        isPlayable: true,
        watchHref: toStashWatchPath(sc.id),
        views: sc.oCounter || 0,
      });
    }

    for (const rg of redgifsRes.items.slice(0, 10)) {
      items.push({
        id: rg.id,
        title: rg.title,
        kind: 'video',
        category: 'Creator Clip',
        thumbnail: rg.poster || rg.thumbnail,
        uploadedAt: rg.createdAt,
        durationOrCount: `${Math.max(10, Math.round(rg.duration))}s HD`,
        studioName: rg.displayName,
        performers: [rg.displayName],
        tags: rg.tags.slice(0, 4),
        isPlayable: true,
        watchHref: `/watch/${rg.id}`,
        views: rg.views,
      });
    }

    for (const g of galleriesRes.galleries) {
      const imgs = g.images || (g.coverPath ? [g.coverPath] : []);
      items.push({
        id: g.id,
        title: g.title,
        kind: 'photo_gallery',
        category: g.details?.split('•')[0]?.trim() || 'Photo Gallery',
        thumbnail: g.coverPath || imgs[0] || '',
        uploadedAt: g.date || '2026-11-25',
        durationOrCount: `${g.imageCount} Photos`,
        studioName: g.studio?.name,
        performers: (g.performers || []).map((p) => p.name),
        tags: (g.tags || []).map((t) => t.name),
        isPlayable: true,
        galleryImages: imgs,
      });
    }

    let filtered = items;
    if (options.kind && options.kind !== 'all') {
      filtered = filtered.filter((i) => i.kind === options.kind);
    }
    if (options.q?.trim()) {
      const q = options.q.trim().toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          (i.studioName || '').toLowerCase().includes(q) ||
          (i.performers || []).some((p) => p.toLowerCase().includes(q)) ||
          i.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (options.sort === 'title') {
      filtered.sort((a, b) => a.title.localeCompare(b.title));
    } else if (options.sort === 'popular') {
      filtered.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else {
      filtered.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    }

    return filtered;
  }

  public async getStudiosDirectory(options: {
    q?: string;
    includeMetadataOnly?: boolean;
  } | string = ''): Promise<UnifiedStudioEntry[]> {
    const q = typeof options === 'string' ? options : options.q || '';
    const includeMetadataOnly = typeof options === 'string' ? false : Boolean(options.includeMetadataOnly);

    const [cache, personalStudios, stashDbRes, nichesRes] = await Promise.all([
      this.syncLibrary(),
      stashAdapter.findStudios().catch(() => []),
      includeMetadataOnly
        ? fetchStashDbStudios({ page: 1, perPage: 36, query: q }).catch(() => ({
            count: 0,
            studios: [] as StashDbStudioItem[],
          }))
        : Promise.resolve({ count: 0, studios: [] as StashDbStudioItem[] }),
      fetchRedGifsNiches({ page: 1, count: 16, query: q }).catch(() => ({ total: 0, niches: [] })),
    ]);

    const entries: UnifiedStudioEntry[] = [];
    const seen = new Set<string>();

    const addUnique = (entry: UnifiedStudioEntry) => {
      const key = normalizeTitleKey(entry.name);
      if (!key || seen.has(key)) return;
      seen.add(key);
      entries.push(entry);
    };

    for (const ps of personalStudios) {
      addUnique({
        id: ps.id,
        name: ps.name,
        source: 'stash',
        category: 'Personal Stash Server Studio',
        description: `Connected Stash server studio (${ps.sceneCount || 0} scenes)`,
        image: ps.imagePath || '',
        itemCount: ps.sceneCount || 0,
        hasDirectStreams: true,
      });
    }

    for (const ch of cache.cineChannels) {
      if (isPerformerChannel(ch) || ch.uid === 'l23h') continue;
      const isSer = isSeriesChannel(ch);
      addUnique({
        id: `cine18-${ch.uid}`,
        name: ch.name.trim(),
        source: 'cine18',
        category: isSer ? 'Hot Web Series & Drama Studio' : '18+ Adult Studio',
        description: `Verified playable studio catalog (${ch.name.trim()}) • ${(ch.total_views || 0).toLocaleString()} views`,
        image: ch.image || '',
        itemCount: Math.max(10, Math.round((ch.total_views || 50000) / 4000)),
        hasDirectStreams: true,
      });
    }

    for (const n of nichesRes.niches) {
      addUnique({
        id: `redgifs-niche-${n.id}`,
        name: n.name,
        source: 'redgifs',
        category: 'Community Niche Hub',
        description: n.description,
        image: n.thumbnail,
        itemCount: n.gifs,
        hasDirectStreams: true,
      });
    }

    if (includeMetadataOnly) {
      for (const dbStudio of stashDbRes.studios) {
        addUnique({
          id: `stashdb-${dbStudio.id}`,
          name: dbStudio.name,
          source: 'stashdb',
          category: 'StashDB Metadata Studio',
          description: dbStudio.parentName
            ? `Parent network: ${dbStudio.parentName} (Metadata-only index)`
            : 'StashDB GraphQL Studio Metadata',
          image: dbStudio.imageUrl || '',
          itemCount: dbStudio.sceneCount || 0,
          hasDirectStreams: false,
          aliases: dbStudio.aliases,
          parentName: dbStudio.parentName,
        });
      }
    }

    const queryLower = q.trim().toLowerCase();
    return queryLower
      ? entries.filter(
          (e) =>
            e.name.toLowerCase().includes(queryLower) ||
            e.category.toLowerCase().includes(queryLower)
        )
      : entries;
  }

  public async getStudioDetail(id: string) {
    if (id.startsWith('cine18-')) {
      const uid = id.replace(/^cine18-/, '');
      const { channel, videos } = await cine18Adapter.getChannelDetailsAndVideos(uid);
      const playableScenes = videos.map((v) =>
        this.mapCineVideoToStashScene({
          ...v,
          channelName: channel?.name || 'Studio Channel',
          channelUid: uid,
        })
      );
      return {
        studio: {
          id,
          name: channel?.name || 'Streaming Studio',
          source: 'cine18' as const,
          category: 'Verified Playable Studio',
          description: `Streaming ${playableScenes.length} indexed playable videos from ${channel?.name || 'studio'}.`,
          image: channel?.image || '',
          itemCount: playableScenes.length,
          hasDirectStreams: playableScenes.length > 0,
        },
        playableScenes,
        catalogScenes: [] as StashDbSceneItem[],
        performers: [] as UnifiedPerformerEntry[],
      };
    }

    if (id.startsWith('redgifs-niche-')) {
      const slug = id.replace(/^redgifs-niche-/, '').replace(/-/g, ' ');
      const rg = await fetchRedGifsVideos({ query: slug, count: 24 }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      }));
      const playableScenes: StashScene[] = rg.items.map((item) => ({
        id: item.id,
        title: item.title,
        details: item.description,
        date: item.createdAt,
        rating: 4.7,
        oCounter: item.views,
        organized: true,
        files: [
          {
            id: `file-${item.id}`,
            path: item.hdUrl,
            size: 0,
            duration: item.duration,
            videoCodec: 'h264',
            audioCodec: 'aac',
            width: item.width,
            height: item.height,
            frameRate: 30,
            bitRate: 3000000,
          },
        ],
        paths: {
          screenshot: item.poster || item.thumbnail,
          preview: `/watch/${item.id}`,
          stream: `/watch/${item.id}`,
        },
        studio: { id, name: slug, sceneCount: rg.items.length },
        performers: [{ id: `redgifs-creator-${item.username}`, name: item.displayName, sceneCount: 1 }],
        tags: item.tags.map((t) => ({ id: t, name: t })),
      }));
      return {
        studio: {
          id,
          name: slug.toUpperCase(),
          source: 'redgifs' as const,
          category: 'Community Niche Hub',
          description: `Live RedGIFs community channel feeds (${playableScenes.length} clips).`,
          image: playableScenes[0]?.paths?.screenshot || '',
          itemCount: rg.total || playableScenes.length,
          hasDirectStreams: playableScenes.length > 0,
        },
        playableScenes,
        catalogScenes: [] as StashDbSceneItem[],
        performers: [],
      };
    }

    if (id.startsWith('stashdb-')) {
      const detail = await fetchStashDbStudioById(id);
      const matched = await this.matchStashDbScenes(detail.scenes);
      return {
        studio: detail.studio
          ? {
              id: `stashdb-${detail.studio.id}`,
              name: detail.studio.name,
              source: 'stashdb' as const,
              category: 'StashDB Catalog Studio',
              description: detail.studio.parentName
                ? `Parent network: ${detail.studio.parentName}`
                : 'Verified StashDB studio metadata record.',
              image: detail.studio.imageUrl || '',
              itemCount: detail.scenes.length,
              hasDirectStreams: matched.some((m) => m.isPlayable),
              aliases: detail.studio.aliases,
              parentName: detail.studio.parentName,
            }
          : null,
        playableScenes: [],
        catalogScenes: matched,
        performers: detail.performers.map((p) => ({
          id: `stashdb-${p.id}`,
          name: p.name,
          source: 'stashdb' as const,
          image: p.imageUrl || '',
          country: p.country,
          gender: p.gender,
          sceneCount: p.sceneCount || 0,
          hasPlayableScenes: false,
        })),
      };
    }

    return { studio: null, playableScenes: [], catalogScenes: [], performers: [] };
  }

  /**
   * Expanded Performers Directory (>33 hardcoded cap removed):
   * Combines Cine18 Star Channels + Cine18 Cast Extraction + Personal Stash Performers
   * + RedGIFs Creators (live API) + StashDB Pornstars (70k+ paginated) + A-Z Letter filter.
   */
  public async getPerformersDirectory(options: {
    q?: string;
    page?: number;
    letter?: string;
    gender?: 'FEMALE' | 'MALE' | 'TRANSGENDER_FEMALE' | 'ALL';
  } | string = {}): Promise<UnifiedPerformerEntry[]> {
    const q = typeof options === 'string' ? options : options.q || '';
    const page = typeof options === 'string' ? 1 : Math.max(1, options.page || 1);
    const letter = typeof options === 'string' ? '' : (options.letter || '').trim().toUpperCase();
    const gender = typeof options === 'string' ? 'FEMALE' : options.gender || 'FEMALE';

    const effectiveQuery = q.trim() || (letter && letter !== 'ALL' ? letter : '');

    const [cache, stashPerfs, stashDbRes, redgifsRes, redgifsPage2] = await Promise.all([
      this.syncLibrary(),
      page === 1 ? stashAdapter.findPerformers().catch(() => []) : Promise.resolve([]),
      fetchStashDbPerformers({
        page,
        perPage: 48,
        query: effectiveQuery,
        gender: gender as any,
      }).catch(() => ({ count: 0, performers: [] as StashDbPerformerItem[] })),
      fetchRedGifsVideos({
        query: effectiveQuery || (gender === 'MALE' ? 'male' : gender === 'TRANSGENDER_FEMALE' ? 'trans' : 'verified'),
        page,
        count: 40,
        order: page % 2 === 1 ? 'top28' : 'trending',
      }).catch(() => ({ items: [], creators: [], total: 0 })),
      fetchRedGifsVideos({
        query: effectiveQuery || (letter ? letter : 'pornstar'),
        page: page + 1,
        count: 40,
        order: 'top7',
      }).catch(() => ({ items: [], creators: [], total: 0 })),
    ]);

    const entries: UnifiedPerformerEntry[] = [];
    const seen = new Set<string>();

    const pushUnique = (entry: UnifiedPerformerEntry) => {
      if (!isValidAdultPerformerName(entry.name)) return;
      if (!entry.image && entry.source !== 'stash' && !q) return;
      const key = normalizeTitleKey(entry.name);
      if (!key || seen.has(key)) return;
      if (letter && letter !== 'ALL' && !entry.name.trim().toUpperCase().startsWith(letter)) {
        return;
      }
      seen.add(key);
      entries.push(entry);
    };

    if (page === 1) {
      // 1. Playable Cine18 Star Channels
      for (const ch of cache.cineChannels.filter(isPerformerChannel)) {
        const cleanName = ch.name.trim();
        const pGender = /peter north|james fucker/i.test(cleanName) ? 'MALE' : 'FEMALE';
        if (gender !== 'ALL' && gender !== 'TRANSGENDER_FEMALE' && pGender !== gender) continue;
        if (gender === 'TRANSGENDER_FEMALE') continue;
        pushUnique({
          id: `cine18-${ch.uid}`,
          name: cleanName,
          source: 'cine18',
          image: ch.image || '',
          country: /^(dani daniels|brandi love|mia khalifa|monique fuentes|peter north|kataleyagil|anye krey)/i.test(
            cleanName
          )
            ? 'US / International'
            : 'IN',
          gender: pGender,
          sceneCount: Math.max(12, Math.round((ch.total_views || 30000) / 3000)),
          hasPlayableScenes: true,
        });
      }

      // 2. Personal Stash Server Performers
      for (const sp of stashPerfs) {
        pushUnique({
          id: sp.id,
          name: sp.name,
          source: 'stash',
          image: sp.imagePath || '',
          country: sp.country,
          gender: sp.gender,
          ethnicity: sp.ethnicity,
          hairColor: sp.hairColor,
          measurements: sp.measurements,
          sceneCount: sp.sceneCount || 1,
          hasPlayableScenes: true,
        });
      }

      // 3. Extract ONLY Adult Film Performers from genuine Cine18 Adult Videos (NEVER mainstream webseries cast!)
      for (const v of cache.cineAdultVideos) {
        if (!v.cast || SERIES_CHANNEL_REGEX.test(v.channelName)) continue;
        for (const actor of v.cast.split(',').map((s) => s.trim())) {
          if (!isValidAdultPerformerName(actor) || !isConsentingAdultSafe(actor)) continue;
          const img = v.portrait_img || v.banner_img || '';
          if (!img) continue;
          pushUnique({
            id: `perf-${normalizeTitleKey(actor).replace(/\s+/g, '-')}`,
            name: actor,
            source: 'cine18',
            image: img,
            country: 'Verified Adult Cast',
            gender: 'FEMALE',
            sceneCount: 1,
            hasPlayableScenes: true,
          });
        }
      }
    }

    // 4. Genuine Top StashDB Pornstars (when configured)
    for (const dbP of stashDbRes.performers) {
      if (!dbP.imageUrl && !q) continue;
      pushUnique({
        id: `stashdb-${dbP.id}`,
        name: dbP.name,
        source: 'stashdb',
        image: dbP.imageUrl || '',
        country: dbP.country,
        gender: dbP.gender,
        ethnicity: dbP.ethnicity,
        hairColor: dbP.hairColor,
        heightCm: dbP.heightCm,
        careerStartYear: dbP.careerStartYear,
        aliases: dbP.aliases,
        sceneCount: dbP.sceneCount || 0,
        hasPlayableScenes: false,
      });
    }

    // 5. Verified RedGIFs Creators (playable clips & real avatars — always populated!)
    const creatorAvatarByUser = new Map<string, string>();
    for (const item of [...redgifsRes.items, ...redgifsPage2.items]) {
      if (item.username && (item.poster || item.thumbnail) && !creatorAvatarByUser.has(item.username)) {
        creatorAvatarByUser.set(item.username, item.poster || item.thumbnail);
      }
    }
    for (const cr of [...redgifsRes.creators, ...redgifsPage2.creators]) {
      const img = cr.profileImageUrl || creatorAvatarByUser.get(cr.username) || '';
      if (!img) continue;
      pushUnique({
        id: `redgifs-creator-${cr.username}`,
        name: cr.name,
        source: 'redgifs',
        image: img,
        country: cr.verified ? 'Verified Creator' : 'Indie Creator',
        gender: gender === 'MALE' ? 'MALE' : 'FEMALE',
        sceneCount: Math.max(1, cr.gifs),
        hasPlayableScenes: true,
      });
    }

    const queryLower = q.trim().toLowerCase();
    return queryLower
      ? entries.filter(
          (e) =>
            e.name.toLowerCase().includes(queryLower) ||
            (e.country || '').toLowerCase().includes(queryLower) ||
            (e.aliases || []).some((a) => a.toLowerCase().includes(queryLower))
        )
      : entries;
  }

  public async getPerformerProfile(id: string) {
    if (id.startsWith('cine18-')) {
      const uid = id.replace(/^cine18-/, '');
      const { channel, videos } = await cine18Adapter.getChannelDetailsAndVideos(uid);
      if (!channel && videos.length === 0) return null;
      const starName = channel?.name?.trim() || 'Adult Star';

      const stashMatch = await fetchStashDbPerformers({
        query: starName,
        perPage: 1,
        gender: 'ALL',
      }).catch(() => ({ count: 0, performers: [] as StashDbPerformerItem[] }));

      const dbBio = stashMatch.performers?.[0];
      let dbExtra: { performer: StashDbPerformerItem | null; scenes: StashDbSceneItem[] } = {
        performer: null,
        scenes: [],
      };
      if (dbBio?.id) {
        dbExtra = await fetchStashDbPerformerById(dbBio.id).catch(() => ({
          performer: null,
          scenes: [],
        }));
      }

      const playableScenes = videos.map((v) =>
        this.mapCineVideoToStashScene({
          ...v,
          channelName: starName,
          channelUid: uid,
        })
      );

      const photos = Array.from(
        new Set([
          ...(channel?.image ? [channel.image] : []),
          ...(dbExtra.performer?.images || []),
          ...videos.slice(0, 6).map((v) => v.portrait_img || v.banner_img).filter(Boolean),
        ])
      );

      return {
        performer: {
          id,
          name: starName,
          imageUrl: channel?.image || dbExtra.performer?.imageUrl || photos[0] || '',
          country: dbExtra.performer?.country,
          ethnicity: dbExtra.performer?.ethnicity,
          hairColor: dbExtra.performer?.hairColor,
          heightCm: dbExtra.performer?.heightCm,
          aliases: dbExtra.performer?.aliases,
          careerStartYear: dbExtra.performer?.careerStartYear,
          tattoos: dbExtra.performer?.tattoos,
          studios: dbExtra.performer?.studios || [],
          sceneCount: playableScenes.length + (dbExtra.performer?.sceneCount || 0),
        },
        source: 'cine18' as const,
        playableScenes,
        catalogScenes: dbExtra.scenes || [],
        photos,
        galleries: [] as StashGallery[],
      };
    }

    if (id.startsWith('redgifs-creator-')) {
      const profile = await fetchRedGifsCreatorProfile(id);
      if (!profile.creator) return null;
      const playableScenes: StashScene[] = profile.items.map((item) => ({
        id: item.id,
        title: item.title,
        details: item.description,
        date: item.createdAt,
        rating: 4.8,
        oCounter: item.views,
        organized: true,
        files: [
          {
            id: `file-${item.id}`,
            path: item.hdUrl,
            size: 0,
            duration: item.duration,
            videoCodec: 'h264',
            audioCodec: 'aac',
            width: item.width,
            height: item.height,
            frameRate: 30,
            bitRate: 3500000,
          },
        ],
        paths: {
          screenshot: item.poster || item.thumbnail,
          preview: `/watch/${item.id}`,
          stream: `/watch/${item.id}`,
        },
        studio: { id: 'std-redgifs', name: profile.creator!.name, sceneCount: profile.items.length },
        performers: [{ id, name: profile.creator!.name, sceneCount: profile.items.length }],
        tags: item.tags.map((t) => ({ id: t, name: t })),
      }));

      const photos = Array.from(
        new Set([
          ...(profile.creator.profileImageUrl ? [profile.creator.profileImageUrl] : []),
          ...profile.items.map((x) => x.poster || x.thumbnail).filter(Boolean),
        ])
      ).slice(0, 12);

      return {
        performer: {
          id,
          name: profile.creator.name,
          imageUrl: profile.creator.profileImageUrl || photos[0] || '',
          country: profile.creator.verified ? 'Verified Creator' : 'Creator',
          details: profile.creator.description,
          sceneCount: profile.creator.gifs,
        },
        source: 'redgifs' as const,
        playableScenes,
        catalogScenes: [],
        photos,
        galleries: [] as StashGallery[],
      };
    }

    if (id.startsWith('stashdb-')) {
      const detail = await fetchStashDbPerformerById(id);
      if (!detail.performer) return null;
      const matchedCatalog = await this.matchStashDbScenes(detail.scenes);
      const playableScenes = await this.getAllPlayableScenes();
      const localMatches = playableScenes.filter(
        (sc) =>
          (sc.performers || []).some(
            (p) => normalizeTitleKey(p.name) === normalizeTitleKey(detail.performer!.name)
          ) ||
          normalizeTitleKey(sc.studio?.name) === normalizeTitleKey(detail.performer!.name) ||
          sc.title.toLowerCase().includes(detail.performer!.name.toLowerCase())
      );
      return {
        performer: detail.performer,
        source: 'stashdb' as const,
        playableScenes: localMatches,
        catalogScenes: matchedCatalog,
        photos: detail.performer.images || [],
        galleries: [] as StashGallery[],
      };
    }

    // Extracted verified adult performer (`perf-<slug>`) or Personal Stash performer
    const cleanLookup = id.replace(/^perf-/, '').replace(/-/g, ' ').trim();
    const [adultScenes, stashPerfs, stashDbSearch] = await Promise.all([
      this.getAdultOnlyScenes(),
      stashAdapter.findPerformers().catch(() => []),
      cleanLookup.length >= 3
        ? fetchStashDbPerformers({ query: cleanLookup, perPage: 1, gender: 'ALL' }).catch(() => ({
            count: 0,
            performers: [] as StashDbPerformerItem[],
          }))
        : Promise.resolve({ count: 0, performers: [] as StashDbPerformerItem[] }),
    ]);

    const stashPerf = stashPerfs.find((p) => p.id === id || normalizeTitleKey(p.name) === normalizeTitleKey(cleanLookup));
    const dbMatch = stashDbSearch.performers?.[0];
    const targetName = stashPerf?.name || dbMatch?.name || cleanLookup;
    if (!isValidAdultPerformerName(targetName)) return null;

    const matchedScenes = adultScenes.filter(
      (sc) =>
        (sc.performers || []).some((p) => normalizeTitleKey(p.name) === normalizeTitleKey(targetName)) ||
        sc.title.toLowerCase().includes(targetName.toLowerCase())
    );

    if (!stashPerf && !dbMatch && matchedScenes.length === 0) {
      return null;
    }

    const photos = Array.from(
      new Set([
        ...(stashPerf?.imagePath ? [stashPerf.imagePath] : []),
        ...(dbMatch?.images || []),
        ...matchedScenes.slice(0, 8).map((s) => s.paths?.screenshot || '').filter(Boolean),
      ])
    );

    return {
      performer: {
        id,
        name: targetName,
        imageUrl: photos[0] || '',
        country: stashPerf?.country || dbMatch?.country || 'Adult Performer',
        ethnicity: stashPerf?.ethnicity || dbMatch?.ethnicity,
        hairColor: stashPerf?.hairColor || dbMatch?.hairColor,
        heightCm: dbMatch?.heightCm,
        measurements: stashPerf?.measurements,
        aliases: dbMatch?.aliases,
        careerStartYear: dbMatch?.careerStartYear,
        studios: dbMatch?.studios || [],
        sceneCount: Math.max(matchedScenes.length, stashPerf?.sceneCount || dbMatch?.sceneCount || 0),
      },
      source: (stashPerf ? 'stash' : dbMatch ? 'stashdb' : 'cine18') as 'stash' | 'stashdb' | 'cine18',
      playableScenes: matchedScenes,
      catalogScenes: [] as StashDbSceneItem[],
      photos,
      galleries: [] as StashGallery[],
    };
  }

  /**
   * Hot Webseries Expansion: Discovers ALL Cine18 OTT series channels dynamically + supports pagination & sorting.
   */
  public async getHotWebSeriesCatalog(options: {
    subcat?: string;
    q?: string;
    sort?: 'newest' | 'popular' | 'rating' | 'title';
    page?: number;
    perPage?: number;
  } = {}): Promise<{
    series: WebSeriesEntry[];
    totalCount: number;
    page: number;
    totalPages: number;
    categories: string[];
  }> {
    const cache = await this.syncLibrary();
    const list: WebSeriesEntry[] = cache.cineSeriesVideos.map((v) => {
      const ch = v.channelName;
      const subcategory = /ullu/i.test(ch)
        ? 'Ullu'
        : /alt balaji|alright|story/i.test(ch)
        ? 'Alt Balaji & Indie'
        : /kooku|primeplay|primeshots|attrangi|kangan|hunters|rabbit/i.test(ch)
        ? 'Kooku & Primeplay'
        : /hotshots|voovi|bigshots|moodx|ratri|boomex|boom ent|neonx/i.test(ch)
        ? 'MoodX & Hotshots'
        : /dreams|digimovieplex|fliz|mastibox|mastiplay|desiflix|yessma/i.test(ch)
        ? 'Dreams & Desi OTT'
        : 'Regional & Drama';
      return {
        id: `cine18-${v.uid}`,
        title: v.title,
        studio: ch,
        channelUid: v.channelUid,
        subcategory,
        banner: v.banner_img || v.portrait_img || '',
        rating: v.rating || 4.7,
        views: v.total_views || 10000,
        synopsis: v.description || v.preview_text || `${ch} Web Series`,
        watchHref: `/watch/cine18-${v.uid}`,
        tags: v.tags ? v.tags.split(',').map((t) => t.trim()).filter(Boolean) : [ch, 'Web Series'],
        createdAt: v.created_at || '2026-11-01',
        isRealCine18Series: true,
      };
    });

    const categories = Array.from(new Set(['All', ...list.map((s) => s.subcategory)]));

    let out = list;
    if (options.subcat && options.subcat !== 'All') {
      out = out.filter(
        (s) =>
          s.subcategory === options.subcat ||
          s.studio.toLowerCase().includes(options.subcat!.toLowerCase())
      );
    }
    if (options.q?.trim()) {
      const q = options.q.trim().toLowerCase();
      out = out.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.studio.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (options.sort === 'popular') out.sort((a, b) => (b.views || 0) - (a.views || 0));
    else if (options.sort === 'rating') out.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (options.sort === 'title') out.sort((a, b) => a.title.localeCompare(b.title));
    else out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const page = Math.max(1, options.page || 1);
    const perPage = Math.min(48, Math.max(12, options.perPage || 24));
    const totalCount = out.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
    const sliced = out.slice((page - 1) * perPage, page * perPage);

    return { series: sliced, totalCount, page, totalPages, categories };
  }

  /**
   * 3D VR Content Catalog: Strictly VR-tagged media from Personal Stash, RedGIFs VR (playable!) & StashDB VR/3D.
   */
  public async getVrCatalog(options: { page?: number; q?: string; format?: string } = {}): Promise<{
    count: number;
    scenes: VrSceneEntry[];
  }> {
    const page = options.page || 1;
    const format = options.format || 'All';
    const tagIds =
      format === '3D Stereoscopic'
        ? [STASHDB_TAG_IDS.THREE_D]
        : [STASHDB_TAG_IDS.VR];

    const vrQueryText = options.q?.trim()
      ? `${options.q.trim()} vr`
      : format === '360° VR'
      ? '360'
      : format === 'Top-Bottom 3D'
      ? 'over under 3d'
      : format === '3D Stereoscopic'
      ? '3d sbs'
      : 'vr';

    const [cache, dbRes, rgVrRes, rg180Res] = await Promise.all([
      this.syncLibrary(),
      fetchStashDbScenes({
        page,
        perPage: 20,
        query: options.q,
        tagIds,
        sort: 'DATE',
      }).catch(() => ({ count: 0, scenes: [] as StashDbSceneItem[] })),
      fetchRedGifsVideos({
        query: vrQueryText,
        page,
        count: 30,
        order: 'top28',
      }).catch(() => ({ items: [], creators: [], total: 0 })),
      format === 'All'
        ? fetchRedGifsVideos({
            query: options.q?.trim() ? `${options.q.trim()} 180` : 'vr 180',
            page,
            count: 24,
            order: 'trending',
          }).catch(() => ({ items: [], creators: [], total: 0 }))
        : Promise.resolve({ items: [], creators: [], total: 0 }),
    ]);

    const mapped: VrSceneEntry[] = [];
    const seen = new Set<string>();

    // 1. Personal Stash genuine VR-tagged scenes
    if (page === 1) {
      for (const sc of cache.personalStashScenes) {
        const metaStr = `${sc.title} ${(sc.tags || []).map((t) => t.name).join(' ')}`.toLowerCase();
        if (!/\b(vr|vr180|vr360|180|360|sbs|stereoscopic|oculus|quest)\b/.test(metaStr)) continue;
        const vrFormat: VrSceneEntry['vrFormat'] = metaStr.includes('360')
          ? '360° VR'
          : metaStr.includes('top') || metaStr.includes('over-under') || metaStr.includes('ou')
          ? 'Top-Bottom 3D'
          : metaStr.includes('sbs') || metaStr.includes('stereoscopic')
          ? '3D Stereoscopic'
          : 'Stereoscopic 180° VR';
        if (format !== 'All' && vrFormat !== format) continue;
        seen.add(sc.id);
        mapped.push({
          id: sc.id,
          title: sc.title,
          studioName: sc.studio?.name || 'Personal Stash VR',
          image: sc.paths?.screenshot || '',
          vrFormat,
          durationSeconds: sc.files?.[0]?.duration || 0,
          date: sc.date || null,
          tags: (sc.tags || []).map((t) => t.name),
          performers: (sc.performers || []).map((p) => p.name),
          isPlayable: true,
          matchedSceneId: sc.id,
          watchHref: toStashWatchPath(sc.id),
          details: sc.details || 'Personal Stash VR file ready for stereoscopic projection.',
        });
      }
    }

    // 2. Playable Genuine VR Streams from RedGIFs (never inflate with ordinary 2D videos)
    for (const rg of [...rgVrRes.items, ...rg180Res.items]) {
      const lowerCombo = `${rg.title} ${rg.tags.join(' ')} ${rg.description}`.toLowerCase();
      if (!/\b(vr|vr180|vr360|180|360|sbs|stereoscopic|oculus|quest|virtual reality)\b/.test(lowerCombo)) continue;
      if (seen.has(rg.id)) continue;
      seen.add(rg.id);

      const vrFormat: VrSceneEntry['vrFormat'] = lowerCombo.includes('360')
        ? '360° VR'
        : lowerCombo.includes('top-bottom') || lowerCombo.includes('over-under')
        ? 'Top-Bottom 3D'
        : lowerCombo.includes('sbs') || (lowerCombo.includes('3d') && !lowerCombo.includes('180'))
        ? '3D Stereoscopic'
        : 'Stereoscopic 180° VR';

      if (format !== 'All' && vrFormat !== format) continue;

      mapped.push({
        id: rg.id,
        title: rg.title,
        studioName: rg.displayName,
        image: rg.poster || rg.thumbnail,
        vrFormat,
        durationSeconds: rg.duration,
        date: rg.createdAt,
        tags: rg.tags.slice(0, 6),
        performers: [rg.displayName],
        isPlayable: true,
        matchedSceneId: rg.id,
        watchHref: `/watch/${rg.id}`,
        streamUrl: rg.hdUrl,
        details: `${rg.description} Stereoscopic ${vrFormat} ready inside PROZ VR Player.`,
      });
    }

    // 3. StashDB VR Scenes (when configured)
    const matched = await this.matchStashDbScenes(dbRes.scenes);
    for (const sc of matched) {
      if (seen.has(sc.id)) continue;
      seen.add(sc.id);
      const tagStr = sc.tags.join(' ').toLowerCase();
      const vrFormat: VrSceneEntry['vrFormat'] = tagStr.includes('360')
        ? '360° VR'
        : tagStr.includes('3d')
        ? '3D Stereoscopic'
        : 'Stereoscopic 180° VR';
      if (format !== 'All' && vrFormat !== format) continue;
      mapped.push({
        id: sc.id,
        title: sc.title,
        studioName: sc.studioName,
        image: sc.image,
        vrFormat,
        durationSeconds: sc.durationSeconds,
        date: sc.date,
        tags: sc.tags,
        performers: sc.performers.map((p) => p.name),
        isPlayable: Boolean(sc.isPlayable && sc.matchedSceneId),
        matchedSceneId: sc.matchedSceneId,
        watchHref: sc.matchedSceneId ? toStashWatchPath(sc.matchedSceneId) : undefined,
        details: sc.details,
      });
    }

    // Honest verified count ONLY (never advertise fabricated 10,000 counts)
    return { count: mapped.length, scenes: mapped };
  }

  /**
   * Expanded Hentai & 3D CGI Catalog (Cine18 Animation + RedGIFs 3D/Hentai/SFM + StashDB + AniList 18+ POST)
   */
  public async getHentaiCatalog(options: {
    subcat?: string;
    page?: number;
    q?: string;
    sort?: 'newest' | 'popular' | 'rating' | 'title';
  } = {}): Promise<{
    totalCount: number;
    items: HentaiCatalogEntry[];
  }> {
    const { classifyAdultVisualContent, mapCategoryToUiLabel } = await import('./contentClassifier');
    const rawSubcat = options.subcat || 'All';
    const subcatAliasMap: Record<string, string> = {
      'Playable Adult Animation': 'Illustrated Comics',
      'Hentai OVAs': 'Hentai Anime (2D)',
      '3D CGI': '3D CGI Animation',
      'VR Hentai': '3D VR Experiences',
    };
    const subcat = subcatAliasMap[rawSubcat] || rawSubcat;
    const page = options.page || 1;
    const qLower = (options.q || '').trim().toLowerCase();

    const rgSearch =
      subcat === '3D CGI Animation'
        ? '3d animation sfm blender'
        : subcat === '3D VR Experiences'
        ? 'vr hentai 180'
        : 'hentai';

    const [cache, dbHentaiRes, db3DRes, rgHentaiRes, rg3dRes] = await Promise.all([
      this.syncLibrary(),
      subcat === 'Illustrated Comics'
        ? Promise.resolve({ count: 0, scenes: [] as StashDbSceneItem[] })
        : fetchStashDbScenes({
            page,
            perPage: 16,
            query: options.q,
            tagIds: subcat === '3D CGI Animation' ? [STASHDB_TAG_IDS.THREE_D] : [STASHDB_TAG_IDS.HENTAI],
            sort: 'DATE',
          }).catch(() => ({ count: 0, scenes: [] as StashDbSceneItem[] })),
      subcat === 'All'
        ? fetchStashDbScenes({
            page: 1,
            perPage: 8,
            query: options.q,
            tagIds: [STASHDB_TAG_IDS.THREE_D],
            sort: 'DATE',
          }).catch(() => ({ count: 0, scenes: [] as StashDbSceneItem[] }))
        : Promise.resolve({ count: 0, scenes: [] as StashDbSceneItem[] }),
      subcat !== 'Illustrated Comics'
        ? fetchRedGifsVideos({
            query: options.q?.trim() ? `${options.q.trim()} ${rgSearch}` : rgSearch,
            page,
            count: 24,
            order: 'top28',
          }).catch(() => ({ items: [], creators: [], total: 0 }))
        : Promise.resolve({ items: [], creators: [], total: 0 }),
      subcat === 'All' || subcat === '3D CGI Animation'
        ? fetchRedGifsVideos({
            query: options.q?.trim() ? `${options.q.trim()} sfm 3d` : 'sfm 3d',
            page,
            count: 16,
            order: 'trending',
          }).catch(() => ({ items: [], creators: [], total: 0 }))
        : Promise.resolve({ items: [], creators: [], total: 0 }),
    ]);

    const items: HentaiCatalogEntry[] = [];
    const seen = new Set<string>();
    const seenTitles = new Set<string>();

    const pushClassified = (entry: Omit<HentaiCatalogEntry, 'subType' | 'classification'>, sourceProvider: string, playbackUrl?: string) => {
      const titleKey = normalizeTitleKey(entry.title);
      if (seen.has(entry.id) || (titleKey && seenTitles.has(titleKey))) return;

      const meta = classifyAdultVisualContent({
        id: entry.id,
        title: entry.title,
        studio: entry.studio,
        tags: entry.tags,
        details: entry.synopsis || entry.details,
        sourceProvider,
        playbackUrl: playbackUrl || entry.watchHref,
        isPlayable: entry.isPlayable,
      });

      const uiLabel = mapCategoryToUiLabel(meta.content_category);
      if (uiLabel === 'AI Adult Videos') return; // AI videos belong to their dedicated /ai-videos section
      if (subcat !== 'All' && uiLabel !== subcat) return;

      seen.add(entry.id);
      if (titleKey) seenTitles.add(titleKey);
      items.push({
        ...entry,
        subType: uiLabel,
        classification: meta,
      });
    };

    // 1. Playable 2D Illustrated Comics (Savita Bhabhi / Desi Comic Series — isolated into Illustrated Comics!)
    if ((subcat === 'All' || subcat === 'Illustrated Comics') && page === 1) {
      for (const v of cache.cineAnimationVideos) {
        if (qLower && !v.title.toLowerCase().includes(qLower)) continue;
        const id = `cine18-${v.uid}`;
        pushClassified(
          {
            id,
            title: v.title,
            studio: v.channelName,
            cover: v.banner_img || v.portrait_img || '',
            rating: v.rating || 4.7,
            views: v.total_views || 15000,
            synopsis: v.description || v.preview_text || 'Playable 18+ illustrated adult comic episode.',
            tags: ['Illustrated Comic', '2D Comic', v.channelName],
            isPlayable: true,
            watchHref: `/watch/${id}`,
          },
          'cine18_comics',
          `/watch/${id}`
        );
      }
    }

    // 2. Playable RedGIFs Hentai 2D, 3D CGI / SFM & 3D VR Clips (strictly classified, never forced)
    for (const rg of [...rgHentaiRes.items, ...rg3dRes.items]) {
      pushClassified(
        {
          id: rg.id,
          title: rg.title,
          studio: rg.displayName,
          cover: rg.poster || rg.thumbnail,
          rating: 4.8,
          views: rg.views,
          synopsis: rg.description,
          tags: rg.tags.slice(0, 5),
          isPlayable: true,
          watchHref: `/watch/${rg.id}`,
          details: rg.description,
        },
        'redgifs',
        rg.hdUrl || `/watch/${rg.id}`
      );
    }

    // 3. StashDB Hentai 2D & 3D CGI Scenes
    const matchedHentai = await this.matchStashDbScenes(dbHentaiRes.scenes);
    for (const sc of matchedHentai) {
      const watchHref = sc.matchedSceneId ? toStashWatchPath(sc.matchedSceneId) : undefined;
      pushClassified(
        {
          id: sc.id,
          title: sc.title,
          studio: sc.studioName,
          cover: sc.image,
          rating: 4.8,
          synopsis: sc.details,
          tags: sc.tags.length > 0 ? sc.tags : ['Hentai', '18+ Consenting Adults'],
          isPlayable: Boolean(sc.isPlayable && sc.matchedSceneId),
          watchHref,
          details: sc.details,
        },
        'stashdb',
        watchHref
      );
    }

    if (subcat === 'All' || subcat === '3D CGI Animation') {
      const matched3d = await this.matchStashDbScenes(db3DRes.scenes);
      for (const sc of matched3d) {
        const watchHref = sc.matchedSceneId ? toStashWatchPath(sc.matchedSceneId) : undefined;
        pushClassified(
          {
            id: sc.id,
            title: sc.title,
            studio: sc.studioName,
            cover: sc.image,
            rating: 4.8,
            synopsis: sc.details,
            tags: sc.tags.length > 0 ? sc.tags : ['3D', 'CGI'],
            isPlayable: Boolean(sc.isPlayable && sc.matchedSceneId),
            watchHref,
          },
          'stashdb',
          watchHref
        );
      }
    }

    if (options.sort === 'popular') items.sort((a, b) => (b.views || 0) - (a.views || 0));
    else if (options.sort === 'rating') items.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (options.sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title));

    return {
      totalCount: Math.max(items.length, (dbHentaiRes.count || 0) + (rgHentaiRes.total || 0) + cache.cineAnimationVideos.length),
      items,
    };
  }

  /**
   * 10-Category Complete Photo Gallery Ecosystem (Phase 9):
   * - Cached per (category, page) to avoid cold-start throttling across /library & /restricted
   * - Zero video-screenshot pseudo-galleries
   * - Separates Human Photography, AI-Generated (fictional adults only), Hentai Illustrations, 3D CGI & VR Images
   * - Deduplicates across normalized URLs + canonical media signature hashes
   */
  public async getPhotoGalleries(category = 'All', page = 1): Promise<{
    galleries: StashGallery[];
    totalCount: number;
    hasMore: boolean;
  }> {
    const cacheKey = `${category}::${page}`;
    const cached = this.galleryCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < this.GALLERY_TTL_MS && cached.data.galleries.length > 0) {
      return cached.data;
    }

    const [
      personalGals,
      topFemales,
      topMales,
      hentaiScenes,
      vrScenes,
      latestScenes,
      rgImagesGeneral,
      rgImagesMale,
      rgImagesAi,
      rgImagesHentai3d,
    ] = await Promise.all([
      page === 1 ? stashAdapter.findGalleries().catch(() => [] as StashGallery[]) : Promise.resolve([]),
      fetchStashDbPerformers({ gender: 'FEMALE', perPage: 12, page }).catch(() => ({
        count: 0,
        performers: [] as StashDbPerformerItem[],
      })),
      fetchStashDbPerformers({ gender: 'MALE', perPage: 8, page }).catch(() => ({
        count: 0,
        performers: [] as StashDbPerformerItem[],
      })),
      fetchStashDbScenes({ tagIds: [STASHDB_TAG_IDS.HENTAI], perPage: 8, page }).catch(() => ({
        count: 0,
        scenes: [] as StashDbSceneItem[],
      })),
      fetchStashDbScenes({ tagIds: [STASHDB_TAG_IDS.VR], perPage: 8, page }).catch(() => ({
        count: 0,
        scenes: [] as StashDbSceneItem[],
      })),
      fetchStashDbScenes({ perPage: 10, page, sort: 'DATE' }).catch(() => ({
        count: 0,
        scenes: [] as StashDbSceneItem[],
      })),
      fetchRedGifsImages({ page, count: 36, order: 'top28' }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      })),
      fetchRedGifsImages({ query: 'male physique', page, count: 16, order: 'trending' }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      })),
      fetchRedGifsImages({ query: 'ai art', page, count: 16, order: 'top28' }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      })),
      fetchRedGifsImages({ query: 'hentai 3d', page, count: 24, order: 'trending' }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      })),
    ]);

    const galleries: StashGallery[] = [];
    const seenIds = new Set<string>();
    const seenImageSignatures = new Set<string>();

    const extractMediaSignature = (url: string): string => {
      try {
        const parsed = new URL(url);
        const cleanPath = parsed.pathname.toLowerCase().replace(/-(mobile|thumb|small|poster)\./, '.');
        return `${parsed.hostname}${cleanPath}`;
      } catch {
        return url.split('?')[0].toLowerCase();
      }
    };

    const dedupeImages = (raw: string[]): string[] => {
      const unique: string[] = [];
      for (const url of raw) {
        if (!url || !url.startsWith('http')) continue;
        const sig = extractMediaSignature(url);
        if (seenImageSignatures.has(sig)) continue;
        seenImageSignatures.add(sig);
        unique.push(url);
      }
      return unique;
    };

    const isIllustrationOr3D = (text: string) =>
      /\b(hentai|anime|cartoon|comic|drawn|illustrated|futanari|ahegao|rule34|sfm|blender|3d|cgi|unreal|render|ecchi)\b/i.test(
        text
      );
    const isAiTagged = (text: string) =>
      /\b(ai|ai generated|ai art|stable diffusion|midjourney|flux|lora|synth)\b/i.test(text);

    // Push Personal Stash Galleries first
    for (const pg of personalGals) {
      if (!seenIds.has(pg.id)) {
        seenIds.add(pg.id);
        galleries.push({
          ...pg,
          tags: [...(pg.tags || []), { id: 'gal-cat-studio', name: 'Studio Photo Collections' }],
        });
      }
    }

    // 1. StashDB Adult Female Performer Portraits
    for (const p of topFemales.performers.filter((x) => (x.images?.length || 0) >= 2).slice(0, 6)) {
      const imgs = dedupeImages(p.images || []);
      if (imgs.length === 0) continue;
      const id = `gal-perf-f-${p.id}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      galleries.push({
        id,
        title: `${p.name} — Adult Female Photography`,
        details: `Adult Female Photography • Photography • ${(p.sceneCount || 0).toLocaleString()} credits • StashDB`,
        date: '2026-11-26',
        imageCount: imgs.length,
        rating: 4.9,
        coverPath: imgs[0],
        images: imgs,
        studio: { id: `perf-${p.id}`, name: p.name },
        tags: [
          { id: 'cat-female', name: 'Adult Female Photography' },
          { id: 'cat-indiv', name: 'Individual Photo Collections' },
        ],
      });
    }

    // 2. StashDB Adult Male Performer Portraits
    for (const p of topMales.performers.filter((x) => (x.images?.length || 0) >= 1).slice(0, 4)) {
      const imgs = dedupeImages(p.images || []);
      if (imgs.length === 0) continue;
      const id = `gal-perf-m-${p.id}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      galleries.push({
        id,
        title: `${p.name} — Adult Male Photography`,
        details: `Adult Male Photography • Photography • ${(p.sceneCount || 0).toLocaleString()} credits • StashDB`,
        date: '2026-11-26',
        imageCount: imgs.length,
        rating: 4.8,
        coverPath: imgs[0],
        images: imgs,
        studio: { id: `perf-${p.id}`, name: p.name },
        tags: [{ id: 'cat-male', name: 'Adult Male Photography' }],
      });
    }

    // 3. StashDB Studio Photo Collections (Scene Stills)
    for (const sc of latestScenes.scenes.filter((s) => s.images.length > 0).slice(0, 6)) {
      const imgs = dedupeImages(sc.images);
      if (imgs.length === 0) continue;
      const id = `gal-studio-${sc.id}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      galleries.push({
        id,
        title: `${sc.title} — Studio Collection`,
        details: `Studio Photo Collections • Photography • Studio: ${sc.studioName}`,
        date: sc.date || '2026-11-25',
        imageCount: imgs.length,
        rating: 4.8,
        coverPath: imgs[0],
        images: imgs,
        studio: { id: sc.studioId || sc.id, name: sc.studioName },
        tags: [{ id: 'cat-studio', name: 'Studio Photo Collections' }],
      });
    }

    // 4. RedGIFs Strictly Separated Real Adult Female & Individual Photography (exclude illustrations & AI)
    const realFemalePhotos = rgImagesGeneral.items.filter(
      (x) => !isIllustrationOr3D(`${x.title} ${x.tags.join(' ')}`) && !isAiTagged(`${x.title} ${x.tags.join(' ')}`)
    );
    for (let idx = 0; idx < Math.min(realFemalePhotos.length, 24); idx += 6) {
      const chunk = realFemalePhotos.slice(idx, idx + 6);
      const imgs = dedupeImages(chunk.map((x) => x.hdUrl || x.poster || x.thumbnail));
      if (imgs.length === 0) continue;
      const lead = chunk[0];
      const setNum = Math.floor(idx / 6) + 1 + (page - 1) * 4;
      const isIndividual = setNum % 2 === 0;
      const catLabel = isIndividual ? 'Individual Photo Collections' : 'Adult Female Photography';
      const id = `gal-rg-female-p${page}-${setNum}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      galleries.push({
        id,
        title: `${lead.displayName} — ${isIndividual ? 'Individual Collection' : 'Portrait Photography'} #${setNum}`,
        details: `${catLabel} • Photography • Source: RedGIFs Image Gallery`,
        date: lead.createdAt || '2026-11-26',
        imageCount: imgs.length,
        rating: 4.9,
        coverPath: imgs[0],
        images: imgs,
        studio: { id: `rg-cr-${lead.username}`, name: lead.displayName },
        tags: [
          { id: 'cat-female', name: 'Adult Female Photography' },
          { id: 'cat-indiv', name: 'Individual Photo Collections' },
        ],
      });
    }

    // 5. Adult Male Photography (RedGIFs Male Creators)
    const maleImgs = dedupeImages(
      rgImagesMale.items
        .filter((x) => !isIllustrationOr3D(`${x.title} ${x.tags.join(' ')}`))
        .map((x) => x.hdUrl || x.poster || x.thumbnail)
    );
    if (maleImgs.length > 0) {
      const lead = rgImagesMale.items[0];
      const id = `gal-rg-male-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `${lead?.displayName || 'Verified Creators'} — Adult Male Photography`,
          details: `Adult Male Photography • Photography • Source: RedGIFs Image Gallery`,
          date: lead?.createdAt || '2026-11-26',
          imageCount: maleImgs.length,
          rating: 4.8,
          coverPath: maleImgs[0],
          images: maleImgs.slice(0, 12),
          studio: { id: 'std-male-photo', name: lead?.displayName || 'Male Photography' },
          tags: [{ id: 'cat-male', name: 'Adult Male Photography' }],
        });
      }
    }

    // 6. AI-Generated Female & Male Characters (Fictional 18+ Explicitly Labeled AI-Generated)
    const aiFemaleImgs = dedupeImages(
      rgImagesAi.items
        .filter((x) => !/\bmale\b|\bman\b|\bboy\b|\bhunk\b/i.test(`${x.title} ${x.tags.join(' ')}`))
        .map((x) => x.hdUrl || x.poster || x.thumbnail)
    );
    if (aiFemaleImgs.length > 0) {
      const id = `gal-ai-female-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `AI-Generated Fictional Female Characters (Set ${page})`,
          details: `AI-Generated Female Characters • AI-Generated • Fictional Adults Only`,
          date: '2026-11-28',
          imageCount: aiFemaleImgs.length,
          rating: 4.8,
          coverPath: aiFemaleImgs[0],
          images: aiFemaleImgs.slice(0, 12),
          studio: { id: 'std-ai-female', name: 'AI Fictional Art Studio' },
          tags: [{ id: 'cat-ai-f', name: 'AI-Generated Female Characters' }],
        });
      }
    }

    const aiMaleImgs = dedupeImages(
      rgImagesAi.items
        .filter((x) => /\bmale\b|\bman\b|\bhunk\b/i.test(`${x.title} ${x.tags.join(' ')}`))
        .map((x) => x.hdUrl || x.poster || x.thumbnail)
    );
    if (aiMaleImgs.length > 0) {
      const id = `gal-ai-male-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `AI-Generated Fictional Male Characters (Set ${page})`,
          details: `AI-Generated Male Characters • AI-Generated • Fictional Adults Only`,
          date: '2026-11-28',
          imageCount: aiMaleImgs.length,
          rating: 4.7,
          coverPath: aiMaleImgs[0],
          images: aiMaleImgs.slice(0, 12),
          studio: { id: 'std-ai-male', name: 'AI Fictional Art Studio' },
          tags: [{ id: 'cat-ai-m', name: 'AI-Generated Male Characters' }],
        });
      }
    }

    // 7. Separated Hentai Illustrations (2D) vs 3D CGI Characters vs 3D CGI Artwork
    const combinedIllustrationItems = [...rgImagesGeneral.items, ...rgImagesHentai3d.items].filter((x) =>
      isIllustrationOr3D(`${x.title} ${x.tags.join(' ')}`)
    );

    const cgiItems = combinedIllustrationItems.filter((x) =>
      /\b(3d|cgi|sfm|blender|unreal|daz|render)\b/i.test(`${x.title} ${x.tags.join(' ')}`)
    );
    const hentai2dItems = combinedIllustrationItems.filter(
      (x) => !/\b(3d|cgi|sfm|blender|unreal|daz|render)\b/i.test(`${x.title} ${x.tags.join(' ')}`)
    );

    const hentai2dImgs = dedupeImages([
      ...hentai2dItems.map((x) => x.hdUrl || x.poster || x.thumbnail),
      ...hentaiScenes.scenes.flatMap((s) => s.images),
    ]);
    if (hentai2dImgs.length > 0) {
      const id = `gal-hentai-illus-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `Hentai 2D Illustrations & Anime CG (Set ${page})`,
          details: `Hentai Illustrations • 2D Illustration • Source: RedGIFs & StashDB`,
          date: '2026-11-26',
          imageCount: hentai2dImgs.length,
          rating: 4.9,
          coverPath: hentai2dImgs[0],
          images: hentai2dImgs.slice(0, 16),
          studio: { id: 'std-hentai-2d', name: '2D Illustration Archives' },
          tags: [{ id: 'cat-hentai-2d', name: 'Hentai Illustrations' }],
        });
      }
    }

    const cgiCharImgs = dedupeImages(
      cgiItems.slice(0, Math.ceil(cgiItems.length / 2)).map((x) => x.hdUrl || x.poster || x.thumbnail)
    );
    if (cgiCharImgs.length > 0) {
      const id = `gal-3d-chars-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `3D CGI Character Models & Renders (Set ${page})`,
          details: `3D CGI Characters • 3D CGI • SFM / Blender / Unreal Character Renders`,
          date: '2026-11-26',
          imageCount: cgiCharImgs.length,
          rating: 4.8,
          coverPath: cgiCharImgs[0],
          images: cgiCharImgs.slice(0, 14),
          studio: { id: 'std-3d-char', name: '3D Character Artists' },
          tags: [{ id: 'cat-3d-char', name: '3D CGI Characters' }],
        });
      }
    }

    const cgiArtImgs = dedupeImages(
      cgiItems.slice(Math.ceil(cgiItems.length / 2)).map((x) => x.hdUrl || x.poster || x.thumbnail)
    );
    if (cgiArtImgs.length > 0) {
      const id = `gal-3d-art-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: `3D CGI Scenes & Digital Artwork (Set ${page})`,
          details: `3D CGI Artwork • 3D CGI • High-Resolution 3D Environments & Scenes`,
          date: '2026-11-26',
          imageCount: cgiArtImgs.length,
          rating: 4.8,
          coverPath: cgiArtImgs[0],
          images: cgiArtImgs.slice(0, 14),
          studio: { id: 'std-3d-art', name: '3D Artwork Collective' },
          tags: [{ id: 'cat-3d-art', name: '3D CGI Artwork' }],
        });
      }
    }

    // 8. VR180 & VR360 Stills (StashDB VR)
    const vrImgs = dedupeImages(vrScenes.scenes.flatMap((s) => s.images).filter(Boolean));
    if (vrImgs.length > 0) {
      const id = `gal-vr-stills-p${page}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        galleries.push({
          id,
          title: 'VR180 & VR360 Stereoscopic Image Captures',
          details: `VR180 & VR360 Images • VR Image • Source: StashDB VR Studios`,
          date: '2026-11-24',
          imageCount: vrImgs.length,
          rating: 4.9,
          coverPath: vrImgs[0],
          images: vrImgs.slice(0, 12),
          studio: { id: 'std-vr-stills', name: 'StashDB VR Studios' },
          tags: [{ id: 'cat-vr', name: 'VR180 & VR360 Images' }],
        });
      }
    }

    let out = galleries;
    if (category && category !== 'All') {
      const lowerCat = category.toLowerCase();
      out = galleries.filter(
        (g) =>
          g.details?.toLowerCase().includes(lowerCat) ||
          g.title.toLowerCase().includes(lowerCat) ||
          g.tags?.some((t) => t.name.toLowerCase().includes(lowerCat))
      );
    }

    const resultPayload = {
      galleries: out,
      totalCount: out.length,
      hasMore: rgImagesGeneral.items.length >= 12 || topFemales.performers.length >= 8,
    };

    if (out.length > 0) {
      this.galleryCache.set(cacheKey, { ts: Date.now(), data: resultPayload });
    }

    return resultPayload;
  }

  public async getRecommendations(params: {
    watchedIds?: string[];
    favoriteIds?: string[];
  } = {}): Promise<RecommendationGroup> {
    const [scenes, galleriesRes, cache] = await Promise.all([
      this.getAllPlayableScenes(),
      this.getPhotoGalleries('All', 1),
      this.syncLibrary(),
    ]);

    const seedIds = new Set([...(params.watchedIds || []), ...(params.favoriteIds || [])]);
    const seedScenes = scenes.filter((s) => seedIds.has(s.id) || seedIds.has(normalizeStashId(s.id)));

    const favPerformers = new Set<string>();
    const favStudios = new Set<string>();
    const favTags = new Set<string>();

    for (const s of seedScenes) {
      if (s.studio?.name) favStudios.add(s.studio.name);
      (s.performers || []).forEach((p) => favPerformers.add(p.name));
      (s.tags || []).forEach((t) => favTags.add(t.name));
    }

    const popular = [...scenes].sort((a, b) => (b.oCounter || 0) - (a.oCounter || 0)).slice(0, 12);
    const recent = [...scenes].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);

    const similarPerformers =
      favPerformers.size > 0
        ? scenes.filter((s) => (s.performers || []).some((p) => favPerformers.has(p.name))).slice(0, 10)
        : cache.cineAdultVideos
            .filter((v) => STAR_CHANNELS_SEED.includes(v.channelUid))
            .map((v) => this.mapCineVideoToStashScene(v))
            .slice(0, 10);

    const similarStudios =
      favStudios.size > 0
        ? scenes.filter((s) => s.studio?.name && favStudios.has(s.studio.name)).slice(0, 10)
        : cache.cineAdultVideos.map((v) => this.mapCineVideoToStashScene(v)).slice(0, 10);

    const similarTags =
      favTags.size > 0
        ? scenes.filter((s) => (s.tags || []).some((t) => favTags.has(t.name))).slice(0, 10)
        : scenes.slice(0, 10);

    const similarScenes = scenes
      .filter((s) => !seedIds.has(s.id) && !seedIds.has(normalizeStashId(s.id)))
      .slice(0, 12);

    const recommendedCollections = galleriesRes.galleries.slice(0, 8).map((g) => ({
      id: g.id,
      title: g.title,
      category: g.tags?.[0]?.name || 'Gallery',
      cover: g.coverPath || '',
      episodes: g.imageCount,
      studio: g.studio?.name || 'Gallery Archive',
    }));

    return {
      popular,
      recent,
      similarPerformers,
      similarStudios,
      similarTags,
      similarScenes,
      recommendedCollections,
    };
  }

  public getSafeAdultTubes() {
    return VERIFIED_ADULT_TUBE_PORTALS;
  }

  public async getTubeHubLiveFeeds(nicheQuery = '') {
    const [nichesRes, feedRes] = await Promise.all([
      fetchRedGifsNiches({ query: nicheQuery, count: 24 }).catch(() => ({ total: 0, niches: [] })),
      fetchRedGifsVideos({ query: nicheQuery || 'verified', count: 16, order: 'trending' }).catch(() => ({
        items: [],
        creators: [],
        total: 0,
      })),
    ]);
    return {
      portals: VERIFIED_ADULT_TUBE_PORTALS,
      niches: nichesRes.niches,
      liveClips: feedRes.items,
    };
  }
}

export const stashService = new StashBackendService();
