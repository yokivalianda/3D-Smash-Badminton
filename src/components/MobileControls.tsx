import { useRef, useState, type PointerEvent } from 'react';
import type { ShotType } from '../game/types';

interface MobileControlsProps {
  playerServing: boolean;
  onMove: (dx: number, dz: number) => void;
  onAction: (action: ShotType | 'jump') => void;
}

const JOY_RADIUS = 44;

export function MobileControls({
  playerServing,
  onMove,
  onAction,
}: MobileControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_RADIUS) {
      dx = (dx / dist) * JOY_RADIUS;
      dy = (dy / dist) * JOY_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / JOY_RADIUS, dy / JOY_RADIUS);
  };

  const handleDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleUp = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const pressBtn =
    (action: ShotType | 'jump') => (e: PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      onAction(action);
    };

  return (
    <div className="safe-area-controls pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between">
      {/* Left Virtual Joystick */}
      <div
        ref={baseRef}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full"
        style={{
          backgroundColor: 'rgba(10, 18, 30, 0.58)',
          border: '2px solid rgba(255, 255, 255, 0.24)',
        }}
        aria-label="Joystick gerak"
      >
        <div
          className="h-12 w-12 rounded-full transition-transform duration-75"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.9)',
            border: '2px solid rgba(255, 255, 255, 0.85)',
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Ergonomic Action Pad */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={pressBtn('drop')}
            className="flex h-12 min-w-[68px] touch-none items-center justify-center rounded-xl px-3 text-xs font-bold text-white uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.82)',
              border: '1px solid rgba(56, 189, 248, 0.65)',
            }}
          >
            Drop
          </button>
          <button
            type="button"
            onPointerDown={pressBtn('clear')}
            className="flex h-12 min-w-[68px] touch-none items-center justify-center rounded-xl px-3 text-xs font-bold text-white uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.82)',
              border: '1px solid rgba(52, 211, 153, 0.65)',
            }}
          >
            Clear
          </button>
          <button
            type="button"
            onPointerDown={pressBtn('jump')}
            className="flex h-12 min-w-[74px] touch-none items-center justify-center rounded-xl px-3 text-xs font-bold text-white uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(30, 41, 59, 0.88)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
            }}
          >
            Lompat
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={pressBtn('backhand')}
            className="flex h-14 min-w-[74px] touch-none items-center justify-center rounded-xl px-3 text-xs font-bold text-white uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(29, 78, 216, 0.82)',
              border: '1px solid rgba(147, 197, 253, 0.65)',
            }}
          >
            Backhand
          </button>
          <button
            type="button"
            onPointerDown={pressBtn(playerServing ? 'serve' : 'forehand')}
            className="flex h-14 min-w-[78px] touch-none items-center justify-center rounded-xl px-3 text-xs font-extrabold text-white uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(220, 38, 38, 0.88)',
              border: '1px solid rgba(252, 165, 165, 0.75)',
            }}
          >
            {playerServing ? 'Servis' : 'Pukul'}
          </button>
          <button
            type="button"
            onPointerDown={pressBtn(playerServing ? 'serve' : 'smash')}
            className="flex h-16 min-w-[80px] touch-none items-center justify-center rounded-2xl px-3 text-sm font-black tracking-wide text-slate-950 uppercase active:scale-95"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.96)',
              border: '2px solid rgba(255, 255, 255, 0.85)',
            }}
          >
            {playerServing ? 'Servis' : 'Smash'}
          </button>
        </div>
      </div>
    </div>
  );
}
