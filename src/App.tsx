import { useCallback, useEffect, useRef, useState } from 'react';
import { MatchEndModal } from './components/MatchEndModal';
import { MatchHUD } from './components/MatchHUD';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { RotateOverlay } from './components/RotateOverlay';
import { TitleOverlay } from './components/TitleOverlay';
import { BadmintonEngine } from './game/engine';
import {
  enterFullscreenLandscape,
  isFullscreenActive,
  isMobileViewport,
  isPortrait,
  toggleFullscreenLandscape,
} from './game/fullscreen';
import { DEFAULT_CAREER_STATS, DEFAULT_SETTINGS } from './game/storage';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  playerScore: 0,
  aiScore: 0,
  server: 'player',
  serviceCourtRight: true,
  rallyCount: 0,
  matchPointSide: null,
  isDeuce: false,
  lastShotType: null,
  lastShotSpeedKmh: 0,
  canHitShuttle: false,
  isServeWait: false,
  playerServing: false,
  winner: null,
  callout: null,
  matchStats: {
    smashes: 0,
    winners: 0,
    errors: 0,
    rallyHits: 0,
    maxRally: 0,
    fastestSmashKmh: 0,
    currentStreak: 0,
    bestStreak: 0,
  },
  settings: DEFAULT_SETTINGS,
  careerStats: DEFAULT_CAREER_STATS,
  isTouchDevice: false,
  webglError: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BadmintonEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [portraitMobile, setPortraitMobile] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);

  const syncViewportState = useCallback(() => {
    setIsFullscreen(isFullscreenActive());
    setPortraitMobile(isMobileViewport() && isPortrait());
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new BadmintonEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    syncViewportState();

    // Try automatic fullscreen + landscape lock on mobile open (succeeds inside PWA/WebView/permissive browsers)
    if (isMobileViewport()) {
      void enterFullscreenLandscape().then(() => {
        window.setTimeout(syncViewportState, 120);
      });
    }

    // Fallback for standard mobile browsers: automatically enter fullscreen landscape on the very first touch
    const onFirstUserGesture = () => {
      if (isMobileViewport() && !isFullscreenActive()) {
        void enterFullscreenLandscape().then(() => {
          window.setTimeout(syncViewportState, 120);
        });
      }
      window.removeEventListener('pointerdown', onFirstUserGesture);
      window.removeEventListener('touchstart', onFirstUserGesture);
    };

    window.addEventListener('pointerdown', onFirstUserGesture, { passive: true });
    window.addEventListener('touchstart', onFirstUserGesture, { passive: true });
    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', syncViewportState);
    document.addEventListener('fullscreenchange', syncViewportState);
    document.addEventListener('webkitfullscreenchange', syncViewportState);

    return () => {
      window.removeEventListener('pointerdown', onFirstUserGesture);
      window.removeEventListener('touchstart', onFirstUserGesture);
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', syncViewportState);
      document.removeEventListener('fullscreenchange', syncViewportState);
      document.removeEventListener('webkitfullscreenchange', syncViewportState);
    };
  }, [syncViewportState]);

  const handleToggleFullscreen = useCallback(() => {
    void toggleFullscreenLandscape().then(() => {
      window.setTimeout(syncViewportState, 120);
    });
  }, [syncViewportState]);

  const handleStartMatch = useCallback(() => {
    if (isMobileViewport()) {
      void enterFullscreenLandscape().then(() => {
        window.setTimeout(syncViewportState, 120);
      });
    }
    engineRef.current?.startNewMatch();
  }, [syncViewportState]);

  const handleRotateButton = useCallback(() => {
    void enterFullscreenLandscape().then(() => {
      window.setTimeout(() => {
        const stillPortrait = isMobileViewport() && isPortrait();
        syncViewportState();
        // If browser doesn't support orientation.lock (e.g. iOS Safari tab), dismiss overlay gracefully after tap
        if (stillPortrait) {
          setRotateDismissed(true);
        }
      }, 280);
    });
  }, [syncViewportState]);

  const showTouchPad =
    (hud.phase === 'serving' || hud.phase === 'rally' || hud.phase === 'point_scored') &&
    (hud.isTouchDevice || hud.settings.showMobileControls);

  return (
    <main className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#08101a]">
      {/* Isolated WebGL canvas container — React HUD re-renders never tear down Three.js */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {hud.webglError ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08101a] p-6 text-center">
          <div className="hud-surface-strong max-w-md rounded-2xl p-6">
            <h1 className="font-display text-3xl font-bold text-white">
              SMASH 3D – Badminton Championship
            </h1>
            <p className="mt-3 text-sm text-slate-300">{hud.webglError}</p>
          </div>
        </div>
      ) : (
        <>
          {hud.phase === 'title' && (
            <TitleOverlay
              settings={hud.settings}
              careerStats={hud.careerStats}
              isFullscreen={isFullscreen}
              onStart={handleStartMatch}
              onDifficultyChange={(d) => engineRef.current?.setDifficulty(d)}
              onCourtThemeChange={(t) => engineRef.current?.setCourtTheme(t)}
              onCameraModeChange={(c) => engineRef.current?.setCameraMode(c)}
              onToggleMute={() => engineRef.current?.toggleMute()}
              onToggleFullscreen={handleToggleFullscreen}
            />
          )}

          {(hud.phase === 'serving' ||
            hud.phase === 'rally' ||
            hud.phase === 'point_scored' ||
            hud.phase === 'paused') && (
            <MatchHUD
              hud={hud}
              isFullscreen={isFullscreen}
              onCycleCamera={() => engineRef.current?.cycleCameraMode()}
              onToggleMute={() => engineRef.current?.toggleMute()}
              onToggleFullscreen={handleToggleFullscreen}
              onToggleMobileControls={() =>
                engineRef.current?.toggleMobileControls()
              }
              onPause={() => engineRef.current?.pauseGame()}
            />
          )}

          {showTouchPad && (
            <MobileControls
              playerServing={hud.playerServing}
              onMove={(dx, dz) => engineRef.current?.setVirtualMove(dx, dz)}
              onAction={(action) => engineRef.current?.triggerAction(action)}
            />
          )}

          {hud.phase === 'paused' && (
            <PauseModal
              settings={hud.settings}
              onResume={() => engineRef.current?.resumeGame()}
              onRestart={handleStartMatch}
              onReturnTitle={() => engineRef.current?.returnToTitle()}
              onDifficultyChange={(d) => engineRef.current?.setDifficulty(d)}
              onCourtThemeChange={(t) => engineRef.current?.setCourtTheme(t)}
              onCameraModeChange={(c) => engineRef.current?.setCameraMode(c)}
            />
          )}

          {hud.phase === 'match_over' && (
            <MatchEndModal
              winner={hud.winner}
              playerScore={hud.playerScore}
              aiScore={hud.aiScore}
              matchStats={hud.matchStats}
              careerStats={hud.careerStats}
              onPlayAgain={handleStartMatch}
              onReturnTitle={() => engineRef.current?.returnToTitle()}
            />
          )}

          {portraitMobile && !rotateDismissed && (
            <RotateOverlay
              onEnterFullscreenLandscape={handleRotateButton}
              onDismiss={() => setRotateDismissed(true)}
            />
          )}
        </>
      )}
    </main>
  );
}
