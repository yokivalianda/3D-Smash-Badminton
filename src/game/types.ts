export type GamePhase =
  | 'title'
  | 'serving'
  | 'rally'
  | 'point_scored'
  | 'paused'
  | 'match_over';

export type Side = 'player' | 'ai';

export type ShotType =
  | 'forehand'
  | 'backhand'
  | 'smash'
  | 'drop'
  | 'clear'
  | 'serve';

export type Difficulty = 'easy' | 'normal' | 'pro';

export type CameraMode = 'thirdperson' | 'broadcast' | 'side';

export type CourtTheme = 'emerald' | 'ocean';

export interface GameSettings {
  difficulty: Difficulty;
  cameraMode: CameraMode;
  courtTheme: CourtTheme;
  muted: boolean;
  showMobileControls: boolean;
  playerName: string;
}

export interface CareerStats {
  wins: number;
  losses: number;
  totalPointsWon: number;
  totalRallies: number;
  fastestSmashKmh: number;
  longestRally: number;
  bestStreak: number;
}

export interface MatchStats {
  smashes: number;
  winners: number;
  errors: number;
  rallyHits: number;
  maxRally: number;
  fastestSmashKmh: number;
  currentStreak: number;
  bestStreak: number;
}

export interface HudCallout {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'accent' | 'good' | 'bad' | 'neutral';
}

export interface HudSnapshot {
  phase: GamePhase;
  playerScore: number;
  aiScore: number;
  server: Side;
  serviceCourtRight: boolean;
  rallyCount: number;
  matchPointSide: Side | null;
  isDeuce: boolean;
  lastShotType: ShotType | null;
  lastShotSpeedKmh: number;
  canHitShuttle: boolean;
  isServeWait: boolean;
  playerServing: boolean;
  winner: Side | null;
  callout: HudCallout | null;
  matchStats: MatchStats;
  settings: GameSettings;
  careerStats: CareerStats;
  isTouchDevice: boolean;
  webglError: string | null;
}
