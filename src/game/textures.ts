import * as THREE from 'three';
import { COURT, COURT_PALETTES } from './constants';
import type { CourtTheme } from './types';

function applyTextureSharpness(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isColor = true,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createCourtTexture(
  theme: CourtTheme,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const palette = COURT_PALETTES[theme];
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base surround mat color (outer apron of the court plane)
  ctx.fillStyle = palette.surroundHex;
  ctx.fillRect(0, 0, W, H);

  // Mapping world meters -> canvas pixels
  const pxPerMeterX = W / COURT.outerWidth;
  const pxPerMeterZ = H / COURT.outerLength;
  const cx = W / 2;
  const cz = H / 2;

  const toX = (x: number) => cx + x * pxPerMeterX;
  const toZ = (z: number) => cz + z * pxPerMeterZ;

  // Inner court playing surface (slightly larger than doubles sidelines for authentic mat margin)
  const matPadX = 0.65;
  const matPadZ = 1.05;
  const mx0 = toX(-(COURT.halfDoublesWidth + matPadX));
  const mz0 = toZ(-(COURT.halfLength + matPadZ));
  const mw = (COURT.doublesWidth + matPadX * 2) * pxPerMeterX;
  const mh = (COURT.length + matPadZ * 2) * pxPerMeterZ;

  const grad = ctx.createLinearGradient(mx0, mz0, mx0, mz0 + mh);
  grad.addColorStop(0, palette.matDarkHex);
  grad.addColorStop(0.5, palette.matHex);
  grad.addColorStop(1, palette.matDarkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(mx0, mz0, mw, mh);

  // Subtle synthetic rubberized PVC grain
  for (let i = 0; i < 6500; i++) {
    const rx = mx0 + Math.random() * mw;
    const rz = mz0 + Math.random() * mh;
    const shade = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.025)`;
    ctx.fillRect(rx, rz, 2, 2);
  }

  // Subtle seam bands running lengthwise like pro Yonex/Victor mats
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  const bandW = (COURT.doublesWidth + matPadX * 2) / 4;
  for (let b = 0; b < 4; b += 2) {
    ctx.fillRect(
      toX(-(COURT.halfDoublesWidth + matPadX) + b * bandW),
      mz0,
      bandW * pxPerMeterX,
      mh,
    );
  }

  // Subtle center service box shadow wear
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  ctx.fillRect(
    toX(-COURT.halfSinglesWidth),
    toZ(-COURT.halfLength),
    COURT.singlesWidth * pxPerMeterX,
    COURT.length * pxPerMeterZ,
  );

  // Subtle inner court brightness lift inside doubles rectangle
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  ctx.fillRect(
    toX(-COURT.halfDoublesWidth),
    toZ(-COURT.halfLength),
    COURT.doublesWidth * pxPerMeterX,
    COURT.length * pxPerMeterZ,
  );

  // Crisp regulation white lines (4cm wide, boosted slightly to ~5cm for camera crispness)
  const lw = Math.max(4, COURT.lineWidth * pxPerMeterX * 1.25);
  ctx.fillStyle = '#f8fafc';

  const drawHLine = (z: number, x1: number, x2: number) => {
    const px = toX(x1) - lw / 2;
    const pz = toZ(z) - lw / 2;
    const len = (x2 - x1) * pxPerMeterX + lw;
    ctx.fillRect(px, pz, len, lw);
  };

  const drawVLine = (x: number, z1: number, z2: number) => {
    const px = toX(x) - lw / 2;
    const pz = toZ(z1) - lw / 2;
    const len = (z2 - z1) * pxPerMeterZ + lw;
    ctx.fillRect(px, pz, lw, len);
  };

  // Outer baselines & doubles sidelines
  drawHLine(-COURT.halfLength, -COURT.halfDoublesWidth, COURT.halfDoublesWidth);
  drawHLine(COURT.halfLength, -COURT.halfDoublesWidth, COURT.halfDoublesWidth);
  drawVLine(-COURT.halfDoublesWidth, -COURT.halfLength, COURT.halfLength);
  drawVLine(COURT.halfDoublesWidth, -COURT.halfLength, COURT.halfLength);

  // Singles sidelines
  drawVLine(-COURT.halfSinglesWidth, -COURT.halfLength, COURT.halfLength);
  drawVLine(COURT.halfSinglesWidth, -COURT.halfLength, COURT.halfLength);

  // Doubles long service lines
  drawHLine(
    -(COURT.halfLength - COURT.longServiceDoubles),
    -COURT.halfDoublesWidth,
    COURT.halfDoublesWidth,
  );
  drawHLine(
    COURT.halfLength - COURT.longServiceDoubles,
    -COURT.halfDoublesWidth,
    COURT.halfDoublesWidth,
  );

  // Short service lines
  drawHLine(
    -COURT.shortServiceLine,
    -COURT.halfDoublesWidth,
    COURT.halfDoublesWidth,
  );
  drawHLine(
    COURT.shortServiceLine,
    -COURT.halfDoublesWidth,
    COURT.halfDoublesWidth,
  );

  // Center lines (between short service line and back boundary)
  drawVLine(0, -COURT.halfLength, -COURT.shortServiceLine);
  drawVLine(0, COURT.shortServiceLine, COURT.halfLength);

  // Subtle net shadow/center mark line on floor
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(toX(-COURT.halfDoublesWidth), toZ(0) - 3, COURT.doublesWidth * pxPerMeterX, 6);

  // Small crisp court branding in apron outside baselines
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = '700 30px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SMASH 3D  ·  CHAMPIONSHIP COURT', cx, toZ(COURT.halfLength + 0.56));
  ctx.save();
  ctx.translate(cx, toZ(-(COURT.halfLength + 0.56)));
  ctx.rotate(Math.PI);
  ctx.fillText('SMASH 3D  ·  CHAMPIONSHIP COURT', 0, 0);
  ctx.restore();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureSharpness(tex, maxAnisotropy, true);
}

export function createArenaFloorTexture(
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1522';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return applyTextureSharpness(tex, maxAnisotropy, true);
}

export function createNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, W, H);

  // Woven dark mesh cord squares
  const cell = 8;
  ctx.strokeStyle = 'rgba(220, 228, 238, 0.58)';
  ctx.lineWidth = 1.6;
  for (let x = 0; x <= W; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Dark inner band backing slightly behind cords for authentic depth
  ctx.fillStyle = 'rgba(15, 23, 36, 0.22)';
  ctx.fillRect(0, 0, W, H);

  // Crisp top white tape
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, 12);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.fillRect(0, 12, W, 2);

  // Side & bottom subtle dark trim
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, H - 5, W, 5);
  ctx.fillRect(0, 0, 5, H);
  ctx.fillRect(W - 5, 0, 5, H);

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureSharpness(tex, maxAnisotropy, true);
}

export function createSponsorBoardTexture(
  label: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const W = 1024;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#0a1424');
  grad.addColorStop(0.5, '#122238');
  grad.addColorStop(1, '#0a1424');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Diagonal sport chevrons
  ctx.fillStyle = accentHex;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 28, H);
    ctx.lineTo(80 + i * 28, 0);
    ctx.lineTo(96 + i * 28, 0);
    ctx.lineTo(56 + i * 28, H);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W - 40 - i * 28, H);
    ctx.lineTo(W - 80 - i * 28, 0);
    ctx.lineTo(W - 96 - i * 28, 0);
    ctx.lineTo(W - 56 - i * 28, H);
    ctx.closePath();
    ctx.fill();
  }

  // Top/bottom crisp edge trim
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, W, 5);
  ctx.fillRect(0, H - 5, W, 5);

  // Crisp display typography
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 800 58px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, W / 2, H / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureSharpness(tex, maxAnisotropy, true);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNetHeightAtX(x: number): number {
  const t = Math.min(1, Math.abs(x) / COURT.halfDoublesWidth);
  // Gentle catenary sag between posts (1.55m) and center (1.524m)
  return COURT.netHeightCenter + (COURT.netHeightPost - COURT.netHeightCenter) * (t * t);
}
