import { Maximize2, Minimize2, Play, Volume2, VolumeX } from 'lucide-react';
import { COURT_PALETTES, DIFFICULTY_CONFIGS } from '../game/constants';
import type {
  CameraMode,
  CareerStats,
  CourtTheme,
  Difficulty,
  GameSettings,
} from '../game/types';

interface TitleOverlayProps {
  settings: GameSettings;
  careerStats: CareerStats;
  isFullscreen: boolean;
  onStart: () => void;
  onDifficultyChange: (d: Difficulty) => void;
  onCourtThemeChange: (t: CourtTheme) => void;
  onCameraModeChange: (c: CameraMode) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  thirdperson: 'Belakang',
  broadcast: 'Broadcast',
  side: 'Samping',
};

export function TitleOverlay({
  settings,
  careerStats,
  isFullscreen,
  onStart,
  onDifficultyChange,
  onCourtThemeChange,
  onCameraModeChange,
  onToggleMute,
  onToggleFullscreen,
}: TitleOverlayProps) {
  return (
    <div className="safe-area-hud pointer-events-none absolute inset-0 z-10 flex flex-col justify-between sm:p-6 lg:p-10">
      {/* Minimal top strip: championship label + fullscreen & audio toggle */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-medium tracking-wider text-slate-200/90 uppercase sm:text-xs">
          <span className="h-2.5 w-1 bg-amber-400" aria-hidden="true" />
          <span>Turnamen Tunggal Indoor</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-mono text-amber-300 tabular-nums">21 Poin</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="hud-surface flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10"
            aria-label={isFullscreen ? 'Keluar fullscreen' : 'Masuk fullscreen'}
            title={isFullscreen ? 'Keluar fullscreen' : 'Fullscreen Landscape'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="hud-surface flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10"
            aria-label={settings.muted ? 'Aktifkan suara' : 'Bisukan suara'}
            title={settings.muted ? 'Aktifkan suara (M)' : 'Bisukan suara (M)'}
          >
            {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main focal lockup anchored bottom-left; tight spacing on short mobile landscape viewports */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
        <div
          className="pointer-events-auto w-full max-w-md rounded-2xl p-3.5 sm:max-w-lg sm:p-5"
          style={{
            background:
              'linear-gradient(135deg, rgba(8,15,26,0.92) 0%, rgba(11,22,38,0.82) 100%)',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          {/* Bespoke inline SVG Title Lockup */}
          <div className="mb-2 flex items-center gap-2.5 sm:mb-3 sm:gap-3">
            <svg
              width="38"
              height="38"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="shrink-0 sm:h-12 sm:w-12"
            >
              <path
                d="M14 48 L26 22 L38 22 L50 48"
                stroke="#F59E0B"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M22 44 L29 22 M32 46 L32 22 M42 44 L35 22"
                stroke="#F8FAFC"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M16 39 C26 35, 38 35, 48 39"
                stroke="#F59E0B"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <circle cx="32" cy="16" r="8" fill="#F8FAFC" />
              <path
                d="M24.6 18.5 C27 21.5, 37 21.5, 39.4 18.5"
                stroke="#DC2626"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <h1
                className="font-display text-4xl leading-none font-extrabold tracking-tight text-white italic sm:text-6xl"
                style={{ textWrap: 'balance' }}
              >
                SMASH <span className="text-amber-400">3D</span>
              </h1>
              <p className="mt-0.5 text-[10px] font-semibold tracking-[0.2em] text-slate-300 uppercase sm:mt-1 sm:text-xs">
                Badminton Championship
              </p>
            </div>
          </div>

          {/* Match Configuration Controls */}
          <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2.5 sm:mt-4 sm:space-y-2.5 sm:pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300 sm:text-xs">Tingkat AI</span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-0.5 sm:p-1">
                {(['easy', 'normal', 'pro'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDifficultyChange(d)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
                      settings.difficulty === d
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {DIFFICULTY_CONFIGS[d].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300 sm:text-xs">Lapangan</span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-0.5 sm:p-1">
                {(['emerald', 'ocean'] as CourtTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onCourtThemeChange(t)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
                      settings.courtTheme === t
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: COURT_PALETTES[t].matHex }}
                      aria-hidden="true"
                    />
                    {COURT_PALETTES[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300 sm:text-xs">Kamera</span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-0.5 sm:p-1">
                {(['thirdperson', 'broadcast', 'side'] as CameraMode[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onCameraModeChange(c)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors sm:px-2.5 sm:py-1.5 sm:text-xs ${
                      settings.cameraMode === c
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {CAMERA_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Start Action */}
          <button
            type="button"
            onClick={onStart}
            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-extrabold tracking-wide text-slate-950 uppercase transition-transform duration-150 hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:mt-4 sm:h-12 sm:text-sm"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            Mulai Pertandingan
          </button>

          {/* Compact Career Stats line (unboxed metadata) */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300 sm:mt-3 sm:text-xs">
            <span>
              Rekor:{' '}
              <strong className="font-mono font-bold text-white tabular-nums">
                {careerStats.wins}M – {careerStats.losses}K
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>
              Smash Terbaik:{' '}
              <strong className="font-mono font-bold text-amber-300 tabular-nums">
                {careerStats.fastestSmashKmh > 0
                  ? `${careerStats.fastestSmashKmh} km/jam`
                  : '–'}
              </strong>
            </span>
          </div>
        </div>

        {/* Concise flat single control-hint line */}
        <div className="hud-surface hidden rounded-lg px-3.5 py-2 text-xs text-slate-200 lg:block">
          <span className="font-mono text-amber-300">WASD</span> Gerak
          <span className="mx-2 text-slate-500">·</span>
          <span className="font-mono text-amber-300">Shift</span> Lari
          <span className="mx-2 text-slate-500">·</span>
          <span className="font-mono text-amber-300">Space</span> Lompat
          <span className="mx-2 text-slate-500">·</span>
          <span className="font-mono text-amber-300">J/K/L/U/I</span> Pukulan
          <span className="mx-2 text-slate-500">·</span>
          <span className="font-mono text-amber-300">Mouse</span> Arah
        </div>
      </div>
    </div>
  );
}
