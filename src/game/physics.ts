import { COURT, RULES, SHOT_SPECS } from './constants';
import { createNetHeightAtX } from './textures';
import type { ShotType, Side } from './types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Integrate one physics substep for a feather shuttlecock.
 * Combines gravity with quadratic aerodynamic drag so smashes launch blistering
 * fast and decelerate sharply downward while drops float softly over the tape.
 */
export function stepShuttlePhysics(
  pos: Vec3,
  vel: Vec3,
  dt: number,
  dragK = RULES.shuttleDragK,
): void {
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  const drag = dragK * speed;
  const ax = -drag * vel.x;
  const ay = -RULES.shuttleGravity - drag * vel.y;
  const az = -drag * vel.z;

  // Semi-implicit Euler (stable for stiff quadratic drag)
  vel.x += ax * dt;
  vel.y += ay * dt;
  vel.z += az * dt;

  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
}

/**
 * Numerically simulate a candidate launch velocity to see where it lands
 * and its height when crossing the net plane (z = 0).
 */
export function simulateTrajectory(
  start: Vec3,
  vel: Vec3,
  dragK = RULES.shuttleDragK,
  maxTime = 3.2,
): { landX: number; landZ: number; flightTime: number; netY: number | null; apexY: number } {
  const p: Vec3 = { x: start.x, y: start.y, z: start.z };
  const v: Vec3 = { x: vel.x, y: vel.y, z: vel.z };
  const dt = 0.012;
  let t = 0;
  let netY: number | null = null;
  let apexY = p.y;

  while (t < maxTime && p.y > 0.03) {
    const prevZ = p.z;
    const prevY = p.y;
    stepShuttlePhysics(p, v, dt, dragK);
    t += dt;
    if (p.y > apexY) apexY = p.y;

    if (netY === null && ((prevZ > 0 && p.z <= 0) || (prevZ < 0 && p.z >= 0))) {
      const denom = p.z - prevZ;
      const frac = Math.abs(denom) > 1e-6 ? (0 - prevZ) / denom : 0.5;
      netY = prevY + (p.y - prevY) * frac;
    }
  }

  return { landX: p.x, landZ: p.z, flightTime: t, netY, apexY };
}

/**
 * Fast aerodynamic-drag velocity solver.
 * Computes an initial velocity vector that carries the shuttlecock from `start`
 * to `(targetX, 0.03, targetZ)` under authentic badminton drag, clearing the net
 * cleanly according to shot type (steep smash, floating drop, sky-high clear).
 */
export function computeShotVelocity(
  start: Vec3,
  targetX: number,
  targetZ: number,
  shotType: ShotType,
  netMarginBonus = 0,
): { vx: number; vy: number; vz: number; displaySpeedKmh: number } {
  const spec = SHOT_SPECS[shotType];

  // Desired horizontal flight time scales gently with total distance
  const distXZ = Math.hypot(targetX - start.x, targetZ - start.z);
  const baseDist =
    shotType === 'drop'
      ? 3.8
      : shotType === 'smash'
        ? 6.0
        : shotType === 'clear'
          ? 9.5
          : shotType === 'serve'
            ? 5.6
            : 7.4;

  let T = spec.flightTime * Math.max(0.76, Math.min(1.28, distXZ / baseDist));
  if (shotType === 'smash' && start.y > 2.05) {
    // Reward jump smashes with a steeper, faster trajectory!
    T *= 0.88;
  }

  const dx = targetX - start.x;
  const dz = targetZ - start.z;
  const dy = 0.03 - start.y;

  // Initial ballistic guess inflated to overcome quadratic drag
  const dragBoost = shotType === 'smash' ? 1.85 : shotType === 'clear' ? 1.72 : 1.48;
  let vx = (dx / T) * dragBoost;
  let vz = (dz / T) * dragBoost;
  let vy = (dy + 0.5 * RULES.shuttleGravity * T * T) / T + spec.arcBias;

  // Ensure clear / lob always flies dramatically high
  if (shotType === 'clear') {
    vy = Math.max(vy, 11.2);
  }
  if (shotType === 'smash') {
    // Cap initial upward component so smash stays ferocious and downward-angled
    vy = Math.min(vy, 1.4);
  }

  // Iterative shooting refinement (6 iterations is plenty and ultra fast)
  const netH = createNetHeightAtX((start.x + targetX) * 0.5);
  const desiredNetClear =
    shotType === 'smash'
      ? netH + 0.14 + netMarginBonus
      : shotType === 'drop'
        ? netH + 0.13 + netMarginBonus
        : shotType === 'serve'
          ? netH + 0.24 + netMarginBonus
          : shotType === 'clear'
            ? netH + 2.1
            : netH + 0.36 + netMarginBonus;

  const targetLandTime =
    shotType === 'smash'
      ? T * 1.15
      : shotType === 'drop'
        ? T * 1.05
        : T;

  for (let iter = 0; iter < 10; iter++) {
    const sim = simulateTrajectory(start, { x: vx, y: vy, z: vz });
    const errX = targetX - sim.landX;
    const errZ = targetZ - sim.landZ;

    // Gentle proportional update to converge landing spot under quadratic drag
    const gain = iter < 4 ? 0.95 : 0.72;
    vx += (errX / Math.max(0.45, sim.flightTime)) * gain;
    vz += (errZ / Math.max(0.45, sim.flightTime)) * gain;

    // Keep flight time roughly matching shot signature
    if (sim.flightTime < targetLandTime * 0.85 && shotType !== 'smash') {
      vy += 0.55;
    } else if (sim.flightTime > targetLandTime * 1.25 && shotType === 'smash') {
      vy -= 0.45;
    }

    // Enforce minimum net clearance unless shot intentionally clipped low
    if (sim.netY !== null && sim.netY < desiredNetClear) {
      const need = desiredNetClear - sim.netY;
      vy += need * (shotType === 'smash' ? 1.55 : 2.15);
    }

    if (Math.hypot(errX, errZ) < 0.08 && (sim.netY === null || sim.netY >= desiredNetClear - 0.04)) {
      break;
    }
  }

  // Clamp extreme speeds to stay physically believable
  const speed = Math.hypot(vx, vy, vz);
  const maxSpeed = shotType === 'smash' ? 32 : 26;
  if (speed > maxSpeed) {
    const s = maxSpeed / speed;
    vx *= s;
    vy *= s;
    vz *= s;
  }

  // Convert simulated launch velocity into authentic broadcast km/h readout
  const rawLaunchSpeed = Math.hypot(vx, vy, vz);
  let displaySpeedKmh = Math.round(rawLaunchSpeed * spec.displaySpeedScale);
  if (shotType === 'smash') {
    displaySpeedKmh = Math.max(245, Math.min(368, displaySpeedKmh));
  } else if (shotType === 'drop') {
    displaySpeedKmh = Math.max(42, Math.min(88, displaySpeedKmh));
  } else if (shotType === 'clear') {
    displaySpeedKmh = Math.max(118, Math.min(182, displaySpeedKmh));
  } else if (shotType === 'serve') {
    displaySpeedKmh = Math.max(58, Math.min(98, displaySpeedKmh));
  } else {
    displaySpeedKmh = Math.max(110, Math.min(205, displaySpeedKmh));
  }

  return { vx, vy, vz, displaySpeedKmh };
}

/**
 * Predict where the shuttlecock will land from its current position/velocity.
 * Used for both the subtle diegetic landing indicator ring and AI anticipation!
 */
export function predictShuttleLanding(
  pos: Vec3,
  vel: Vec3,
): { x: number; z: number; time: number } {
  const p: Vec3 = { x: pos.x, y: pos.y, z: pos.z };
  const v: Vec3 = { x: vel.x, y: vel.y, z: vel.z };
  const dt = 0.025;
  let t = 0;
  while (t < 3.0 && p.y > 0.03) {
    stepShuttlePhysics(p, v, dt);
    t += dt;
  }
  return { x: p.x, z: p.z, time: t };
}

export function isInsideSinglesCourt(x: number, z: number): boolean {
  const tol = RULES.shuttleRadius * 0.9;
  return (
    Math.abs(x) <= COURT.halfSinglesWidth + tol &&
    Math.abs(z) <= COURT.halfLength + tol
  );
}

/**
 * Check if a serve lands inside the opponent's diagonal singles service court.
 * `receiverSide` is the side being served to.
 * `rightCourt` means server stood in their right court (even score).
 */
export function isInsideServiceBox(
  x: number,
  z: number,
  receiverSide: Side,
  rightCourt: boolean,
): boolean {
  const tol = RULES.shuttleRadius * 0.9;
  const targetZSign = receiverSide === 'ai' ? -1 : 1;
  const inDepth =
    targetZSign * z >= COURT.shortServiceLine - tol &&
    targetZSign * z <= COURT.halfLength + tol;
  if (!inDepth) return false;

  // Player's right side is +X; AI's right side is -X. Diagonal target flips X!
  const targetRightForPlayer = receiverSide === 'ai' ? !rightCourt : rightCourt;
  if (targetRightForPlayer) {
    return x >= -tol && x <= COURT.halfSinglesWidth + tol;
  } else {
    return x <= tol && x >= -(COURT.halfSinglesWidth + tol);
  }
}
