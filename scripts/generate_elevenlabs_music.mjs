import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const OUT_MP3 = path.join(AUDIO_DIR, 'nordic_ambient_bg.mp3');
const OUT_MANIFEST = path.join(AUDIO_DIR, 'manifest.json');

const MUSIC_PROMPT =
  'Warm, serene, inspiring Scandinavian architectural ambient acoustic background music for an interactive 3D Nordic house construction guide. Gentle fingerpicked acoustic guitar, warm felt piano, soft airy Nordic strings, subtle wooden marimba pulse, calm optimistic morning atmosphere in a Norwegian pine forest meadow, smooth even dynamics ideal for seamless background looping, high-fidelity studio mix, purely instrumental.';

const MUSIC_LENGTH_MS = 90_000;
const OUTPUT_FORMAT = 'mp3_44100_128';

async function main() {
  const apiKey = process.env.ELEVENLABS_API_KEY || process.env.XI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    console.error('Error: Missing ELEVENLABS_API_KEY environment variable.');
    process.exit(1);
  }

  fs.mkdirSync(AUDIO_DIR, { recursive: true });

  console.log(`Requesting ${MUSIC_LENGTH_MS / 1000}s instrumental Nordic background track from ElevenLabs Music API...`);
  const url = `https://api.elevenlabs.io/v1/music?output_format=${encodeURIComponent(OUTPUT_FORMAT)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey.trim(),
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      prompt: MUSIC_PROMPT,
      music_length_ms: MUSIC_LENGTH_MS,
      force_instrumental: true,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    console.error(`ElevenLabs Music API failed with HTTP ${response.status}: ${errText.slice(0, 500)}`);
    process.exit(1);
  }

  const arrayBuf = await response.arrayBuffer();
  const bytes = Buffer.from(arrayBuf);

  if (bytes.byteLength < 64_000) {
    console.error(`Unexpectedly small audio payload (${bytes.byteLength} bytes).`);
    process.exit(1);
  }

  // Verify valid MP3 header: either 'ID3' tag (0x49 0x44 0x33) or MPEG frame sync (0xFF 0xE0..0xFF)
  const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const isMpegSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (!isId3 && !isMpegSync) {
    console.error(
      `Invalid MP3 header magic bytes: [0x${bytes[0]?.toString(16)}, 0x${bytes[1]?.toString(16)}, 0x${bytes[2]?.toString(16)}]`
    );
    process.exit(1);
  }

  fs.writeFileSync(OUT_MP3, bytes);

  const manifest = {
    version: 1,
    defaultTrack: 'nordic_ambient_bg.mp3',
    tracks: [
      {
        id: 'nordic-architectural-ambient',
        title: 'Nordisk Byggero (Instrumental)',
        file: '/audio/nordic_ambient_bg.mp3',
        provider: 'ElevenLabs Music API (v1/music)',
        format: OUTPUT_FORMAT,
        durationMs: MUSIC_LENGTH_MS,
        crossfadeSec: 2.8,
        defaultVolume: 0.3,
        instrumental: true,
        byteLength: bytes.byteLength,
      },
    ],
  };

  fs.writeFileSync(OUT_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');
  console.log(
    `Successfully generated ${OUT_MP3} (${(bytes.byteLength / (1024 * 1024)).toFixed(2)} MB) and ${OUT_MANIFEST}.`
  );
}

main().catch((err) => {
  console.error('Music generation failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
