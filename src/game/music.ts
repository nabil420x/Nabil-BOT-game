export const DEFAULT_BG_MUSIC_URL = 'https://www.youtube.com/watch?v=L3w5st1ixqA&t=91s';
export const DEFAULT_BG_MUSIC_VIDEO_ID = 'L3w5st1ixqA';
export const DEFAULT_BG_MUSIC_START_SECONDS = 91;
export const DEFAULT_BG_MUSIC_TITLE = 'Blue Whale Theme';

const MUSIC_ENABLED_STORAGE_KEY = 'nabilbot_bg_music_enabled';
const MUSIC_VOLUME_STORAGE_KEY = 'nabilbot_bg_music_volume';
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export interface ParsedYouTubeTrack {
  videoId: string;
  startSeconds: number;
}

export function parseYouTubeTimeParam(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 0;
  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, parseInt(trimmed, 10));
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (match && (match[1] || match[2] || match[3])) {
    const h = match[1] ? parseInt(match[1], 10) : 0;
    const m = match[2] ? parseInt(match[2], 10) : 0;
    const s = match[3] ? parseInt(match[3], 10) : 0;
    return Math.max(0, h * 3600 + m * 60 + s);
  }
  return 0;
}

export function parseYouTubeUrl(url: string): ParsedYouTubeTrack | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
    }

    if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

    const rawTime = parsed.searchParams.get('t') || parsed.searchParams.get('start');
    const startSeconds = parseYouTubeTimeParam(rawTime);
    return { videoId, startSeconds };
  } catch {
    return null;
  }
}

export function buildYouTubeEmbedUrl(
  videoId: string,
  startSeconds: number,
  origin?: string
): string {
  const safeId = YOUTUBE_VIDEO_ID_RE.test(videoId) ? videoId : DEFAULT_BG_MUSIC_VIDEO_ID;
  const safeStart = Math.max(0, Math.floor(Number.isFinite(startSeconds) ? startSeconds : 0));
  const params = new URLSearchParams({
    autoplay: '1',
    controls: '0',
    disablekb: '1',
    enablejsapi: '1',
    fs: '0',
    iv_load_policy: '3',
    loop: '1',
    playlist: safeId,
    playsinline: '1',
    rel: '0',
    start: String(safeStart),
  });
  if (origin && /^https?:\/\//i.test(origin)) {
    params.set('origin', origin);
  }
  return `https://www.youtube.com/embed/${safeId}?${params.toString()}`;
}

export function clampMusicVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 55;
  return Math.max(0, Math.min(100, Math.round(volume)));
}

type MusicListener = () => void;

class BackgroundMusicStore {
  private enabled: boolean = true;
  private volume: number = 55;
  private listeners = new Set<MusicListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedEnabled = window.localStorage.getItem(MUSIC_ENABLED_STORAGE_KEY);
        if (savedEnabled !== null) {
          this.enabled = savedEnabled !== 'false';
        }
        const savedVol = window.localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
        if (savedVol !== null) {
          this.volume = clampMusicVolume(Number(savedVol));
        }
      } catch {
        // Ignore storage read restrictions
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    const coerced = Boolean(next);
    if (this.enabled === coerced) return this.enabled;
    this.enabled = coerced;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUSIC_ENABLED_STORAGE_KEY, String(this.enabled));
      } catch {
        // Ignore storage write restrictions
      }
    }
    this.emit();
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(nextVolume: number): number {
    const clamped = clampMusicVolume(nextVolume);
    if (this.volume === clamped) return this.volume;
    this.volume = clamped;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(this.volume));
      } catch {
        // Ignore storage write restrictions
      }
    }
    this.emit();
    return this.volume;
  }

  public subscribe(listener: MusicListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }
}

export const bgMusicController = new BackgroundMusicStore();
