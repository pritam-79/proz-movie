import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    latestVersion: '0.09.04',
    latestVersionCode: 13,
    minVersionCode: 1,
    appName: 'PROZ ENTERTAINMENT',
    title:
      'PROZ Entertainment v0.09.04 — Mobile & Safe-Area Redesign, Live TV Shaka 1002 Recovery, In-Player Quality Controls, Adult Performers & 10-Category Photo Galleries, AI Adult Videos & Repaired Drama/Anime Posters',
    releaseDate: '2026-11-29',
    apkUrl: 'https://proz-movie.vercel.app/api/download/apk',
    directGithubUrl: 'https://github.com/pritam-79/proz-movie/releases/tag/v0.09.04',
    manifestUrl: '/manifest.webmanifest',
    fileSize: '1.65 MB',
    compatiblePlatforms: ['Android', 'iOS (PWA)', 'Windows (PWA)', 'macOS (PWA)', 'Linux (PWA)', 'Web'],
    preservesUserData: true,
    changelog: [
      'Mobile & Overlay Safe-Area Redesign: Non-overlapping fixed headers, notch/cutout safe-area padding, bottom nav with direct Home/Movies/Live TV/Galleries/18+ access & clean z-index stacking',
      'Live TV Shaka Error 1002 Recovery: Automatic HLS .m3u8 manifest rewriting in Stream Proxy with CORS headers, 14s load timeout, offline channel badges & one-tap Next Working Channel switch',
      'In-Player Quality Controls (Desktop & Mobile): Integrated Auto/360p/480p/720p/1080p/1440p/2160p track switching synchronized with Settings preference plus honest single-bitrate reporting',
      'Adult Performers & Adult-Only Movies Rebuild: Removed mainstream personalities (Bhuvan Bam, Zakir Khan, Arjun Rampal, Priyamani) and Unknown/Drama typos, fixed performer profile resolution, removed fake 70k+ / 10,000 counts, and isolated web dramas out of Adult Scenes',
      '10-Category Photo Galleries & AI Adult Videos Navigation: Organized Human Female/Male Photography, AI Female/Male Characters, Hentai Illustrations, 3D CGI Characters/Artwork, VR180/360 Stills, Studio & Individual Collections with perceptual deduplication, plus dedicated AI Adult Videos tab',
      'Drama/Anime Posters & Trailer Separation: Repaired broken poster & backdrop artwork via TVmaze/AniList/Wikipedia, stopped auto-playing trailers for unavailable full episodes, and synchronized v0.09.04 across all builds',
    ],
  });
}
