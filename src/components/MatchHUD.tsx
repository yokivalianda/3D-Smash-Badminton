import { Camera, Gamepad2, Maximize2, Minimize2, Pause, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface MatchHUDProps {
  hud: HudSnapshot;
  isFullscreen: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleMobileControls: () => void;
  onPause: () => void;
}

const CALLOUT_TONE_CLASSES = {
  accent: 'text-amber-300',
  good: 'text-emerald-300',
  bad: 'text-rose-300',
  neutral: 'text-slate-100',
} as const;

export function MatchHUD({
  hud,
  isFullscreen,
  onCycleCamera,
  onToggleMute,
  onToggleFullscreen,
  onToggleMobileControls,
  onPause,
}: MatchHUDProps) {
  const showDesktopLegend =
    !hud.isTouchDevice && !hud.settings.showMobileControls;

  const statusLabel = hud.isDeuce
    ? 'DEUCE'
    : hud.matchPointSide === 'player'
      ? 'GAME POINT'
      : hud.matchPointSide === 'ai'
        ? 'GAME POINT AI'
        : hud.rallyCount > 0
          ? `Reli ${hud.rallyCount}`
          : hud.playerServing
            ? 'Giliran Servis'
            : hud.isServeWait
              ? 'Servis Lawan'
              : '';

  return (
    <div className="safe-area-hud pointer-events-none absolute inset-0 z-10 flex flex-col justify-between sm:p-5">
      {/* Top Row: BWF-style Broadcast Scoreboard + Utility Controls */}
      <div className="flex items-start justify-between gap-2">
        {/* Compact Broadcast Scoreboard */}
        <div className="hud-surface overflow-hidden rounded-lg">
          <div className="grid min-w-[168px] grid-cols-[4px_1fr_18px_38px] items-center border-b border-white/10 sm:min-w-[196px] sm:grid-cols-[4px_1fr_20px_42px]">
            <div className="h-full bg-red-600" aria-hidden="true" />
            <span className="truncate px-2 py-1 text-[11px] font-bold tracking-wide text-white uppercase sm:px-2.5 sm:py-1.5 sm:text-xs">
              {hud.settings.playerName}
            </span>
            <div className="flex items-center justify-center">
              {hud.server === 'player' && (
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="#FACC15"
                  aria-label="Servis"
                >
                  <polygon points="10,6 2,1.5 2,10.5" />
                </svg>
              )}
            </div>
            <div className="flex h-full items-center justify-center bg-slate-950/75 font-display text-xl leading-none font-bold text-white tabular-nums sm:text-2xl">
              {hud.playerScore}
            </div>
          </div>

          <div className="grid min-w-[168px] grid-cols-[4px_1fr_18px_38px] items-center sm:min-w-[196px] sm:grid-cols-[4px_1fr_20px_42px]">
            <div className="h-full bg-blue-600" aria-hidden="true" />
            <span className="truncate px-2 py-1 text-[11px] font-bold tracking-wide text-slate-200 uppercase sm:px-2.5 sm:py-1.5 sm:text-xs">
              AI Lawan
            </span>
            <div className="flex items-center justify-center">
              {hud.server === 'ai' && (
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="#FACC15"
                  aria-label="Servis AI"
                >
                  <polygon points="10,6 2,1.5 2,10.5" />
                </svg>
              )}
            </div>
            <div className="flex h-full items-center justify-center bg-slate-950/75 font-display text-xl leading-none font-bold text-white tabular-nums sm:text-2xl">
              {hud.aiScore}
            </div>
          </div>

          {statusLabel && (
            <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/85 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase sm:px-2.5 sm:py-1 sm:text-[11px]">
              <span>{statusLabel}</span>
              {hud.lastShotSpeedKmh > 0 && (
                <span className="font-mono text-slate-300 tabular-nums">
                  {hud.lastShotSpeedKmh} km/j
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Icon Cluster */}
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
            onClick={onCycleCamera}
            className="hud-surface flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10"
            aria-label="Ganti kamera"
            title="Ganti kamera (C)"
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMobileControls}
            className={`hud-surface flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10 ${
              hud.settings.showMobileControls ? 'text-amber-300' : 'text-slate-200'
            }`}
            aria-label="Tampilkan tombol sentuh"
            title="Tombol sentuh virtual"
          >
            <Gamepad2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="hud-surface flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10"
            aria-label={hud.settings.muted ? 'Aktifkan suara' : 'Bisukan suara'}
            title="Suara (M)"
          >
            {hud.settings.muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="hud-surface flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-10 sm:w-10"
            aria-label="Jeda pertandingan"
            title="Jeda (Esc)"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Transient Callout Banner (Auto-fading, zero obstruction of players) */}
      {hud.callout && hud.phase !== 'match_over' && (
        <div
          key={hud.callout.id}
          className="callout-enter absolute top-20 left-1/2 flex -translate-x-1/2 flex-col items-center text-center sm:top-16"
        >
          <span
            className={`font-display text-4xl leading-none font-extrabold tracking-wide italic drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)] sm:text-5xl ${CALLOUT_TONE_CLASSES[hud.callout.tone]}`}
          >
            {hud.callout.title}
          </span>
          {hud.callout.subtitle && (
            <span className="mt-1 rounded bg-slate-950/80 px-2.5 py-0.5 text-xs font-semibold text-slate-100">
              {hud.callout.subtitle}
            </span>
          )}
        </div>
      )}

      {/* Subtle Bottom Prompt / Compact Desktop Key Hint Strip */}
      <div className="flex flex-col items-center gap-2">
        {hud.playerServing && (
          <div className="hud-surface rounded-lg px-4 py-1.5 text-xs font-semibold text-amber-300">
            Tekan <span className="font-mono text-white">SPACE</span> / Klik Kiri atau tombol pukulan untuk Servis
          </div>
        )}

        {showDesktopLegend && (
          <div className="hud-surface flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg px-4 py-1.5 text-[11px] font-medium text-slate-200">
            <span className={hud.canHitShuttle ? 'text-amber-300' : ''}>
              <strong className="font-mono text-white">J</strong> Forehand
            </span>
            <span className="text-slate-600">·</span>
            <span className={hud.canHitShuttle ? 'text-amber-300' : ''}>
              <strong className="font-mono text-white">K</strong> Backhand
            </span>
            <span className="text-slate-600">·</span>
            <span className={hud.canHitShuttle ? 'text-amber-300' : ''}>
              <strong className="font-mono text-amber-300">L</strong> Smash
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="font-mono text-white">U</strong> Drop
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="font-mono text-white">I</strong> Clear
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="font-mono text-white">Space</strong> Lompat
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="font-mono text-white">Shift</strong> Lari
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
