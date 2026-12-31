import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BG_MUSIC_CROSSFADE_SEC,
  BG_MUSIC_STORAGE_KEY,
  BG_MUSIC_TRACK_URL,
  DEFAULT_BG_MUSIC_VOLUME,
  computeEqualPowerCrossfadeGains,
  evaluateDualDeckCrossfadeWindow,
  loadPersistedMusicPrefs,
  savePersistedMusicPrefs,
  stepMasterFadeEnvelope,
} from '../src/audio/backgroundMusicEngine';

const ROOT = process.cwd();

describe('ElevenLabs Nordic Ambient Background Music Asset & Dual-Deck Crossfade Engine', () => {
  it('verifies generated ElevenLabs MP3 soundtrack & manifest exist on disk with valid MP3 headers and zero leaked secrets', () => {
    const relAudio = BG_MUSIC_TRACK_URL.split('/').filter(Boolean);
    const mp3Path = path.join(ROOT, 'public', ...relAudio);
    const manifestPath = path.join(ROOT, 'public', 'audio', 'manifest.json');

    assert.ok(fs.existsSync(mp3Path), `Missing background music MP3 asset: ${mp3Path}`);
    assert.ok(fs.existsSync(manifestPath), `Missing audio manifest: ${manifestPath}`);

    const bytes = fs.readFileSync(mp3Path);
    assert.ok(bytes.byteLength > 500_000, `Expected full-length studio MP3 (> 500 KB), got ${bytes.byteLength} bytes`);

    const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    const isMpegSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isMpegSync, 'Audio file must start with a valid ID3v2 or MPEG frame sync header');

    const manifestText = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(manifestText) as {
      defaultTrack?: string;
      tracks?: { file?: string; instrumental?: boolean; byteLength?: number }[];
    };
    assert.equal(manifest.defaultTrack, 'nordic_ambient_bg.mp3');
    assert.equal(manifest.tracks?.[0]?.file, BG_MUSIC_TRACK_URL);
    assert.equal(manifest.tracks?.[0]?.instrumental, true);
    assert.equal(manifest.tracks?.[0]?.byteLength, bytes.byteLength);

    // Security guard: ensure no ElevenLabs sk_ API key was ever committed into src/ or public/audio/manifest.json
    assert.ok(!/sk_[a-f0-9]{24,}/i.test(manifestText), 'Audio manifest must never contain an API key');
    const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf-8');
    const engineSrc = fs.readFileSync(path.join(ROOT, 'src', 'audio', 'backgroundMusicEngine.ts'), 'utf-8');
    const ctrlSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'ui', 'BackgroundMusicControl.tsx'),
      'utf-8'
    );
    for (const src of [appSrc, engineSrc, ctrlSrc]) {
      assert.ok(!/sk_[a-f0-9]{24,}/i.test(src), 'Client source code must never embed an ElevenLabs API key');
    }

    assert.ok(
      appSrc.includes('<BackgroundMusicControl') && appSrc.includes("=== 'b'"),
      'App.tsx must mount <BackgroundMusicControl /> and keep keyboard shortcut B wired'
    );
  });

  it('conserves acoustic power (cos² + sin² = 1) across the dual-deck loop crossfade window', () => {
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const { outgoingGain, incomingGain } = computeEqualPowerCrossfadeGains(u);
      const powerSum = outgoingGain * outgoingGain + incomingGain * incomingGain;
      assert.ok(
        Math.abs(powerSum - 1.0) < 1e-9,
        `Equal-power crossfade must conserve acoustic energy at u=${u}: got ${powerSum}`
      );
    }

    // Mid-track (45 s of 90 s): no crossfade active
    const mid = evaluateDualDeckCrossfadeWindow(45, 90, BG_MUSIC_CROSSFADE_SEC);
    assert.equal(mid.inCrossfade, false);
    assert.equal(mid.outgoingGain, 1);
    assert.equal(mid.incomingGain, 0);

    // Mid-crossfade (88.6 s of 90 s -> 1.4 s remaining of 2.8 s window => u = 0.5)
    const half = evaluateDualDeckCrossfadeWindow(90 - BG_MUSIC_CROSSFADE_SEC * 0.5, 90, BG_MUSIC_CROSSFADE_SEC);
    assert.equal(half.inCrossfade, true);
    assert.ok(Math.abs(half.crossfadeProgress - 0.5) < 1e-6);
    assert.ok(Math.abs(half.outgoingGain - Math.SQRT1_2) < 1e-6);
    assert.ok(Math.abs(half.incomingGain - Math.SQRT1_2) < 1e-6);
  });

  it('ramps master fade-in/fade-out smoothly and round-trips user volume preferences safely', () => {
    let fade = 0;
    for (let step = 0; step < 30; step++) {
      fade = stepMasterFadeEnvelope(fade, true, 0.06);
    }
    assert.equal(fade, 1, 'Master fade-in should reach 1.0 smoothly within 1.8 s');

    for (let step = 0; step < 10; step++) {
      fade = stepMasterFadeEnvelope(fade, false, 0.06);
    }
    assert.equal(fade, 0, 'Master fade-out should reach 0.0 cleanly within 0.6 s');

    const mem = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };

    const defaults = loadPersistedMusicPrefs(mockStorage);
    assert.equal(defaults.enabled, true);
    assert.equal(defaults.volume, DEFAULT_BG_MUSIC_VOLUME);

    savePersistedMusicPrefs({ enabled: false, volume: 0.45 }, mockStorage);
    assert.ok(mem.has(BG_MUSIC_STORAGE_KEY));
    const reloaded = loadPersistedMusicPrefs(mockStorage);
    assert.equal(reloaded.enabled, false);
    assert.equal(reloaded.volume, 0.45);
  });
});
