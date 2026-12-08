export interface SoundSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

const SOUND_SETTINGS_KEY = 'nutritrack_sound_settings_v1';

export function loadSoundSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(SOUND_SETTINGS_KEY);
    if (!raw) return { soundEnabled: true, vibrationEnabled: true };
    return {
      soundEnabled: true,
      vibrationEnabled: true,
      ...JSON.parse(raw),
    };
  } catch {
    return { soundEnabled: true, vibrationEnabled: true };
  }
}

export function saveSoundSettings(settings: SoundSettings) {
  localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(settings));
}

export function playRestFinishedSound() {
  const settings = loadSoundSettings();

  if (settings.soundEnabled) {
    try {
      // Twój dotychczasowy plik z folderu public/
      const audio = new Audio('/boxing-bell.mp3');
      audio.volume = 0.8;
      void audio.play();
    } catch {
      // Ignoruj blokadę autoplay
    }
  }

  if (settings.vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([250, 120, 250]);
    } catch {
      // Ignoruj na urządzeniach bez wsparcia wibracji (np. iOS Safari)
    }
  }
}