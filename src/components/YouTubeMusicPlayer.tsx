import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  bgMusicController,
  buildYouTubeEmbedUrl,
  DEFAULT_BG_MUSIC_START_SECONDS,
  DEFAULT_BG_MUSIC_VIDEO_ID,
} from '../game/music';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getPlayerState?: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string,
    options: {
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const IFRAME_ID = 'nabil-bg-music-iframe';

function postYouTubeCommand(iframe: HTMLIFrameElement | null, func: string, args: unknown[] = []): void {
  if (!iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      'https://www.youtube.com'
    );
  } catch {
    // Ignore cross-origin postMessage before iframe settles
  }
}

let ytApiPromise: Promise<YTNamespace | null> | null = null;

function ensureYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace | null>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const finish = () => {
      resolve(window.YT?.Player ? window.YT : null);
    };

    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // Ignore existing callback error
      }
      finish();
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    }

    // Fallback timeout so callers never hang if network is offline
    window.setTimeout(() => {
      if (window.YT?.Player) {
        finish();
      } else {
        resolve(null);
      }
    }, 8000);
  });

  return ytApiPromise;
}

export const YouTubeMusicPlayer: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => bgMusicController.isEnabled());
  const [volume, setVolume] = useState<number>(() => bgMusicController.getVolume());
  const [hasMountedIframe, setHasMountedIframe] = useState<boolean>(() => bgMusicController.isEnabled());
  const [playerStatus, setPlayerStatus] = useState<'idle' | 'ready' | 'playing' | 'paused'>(() =>
    bgMusicController.isEnabled() ? 'ready' : 'paused'
  );

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const iframeLoadedRef = useRef<boolean>(false);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef<boolean>(false);
  const hasUserGestureRef = useRef<boolean>(false);
  const enabledRef = useRef<boolean>(enabled);
  const volumeRef = useRef<number>(volume);

  enabledRef.current = enabled;
  volumeRef.current = volume;

  const embedUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    return buildYouTubeEmbedUrl(
      DEFAULT_BG_MUSIC_VIDEO_ID,
      DEFAULT_BG_MUSIC_START_SECONDS,
      origin
    );
  }, []);

  // Subscribe to persistent background music settings store
  useEffect(() => {
    return bgMusicController.subscribe(() => {
      const nextEnabled = bgMusicController.isEnabled();
      const nextVolume = bgMusicController.getVolume();
      setEnabled(nextEnabled);
      setVolume(nextVolume);
      if (nextEnabled) {
        setHasMountedIframe(true);
      }
    });
  }, []);

  // Sync playback state with YT.Player + postMessage whenever enabled or volume changes
  useEffect(() => {
    if (!hasMountedIframe) return;
    const player = playerRef.current;
    const iframe = iframeRef.current;

    if (!enabled) {
      try {
        player?.pauseVideo();
        player?.mute();
      } catch {
        // Ignore transient YT API state error
      }
      if (iframeLoadedRef.current) {
        postYouTubeCommand(iframe, 'pauseVideo');
        postYouTubeCommand(iframe, 'mute');
      }
      setPlayerStatus('paused');
      return;
    }

    try {
      if (playerReadyRef.current && player) {
        player.setVolume(volume);
        if (hasUserGestureRef.current) {
          player.unMute();
        }
        player.playVideo();
      }
    } catch {
      // Ignore transient YT API state error
    }
    if (iframeLoadedRef.current) {
      postYouTubeCommand(iframe, 'setVolume', [volume]);
      if (hasUserGestureRef.current) {
        postYouTubeCommand(iframe, 'unMute');
      }
      postYouTubeCommand(iframe, 'playVideo');
    }
  }, [enabled, volume, hasMountedIframe]);

  // Attach YouTube IFrame API controller and unlock audio on first user gesture
  useEffect(() => {
    if (!hasMountedIframe) return;
    let cancelled = false;

    const unlockAndPlay = () => {
      hasUserGestureRef.current = true;
      if (!enabledRef.current) return;
      const player = playerRef.current;
      const iframe = iframeRef.current;
      try {
        if (playerReadyRef.current && player) {
          player.unMute();
          player.setVolume(volumeRef.current);
          player.playVideo();
        }
      } catch {
        // Ignore YT errors
      }
      if (iframeLoadedRef.current) {
        postYouTubeCommand(iframe, 'unMute');
        postYouTubeCommand(iframe, 'setVolume', [volumeRef.current]);
        postYouTubeCommand(iframe, 'playVideo');
      }
    };

    const gestureEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'click'];
    const onFirstGesture = () => {
      unlockAndPlay();
      gestureEvents.forEach((evt) => window.removeEventListener(evt, onFirstGesture, true));
    };
    gestureEvents.forEach((evt) =>
      window.addEventListener(evt, onFirstGesture, { capture: true, passive: true })
    );

    void ensureYouTubeIframeApi().then((YT) => {
      if (cancelled || !YT?.Player || !iframeRef.current) return;
      if (playerRef.current) return;
      try {
        playerRef.current = new YT.Player(IFRAME_ID, {
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerReadyRef.current = true;
              const target = event.target;
              try {
                target.setVolume(volumeRef.current);
                if (!enabledRef.current) {
                  target.mute();
                  target.pauseVideo();
                  setPlayerStatus('paused');
                } else if (hasUserGestureRef.current) {
                  target.unMute();
                  target.playVideo();
                  setPlayerStatus('playing');
                } else {
                  // Start muted to satisfy strict browser autoplay until first click/key, then unmute instantly
                  target.mute();
                  target.playVideo();
                  setPlayerStatus('ready');
                }
              } catch {
                // Ignore YT state errors
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const endedCode = YT.PlayerState?.ENDED ?? 0;
              const playingCode = YT.PlayerState?.PLAYING ?? 1;
              const pausedCode = YT.PlayerState?.PAUSED ?? 2;
              if (event.data === endedCode && enabledRef.current) {
                try {
                  event.target.seekTo(DEFAULT_BG_MUSIC_START_SECONDS, true);
                  event.target.playVideo();
                } catch {
                  // Ignore loop seek error
                }
              } else if (event.data === playingCode) {
                setPlayerStatus('playing');
              } else if (event.data === pausedCode) {
                setPlayerStatus('paused');
              }
            },
            onError: () => {
              if (!cancelled) {
                setPlayerStatus('paused');
              }
            },
          },
        });
      } catch {
        // Ignore player attach failure in restricted environments
      }
    });

    return () => {
      cancelled = true;
      gestureEvents.forEach((evt) => window.removeEventListener(evt, onFirstGesture, true));
    };
  }, [hasMountedIframe]);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
      playerReadyRef.current = false;
    };
  }, []);

  return (
    <div
      data-testid="bg-music-player"
      data-music-enabled={String(enabled)}
      data-music-volume={String(volume)}
      data-music-status={playerStatus}
      aria-hidden="true"
      className="fixed -left-[9999px] -top-[9999px] w-[200px] h-[200px] opacity-0 pointer-events-none overflow-hidden"
    >
      {hasMountedIframe && (
        <iframe
          ref={iframeRef}
          id={IFRAME_ID}
          title="Background Music Player"
          width="200"
          height="200"
          src={embedUrl}
          onLoad={() => {
            iframeLoadedRef.current = true;
          }}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          tabIndex={-1}
        />
      )}
    </div>
  );
};
