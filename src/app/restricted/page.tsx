'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ShieldAlert,
  Lock,
  Play,
  Flame,
  Users,
  Tag as TagIcon,
  Image as ImageIcon,
  Search,
  Database,
  CheckCircle2,
  Heart,
  Tv,
  Sparkles,
  Glasses,
  Globe,
  ExternalLink,
  RefreshCw,
  Clock,
  Building,
  Layers,
  AlertCircle,
  Bookmark,
  ChevronRight,
  Compass,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { normalizeStashId, toStashWatchPath, toImageProxyFallback } from '@/lib/utils/streamUtils';
import { diagnosticFetch } from '@/lib/diagnostics/bugDetector';
import { StashScene, StashGallery } from '@/types/library';
import {
  VERIFIED_ADULT_TUBE_PORTALS,
} from '@/lib/data/adultTubesData';
import StashDbPanel from '@/components/stash/StashDbPanel';
import {
  PerformerProfileModal,
  PhotoGalleryModal,
  SeriesDetailModal,
  StudioDetailModal,
} from '@/components/restricted/AdultMediaModals';

function imgFallback(e: React.SyntheticEvent<HTMLImageElement>, rawSrc?: string) {
  const img = e.currentTarget;
  if (!img.dataset.proxied && rawSrc && !rawSrc.startsWith('/') && !rawSrc.startsWith('data:')) {
    img.dataset.proxied = '1';
    img.src = toImageProxyFallback(rawSrc);
  }
}

type RestrictedTab =
  | 'all'
  | 'recent_uploads'
  | 'movies'
  | 'series'
  | 'studios'
  | 'performers'
  | 'tubes'
  | 'vr'
  | 'hentai'
  | 'ai_videos'
  | 'galleries'
  | 'stashdb'
  | 'recommendations';

const STORAGE_FAV_KEY = 'proz_18_favorites_v1';
const STORAGE_RECENT_TUBES_KEY = 'proz_18_recent_tubes_v1';

function RestrictedContent() {
  const searchParams = useSearchParams();
  const { user, verify18Plus, watchHistory } = useAuth();

  // Age Gate
  const [birthYear, setBirthYear] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const isUnlocked = user?.is18PlusVerified || false;

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<RestrictedTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'popular' | 'rating' | 'title'>('newest');
  const [resolutionFilter, setResolutionFilter] = useState<string>('all');
  const [studioFilter, setStudioFilter] = useState<string>('all');
  const [uploadKindFilter, setUploadKindFilter] = useState<'all' | 'video' | 'photo_gallery' | 'collection'>('all');
  const [hentaiSubcat, setHentaiSubcat] = useState<string>('All');
  const [hentaiSort, setHentaiSort] = useState<'newest' | 'popular' | 'rating' | 'title'>('newest');
  const [seriesSubcat, setSeriesSubcat] = useState<string>('All');
  const [seriesSort, setSeriesSort] = useState<'newest' | 'popular' | 'rating' | 'title'>('newest');
  const [seriesPage, setSeriesPage] = useState<number>(1);
  const [seriesTotalPages, setSeriesTotalPages] = useState<number>(1);
  const [seriesCategories, setSeriesCategories] = useState<string[]>([
    'All',
    'Ullu',
    'Alt Balaji',
    'Kooku & Primeplay',
    'MoodX & Hotshots',
    'Regional & Drama',
  ]);
  const [tubeCatFilter, setTubeCatFilter] = useState<string>('All');
  const [galleryCatFilter, setGalleryCatFilter] = useState<string>('All');
  const [galleryPage, setGalleryPage] = useState<number>(1);
  const [galleryHasMore, setGalleryHasMore] = useState<boolean>(false);
  const [loadingMoreGalleries, setLoadingMoreGalleries] = useState<boolean>(false);
  const [perfGender, setPerfGender] = useState<'FEMALE' | 'MALE' | 'TRANSGENDER_FEMALE' | 'ALL'>('FEMALE');
  const [perfLetter, setPerfLetter] = useState<string>('All');
  const [perfPlayableOnly, setPerfPlayableOnly] = useState<boolean>(false);
  const [perfPage, setPerfPage] = useState<number>(1);
  const [loadingMorePerfs, setLoadingMorePerfs] = useState<boolean>(false);
  const [studioIncludeMeta, setStudioIncludeMeta] = useState<boolean>(false);
  const [vrFormatFilter, setVrFormatFilter] = useState<string>('All');
  const [vrPage, setVrPage] = useState<number>(1);
  const [hentaiPage, setHentaiPage] = useState<number>(1);
  const [pageLimit, setPageLimit] = useState(24);
  const [tubeNiches, setTubeNiches] = useState<any[]>([]);
  const [tubeLiveClips, setTubeLiveClips] = useState<any[]>([]);
  const didInitialLoadRef = useRef<boolean>(false);

  // Sync URL query param (?tab=...)
  useEffect(() => {
    const tabParam = searchParams.get('tab') as RestrictedTab | null;
    if (tabParam) setActiveTab(tabParam);
  }, [searchParams]);

  // Persistent Favorites & Recent Tubes
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentTubeIds, setRecentTubeIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const f = localStorage.getItem(STORAGE_FAV_KEY);
      if (f) setFavorites(JSON.parse(f));
      const rt = localStorage.getItem(STORAGE_RECENT_TUBES_KEY);
      if (rt) setRecentTubeIds(JSON.parse(rt));
    } catch {}
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(STORAGE_FAV_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const recordTubeAccess = useCallback((tubeId: string) => {
    setRecentTubeIds((prev) => {
      const next = [tubeId, ...prev.filter((id) => id !== tubeId)].slice(0, 8);
      try {
        localStorage.setItem(STORAGE_RECENT_TUBES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Backend Data States (100% automatic backend connection)
  const [backendStatus, setBackendStatus] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  const [scenes, setScenes] = useState<StashScene[]>([]);
  const [recentUploads, setRecentUploads] = useState<any[]>([]);
  const [performers, setPerformers] = useState<any[]>([]);
  const [studios, setStudios] = useState<any[]>([]);
  const [seriesItems, setSeriesItems] = useState<any[]>([]);
  const [vrItems, setVrItems] = useState<any[]>([]);
  const [vrTotalCount, setVrTotalCount] = useState<number>(0);
  const [hentaiItems, setHentaiItems] = useState<any[]>([]);
  const [hentaiTotalCount, setHentaiTotalCount] = useState<number>(0);
  const [galleries, setGalleries] = useState<StashGallery[]>([]);
  const [recommendations, setRecommendations] = useState<any>(null);

  // Interactive Detail Modals
  const [selectedPerformerId, setSelectedPerformerId] = useState<string | null>(null);
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<any | null>(null);
  const [selectedVrMeta, setSelectedVrMeta] = useState<any | null>(null);
  const [lightboxGallery, setLightboxGallery] = useState<{ title: string; images: string[] } | null>(null);

  const loadAllEcosystemData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [
        srvRes,
        scenesRes,
        uploadsRes,
        perfsRes,
        studiosRes,
        galRes,
        seriesRes,
        vrRes,
        hentaiRes,
        tubesRes,
      ] = await Promise.all([
        diagnosticFetch('/api/library/servers', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch('/api/library/stash/scenes', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch('/api/library/stash/recent-uploads', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch(`/api/library/stash/performers?gender=${perfGender}&letter=${perfLetter === 'All' ? '' : perfLetter}&page=1`, { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch(`/api/library/stash/studios?includeMetadata=${studioIncludeMeta}`, { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch('/api/library/stash/galleries?page=1', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch('/api/library/stash/series?page=1&sort=newest', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch(`/api/library/stash/vr?format=${encodeURIComponent(vrFormatFilter)}&page=1`, { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch(`/api/library/stash/hentai?subcat=${encodeURIComponent(hentaiSubcat)}&sort=${hentaiSort}&page=1`, { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
        diagnosticFetch('/api/library/stash/tubes', { category: 'stash' }).then((r) => r.json()).catch(() => ({})),
      ]);

      if (srvRes?.backendStatus) setBackendStatus(srvRes.backendStatus);
      if (Array.isArray(scenesRes?.scenes)) setScenes(scenesRes.scenes);
      if (Array.isArray(uploadsRes?.uploads)) setRecentUploads(uploadsRes.uploads);
      if (Array.isArray(perfsRes?.performers)) {
        setPerformers(perfsRes.performers);
        setPerfPage(1);
      }
      if (Array.isArray(studiosRes?.studios)) setStudios(studiosRes.studios);
      if (Array.isArray(galRes?.galleries)) {
        setGalleries(galRes.galleries);
        setGalleryHasMore(Boolean(galRes.hasMore));
        setGalleryPage(1);
      }
      if (Array.isArray(seriesRes?.series)) {
        setSeriesItems(seriesRes.series);
        setSeriesTotalPages(seriesRes.totalPages || 1);
        setSeriesPage(seriesRes.page || 1);
        if (Array.isArray(seriesRes.categories) && seriesRes.categories.length > 0) {
          setSeriesCategories(seriesRes.categories);
        }
      }
      if (Array.isArray(vrRes?.scenes)) {
        setVrItems(vrRes.scenes);
        setVrTotalCount(vrRes.totalCount || vrRes.scenes.length);
        setVrPage(1);
      }
      if (Array.isArray(hentaiRes?.items)) {
        setHentaiItems(hentaiRes.items);
        setHentaiTotalCount(hentaiRes.totalCount || hentaiRes.items.length);
        setHentaiPage(1);
      }
      if (Array.isArray(tubesRes?.niches)) setTubeNiches(tubesRes.niches);
      if (Array.isArray(tubesRes?.liveClips)) setTubeLiveClips(tubesRes.liveClips);
    } finally {
      didInitialLoadRef.current = true;
      setLoadingData(false);
    }
    // Initial full load; individual filter toggles below update only their own slice without page flicker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isUnlocked && !didInitialLoadRef.current) {
      loadAllEcosystemData();
    }
  }, [isUnlocked, loadAllEcosystemData]);

  // Smooth per-section filter updates (skipped on initial mount since Promise.all handles mount)
  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(`/api/library/stash/performers?gender=${perfGender}&letter=${perfLetter === 'All' ? '' : perfLetter}&page=1`)
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.performers)) {
          setPerformers(res.performers);
          setPerfPage(1);
        }
      })
      .catch(() => {});
  }, [isUnlocked, perfGender, perfLetter]);

  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(`/api/library/stash/studios?includeMetadata=${studioIncludeMeta}`)
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.studios)) setStudios(res.studios);
      })
      .catch(() => {});
  }, [isUnlocked, studioIncludeMeta]);

  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(
      `/api/library/stash/series?subcat=${encodeURIComponent(seriesSubcat)}&sort=${seriesSort}&page=${seriesPage}`
    )
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.series)) {
          setSeriesItems(res.series);
          setSeriesTotalPages(res.totalPages || 1);
        }
      })
      .catch(() => {});
  }, [isUnlocked, seriesSubcat, seriesSort, seriesPage]);

  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(`/api/library/stash/galleries?category=${encodeURIComponent(galleryCatFilter)}&page=1`)
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.galleries)) {
          setGalleries(res.galleries);
          setGalleryHasMore(Boolean(res.hasMore));
          setGalleryPage(1);
        }
      })
      .catch(() => {});
  }, [isUnlocked, galleryCatFilter]);

  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(`/api/library/stash/vr?format=${encodeURIComponent(vrFormatFilter)}&page=1`)
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.scenes)) {
          setVrItems(res.scenes);
          setVrTotalCount(res.totalCount || res.scenes.length);
          setVrPage(1);
        }
      })
      .catch(() => {});
  }, [isUnlocked, vrFormatFilter]);

  useEffect(() => {
    if (!isUnlocked || !didInitialLoadRef.current) return;
    fetch(`/api/library/stash/hentai?subcat=${encodeURIComponent(hentaiSubcat)}&sort=${hentaiSort}&page=1`)
      .then((r) => r.json())
      .then((res) => {
        if (Array.isArray(res?.items)) {
          setHentaiItems(res.items);
          setHentaiTotalCount(res.totalCount || res.items.length);
          setHentaiPage(1);
        }
      })
      .catch(() => {});
  }, [isUnlocked, hentaiSubcat, hentaiSort]);

  // Separate lightweight recommendation refresh (prevents re-fetching whole library on favorite/progress tick)
  useEffect(() => {
    if (!isUnlocked) return;
    const watchedIds = watchHistory.slice(0, 20).map((h) => h.contentId).join(',');
    const favIds = favorites.slice(0, 20).join(',');
    fetch(
      `/api/library/stash/recommendations?watched=${encodeURIComponent(
        watchedIds
      )}&favorites=${encodeURIComponent(favIds)}`
    )
      .then((r) => r.json())
      .then((recRes) => {
        if (recRes?.recommendations) setRecommendations(recRes.recommendations);
      })
      .catch(() => {});
  }, [isUnlocked, favorites, watchHistory]);

  const handleLoadMorePerformers = async () => {
    const nextPage = perfPage + 1;
    setLoadingMorePerfs(true);
    try {
      const res = await fetch(
        `/api/library/stash/performers?gender=${perfGender}&letter=${perfLetter === 'All' ? '' : perfLetter}&page=${nextPage}${
          searchQuery.trim() ? `&q=${encodeURIComponent(searchQuery.trim())}` : ''
        }`
      ).then((r) => r.json());
      if (Array.isArray(res?.performers) && res.performers.length > 0) {
        setPerformers((prev) => {
          const existing = new Set(prev.map((p) => p.id));
          const additions = res.performers.filter((p: any) => !existing.has(p.id));
          return [...prev, ...additions];
        });
        setPerfPage(nextPage);
      }
    } finally {
      setLoadingMorePerfs(false);
    }
  };

  const handleLoadMoreGalleries = async () => {
    if (loadingMoreGalleries || !galleryHasMore) return;
    const nextPage = galleryPage + 1;
    setLoadingMoreGalleries(true);
    try {
      const res = await fetch(
        `/api/library/stash/galleries?category=${encodeURIComponent(galleryCatFilter)}&page=${nextPage}`
      )
        .then((r) => r.json())
        .catch(() => ({}));
      if (Array.isArray(res?.galleries) && res.galleries.length > 0) {
        setGalleries((prev) => {
          const seen = new Set(prev.map((g) => g.id));
          return [...prev, ...res.galleries.filter((g: StashGallery) => !seen.has(g.id))];
        });
        setGalleryPage(nextPage);
        setGalleryHasMore(Boolean(res.hasMore));
      } else {
        setGalleryHasMore(false);
      }
    } finally {
      setLoadingMoreGalleries(false);
    }
  };

  const handleLoadMoreVr = async () => {
    const nextPage = vrPage + 1;
    const res = await fetch(
      `/api/library/stash/vr?format=${encodeURIComponent(vrFormatFilter)}&page=${nextPage}`
    )
      .then((r) => r.json())
      .catch(() => ({}));
    if (Array.isArray(res?.scenes) && res.scenes.length > 0) {
      setVrItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.scenes.filter((x: any) => !seen.has(x.id))];
      });
      setVrPage(nextPage);
    }
  };

  const handleLoadMoreHentai = async () => {
    const nextPage = hentaiPage + 1;
    const res = await fetch(
      `/api/library/stash/hentai?subcat=${encodeURIComponent(hentaiSubcat)}&page=${nextPage}`
    )
      .then((r) => r.json())
      .catch(() => ({}));
    if (Array.isArray(res?.items) && res.items.length > 0) {
      setHentaiItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.items.filter((x: any) => !seen.has(x.id))];
      });
      setHentaiPage(nextPage);
    }
  };

  // Infinite scroll auto-load for Performers & Galleries tabs
  const perfSentinelRef = React.useRef<HTMLDivElement | null>(null);
  const gallerySentinelRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab !== 'performers' || perfPlayableOnly || loadingMorePerfs) return;
    const node = perfSentinelRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMorePerformers();
        }
      },
      { rootMargin: '250px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [activeTab, perfPlayableOnly, loadingMorePerfs, perfPage]);

  useEffect(() => {
    if (activeTab !== 'galleries' || !galleryHasMore || loadingMoreGalleries) return;
    const node = gallerySentinelRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMoreGalleries();
        }
      },
      { rootMargin: '250px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [activeTab, galleryHasMore, loadingMoreGalleries, galleryPage]);

  const handleManualRefreshSync = async () => {
    setSyncing(true);
    try {
      await fetch('/api/library/stash/sync', { method: 'POST' });
      await loadAllEcosystemData();
    } finally {
      setSyncing(false);
    }
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const year = parseInt(birthYear, 10);
    const currentYear = new Date().getFullYear();

    if (isNaN(year) || year < 1920 || year > currentYear) {
      setErrorMsg('Please enter a valid 4-digit birth year.');
      return;
    }
    if (currentYear - year < 18) {
      setErrorMsg('Access denied: You must be at least 18 years old.');
      return;
    }
    verify18Plus(`${birthYear}-01-01`);
  };

  // Derived Enriched Lists (Strictly from real synced catalogs — zero hardcoded mock placeholders)
  const safeTubes = useMemo(
    () =>
      VERIFIED_ADULT_TUBE_PORTALS.map((t) => ({
        ...t,
        allowsInAppPlayback: false,
        limitation: t.limitation || 'External Site Directory — Opens safely in your browser.',
      })),
    []
  );

  const filteredVr = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? vrItems.filter(
          (vr) =>
            vr.title.toLowerCase().includes(q) ||
            (vr.studioName || '').toLowerCase().includes(q) ||
            (vr.performers || []).some((p: string) => p.toLowerCase().includes(q))
        )
      : vrItems;
  }, [vrItems, searchQuery]);

  const filteredScenes = useMemo(() => {
    let list = [...scenes];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.studio?.name || '').toLowerCase().includes(q) ||
          (s.performers || []).some((p) => p.name.toLowerCase().includes(q)) ||
          (s.tags || []).some((t) => t.name.toLowerCase().includes(q))
      );
    }
    if (studioFilter !== 'all') {
      list = list.filter((s) => s.studio?.name === studioFilter);
    }
    if (resolutionFilter !== 'all') {
      list = list.filter((s) => {
        const h = s.files?.[0]?.height || 1080;
        if (resolutionFilter === '4k') return h >= 2160;
        if (resolutionFilter === '1080p') return h >= 1080;
        return h < 1080;
      });
    }
    if (sortOrder === 'popular') list.sort((a, b) => (b.oCounter || 0) - (a.oCounter || 0));
    else if (sortOrder === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (sortOrder === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return list;
  }, [scenes, searchQuery, studioFilter, resolutionFilter, sortOrder]);

  const filteredUploads = useMemo(() => {
    let list = [...recentUploads];
    if (uploadKindFilter !== 'all') {
      list = list.filter((u) => u.kind === uploadKindFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (u) =>
          u.title.toLowerCase().includes(q) ||
          u.category.toLowerCase().includes(q) ||
          (u.studioName || '').toLowerCase().includes(q)
      );
    }
    if (sortOrder === 'popular') list.sort((a, b) => (b.views || 0) - (a.views || 0));
    else if (sortOrder === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    else list.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return list;
  }, [recentUploads, uploadKindFilter, searchQuery, sortOrder]);

  const filteredPerformers = useMemo(() => {
    let list = [...performers];
    if (perfPlayableOnly) {
      list = list.filter((p) => p.hasPlayableScenes || p.source === 'cine18');
    }
    const q = searchQuery.trim().toLowerCase();
    return q
      ? list.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.country || '').toLowerCase().includes(q) ||
            (p.aliases || []).some((a: string) => a.toLowerCase().includes(q))
        )
      : list;
  }, [performers, perfPlayableOnly, searchQuery]);

  const filteredStudios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? studios.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q)
        )
      : studios;
  }, [studios, searchQuery]);

  const filteredHentai = useMemo(() => {
    let list = [...hentaiItems];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (h) =>
          h.title.toLowerCase().includes(q) ||
          (h.studio || '').toLowerCase().includes(q) ||
          (h.tags || []).some((t: string) => t.toLowerCase().includes(q))
      );
    }
    return list;
  }, [hentaiItems, searchQuery]);

  const filteredSeries = useMemo(() => {
    let list = [...seriesItems];
    if (seriesSubcat !== 'All') {
      list = list.filter(
        (s) =>
          s.subcategory === seriesSubcat ||
          (s.studio || '').toLowerCase().includes(seriesSubcat.toLowerCase())
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.studio || '').toLowerCase().includes(q) ||
          (s.tags || []).some((t: string) => t.toLowerCase().includes(q))
      );
    }
    return list;
  }, [seriesItems, seriesSubcat, searchQuery]);

  const filteredGalleries = useMemo(() => {
    let list = [...galleries];
    if (galleryCatFilter !== 'All') {
      list = list.filter(
        (g) =>
          (g.details || '').toLowerCase().includes(galleryCatFilter.toLowerCase()) ||
          (g.tags || []).some((t) => t.name.toLowerCase().includes(galleryCatFilter.toLowerCase()))
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          (g.studio?.name || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [galleries, galleryCatFilter, searchQuery]);

  const filteredTubes = useMemo(() => {
    let list = safeTubes;
    if (tubeCatFilter !== 'All') {
      list = list.filter((t) => t.category.toLowerCase().includes(tubeCatFilter.toLowerCase()));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      );
    }
    return list;
  }, [safeTubes, tubeCatFilter, searchQuery]);

  const uniqueStudioNames = useMemo(
    () => Array.from(new Set(scenes.map((s) => s.studio?.name).filter(Boolean))) as string[],
    [scenes]
  );

  // Continue Watching & Favorites resolved & STRICTLY DEDUPLICATED against real synced library
  const continueWatchingItems = useMemo(() => {
    const stashHistory = watchHistory.filter(
      (h) => h.contentId.startsWith('stash-') || h.contentId.startsWith('cine18-')
    );
    const dedupMap = new Map<string, any>();

    for (const h of stashHistory) {
      const cleanId = h.contentId.replace(/^(stash-)+/, '');
      const match = scenes.find(
        (s) => s.id === h.contentId || s.id === cleanId || s.id === `stash-${cleanId}`
      );
      if (!match) continue;
      const existing = dedupMap.get(match.id);
      const nextProgress = Math.max(existing?.progressSeconds || 0, h.progressSeconds || 0);
      if (!existing || nextProgress >= (existing.progressSeconds || 0)) {
        dedupMap.set(match.id, {
          ...match,
          progressSeconds: nextProgress,
          totalDurationSeconds: h.totalDurationSeconds,
        });
      }
    }
    return Array.from(dedupMap.values());
  }, [watchHistory, scenes]);

  const favoriteScenes = useMemo(
    () => scenes.filter((s) => favorites.includes(s.id) || favorites.includes(normalizeStashId(s.id))),
    [scenes, favorites]
  );

  const navCategories: Array<{ id: RestrictedTab; label: string; icon: any; count?: number }> = [
    { id: 'all', label: 'All Stash & Adult Media', icon: Layers },
    { id: 'recent_uploads', label: 'Recent Uploads', icon: UploadCloud, count: recentUploads.length },
    { id: 'movies', label: 'Movies & Scenes', icon: Flame, count: scenes.length },
    { id: 'series', label: 'Hot Web Series', icon: Tv, count: seriesItems.length },
    { id: 'studios', label: 'Studios', icon: Building, count: studios.length },
    { id: 'performers', label: 'Performers', icon: Users, count: performers.length },
    { id: 'tubes', label: 'Tube Hub', icon: Globe, count: safeTubes.length },
    { id: 'vr', label: '3D VR & Interactive', icon: Glasses, count: vrItems.length },
    { id: 'hentai', label: 'Hentai & 3D', icon: Sparkles, count: hentaiItems.length },
    { id: 'ai_videos', label: 'AI Adult Videos', icon: Flame },
    { id: 'galleries', label: 'Photo Galleries', icon: ImageIcon, count: galleries.length },
    { id: 'stashdb', label: 'StashDB Catalogue', icon: Database },
    { id: 'recommendations', label: 'Recommended', icon: Compass },
  ];

  // ─── 18+ STRICT COMPLIANCE AGE GATE ───────────────────────────────────────────
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-proz-midnight text-proz-white flex flex-col items-center justify-center p-4 sm:p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-3xl cinema-card border border-proz-purple/40 shadow-purple-glow space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-bold tracking-widest uppercase text-rose-400">
              Statutory 18+ Age Verification
            </span>
            <h1 className="text-2xl font-black text-white">PRO 18+ Adult Ecosystem</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              This section provides age-gated adult entertainment, Stash library sync, and StashDB metadata strictly for consenting adults aged 18 and older.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/20 text-[11px] text-rose-200/90 text-left space-y-1">
            <p className="font-bold">Consenting Adults Compliance:</p>
            <p className="text-rose-200/75">
              Only lawful adult media involving verified consenting adults is indexed. Underage or non-consensual content is strictly blocked.
            </p>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            <div className="text-left">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Enter Birth Year to Confirm Age (18+)
              </label>
              <input
                type="number"
                min="1920"
                max={new Date().getFullYear()}
                placeholder="e.g., 1995"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-500 text-sm font-mono text-center tracking-widest"
              />
            </div>

            {errorMsg && (
              <div className="text-xs text-rose-400 font-medium bg-rose-950/50 p-2.5 rounded-lg border border-rose-500/30">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-rose-600 to-purple-600 text-white text-sm font-bold shadow-lg shadow-rose-600/30 hover:opacity-95 transition"
            >
              Verify Age &amp; Enter PRO 18+
            </button>
          </form>

          <Link href="/" className="block text-xs text-slate-400 hover:text-white transition">
            Return to Standard Family Mode
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-proz-midnight text-proz-white pb-20">
      {/* Header Banner */}
      <div className="relative overflow-hidden border-b border-proz-border/50 bg-gradient-to-r from-proz-purple/15 via-proz-navy to-proz-cyan/10 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                  <Lock className="w-3 h-3" /> PRO 18+ Ecosystem Unlocked
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                    backendStatus?.stashdb?.connected
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {backendStatus?.stashdb?.connected
                    ? `StashDB Auto-Connected (${backendStatus.stashdb.indexedScenesCount.toLocaleString()} indexed)`
                    : 'Backend Stash Syncing'}
                </span>
                {backendStatus?.personalStash && !backendStatus.personalStash.configured && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[10px] font-semibold">
                    <AlertCircle className="w-3 h-3" /> Personal Stash Server: STASH_SERVER_URL unset
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
                PRO <span className="text-rose-500">18+</span> Entertainment &amp; Stash Hub
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
                Recent Uploads, Studios, Performers, Tube Directory, 3D VR, Hentai &amp; 3D Animation, Hot Web Series, and Live StashDB Metadata — managed automatically on the backend.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleManualRefreshSync}
                disabled={syncing}
                className="px-4 py-2 rounded-xl glass-button-primary text-xs font-bold flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing Library...' : 'Refresh Backend Sync'}</span>
              </button>
              <Link
                href="/library"
                className="px-4 py-2 rounded-xl bg-proz-elevated hover:bg-proz-purple/15 border border-proz-border text-proz-white text-xs font-semibold flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5 text-proz-cyan" />
                <span>Gallery Tab</span>
              </Link>
            </div>
          </div>

          {/* Unified Search + Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search scenes, performers, studios, tags, VR, hentai..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-white/10 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-slate-200 focus:outline-none"
              >
                <option value="newest">Sort: Newest Added</option>
                <option value="popular">Sort: Popular</option>
                <option value="rating">Sort: Top Rated</option>
                <option value="title">Sort: A–Z</option>
              </select>

              <select
                value={resolutionFilter}
                onChange={(e) => setResolutionFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-slate-200 focus:outline-none"
              >
                <option value="all">Resolution: All</option>
                <option value="4k">4K UHD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="720p">720p HD</option>
              </select>
            </div>
          </div>

          {/* Horizontal Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {navCategories.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveTab(cat.id);
                    setPageLimit(24);
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all border ${
                    isActive
                      ? 'bg-gradient-to-r from-rose-600 to-purple-600 text-white border-rose-500 shadow-lg'
                      : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.09] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                  {cat.count !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px]">
                      {cat.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-12">
        {/* Loading Skeletons */}
        {loadingData && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-video rounded-2xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        )}

        {/* Continue Watching Carousel (Shown on Dashboard when history exists) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'recommendations') && continueWatchingItems.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-cyan-400" />
                <span>Continue Watching</span>
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {continueWatchingItems.slice(0, 4).map((sc: any) => (
                <Link
                  key={sc.id}
                  href={toStashWatchPath(sc.id)}
                  className="group rounded-2xl overflow-hidden bg-white/[0.03] border border-cyan-500/30 hover:border-cyan-400 transition"
                >
                  <div className="aspect-video relative bg-slate-900">
                    {sc.paths?.screenshot && (
                      <img src={sc.paths.screenshot} alt={sc.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    )}
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-cyan-300 font-mono">
                      Resume {Math.floor((sc.progressSeconds || 0) / 60)}m
                    </span>
                  </div>
                  <div className="p-3">
                    <h4 className="text-xs font-bold text-white truncate">{sc.title}</h4>
                    <p className="text-[10px] text-slate-400">{sc.studio?.name || 'Stash Media'}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Favorites Bar (Shown on All / Recommendations if user saved items) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'recommendations') && favoriteScenes.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-rose-400" />
              <span>Your Favorites &amp; Watchlist ({favoriteScenes.length})</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {favoriteScenes.slice(0, 4).map((sc) => (
                <Link
                  key={sc.id}
                  href={toStashWatchPath(sc.id)}
                  className="rounded-2xl overflow-hidden bg-white/[0.03] border border-rose-500/30 hover:border-rose-400 transition"
                >
                  <div className="aspect-video bg-slate-900">
                    {sc.paths?.screenshot && (
                      <img src={sc.paths.screenshot} alt={sc.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="p-3">
                    <h4 className="text-xs font-bold text-white truncate">{sc.title}</h4>
                    <p className="text-[10px] text-rose-300">{sc.studio?.name || 'Saved Scene'}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 1. RECENT UPLOADS SECTION (Section 2A) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'recent_uploads') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <UploadCloud className="w-5 h-5 text-cyan-400" />
                  <span>Recent Uploads (Photos, Scenes &amp; Collections)</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Auto-synchronized with Stash library &amp; authorized media channels • {filteredUploads.length} items indexed
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['all', 'video', 'photo_gallery', 'collection'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setUploadKindFilter(k)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold capitalize border ${
                      uploadKindFilter === k
                        ? 'bg-cyan-600 text-white border-cyan-500'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    {k.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {filteredUploads.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/10 text-center text-xs text-slate-400">
                No recent uploads match your filter criteria.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {(activeTab === 'all' ? filteredUploads.slice(0, 8) : filteredUploads.slice(0, pageLimit)).map(
                  (u) => (
                    <div
                      key={`${u.kind}-${u.id}`}
                      className="group rounded-2xl overflow-hidden bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 transition flex flex-col justify-between"
                    >
                      <div className="relative aspect-video bg-slate-900 overflow-hidden">
                        {u.thumbnail ? (
                          <img
                            src={u.thumbnail}
                            alt={u.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                            {u.category}
                          </div>
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/80 text-[10px] font-bold text-cyan-300 border border-white/15 uppercase">
                          {u.kind === 'photo_gallery' ? 'Photos' : u.kind === 'collection' ? 'Collection' : 'Video'}
                        </span>
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-white font-mono">
                          {u.uploadedAt}
                        </span>
                      </div>
                      <div className="p-3 space-y-2">
                        <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-1">
                          {u.title}
                        </h4>
                        <p className="text-[11px] text-slate-400 truncate">
                          {u.studioName || u.category} • {u.durationOrCount}
                        </p>
                        {u.galleryImages ? (
                          <button
                            onClick={() =>
                              setLightboxGallery({ title: u.title, images: u.galleryImages })
                            }
                            className="w-full py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/30 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>View Photo Gallery</span>
                          </button>
                        ) : (
                          <Link
                            href={u.watchHref || toStashWatchPath(u.id)}
                            className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-white" />
                            <span>Play Inside PROZ</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        )}

        {/* 2. MOVIES & PLAYABLE SCENES (Section 2I) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'movies') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-rose-500" />
                <span>Movies &amp; Playable Scenes</span>
              </h2>
              <select
                value={studioFilter}
                onChange={(e) => setStudioFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs text-slate-200"
              >
                <option value="all">All Studios ({uniqueStudioNames.length})</option>
                {uniqueStudioNames.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {filteredScenes.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/10 text-center text-xs text-slate-400">
                No playable scenes matched your filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {(activeTab === 'all' ? filteredScenes.slice(0, 8) : filteredScenes.slice(0, pageLimit)).map(
                  (scene) => {
                    const isFav = favorites.includes(scene.id);
                    const href = toStashWatchPath(scene.id);
                    return (
                      <div
                        key={scene.id}
                        className="group rounded-2xl overflow-hidden bg-white/[0.03] border border-white/10 hover:border-rose-500/40 transition flex flex-col justify-between"
                      >
                        <Link href={href} className="block relative aspect-video bg-slate-900 overflow-hidden">
                          {scene.paths?.screenshot && (
                            <img
                              src={scene.paths.screenshot}
                              alt={scene.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              loading="lazy"
                            />
                          )}
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                            <Play className="w-9 h-9 text-white fill-white" />
                          </div>
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                            {scene.files?.[0]?.height ? `${scene.files[0].height}p` : 'HD'}
                          </span>
                        </Link>
                        <div className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-1">
                              {scene.title}
                            </h4>
                            <button
                              onClick={() => toggleFavorite(scene.id)}
                              className="shrink-0 p-1 rounded hover:bg-white/10"
                              title="Toggle Favorite"
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${
                                  isFav ? 'text-rose-500 fill-rose-500' : 'text-slate-400'
                                }`}
                              />
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {scene.studio?.name || 'Stash Vault'} •{' '}
                            {(scene.performers || []).filter((p) => p.name && !/^unkn/i.test(p.name)).map((p) => p.name).join(', ') ||
                              (scene.files?.[0]?.duration
                                ? `${Math.max(1, Math.round(scene.files[0].duration / 60))}m Full HD`
                                : 'Adult Movie / Scene')}
                          </p>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </section>
        )}

        {/* 3. HOT WEB SERIES & DRAMA (Real Live Cine18 OTT Catalog) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'series') && (
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <h2 className="text-xl font-black text-proz-white flex items-center gap-2">
                <Tv className="w-5 h-5 text-proz-cyan" />
                <span>Hot Web Series &amp; Drama ({filteredSeries.length})</span>
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {seriesCategories.map((sub) => (
                  <button
                    key={sub}
                    onClick={() => {
                      setSeriesSubcat(sub);
                      setSeriesPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      seriesSubcat === sub
                        ? 'bg-proz-cyan text-slate-950 border-proz-cyan font-bold'
                        : 'bg-proz-elevated text-proz-grey border-proz-border hover:text-proz-white'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
                <select
                  value={seriesSort}
                  onChange={(e) => {
                    setSeriesSort(e.target.value as any);
                    setSeriesPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg glass-input text-[11px] font-semibold"
                >
                  <option value="newest">Newest</option>
                  <option value="popular">Most Popular</option>
                  <option value="rating">Top Rated</option>
                  <option value="title">A–Z</option>
                </select>
              </div>
            </div>

            {filteredSeries.length === 0 ? (
              <div className="p-8 rounded-2xl cinema-card text-center text-xs text-proz-grey">
                No hot web series matched &ldquo;{seriesSubcat}&rdquo;.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {(activeTab === 'all' ? filteredSeries.slice(0, 8) : filteredSeries).map((ser) => (
                    <div
                      key={ser.id}
                      onClick={() => setSelectedSeries(ser)}
                      className="cursor-pointer rounded-2xl overflow-hidden cinema-card cinema-card-hover flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-video relative bg-proz-elevated">
                          {ser.banner ? (
                            <img
                              src={ser.banner}
                              alt={ser.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => imgFallback(e, ser.banner)}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-proz-grey">
                              {ser.studio}
                            </div>
                          )}
                          <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-proz-cyan text-slate-950 text-[10px] font-bold">
                            {ser.studio}
                          </span>
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-proz-cyan font-bold">
                            ★ {(ser.rating || 4.7).toFixed(1)}
                          </span>
                        </div>
                        <div className="p-3.5 space-y-1">
                          <h3 className="text-sm font-black text-proz-white line-clamp-1">{ser.title}</h3>
                          <p className="text-[11px] text-proz-cyan truncate">{ser.subcategory}</p>
                          <p className="text-xs text-proz-grey line-clamp-2">{ser.synopsis}</p>
                        </div>
                      </div>
                      <div className="px-3.5 pb-3.5 flex items-center justify-between text-xs text-proz-cyan font-bold">
                        <span>Open Episodes &amp; Play</span>
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </div>
                  ))}
                </div>
                {activeTab === 'series' && seriesTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSeriesPage((p) => Math.max(1, p - 1))}
                      disabled={seriesPage <= 1}
                      className="px-3.5 py-1.5 rounded-xl bg-proz-elevated border border-proz-border text-xs text-proz-white disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <span className="text-xs text-proz-grey">
                      Page <strong className="text-proz-white">{seriesPage}</strong> / {seriesTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSeriesPage((p) => Math.min(seriesTotalPages, p + 1))}
                      disabled={seriesPage >= seriesTotalPages}
                      className="px-3.5 py-1.5 rounded-xl bg-proz-elevated border border-proz-border text-xs text-proz-white disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* 4. STUDIOS CATALOGUE (Default: Real Playable Studios Only; Optional StashDB Toggle) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'studios') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Building className="w-5 h-5 text-purple-400" />
                  <span>Studios Directory ({filteredStudios.length})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Verified playable studios &amp; OTT channels shown by default. Click any studio to stream its real videos.
                </p>
              </div>
              <button
                onClick={() => setStudioIncludeMeta((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition self-start sm:self-auto ${
                  studioIncludeMeta
                    ? 'bg-purple-600/25 text-purple-200 border-purple-500/40'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                {studioIncludeMeta ? 'Showing Playable + Metadata-Only Studios' : '+ Include Metadata-Only Studios'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {(activeTab === 'all' ? filteredStudios.slice(0, 8) : filteredStudios.slice(0, pageLimit)).map(
                (st) => (
                  <button
                    key={st.id}
                    onClick={() => setSelectedStudioId(st.id)}
                    className="text-left p-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-purple-500/40 flex items-center gap-3 transition"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-900 border border-white/10 shrink-0 flex items-center justify-center">
                      {st.image ? (
                        <img src={st.image} alt={st.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <Building className="w-5 h-5 text-purple-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-white truncate">{st.name}</h4>
                      <p className="text-[11px] text-slate-400 truncate">{st.category}</p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-bold ${
                          st.hasDirectStreams
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-purple-500/15 text-purple-300'
                        }`}
                      >
                        {st.hasDirectStreams ? 'Playable Media Available' : 'StashDB Metadata Only'}
                      </span>
                    </div>
                  </button>
                )
              )}
            </div>
          </section>
        )}

        {/* 5. PERFORMERS DIRECTORY (Genuine Playable Stars + 70,489+ StashDB Pornstars) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'performers') && (
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-rose-400" />
                  <span>Performers Directory ({filteredPerformers.length})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Playable adult stars &amp; genuine StashDB pornstar profiles with real bios, photos &amp; studio credits.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'FEMALE', label: 'Female Stars' },
                  { id: 'MALE', label: 'Male Performers' },
                  { id: 'TRANSGENDER_FEMALE', label: 'Trans Performers' },
                  { id: 'ALL', label: 'All Genders' },
                ].map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setPerfGender(g.id as any)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      perfGender === g.id
                        ? 'bg-proz-purple text-white keep-white border-proz-purple'
                        : 'bg-proz-elevated text-proz-grey border-proz-border hover:text-proz-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
                <button
                  onClick={() => setPerfPlayableOnly((v) => !v)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    perfPlayableOnly
                      ? 'bg-emerald-600 text-white keep-white border-emerald-500'
                      : 'bg-proz-elevated text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  Playable Stars Only
                </button>
              </div>
            </div>

            {/* A-Z Alphabetical Index Filter */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
              {['All', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setPerfLetter(ch)}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold shrink-0 border transition ${
                    perfLetter === ch
                      ? 'bg-proz-purple text-white keep-white border-proz-purple'
                      : 'bg-proz-elevated/60 border-proz-border/70 text-proz-grey hover:text-proz-white'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {(activeTab === 'all' ? filteredPerformers.slice(0, 12) : filteredPerformers.slice(0, Math.max(pageLimit, filteredPerformers.length))).map(
                (p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPerformerId(p.id)}
                    className="group text-left rounded-2xl overflow-hidden cinema-card hover:border-proz-purple/50 transition flex flex-col"
                  >
                    <div className="aspect-[3/4] w-full bg-proz-elevated overflow-hidden relative">
                      {p.image ? (
                        <img
                          src={p.image}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => imgFallback(e, p.image)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-proz-grey">
                          <Users className="w-8 h-8" />
                        </div>
                      )}
                      {p.hasPlayableScenes && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-emerald-600/90 text-[9px] font-bold text-white">
                          Playable
                        </span>
                      )}
                      {favorites.includes(p.id) && (
                        <Heart className="w-4 h-4 text-rose-500 fill-rose-500 absolute top-2 right-2" />
                      )}
                    </div>
                    <div className="p-2.5">
                      <h4 className="text-xs font-bold text-white truncate">{p.name}</h4>
                      <p className="text-[10px] text-slate-400 truncate">
                        {p.country || 'Verified'} • {(p.sceneCount || 0).toLocaleString()} credits
                      </p>
                    </div>
                  </button>
                )
              )}
            </div>

            {activeTab === 'performers' && !perfPlayableOnly && (
              <div ref={perfSentinelRef} className="flex justify-center pt-2">
                <button
                  onClick={handleLoadMorePerformers}
                  disabled={loadingMorePerfs}
                  className="px-5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/30 text-xs font-bold text-rose-200 disabled:opacity-50"
                >
                  {loadingMorePerfs ? 'Loading Performers...' : `Load More Pornstars (Page ${perfPage + 1})`}
                </button>
              </div>
            )}
          </section>
        )}

        {/* 6. 3D VR & INTERACTIVE (Live 39,407+ VR & 15,113+ 3D StashDB Scenes — ZERO Ullu Redirects) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'vr') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Glasses className="w-5 h-5 text-cyan-400" />
                  <span>3D VR &amp; Interactive Experiences ({vrItems.length})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Real Stereoscopic 180° VR, 360° VR &amp; 3D scenes from StashDB &amp; matched Stash library files.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Stereoscopic 180° VR', '3D Stereoscopic'].map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setVrFormatFilter(fmt)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border ${
                      vrFormatFilter === fmt
                        ? 'bg-cyan-600 text-white border-cyan-500'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(activeTab === 'all' ? filteredVr.slice(0, 6) : filteredVr).map((vr) => {
                const vrWatchHref =
                  vr.watchHref || (vr.isPlayable && vr.matchedSceneId ? toStashWatchPath(vr.matchedSceneId) : '');
                return vrWatchHref ? (
                  <Link
                    key={vr.id}
                    href={vrWatchHref}
                    className="group rounded-2xl overflow-hidden cinema-card border border-emerald-500/40 hover:border-proz-cyan transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-video bg-proz-elevated relative">
                        {vr.image && (
                          <img
                            src={vr.image}
                            alt={vr.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => imgFallback(e, vr.image)}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-proz-cyan text-slate-950 text-[10px] font-bold">
                          {vr.vrFormat}
                        </span>
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-600/95 text-[10px] font-bold text-white keep-white">
                          Playable VR
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1">
                        <h3 className="text-sm font-bold text-proz-white line-clamp-1">{vr.title}</h3>
                        <p className="text-xs text-proz-cyan truncate">{vr.studioName}</p>
                        <p className="text-[11px] text-proz-grey truncate">
                          {(vr.performers || []).slice(0, 3).join(', ') || 'VR Performer'}
                        </p>
                      </div>
                    </div>
                  </Link>
                ) : (
                  <button
                    key={vr.id}
                    onClick={() => setSelectedVrMeta(vr)}
                    className="text-left group rounded-2xl overflow-hidden cinema-card hover:border-proz-cyan transition flex flex-col justify-between"
                  >
                    <div className="w-full">
                      <div className="aspect-video bg-proz-elevated relative">
                        {vr.image ? (
                          <img
                            src={vr.image}
                            alt={vr.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => imgFallback(e, vr.image)}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-proz-grey">
                            {vr.studioName}
                          </div>
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-proz-cyan text-slate-950 text-[10px] font-bold">
                          {vr.vrFormat}
                        </span>
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/80 border border-white/15 text-[10px] font-bold text-white keep-white">
                          Metadata Only
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1">
                        <h3 className="text-sm font-bold text-proz-white group-hover:text-proz-cyan transition line-clamp-1">
                          {vr.title}
                        </h3>
                        <p className="text-xs text-proz-cyan truncate">{vr.studioName}</p>
                        <p className="text-[11px] text-proz-grey truncate">
                          {(vr.performers || []).slice(0, 3).join(', ') || vr.date || 'VR Archive'}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeTab === 'vr' && filteredVr.length > 0 && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={handleLoadMoreVr}
                  className="px-5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/30 text-xs font-bold text-cyan-200"
                >
                  Load More VR &amp; 3D Scenes (Page {vrPage + 1})
                </button>
              </div>
            )}
          </section>
        )}

        {/* 7. HENTAI & 3D CGI ANIMATION (Real Adult Animation + 1,639+ Hentai & 15,113+ 3D — Consenting Adults Only) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'hentai') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-purple-400" />
                  <span>Hentai &amp; 3D CGI Animation ({filteredHentai.length})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Strictly separated 2D Japanese Hentai, 3D CGI / SFM, 3D VR, and 2D Illustrated Comics (18+ Consenting Adults).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', 'Hentai Anime (2D)', '3D CGI Animation', '3D VR Experiences', 'Illustrated Comics'].map((sub) => (
                  <button
                    key={sub}
                    onClick={() => setHentaiSubcat(sub)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      hentaiSubcat === sub
                        ? 'bg-proz-purple text-white keep-white border-proz-purple'
                        : 'bg-proz-elevated text-proz-grey border-proz-border hover:text-proz-white'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
                <select
                  value={hentaiSort}
                  onChange={(e) => setHentaiSort(e.target.value as any)}
                  className="px-2.5 py-1 rounded-lg glass-input text-[11px] font-semibold"
                >
                  <option value="newest">Newest</option>
                  <option value="popular">Popular</option>
                  <option value="rating">Top Rated</option>
                  <option value="title">A–Z</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {(activeTab === 'all' ? filteredHentai.slice(0, 8) : filteredHentai).map((h) => (
                <div
                  key={h.id}
                  className="rounded-2xl overflow-hidden bg-white/[0.03] border border-purple-500/25 hover:border-purple-400 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-video relative bg-slate-900">
                      {h.cover ? (
                        <img src={h.cover} alt={h.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                          {h.studio}
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-purple-600/90 text-[10px] font-bold text-white">
                        {h.subType}
                      </span>
                      {h.isPlayable && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-600/90 text-[10px] font-bold text-white">
                          Playable
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <h3 className="text-sm font-bold text-white line-clamp-1">{h.title}</h3>
                      <p className="text-[11px] text-purple-300 truncate">{h.studio}</p>
                      <p className="text-xs text-slate-400 line-clamp-2">{h.synopsis}</p>
                    </div>
                  </div>
                  <div className="px-3.5 pb-3.5 flex items-center gap-2">
                    {h.isPlayable && h.watchHref ? (
                      <Link
                        href={h.watchHref}
                        className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Play Inside PROZ</span>
                      </Link>
                    ) : (
                      <button
                        onClick={() =>
                          setSelectedVrMeta({
                            ...h,
                            studioName: h.studio,
                            image: h.cover,
                            vrFormat: h.subType,
                            details: h.synopsis,
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <span>View Metadata</span>
                      </button>
                    )}
                    <button
                      onClick={() => toggleFavorite(h.id)}
                      className="p-2 rounded-xl bg-white/5 border border-white/10"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          favorites.includes(h.id) ? 'text-rose-500 fill-rose-500' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {activeTab === 'hentai' && filteredHentai.length > 0 && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={handleLoadMoreHentai}
                  className="px-5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/30 text-xs font-bold text-purple-200"
                >
                  Load More Hentai &amp; 3D (Page {hentaiPage + 1})
                </button>
              </div>
            )}
          </section>
        )}

        {/* 7B. AI ADULT VIDEOS TAB (Independent of Hentai & 3D CGI — Phase 10) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'ai_videos') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-proz-pink" />
                  <span>AI Adult Videos (Fictional 18+ Only)</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Dedicated AI-generated 3D animation, cinematic renders &amp; VR clips — strictly fictional adult characters, zero real-person deepfakes.
                </p>
              </div>
              <Link
                href="/ai-videos"
                className="px-4 py-2 rounded-xl bg-proz-pink hover:bg-proz-pink/90 text-white keep-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Full AI Videos Studio</span>
              </Link>
            </div>
          </section>
        )}

        {/* 8. ADULT PHOTO GALLERIES (10-Category Complete System — Phase 9) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'galleries') && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3">
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-cyan-400" />
                <span>Adult Photo Galleries ({filteredGalleries.length})</span>
              </h2>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {[
                  'All',
                  'Adult Female Photography',
                  'Adult Male Photography',
                  'AI-Generated Female Characters',
                  'AI-Generated Male Characters',
                  'Hentai Illustrations',
                  '3D CGI Characters',
                  '3D CGI Artwork',
                  'VR180 & VR360 Images',
                  'Studio Photo Collections',
                  'Individual Photo Collections',
                ].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setGalleryCatFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 transition ${
                      galleryCatFilter === cat
                        ? 'bg-proz-cyan text-slate-950 border-proz-cyan font-bold'
                        : 'bg-proz-elevated text-proz-grey border-proz-border hover:text-proz-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredGalleries.length === 0 ? (
              <div className="p-8 rounded-2xl cinema-card text-center text-xs text-proz-grey">
                No adult photo galleries matched &ldquo;{galleryCatFilter}&rdquo;.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {(activeTab === 'all' ? filteredGalleries.slice(0, 8) : filteredGalleries).map((gal) => {
                    const isGalFav = favorites.includes(gal.id);
                    const typeTag = gal.details?.includes('AI-Generated')
                      ? 'AI-Generated'
                      : gal.details?.includes('2D Illustration')
                      ? '2D Illustration'
                      : gal.details?.includes('3D CGI')
                      ? '3D CGI'
                      : gal.details?.includes('VR Image')
                      ? 'VR Image'
                      : 'Photography';
                    return (
                      <div
                        key={gal.id}
                        onClick={() => {
                          try {
                            const prev = JSON.parse(localStorage.getItem('proz_recent_galleries') || '[]');
                            const next = [gal.id, ...prev.filter((x: string) => x !== gal.id)].slice(0, 12);
                            localStorage.setItem('proz_recent_galleries', JSON.stringify(next));
                          } catch {}
                          setLightboxGallery({
                            title: gal.title,
                            images: gal.images || (gal.coverPath ? [gal.coverPath] : []),
                          });
                        }}
                        className="cursor-pointer text-left group rounded-2xl overflow-hidden cinema-card hover:border-proz-cyan/60 transition flex flex-col justify-between"
                      >
                        <div className="aspect-video bg-proz-elevated relative overflow-hidden">
                          <img
                            src={gal.coverPath || ''}
                            alt={gal.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => imgFallback(e, gal.coverPath)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                          />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white keep-white">
                            {typeTag}
                          </span>
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-proz-cyan">
                            {gal.imageCount} Photos
                          </span>
                        </div>
                        <div className="p-3.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-proz-white truncate">{gal.title}</h4>
                            <p className="text-[11px] text-proz-grey truncate">
                              {gal.studio?.name || 'Stash Photography'} • {gal.tags?.[0]?.name || gal.date}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavorite(gal.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-white/10 shrink-0"
                            title="Favorite Gallery"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                isGalFav ? 'text-rose-500 fill-rose-500' : 'text-proz-grey'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {galleryHasMore && activeTab === 'galleries' && (
                  <div ref={gallerySentinelRef} className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={handleLoadMoreGalleries}
                      disabled={loadingMoreGalleries}
                      className="px-5 py-2 rounded-xl bg-proz-cyan/20 hover:bg-proz-cyan/30 border border-proz-cyan/40 text-xs font-bold text-proz-cyan disabled:opacity-50"
                    >
                      {loadingMoreGalleries ? 'Loading Galleries...' : `Load More Galleries (Page ${galleryPage + 1})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* 9. TUBE HUB (24 Categorized Popular Sites — External Portal Directory) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'tubes') && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-emerald-400" />
                  <span>Tube Hub Directory ({filteredTubes.length})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Categorized external adult sites &amp; portals. Direct in-app scraping/bypass is intentionally disabled.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Mainstream HD Tubes', '4K & Full Length', 'Hentai & 3D Tubes', 'VR Adult Hubs', 'Creator & Studio Hubs'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setTubeCatFilter(c)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border ${
                      tubeCatFilter === c
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-white/5 text-slate-300 border-white/10'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {recentTubeIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400 font-semibold">Recently Accessed:</span>
                {recentTubeIds.map((id) => {
                  const found = safeTubes.find((t) => t.id === id);
                  if (!found) return null;
                  return (
                    <a
                      key={id}
                      href={found.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300"
                    >
                      {found.name}
                    </a>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTubes.map((tube) => (
                <div
                  key={tube.id}
                  className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <img
                          src={tube.logo}
                          alt={tube.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-contain bg-slate-900 p-1 border border-white/10"
                        />
                        <div>
                          <h4 className="text-sm font-bold text-white">{tube.name}</h4>
                          <span className="text-[11px] text-emerald-300">{tube.category}</span>
                        </div>
                      </div>
                      <button onClick={() => toggleFavorite(tube.id)}>
                        <Heart
                          className={`w-4 h-4 ${
                            favorites.includes(tube.id)
                              ? 'text-rose-500 fill-rose-500'
                              : 'text-slate-500'
                          }`}
                        />
                      </button>
                    </div>
                    <p className="text-xs text-slate-400">{tube.description}</p>
                    <p className="text-[10px] px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300">
                      Limitation: {tube.limitation}
                    </p>
                  </div>

                  <a
                    href={tube.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordTubeAccess(tube.id)}
                    className="py-2 rounded-xl bg-proz-elevated hover:bg-proz-purple/20 border border-proz-border text-proz-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Visit External Site</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>

            {tubeNiches.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-proz-border/40">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-proz-cyan uppercase tracking-wider">
                    Live Community Hubs &amp; Playable Channels ({tubeNiches.length})
                  </h3>
                  <span className="text-[11px] text-proz-grey">Click any hub to open in-app clips</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tubeNiches.slice(0, 18).map((niche: any) => (
                    <button
                      key={niche.id}
                      type="button"
                      onClick={() => setSelectedStudioId(`redgifs-niche-${niche.id}`)}
                      className="px-3 py-1.5 rounded-xl bg-proz-elevated hover:bg-proz-purple/20 border border-proz-border text-xs font-semibold text-proz-white transition"
                    >
                      #{niche.name} ({Number(niche.gifs || 0).toLocaleString()})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tubeLiveClips.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                {tubeLiveClips.slice(0, 12).map((clip: any) => (
                  <Link
                    key={clip.id}
                    href={`/watch/${clip.id}`}
                    className="group rounded-xl overflow-hidden cinema-card hover:border-proz-purple/60 transition flex flex-col"
                  >
                    <div className="aspect-video bg-proz-elevated relative overflow-hidden">
                      {clip.poster || clip.thumbnail ? (
                        <img
                          src={clip.poster || clip.thumbnail}
                          alt={clip.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => imgFallback(e, clip.poster || clip.thumbnail)}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                          loading="lazy"
                        />
                      ) : null}
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] text-white keep-white font-bold">
                        HD
                      </span>
                    </div>
                    <div className="p-2">
                      <p className="text-[11px] font-bold text-proz-white truncate">{clip.title}</p>
                      <p className="text-[10px] text-proz-grey truncate">{clip.displayName}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 10. STASHDB CATALOGUE (Section 2J — Automated Backend & Metadata-Only Protection) */}
        {(activeTab === 'all' || activeTab === 'stashdb') && (
          <section className="space-y-3">
            <StashDbPanel
              onSelectPerformer={(id) => setSelectedPerformerId(id)}
              onSelectStudio={(id) => setSelectedStudioId(id)}
            />
          </section>
        )}

        {/* 11. DATA-DRIVEN RECOMMENDATIONS (Section 2L) */}
        {!loadingData && (activeTab === 'all' || activeTab === 'recommendations') && recommendations && (
          <section className="space-y-6">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Compass className="w-5 h-5 text-cyan-400" />
                <span>Recommended From Your Library Metadata</span>
              </h2>
              <p className="text-xs text-slate-400">
                Computed dynamically from indexed performers, studios, tags, watch history, and saved favorites.
              </p>
            </div>

            {[
              { title: 'Popular in Your Library', items: recommendations.popular || [] },
              { title: 'Similar Performers', items: recommendations.similarPerformers || [] },
              { title: 'Similar Studios', items: recommendations.similarStudios || [] },
              { title: 'Similar Tags & Discovery', items: recommendations.similarTags || [] },
            ].map(
              (group) =>
                group.items.length > 0 && (
                  <div key={group.title} className="space-y-2.5">
                    <h3 className="text-sm font-bold text-purple-300 uppercase tracking-wider">
                      {group.title}
                    </h3>
                    <div className="flex gap-3.5 overflow-x-auto pb-2 scrollbar-none">
                      {group.items.map((sc: any) => (
                        <Link
                          key={`${group.title}-${sc.id}`}
                          href={toStashWatchPath(sc.id)}
                          className="w-56 shrink-0 rounded-2xl overflow-hidden bg-white/[0.03] border border-white/10 hover:border-cyan-400/50 transition"
                        >
                          <div className="aspect-video bg-slate-900">
                            {sc.paths?.screenshot && (
                              <img src={sc.paths.screenshot} alt={sc.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="p-2.5">
                            <p className="text-xs font-bold text-white truncate">{sc.title}</p>
                            <span className="text-[10px] text-slate-400 truncate block">
                              {sc.studio?.name || 'Stash Vault'}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )
            )}
          </section>
        )}

        {/* Load More Pagination Control */}
        {activeTab !== 'all' && activeTab !== 'stashdb' && (
          <div className="flex justify-center pt-4">
            <button
              onClick={() => setPageLimit((p) => p + 24)}
              className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300"
            >
              Show More Indexed Items
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {selectedPerformerId && (
        <PerformerProfileModal
          performerId={selectedPerformerId}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onSelectStudio={(sid) => setSelectedStudioId(sid)}
          onOpenPhotos={(title, images) => setLightboxGallery({ title, images })}
          onClose={() => setSelectedPerformerId(null)}
        />
      )}

      {selectedStudioId && (
        <StudioDetailModal
          studioId={selectedStudioId}
          onSelectPerformer={(pid) => setSelectedPerformerId(pid)}
          onClose={() => setSelectedStudioId(null)}
        />
      )}

      {selectedSeries && (
        <SeriesDetailModal series={selectedSeries} onClose={() => setSelectedSeries(null)} />
      )}

      {lightboxGallery && (
        <PhotoGalleryModal
          title={lightboxGallery.title}
          images={lightboxGallery.images}
          onClose={() => setLightboxGallery(null)}
        />
      )}

      {selectedVrMeta && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="cinema-card bg-proz-navy border border-proz-cyan/40 rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-proz-cyan/15 text-proz-cyan border border-proz-cyan/30">
                  {selectedVrMeta.vrFormat} • StashDB Metadata
                </span>
                <h3 className="text-lg font-black text-proz-white mt-2">{selectedVrMeta.title}</h3>
                <p className="text-xs text-proz-purple mt-0.5">{selectedVrMeta.studioName}</p>
              </div>
              <button
                onClick={() => setSelectedVrMeta(null)}
                className="px-3 py-1.5 rounded-xl bg-proz-elevated hover:bg-proz-border text-xs font-bold text-proz-white"
              >
                Close
              </button>
            </div>

            {selectedVrMeta.image && (
              <div className="aspect-video rounded-2xl overflow-hidden bg-proz-elevated border border-proz-border">
                <img
                  src={selectedVrMeta.image}
                  alt={selectedVrMeta.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => imgFallback(e, selectedVrMeta.image)}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <p className="text-xs text-proz-grey leading-relaxed">
              {selectedVrMeta.details || 'Indexed StashDB metadata entry. Connect a matching local Stash server file to stream directly inside PROZ.'}
            </p>

            {Array.isArray(selectedVrMeta.performers) && selectedVrMeta.performers.length > 0 && (
              <p className="text-xs text-proz-grey">
                <strong className="text-proz-white">Performers:</strong> {selectedVrMeta.performers.join(', ')}
              </p>
            )}

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-400">
              Metadata Only — No matching local VR/CGI video file is currently linked to your personal Stash server for this record.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RestrictedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-proz-midnight flex items-center justify-center text-xs text-proz-grey">
          Initializing PRO 18+ Ecosystem...
        </div>
      }
    >
      <RestrictedContent />
    </Suspense>
  );
}
