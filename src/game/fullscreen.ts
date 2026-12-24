type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const smallSide = Math.min(window.innerWidth, window.innerHeight) <= 820;
  return (coarse || touch) && smallSide;
}

export function isPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia) {
    return window.matchMedia('(orientation: portrait)').matches;
  }
  return window.innerHeight > window.innerWidth;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(
    doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement,
  );
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  return Boolean(
    el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen,
  );
}

/**
 * Attempt to enter fullscreen and lock orientation to landscape.
 * Safe across Android Chrome, desktop browsers, and iOS Safari (no thrown errors).
 */
export async function enterFullscreenLandscape(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  let entered = isFullscreenActive();

  if (!entered) {
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        entered = true;
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        entered = true;
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
        entered = true;
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
        entered = true;
      }
    } catch {
      // Browser blocked automatic fullscreen without user gesture, or unsupported (e.g. iOS Safari tab)
    }
  }

  try {
    const orientation = window.screen?.orientation as LockableOrientation | undefined;
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Some browsers require fullscreen first or don't support orientation.lock
  }

  return entered;
}

export async function exitFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }

  try {
    const orientation = window.screen?.orientation as LockableOrientation | undefined;
    orientation?.unlock?.();
  } catch {
    // Ignore unlock errors
  }
}

export async function toggleFullscreenLandscape(): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitFullscreen();
    return false;
  }
  return enterFullscreenLandscape();
}
