export interface SoundSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

const SOUND_SETTINGS_KEY = 'FittioMe_sound_settings';

export function loadSoundSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(SOUND_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SoundSettings>;
      return {
        soundEnabled: parsed.soundEnabled ?? true,
        vibrationEnabled: parsed.vibrationEnabled ?? true,
      };
    }
  } catch {}
  return { soundEnabled: true, vibrationEnabled: true };
}

export function saveSoundSettings(settings: SoundSettings): void {
  try {
    localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

let audioCtx: AudioContext | null = null;
let bellBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  return audioCtx;
}

async function ensureBellBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (bellBuffer) return bellBuffer;
  try {
    const res = await fetch('/boxing-bell.mp3');
    const arrayBuf = await res.arrayBuffer();
    bellBuffer = await ctx.decodeAudioData(arrayBuf);
    return bellBuffer;
  } catch {
    return null;
  }
}

export function unlockRestSound(): void {
  try {
    const settings = loadSoundSettings();
    if (!settings.soundEnabled) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Odtworzenie całkowicie pustego, 1-samplowego bufora ciszy odblokowuje audio na iOS bez żadnego dźwięku
    const emptyBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = emptyBuffer;
    source.connect(ctx.destination);
    source.start(0);

    // Wstępne załadowanie i zdekodowanie pliku dzwonka w tle
    void ensureBellBuffer(ctx);
  } catch {}
}

export function playRestFinishedSound(): void {
  try {
    const settings = loadSoundSettings();

    if (settings.vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([200, 100, 200]);
    }

    if (!settings.soundEnabled) return;

    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      void ensureBellBuffer(ctx).then((buffer) => {
        if (buffer) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.start(0);
        } else {
          const fallback = new Audio('/boxing-bell.mp3');
          fallback.play().catch(() => {});
        }
      });
      return;
    }

    const fallback = new Audio('/boxing-bell.mp3');
    fallback.play().catch(() => {});
  } catch {}
}