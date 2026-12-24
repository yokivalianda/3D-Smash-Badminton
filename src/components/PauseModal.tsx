import { Play, RotateCcw, Home } from 'lucide-react';
import { COURT_PALETTES, DIFFICULTY_CONFIGS } from '../game/constants';
import type {
  CameraMode,
  CourtTheme,
  Difficulty,
  GameSettings,
} from '../game/types';

interface PauseModalProps {
  settings: GameSettings;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onDifficultyChange: (d: Difficulty) => void;
  onCourtThemeChange: (t: CourtTheme) => void;
  onCameraModeChange: (c: CameraMode) => void;
}

export function PauseModal({
  settings,
  onResume,
  onRestart,
  onReturnTitle,
  onDifficultyChange,
  onCourtThemeChange,
  onCameraModeChange,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 9, 17, 0.72)' }}
    >
      <div className="hud-surface-strong w-full max-w-sm rounded-2xl p-6">
        <h2 className="font-display text-4xl font-extrabold tracking-tight text-white italic">
          Pertandingan Dijeda
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Tekan Esc atau pilih lanjutkan untuk kembali ke lapangan.
        </p>

        <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Tingkat AI</span>
            <div className="flex gap-1 rounded-lg bg-slate-950 p-1">
              {(['easy', 'normal', 'pro'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onDifficultyChange(d)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    settings.difficulty === d
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {DIFFICULTY_CONFIGS[d].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Lapangan</span>
            <div className="flex gap-1 rounded-lg bg-slate-950 p-1">
              {(['emerald', 'ocean'] as CourtTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onCourtThemeChange(t)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    settings.courtTheme === t
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {COURT_PALETTES[t].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Kamera</span>
            <div className="flex gap-1 rounded-lg bg-slate-950 p-1">
              {(
                [
                  ['thirdperson', 'Belakang'],
                  ['broadcast', 'TV'],
                  ['side', 'Samping'],
                ] as Array<[CameraMode, string]>
              ).map(([c, label]) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onCameraModeChange(c)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    settings.cameraMode === c
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950 uppercase transition-colors hover:bg-amber-300"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            Lanjutkan
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ulangi
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Home className="h-3.5 w-3.5" />
              Menu Utama
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
