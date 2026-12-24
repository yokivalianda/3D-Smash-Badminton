import { Camera, Gamepad2, Pause, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface MatchHUDProps {
  hud: HudSnapshot;
  onCycleCamera: () => void;
  onToggleMute: () => void;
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
  onCycleCamera,
  onToggleMute,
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
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row: BWF-style Broadcast Scoreboard + Utility Controls */}
      <div className="flex items-start justify-between gap-3">
        {/* Compact Broadcast Scoreboard */}
        <div className="hud-surface overflow-hidden rounded-lg">
          <div className="grid min-w-[196px] grid-cols-[4px_1fr_20px_42px] items-center border-b border-white/10">
            <div className="h-full bg-red-600" aria-hidden="true" />
            <span className="truncate px-2.5 py-1.5 text-xs font-bold tracking-wide text-white uppercase">
              {hud.settings.playerName}
            </span>
            <div className="flex items-center justify-center">
              {hud.server === 'player' && (
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 12 12"
                  fill="#FACC15"
                  aria-label="Servis"
                >
                  <polygon points="10,6 2,1.5 2,10.5" />
                </svg>
              )}
            </div>
            <div className="flex h-full items-center justify-center bg-slate-950/75 font-display text-2xl leading-none font-bold text-white tabular-nums">
              {hud.playerScore}
            </div>
          </div>

          <div className="grid min-w-[196px] grid-cols-[4px_1fr_20px_42px] items-center">
            <div className="h-full bg-blue-600" aria-hidden="true" />
            <span className="truncate px-2.5 py-1.5 text-xs font-bold tracking-wide text-slate-200 uppercase">
              AI Lawan
            </span>
            <div className="flex items-center justify-center">
              {hud.server === 'ai' && (
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 12 12"
                  fill="#FACC15"
                  aria-label="Servis AI"
                >
                  <polygon points="10,6 2,1.5 2,10.5" />
                </svg>
              )}
            </div>
            <div className="flex h-full items-center justify-center bg-slate-950/75 font-display text-2xl leading-none font-bold text-white tabular-nums">
              {hud.aiScore}
            </div>
          </div>

          {statusLabel && (
            <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/85 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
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
            onClick={onCycleCamera}
            className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label="Ganti kamera"
            title="Ganti kamera (C)"
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMobileControls}
            className={`hud-surface flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400 ${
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
            className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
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
            className="hud-surface flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-800/90 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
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
