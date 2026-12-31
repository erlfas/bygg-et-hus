import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import {
  BG_MUSIC_CROSSFADE_SEC,
  BG_MUSIC_TRACK_TITLE,
  BG_MUSIC_TRACK_URL,
  clamp01,
  evaluateDualDeckCrossfadeWindow,
  stepMasterFadeEnvelope,
} from '../../audio/backgroundMusicEngine';

interface BackgroundMusicControlProps {
  enabled: boolean;
  volume: number;
  onToggleEnabled: () => void;
  onChangeVolume: (nextVolume: number) => void;
}

/**
 * Top-header Nordic Background Music Controller & Dual-Deck Crossfade Audio Player.
 * - Uses two preloaded HTMLAudioElements (`deckA` & `deckB`) to crossfade seamlessly across the
 *   final 2.8 seconds of the 90-second ElevenLabs instrumental track with zero loop gap.
 * - Gracefully handles browser autoplay restrictions by waiting for the first user gesture
 *   anywhere in the window if initial unprompted playback is deferred.
 */
export const BackgroundMusicControl: React.FC<BackgroundMusicControlProps> = ({
  enabled,
  volume,
  onToggleEnabled,
  onChangeVolume,
}) => {
  const [awaitingGesture, setAwaitingGesture] = useState(false);
  const [isPlayingLive, setIsPlayingLive] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const decksRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const activeDeckIdxRef = useRef<0 | 1>(0);
  const crossfadingRef = useRef(false);
  const masterFadeRef = useRef(0);
  const enabledRef = useRef(enabled);
  const volumeRef = useRef(volume);
  const awaitingGestureRef = useRef(false);

  enabledRef.current = enabled;
  volumeRef.current = volume;

  const startActiveDeck = useCallback(async () => {
    const decks = decksRef.current;
    const active = decks[activeDeckIdxRef.current];
    if (!active) return false;

    try {
      active.volume = clamp01(masterFadeRef.current * volumeRef.current);
      if (active.paused) {
        await active.play();
      }
      awaitingGestureRef.current = false;
      setAwaitingGesture(false);
      setIsPlayingLive(true);
      return true;
    } catch {
      // Browser deferred unmuted autoplay until first user interaction
      if (enabledRef.current) {
        awaitingGestureRef.current = true;
        setAwaitingGesture(true);
      }
      setIsPlayingLive(false);
      return false;
    }
  }, []);

  // Create and preload dual HTMLAudioElements once on mount
  useEffect(() => {
    if (typeof Audio === 'undefined') return;

    const createDeck = () => {
      const a = new Audio(BG_MUSIC_TRACK_URL);
      a.preload = 'auto';
      a.loop = false;
      a.volume = 0;
      return a;
    };

    const deck0 = createDeck();
    const deck1 = createDeck();
    decksRef.current = [deck0, deck1];
    activeDeckIdxRef.current = 0;
    crossfadingRef.current = false;
    masterFadeRef.current = 0;

    let lastTickMs = performance.now();
    const timer = window.setInterval(() => {
      const nowMs = performance.now();
      const dtSec = Math.min(0.25, Math.max(0.01, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;

      const wantPlay = enabledRef.current && !awaitingGestureRef.current;
      masterFadeRef.current = stepMasterFadeEnvelope(masterFadeRef.current, wantPlay, dtSec);
      const masterGain = clamp01(masterFadeRef.current * volumeRef.current);

      const dPair = decksRef.current;
      const curIdx = activeDeckIdxRef.current;
      const nextIdx: 0 | 1 = curIdx === 0 ? 1 : 0;
      const curDeck = dPair[curIdx];
      const nextDeck = dPair[nextIdx];
      if (!curDeck || !nextDeck) return;

      // Once faded completely down while disabled, pause both decks cleanly to save CPU
      if (!enabledRef.current && masterFadeRef.current <= 0.001) {
        if (!curDeck.paused) curDeck.pause();
        if (!nextDeck.paused) nextDeck.pause();
        crossfadingRef.current = false;
        setIsPlayingLive(false);
        return;
      }

      if (!wantPlay) return;

      const dur = curDeck.duration;
      const xfade = evaluateDualDeckCrossfadeWindow(curDeck.currentTime, dur, BG_MUSIC_CROSSFADE_SEC);

      if (xfade.inCrossfade) {
        if (!crossfadingRef.current) {
          crossfadingRef.current = true;
          nextDeck.currentTime = 0;
          nextDeck.volume = 0;
          void nextDeck.play().catch(() => {
            // fallback if background tab throttled
          });
        }
        curDeck.volume = clamp01(masterGain * xfade.outgoingGain);
        nextDeck.volume = clamp01(masterGain * xfade.incomingGain);

        if (xfade.crossfadeProgress >= 0.985 || curDeck.ended) {
          curDeck.pause();
          curDeck.currentTime = 0;
          curDeck.volume = 0;
          nextDeck.volume = masterGain;
          activeDeckIdxRef.current = nextIdx;
          crossfadingRef.current = false;
        }
      } else if (curDeck.ended) {
        // Fallback loop safety for ultra-short metadata or tab backgrounding
        curDeck.currentTime = 0;
        curDeck.volume = masterGain;
        void curDeck.play().catch(() => {});
      } else {
        curDeck.volume = masterGain;
        if (!crossfadingRef.current && !nextDeck.paused) {
          nextDeck.pause();
          nextDeck.currentTime = 0;
        }
      }
    }, 60);

    return () => {
      window.clearInterval(timer);
      deck0.pause();
      deck1.pause();
      deck0.src = '';
      deck1.src = '';
      decksRef.current = [null, null];
    };
  }, []);

  // React to enabled state transitions
  useEffect(() => {
    if (enabled) {
      void startActiveDeck();
    } else {
      awaitingGestureRef.current = false;
      setAwaitingGesture(false);
    }
  }, [enabled, startActiveDeck]);

  // Unlock deferred autoplay smoothly on the very first user click, orbit drag, or keypress!
  useEffect(() => {
    if (!enabled || !awaitingGesture) return;

    const unlock = () => {
      if (!enabledRef.current) return;
      void startActiveDeck();
    };

    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, [enabled, awaitingGesture, startActiveDeck]);

  const openPopover = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = 208; // w-52
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width));
    setPopoverPos({ top: rect.bottom + 4, left });
  }, []);

  // Close volume popover when clicking outside
  useEffect(() => {
    if (!popoverPos) return;
    const onDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setPopoverPos(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [popoverPos]);

  const effectiveMuted = !enabled || volume <= 0.005;

  return (
    <div
      ref={containerRef}
      className="relative flex shrink-0 items-center"
      onMouseEnter={openPopover}
      onMouseLeave={() => setPopoverPos(null)}
    >
      <button
        type="button"
        onClick={() => {
          if (enabled && awaitingGesture) {
            void startActiveDeck();
          } else {
            onToggleEnabled();
          }
        }}
        title={`${BG_MUSIC_TRACK_TITLE} — Klikk for å slå bakgrunnsmusikk ${enabled ? 'av' : 'på'} (Hurtigtast: B)`}
        aria-label={enabled ? 'Slå av bakgrunnsmusikk' : 'Slå på bakgrunnsmusikk'}
        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition ${
          !effectiveMuted
            ? 'bg-violet-500/20 text-violet-200 hover:bg-violet-500/30'
            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
        }`}
      >
        {effectiveMuted ? (
          <VolumeX className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <Music
            className={`h-3.5 w-3.5 shrink-0 text-violet-300 ${
              isPlayingLive ? 'animate-pulse' : ''
            }`}
          />
        )}
        <span className="hidden xl:inline">
          {effectiveMuted ? 'Musikk AV' : awaitingGesture ? 'Musikk' : 'Musikk PÅ'}
        </span>
      </button>

      {popoverPos && (
        <div
          style={{ top: popoverPos.top - 6, left: popoverPos.left }}
          className="fixed z-50 pt-1.5"
        >
          <div className="w-52 rounded-xl border border-slate-700/80 bg-slate-900/95 p-2.5 shadow-xl backdrop-blur-md">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-bold text-violet-200">{BG_MUSIC_TRACK_TITLE}</span>
              <span className="font-mono text-[10px] text-slate-400">
                {effectiveMuted ? '0%' : `${Math.round(volume * 100)}%`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-violet-300" />
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(volume * 100)}
                aria-label="Volum for bakgrunnsmusikk"
                onChange={(e) => {
                  const next = clamp01(Number(e.target.value) / 100);
                  onChangeVolume(next);
                  if (next > 0.01 && !enabled) {
                    onToggleEnabled();
                  }
                }}
                className="h-1.5 w-full cursor-pointer accent-violet-400"
              />
            </div>
            <p className="mt-1.5 text-[10px] text-slate-400">
              Sømløs nordisk bakgrunnsmusikk · Hurtigtast <kbd className="rounded bg-slate-800 px-1 text-slate-200">B</kbd>
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
