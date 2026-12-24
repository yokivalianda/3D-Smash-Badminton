import { Home, RotateCcw, Trophy } from 'lucide-react';
import type { CareerStats, MatchStats, Side } from '../game/types';

interface MatchEndModalProps {
  winner: Side | null;
  playerScore: number;
  aiScore: number;
  matchStats: MatchStats;
  careerStats: CareerStats;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export function MatchEndModal({
  winner,
  playerScore,
  aiScore,
  matchStats,
  careerStats,
  onPlayAgain,
  onReturnTitle,
}: MatchEndModalProps) {
  const won = winner === 'player';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 9, 17, 0.78)' }}
    >
      <div className="hud-surface-strong w-full max-w-md rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900">
          <Trophy
            className={`h-6 w-6 ${won ? 'text-amber-400' : 'text-slate-400'}`}
          />
        </div>

        <h2
          className={`font-display text-5xl leading-none font-extrabold tracking-tight italic ${
            won ? 'text-amber-400' : 'text-white'
          }`}
        >
          {won ? 'Kemenangan!' : 'Pertandingan Selesai'}
        </h2>
        <p className="mt-1.5 text-sm text-slate-300">
          {won
            ? 'Permainan luar biasa di lapangan!'
            : 'Tetap semangat, coba strategi drop shot dan smash.'}
        </p>

        {/* Final Score */}
        <div className="mt-5 flex items-center justify-center gap-6 rounded-xl bg-slate-950/80 py-3.5">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-red-400 uppercase">
              Anda
            </div>
            <div className="font-display text-5xl leading-none font-bold text-white tabular-nums">
              {playerScore}
            </div>
          </div>
          <span className="font-display text-3xl text-slate-600">–</span>
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-blue-400 uppercase">
              AI
            </div>
            <div className="font-display text-5xl leading-none font-bold text-white tabular-nums">
              {aiScore}
            </div>
          </div>
        </div>

        {/* Match Stats Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-slate-900/80 px-2 py-2.5">
            <div className="text-[11px] text-slate-400">Smash</div>
            <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
              {matchStats.smashes}
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/80 px-2 py-2.5">
            <div className="text-[11px] text-slate-400">Tercepat</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
              {matchStats.fastestSmashKmh > 0
                ? `${matchStats.fastestSmashKmh}`
                : '–'}
              {matchStats.fastestSmashKmh > 0 && (
                <span className="ml-0.5 text-[10px] font-normal text-slate-400">
                  km/j
                </span>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/80 px-2 py-2.5">
            <div className="text-[11px] text-slate-400">Reli Maks</div>
            <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
              {matchStats.maxRally}
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Rekor karier:{' '}
          <span className="font-mono text-slate-200 tabular-nums">
            {careerStats.wins}M – {careerStats.losses}K
          </span>
          <span className="mx-1.5">·</span>
          Smash sepanjang masa:{' '}
          <span className="font-mono text-amber-300 tabular-nums">
            {careerStats.fastestSmashKmh > 0
              ? `${careerStats.fastestSmashKmh} km/j`
              : '–'}
          </span>
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onReturnTitle}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-800 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            Menu Utama
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950 uppercase transition-colors hover:bg-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            Main Lagi
          </button>
        </div>
      </div>
    </div>
  );
}
