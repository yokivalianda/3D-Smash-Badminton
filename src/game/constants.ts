import type { Difficulty, ShotType } from './types';

// Official BWF badminton court dimensions (in meters)
export const COURT = {
  length: 13.4,
  halfLength: 6.7,
  doublesWidth: 6.1,
  halfDoublesWidth: 3.05,
  singlesWidth: 5.18,
  halfSinglesWidth: 2.59,
  shortServiceLine: 1.98,
  longServiceDoubles: 0.76,
  netHeightPost: 1.55,
  netHeightCenter: 1.524,
  lineWidth: 0.04,
  outerLength: 19.6,
  outerWidth: 11.4,
} as const;

export const RULES = {
  targetPoints: 21,
  winBy: 2,
  maxPoints: 30,
  shuttleRadius: 0.036,
  playerReachXZ: 1.55,
  playerReachY: 2.85,
  jumpVelocity: 5.4,
  gravity: 9.81,
  // Feather shuttlecock high aerodynamic drag (quadratic: a = -dragK * |v| * v)
  shuttleDragK: 0.195,
  shuttleGravity: 9.81,
} as const;

export const PLAYER_MOVE = {
  baseSpeed: 5.4,
  sprintSpeed: 7.3,
  acceleration: 22.0,
  deceleration: 18.0,
  boundX: 3.85,
  boundZMin: 0.65,
  boundZMax: 7.75,
} as const;

export interface ShotSpec {
  label: string;
  key: string;
  /** Target apex height or flight time tuning */
  flightTime: number;
  /** Base Z depth inside opponent court (meters from net, 0..6.7) */
  depthRange: [number, number];
  /** Vertical clearance / gravity arc feel */
  arcBias: number;
  /** Visual speed readout multiplier (m/s -> realistic badminton km/h feel) */
  displaySpeedScale: number;
  /** Base error margin in meters */
  jitter: number;
  /** Extra reach for forgiving play */
  reachBonus: number;
}

export const SHOT_SPECS: Record<ShotType, ShotSpec> = {
  forehand: {
    label: 'Forehand',
    key: 'J',
    flightTime: 0.68,
    depthRange: [3.2, 5.6],
    arcBias: 0,
    displaySpeedScale: 8.6,
    jitter: 0.18,
    reachBonus: 0.12,
  },
  backhand: {
    label: 'Backhand',
    key: 'K',
    flightTime: 0.72,
    depthRange: [3.0, 5.4],
    arcBias: 0,
    displaySpeedScale: 8.1,
    jitter: 0.22,
    reachBonus: 0.12,
  },
  smash: {
    label: 'Smash',
    key: 'L',
    flightTime: 0.37,
    depthRange: [2.6, 5.1],
    arcBias: -0.25,
    displaySpeedScale: 13.8,
    jitter: 0.24,
    reachBonus: 0.22,
  },
  drop: {
    label: 'Drop Shot',
    key: 'U',
    flightTime: 0.78,
    depthRange: [0.85, 2.25],
    arcBias: 0.1,
    displaySpeedScale: 5.4,
    jitter: 0.16,
    reachBonus: 0.14,
  },
  clear: {
    label: 'Clear / Lob',
    key: 'I',
    flightTime: 1.38,
    depthRange: [4.8, 6.38],
    arcBias: 0.65,
    displaySpeedScale: 7.4,
    jitter: 0.18,
    reachBonus: 0.18,
  },
  serve: {
    label: 'Servis',
    key: 'SPACE',
    flightTime: 1.05,
    depthRange: [2.4, 4.9],
    arcBias: 0.2,
    displaySpeedScale: 6.2,
    jitter: 0.12,
    reachBonus: 0.5,
  },
};

export interface DifficultyConfig {
  label: string;
  aiSpeed: number;
  aiReactionDelay: number;
  aiMistakeRate: number;
  aiSmashChance: number;
  aiAimJitter: number;
  aiJumpChance: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    label: 'Pemula',
    aiSpeed: 3.45,
    aiReactionDelay: 0.24,
    aiMistakeRate: 0.16,
    aiSmashChance: 0.14,
    aiAimJitter: 0.62,
    aiJumpChance: 0.18,
  },
  normal: {
    label: 'Kompetitif',
    aiSpeed: 4.55,
    aiReactionDelay: 0.12,
    aiMistakeRate: 0.08,
    aiSmashChance: 0.34,
    aiAimJitter: 0.38,
    aiJumpChance: 0.45,
  },
  pro: {
    label: 'Juara',
    aiSpeed: 5.55,
    aiReactionDelay: 0.05,
    aiMistakeRate: 0.03,
    aiSmashChance: 0.52,
    aiAimJitter: 0.22,
    aiJumpChance: 0.72,
  },
};

export const COURT_PALETTES = {
  emerald: {
    label: 'Hijau BWF',
    matHex: '#15704c',
    matDarkHex: '#0f563a',
    surroundHex: '#0e293d',
  },
  ocean: {
    label: 'Biru Arena',
    matHex: '#125c8f',
    matDarkHex: '#0d456d',
    surroundHex: '#132436',
  },
} as const;
