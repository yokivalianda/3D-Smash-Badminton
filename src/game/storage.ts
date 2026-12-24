import type { CareerStats, GameSettings } from './types';

const SETTINGS_KEY = 'smash3d_settings_v1';
const STATS_KEY = 'smash3d_stats_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'normal',
  cameraMode: 'thirdperson',
  courtTheme: 'emerald',
  muted: false,
  showMobileControls: false,
  playerName: 'Pemain',
};

export const DEFAULT_CAREER_STATS: CareerStats = {
  wins: 0,
  losses: 0,
  totalPointsWon: 0,
  totalRallies: 0,
  fastestSmashKmh: 0,
  longestRally: 0,
  bestStreak: 0,
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'pro'
          ? parsed.difficulty
          : DEFAULT_SETTINGS.difficulty,
      cameraMode:
        parsed.cameraMode === 'thirdperson' ||
        parsed.cameraMode === 'broadcast' ||
        parsed.cameraMode === 'side'
          ? parsed.cameraMode
          : DEFAULT_SETTINGS.cameraMode,
      courtTheme:
        parsed.courtTheme === 'emerald' || parsed.courtTheme === 'ocean'
          ? parsed.courtTheme
          : DEFAULT_SETTINGS.courtTheme,
      muted: Boolean(parsed.muted),
      showMobileControls: Boolean(parsed.showMobileControls),
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 14)
          : DEFAULT_SETTINGS.playerName,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCareerStats(): CareerStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_CAREER_STATS };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      totalPointsWon: Number(parsed.totalPointsWon) || 0,
      totalRallies: Number(parsed.totalRallies) || 0,
      fastestSmashKmh: Number(parsed.fastestSmashKmh) || 0,
      longestRally: Number(parsed.longestRally) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
    };
  } catch {
    return { ...DEFAULT_CAREER_STATS };
  }
}

export function saveCareerStats(stats: CareerStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}
