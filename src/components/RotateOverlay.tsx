import { Maximize2, Smartphone } from 'lucide-react';

interface RotateOverlayProps {
  onEnterFullscreenLandscape: () => void;
  onDismiss: () => void;
}

export function RotateOverlay({
  onEnterFullscreenLandscape,
  onDismiss,
}: RotateOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.94)' }}
    >
      <div className="hud-surface-strong flex w-full max-w-xs flex-col items-center rounded-2xl p-6">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-amber-400">
          <Smartphone className="rotate-hint-icon h-9 w-9" />
        </div>

        <h2 className="font-display text-3xl leading-none font-extrabold tracking-tight text-white italic">
          Mode Fullscreen Landscape
        </h2>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          Ketuk tombol di bawah agar layar otomatis penuh dan terkunci ke posisi mendatar sesuai ukuran ponsel Anda.
        </p>

        <button
          type="button"
          onClick={onEnterFullscreenLandscape}
          className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950 uppercase transition-transform active:scale-95"
        >
          <Maximize2 className="h-4 w-4" />
          Fullscreen &amp; Landscape
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-3 text-xs font-medium text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
        >
          Lanjutkan tanpa memutar
        </button>
      </div>
    </div>
  );
}
