/**
 * Seamless Dual-Deck Equal-Power Crossfade Background Music Engine
 *
 * Plays the ElevenLabs-composed instrumental Nordic ambient soundtrack (`/audio/nordic_ambient_bg.mp3`)
 * with:
 *   1. Equal-power cosine/sine crossfade (`cos² + sin² = 1`) over the final 2.8 seconds of each pass
 *      between two preloaded HTMLAudioElements (`deckA` & `deckB`) for infinite, gapless looping.
 *   2. Smooth master fade-in (1.2 s) and fade-out (0.35 s) so starting/muting never clicks or pops.
 *   3. Automatic browser autoplay-policy unlock on the first user gesture (`pointerdown` / `keydown`)
 *      whenever `enabled` is true and initial unprompted autoplay is deferred by the browser.
 *   4. Persistent user preference (`enabled` & `volume`) in `localStorage`.
 */

export const BG_MUSIC_TRACK_URL = '/audio/nordic_ambient_bg.mp3';
export const BG_MUSIC_TRACK_TITLE = 'Nordisk Byggero (ElevenLabs)';
export const BG_MUSIC_STORAGE_KEY = 'tek17-husguide-bg-music-v1';
export const DEFAULT_BG_MUSIC_VOLUME = 0.28;
export const BG_MUSIC_CROSSFADE_SEC = 2.8;
export const BG_MUSIC_FADE_IN_SEC = 1.2;
export const BG_MUSIC_FADE_OUT_SEC = 0.35;

export interface PersistedMusicPrefs {
  enabled: boolean;
  volume: number;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Equal-power crossfade law: `outgoing² + incoming² = cos²(πu/2) + sin²(πu/2) ≡ 1.0`,
 * preventing the -3 dB mid-transition energy dip of linear crossfading.
 */
export function computeEqualPowerCrossfadeGains(progress01: number): {
  outgoingGain: number;
  incomingGain: number;
} {
  const u = clamp01(progress01);
  const angle = u * Math.PI * 0.5;
  return {
    outgoingGain: Math.cos(angle),
    incomingGain: Math.sin(angle),
  };
}

/**
 * Pure state evaluator for dual-deck crossfade timing given the active deck's `currentTime` and `duration`.
 */
export function evaluateDualDeckCrossfadeWindow(
  currentTimeSec: number,
  durationSec: number,
  crossfadeSec = BG_MUSIC_CROSSFADE_SEC
): {
  inCrossfade: boolean;
  crossfadeProgress: number;
  outgoingGain: number;
  incomingGain: number;
} {
  if (!Number.isFinite(durationSec) || durationSec <= crossfadeSec * 2) {
    return {
      inCrossfade: false,
      crossfadeProgress: 0,
      outgoingGain: 1,
      incomingGain: 0,
    };
  }

  const remaining = durationSec - currentTimeSec;
  if (remaining > crossfadeSec) {
    return {
      inCrossfade: false,
      crossfadeProgress: 0,
      outgoingGain: 1,
      incomingGain: 0,
    };
  }

  const progress = clamp01(1 - remaining / Math.max(0.1, crossfadeSec));
  const { outgoingGain, incomingGain } = computeEqualPowerCrossfadeGains(progress);
  return {
    inCrossfade: true,
    crossfadeProgress: progress,
    outgoingGain,
    incomingGain,
  };
}

/**
 * Advances the master fade envelope `currentFade ∈ [0, 1]` toward `targetEnabled ? 1 : 0`.
 */
export function stepMasterFadeEnvelope(
  currentFade: number,
  targetEnabled: boolean,
  dtSec: number,
  fadeInSec = BG_MUSIC_FADE_IN_SEC,
  fadeOutSec = BG_MUSIC_FADE_OUT_SEC
): number {
  const dt = Math.max(0, Math.min(dtSec, 0.25));
  if (targetEnabled) {
    return clamp01(currentFade + dt / Math.max(0.05, fadeInSec));
  }
  return clamp01(currentFade - dt / Math.max(0.05, fadeOutSec));
}

export function loadPersistedMusicPrefs(storage?: Pick<Storage, 'getItem'> | null): PersistedMusicPrefs {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return { enabled: true, volume: DEFAULT_BG_MUSIC_VOLUME };
    const raw = store.getItem(BG_MUSIC_STORAGE_KEY);
    if (!raw) return { enabled: true, volume: DEFAULT_BG_MUSIC_VOLUME };
    const parsed = JSON.parse(raw) as Partial<PersistedMusicPrefs>;
    const enabled = typeof parsed.enabled === 'boolean' ? parsed.enabled : true;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? clamp01(parsed.volume)
        : DEFAULT_BG_MUSIC_VOLUME;
    return { enabled, volume };
  } catch {
    return { enabled: true, volume: DEFAULT_BG_MUSIC_VOLUME };
  }
}

export function savePersistedMusicPrefs(
  prefs: PersistedMusicPrefs,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(
      BG_MUSIC_STORAGE_KEY,
      JSON.stringify({
        enabled: Boolean(prefs.enabled),
        volume: Number(clamp01(prefs.volume).toFixed(3)),
      })
    );
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}
