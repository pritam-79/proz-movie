"use client";

import React from 'react';
import Link from 'next/link';
import { 
  Sparkles, 
  ArrowLeft, 
  CheckCircle2, 
  FolderLock, 
  ShieldCheck, 
  Radio, 
  Download, 
  Tv, 
  Layers, 
  Server,
  Zap,
  Globe,
  Compass,
  Film,
  Activity,
  Flame,
  Glasses
} from 'lucide-react';
import { brandConfig } from '@/config/brand.config';

export default function UpdatesPage() {
  const features = [
    {
      title: "v0.09.04 Complete Repair: Mobile Safe-Areas, Live TV Shaka 1002 & In-Player Quality",
      desc: "Non-overlapping fixed/bottom navigation with notch safe-area support, automatic HLS .m3u8 CORS proxy recovery in Stream Proxy + 14s timeout, and in-player Auto/360p–2160p controls.",
      icon: Zap,
      color: "text-emerald-400"
    },
    {
      title: "v0.09.04 Performers Rebuild, Adult-Only Scenes, 10-Category Galleries & AI Adult Videos",
      desc: "Removed mainstream personalities (Bhuvan Bam, Zakir Khan, Arjun Rampal, Priyamani) and Unknown typos, fixed performer profiles, removed 70k+/10,000 fake counts, separated 10 Gallery categories & added AI Adult Videos tab.",
      icon: Sparkles,
      color: "text-proz-purple"
    },
    {
      title: "v0.09.04 Repaired Drama/Anime Posters & Explicit Trailer Separation",
      desc: "Fixed broken TV/Drama/Anime artwork via TVmaze, AniList & Wikipedia REST and separated trailers from unavailable full episodes cleanly.",
      icon: Film,
      color: "text-proz-cyan"
    },
    {
      title: "v0.09.03 Strict Visual Classification & Illustrated Comics Separation",
      desc: "Independent Hentai Anime (2D), 3D CGI Animation, 3D VR Experiences & Illustrated Comics tabs — Savita Bhabhi comics separated cleanly from Hentai & 3D CGI.",
      icon: Sparkles,
      color: "text-proz-purple"
    },
    {
      title: "v0.09.03 AI Adult Videos Section (/ai-videos) & Genuine Photo Galleries",
      desc: "New dedicated fictional 18+ AI-generated video hub with safety guardrails, plus genuine deduplicated Photo Galleries & infinite-scroll Performers.",
      icon: Film,
      color: "text-proz-cyan"
    },
    {
      title: "v0.09.03 Player Duration Fix, Fullscreen Scroll-Lock, Profile Crop & Auth",
      desc: "Fixed 01:05 / Infinity duration bug, added seekable bounds check, Skip Credits, fullscreen scroll-lock, 256x256 avatar cropping, Supabase Auth & route scroll restoration.",
      icon: Zap,
      color: "text-emerald-400"
    },
    {
      title: "v0.09.02 Complete Obsidian Ember Redesign & Light/Dark Themes",
      desc: "Unified Obsidian Onyx & Ember Crimson color system with persistent Dark, Daylight Light & System modes across all pages, cards, player HUD & modals.",
      icon: Sparkles,
      color: "text-proz-purple"
    },
    {
      title: "v0.09.02 Naughty America & All 330 Channels Repaired",
      desc: "Chunked HTTP 206 Range Loader streams 116 MPEG-TS & 212 MP4 channels smoothly without buffer stalls, plus fixed 41 typo/unmapped UIDs and strict real-stream resolution.",
      icon: Flame,
      color: "text-proz-cyan"
    },
    {
      title: "v0.09.02 Stash GraphQL, RedGIFs v2 & Expanded Directories",
      desc: "Repaired Personal Stash GraphQL queries & /graphql normalizer, added RedGIFs v2 playable VR/3D/Photo Galleries, A–Z Performer index (>33), sorted Webseries & 30 Tube Hubs.",
      icon: Server,
      color: "text-proz-purple"
    },
    {
      title: "v0.09.02 Automatic Bug Detector & Diagnostics (/settings)",
      desc: "Live health audit for API Gateway, Cine18, Stash, StashDB, DB & playback engines, with bounded retries, cache eviction & non-restarting manual resolution switching.",
      icon: Activity,
      color: "text-emerald-400"
    },
    {
      title: "v0.09.1 Real Cine18 OTT Catalog",
      desc: "Hot Web Series now shows live Ullu, Alt Balaji, Kooku, Neon, MxPlayer, Primeshots & more — zero fake placeholder cards, real episode list fetched live from Cine18 API.",
      icon: Flame,
      color: "text-rose-400"
    },
    {
      title: "v0.09.1 StashDB VR / Hentai / 3D Real Data",
      desc: "3D VR section pulls genuine StashDB VR scenes (39k+) with format filters; Hentai shows real StashDB hentai (1,639+) & 3D CGI (15k+). No more Ullu redirects.",
      icon: Glasses,
      color: "text-purple-400"
    },
    {
      title: "v0.09.1 Genuine Performer Profiles",
      desc: "Performers Directory shows real pornstars from StashDB + Cine18 with gender filter pills (Female/Male/Trans/All), Load More pagination, and correct thumbnails.",
      icon: Sparkles,
      color: "text-emerald-400"
    },
    {
      title: "v0.09.1 Deduplicated Continue Watching",
      desc: "No more duplicate Resume cards for the same scene — each title appears once at the highest saved progress, eliminating the 'Resume 0m + Resume 1m' double-entry bug.",
      icon: Activity,
      color: "text-cyan-400"
    },
    {
      title: "v0.09.1 Adult Photo Galleries Live",
      desc: "Photo Galleries now shows real gallery data with category filter pills: Portrait Sets, Scene Stills, Hentai & Anime CG, VR & 3D Stills.",
      icon: Globe,
      color: "text-amber-400"
    },
    {
      title: "v0.09.1 Tube Hub Expanded to 24 Portals",
      desc: "Tube Hub now lists 24 categorized adult portals with filter buttons (Free Tube / Premium / Niche / Regional / VR) instead of just 5 static links.",
      icon: Layers,
      color: "text-blue-400"
    },
    {
      title: "v0.09.1 StashDB Panel Improvements",
      desc: "StashDB panel always visible with tag chips (All Scenes / VR 39k+ / 3D 15k+ / Hentai 1,639+), gender filter, Retry button on error, explicit error messages.",
      icon: Server,
      color: "text-purple-400"
    },
    {
      title: "v0.09.1 referrer Policy Fix",
      desc: "All thumbnail images across the app now use referrerPolicy='no-referrer' preventing hotlink blocks from StashDB, Cine18 and other CDNs.",
      icon: ShieldCheck,
      color: "text-emerald-400"
    },
    {
      title: "v0.09 Video Player Overlay Fix & Playback Engine",
      desc: "Eliminated colliding upper navbars/update banners and duplicated overlays on /watch/*, aligned docked responsive player headers, added Picture-in-Picture, real resolution detection, Shaka audio/quality/subtitle tracks, and strict playback state accuracy.",
      icon: Film,
      color: "text-cyan-400"
    },
    {
      title: "v0.09 Demon Slayer & Catalog Source Repair",
      desc: "Stripped mismatched Blender demo streams from unrelated catalog entries so Demon Slayer and commercial movies/anime never play unrelated placeholder clips and stay cleanly inside PROZ.",
      icon: Tv,
      color: "text-rose-400"
    },
    {
      title: "v0.09 Automated Backend Stash & StashDB Architecture",
      desc: "Moved all Stash/StashDB credentials strictly server-side, removed manual configuration UI and browser storage key overrides, added retry/dedup caching, and enforced strict Play gating unless a catalog entry matches a real playable file.",
      icon: FolderLock,
      color: "text-purple-400"
    },
    {
      title: "v0.09 Complete PRO 18+ Ecosystem & Gallery Hub",
      desc: "Added Recent Uploads (photos/videos/collections), Studios & Performers profile modals, Tube Hub with explicit limitation notices, 3D VR SBS/360° viewer, Hentai & 3D subcategories, Hot Web Series details, and metadata-driven recommendations.",
      icon: Sparkles,
      color: "text-emerald-400"
    },
    {
      title: "v0.09 Smart Persistent Update Notification",
      desc: "Shows update popups strictly when a newer release exists, distinguishes installed vs available versions, and permanently remembers dismissed alerts across restarts.",
      icon: Zap,
      color: "text-cyan-400"
    },
    {
      title: "v0.08 Distinct Movie & Anime Playback",
      desc: "Fixed shared demo video loop and Deadpool fallback bug — every movie, anime, and dynamic AniList/Kitsu/TVmaze title now loads its own metadata and official trailer.",
      icon: Film,
      color: "text-cyan-400"
    },
    {
      title: "Channel MPEG-TS (.ts) & Stream Proxy Repair",
      desc: "Added mpegts.js playback for .ts CDN channels, URL space/Unicode encoding, CORS range proxy, and automatic retry caching across all CineWebby channels.",
      icon: Tv,
      color: "text-rose-400"
    },
    {
      title: "StashDB GraphQL + Complete Stash Ecosystem",
      desc: "Integrated live StashDB GraphQL scenes, performers, and studios cleanly into Stash Vault & 18+ Zone, and replaced broken HTTP 403 Stash proxy streams.",
      icon: FolderLock,
      color: "text-purple-400"
    },
    {
      title: "Mobile WebView Redesign & v0.08 Update Popup",
      desc: "Fixed header/sub-nav overlapping on mobile phones, upgraded circular channel artwork, removed cluttered demo showcase, and added an automatic informative release popup.",
      icon: Sparkles,
      color: "text-emerald-400"
    },
    {
      title: "v0.07 Modern Categorized OTT Hub (/ott-hub)",
      desc: "Unified modern hub with master tabs for Full Playable Movies, Anime Universe, TV & Dramas, Live TV (.m3u8), Channels, Space & Open Cinema, and Playable-Only filtering.",
      icon: Compass,
      color: "text-cyan-400"
    },
    {
      title: "Cross-Source Deduplication Engine",
      desc: "Canonical matching merges duplicate entries across Internet Archive, PeerTube, NASA, Wikimedia, IPTV-Org, Kitsu, AniList, TVmaze, CineWebby, and core catalog.",
      icon: Layers,
      color: "text-purple-400"
    },
    {
      title: "Expanded Public-Domain & Open-Cinema Playback",
      desc: "Direct metadata resolution for full-length Internet Archive MP4 feature films, PeerTube HLS/MP4 videos, NASA space films, and Wikimedia Commons video.",
      icon: Film,
      color: "text-emerald-400"
    },
    {
      title: "Live TV Free-to-Air HLS + Kitsu Anime & Authorized DRM Lab",
      desc: "Integrates verified HTTPS .m3u8 channels from IPTV-Org, Kitsu anime API, and standards-based Widevine/ClearKey/FairPlay/PlayReady BYO test bench.",
      icon: Radio,
      color: "text-rose-400"
    },
    {
      title: "Live Cine18 / CineWebby API Provider",
      desc: "Universal provider adapter integrating 329+ live OTT channels, web series, video cards, and high-speed CDN stream links.",
      icon: Server,
      color: "text-emerald-400"
    },
    {
      title: "Fixed Channel Pages & Authentic Content",
      desc: "Alt Balaji, Bharti Jha, New Sensations, and Family XXX now display their genuine videos instead of unrelated Hollywood titles.",
      icon: Tv,
      color: "text-rose-400"
    },
    {
      title: "Robust Image Error Fallbacks",
      desc: "Graceful gradient placeholders and logo fallbacks across ContentCard and channel covers prevent broken image boxes.",
      icon: Film,
      color: "text-cyan-400"
    },
    {
      title: "Truthful Personal Stash Status",
      desc: "Eliminated artificial connection claims; shows clear 'Not Connected' status until a personal Stash server is linked.",
      icon: ShieldCheck,
      color: "text-amber-400"
    },
    {
      title: "Populated 18+ Streaming Catalog",
      desc: "Instant access to real streaming adult web series and movies with verified CDN playback links.",
      icon: Flame,
      color: "text-red-400"
    },
    {
      title: "Realistic 3D VR Playback",
      desc: "Stereoscopic 180° and 360° Side-by-Side playback with WebXR browser and headset compatibility.",
      icon: Zap,
      color: "text-purple-400"
    },
    {
      title: "Fixed UI Overlapping & Badges",
      desc: "Permanently removed intrusive floating version badge that covered navigation buttons and channel cards.",
      icon: Layers,
      color: "text-emerald-300"
    },
    {
      title: "Android Native v0.06 APK Release",
      desc: "Signed production binary with seamless WebView routing, offline recovery, and in-app update checks.",
      icon: Download,
      color: "text-cyan-300"
    }
  ];

  return (
    <div className="min-h-screen bg-proz-midnight text-proz-white pt-6 sm:pt-10 pb-24 px-4 md:px-8">
      <div className="max-w-4xl mx-auto">
        <Link 
          href="/" 
          className="inline-flex items-center gap-1.5 text-xs text-proz-grey hover:text-proz-white mb-6 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>

        {/* Release Hero Header */}
        <div className="p-6 sm:p-8 rounded-3xl cinema-card border border-proz-purple/35 shadow-2xl relative overflow-hidden mb-10">
          <div className="absolute top-0 right-0 w-80 h-80 bg-proz-purple/10 rounded-full blur-3xl pointer-events-none" />
          <div className="flex items-center gap-2 mb-3">
            <span className="px-3 py-1 rounded-full bg-proz-purple/20 text-proz-purple border border-proz-purple/35 text-xs font-bold uppercase tracking-wider">
              Release Notes
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/35 text-xs font-bold uppercase tracking-wider">
              {brandConfig.version} Latest
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-proz-white tracking-tight">
            PROZ ENTERTAINMENT {brandConfig.version}
          </h1>
          <p className="text-sm sm:text-base text-proz-grey mt-2 max-w-2xl leading-relaxed">
            Complete Obsidian Ember UI Redesign with Light/Dark Themes, Naughty America &amp; 330-Channel Chunked TS/MP4 Playback Repair, Repaired Stash/StashDB &amp; RedGIFs Integrations, Honest Resolution Switching, Gesture Seeking, and Automatic Bug Detector (/settings).
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/library"
              className="px-5 py-2.5 rounded-xl glass-button-primary text-xs shadow-purple-glow transition flex items-center gap-2"
            >
              <FolderLock className="w-4 h-4" />
              <span>Open Stash Vault</span>
            </Link>
            <Link
              href="/settings"
              className="px-5 py-2.5 rounded-xl bg-proz-elevated hover:bg-proz-purple/20 border border-proz-border text-proz-white font-bold text-xs transition flex items-center gap-2"
            >
              <Activity className="w-4 h-4 text-proz-cyan" />
              <span>Settings &amp; Bug Detector</span>
            </Link>
            <Link
              href="/channels"
              className="px-5 py-2.5 rounded-xl bg-proz-purple/90 hover:bg-proz-purple text-white keep-white font-bold text-xs shadow-purple-glow transition flex items-center gap-2"
            >
              <Tv className="w-4 h-4" />
              <span>Explore Channels</span>
            </Link>
            <Link
              href="/restricted"
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white keep-white font-bold text-xs shadow-lg transition flex items-center gap-2"
            >
              <Flame className="w-4 h-4" />
              <span>Explore 18+ Section</span>
            </Link>
            <a
              href="/api/download/apk"
              className="px-5 py-2.5 rounded-xl bg-proz-cyan hover:brightness-110 text-slate-950 font-bold text-xs shadow-cyan-glow transition flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download {brandConfig.version} APK</span>
            </a>
          </div>
        </div>

        {/* Feature Cards Grid */}
        <h2 className="text-xl font-bold text-proz-white mb-6 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-proz-purple" />
          <span>What&apos;s New in {brandConfig.version}</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <div 
                key={i} 
                className="p-5 rounded-2xl cinema-card hover:border-proz-purple/45 transition flex items-start gap-4"
              >
                <div className={`p-3 rounded-xl bg-proz-elevated border border-proz-border ${f.color} flex-shrink-0`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-proz-white">{f.title}</h3>
                  <p className="text-xs text-proz-grey mt-1 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
