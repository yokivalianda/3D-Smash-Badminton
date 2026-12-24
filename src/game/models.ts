import * as THREE from 'three';
import { COURT } from './constants';
import {
  createArenaFloorTexture,
  createContactShadowTexture,
  createCourtTexture,
  createNetHeightAtX,
  createNetTexture,
  createSponsorBoardTexture,
} from './textures';
import type { CourtTheme } from './types';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group; // pelvis / hips pivot
  chest: THREE.Group; // upper torso pivot for independent shoulder twist
  head: THREE.Group;
  headbandTail: THREE.Group;
  leftArm: THREE.Group;
  leftForeArm: THREE.Group;
  rightArm: THREE.Group;
  rightForeArm: THREE.Group;
  wrist: THREE.Group;
  racket: THREE.Group;
  swingArc: THREE.Mesh;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  leftAnkle: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  rightAnkle: THREE.Group;
  shadow: THREE.Mesh;
}

export interface ArenaHandles {
  group: THREE.Group;
  courtMaterial: THREE.MeshStandardMaterial;
  courtTexture: THREE.CanvasTexture;
  spectatorMesh: THREE.InstancedMesh;
  spectatorBaseMatrices: THREE.Matrix4[];
  spectatorSeeds: number[];
  disposables: Array<{ dispose: () => void }>;
  setCourtTheme: (theme: CourtTheme, maxAnisotropy: number) => void;
  updateCrowdCheer: (time: number, excitement: number) => void;
}

const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

export function buildArena(
  theme: CourtTheme,
  maxAnisotropy: number,
): ArenaHandles {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Arena surround concrete/synthetic floor (y = 0)
  const arenaFloorGeo = new THREE.PlaneGeometry(54, 48);
  const arenaFloorTex = createArenaFloorTexture(maxAnisotropy);
  const arenaFloorMat = new THREE.MeshStandardMaterial({
    map: arenaFloorTex,
    roughness: 0.82,
    metalness: 0.08,
  });
  const arenaFloor = new THREE.Mesh(arenaFloorGeo, arenaFloorMat);
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0;
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);
  disposables.push(arenaFloorGeo, arenaFloorTex, arenaFloorMat);

  // 2. Official BWF Court Mat (raised by 0.025m to eliminate Z-fighting!)
  const courtGeo = new THREE.PlaneGeometry(COURT.outerWidth, COURT.outerLength);
  let courtTexture = createCourtTexture(theme, maxAnisotropy);
  const courtMaterial = new THREE.MeshStandardMaterial({
    map: courtTexture,
    roughness: 0.62,
    metalness: 0.04,
  });
  const courtMesh = new THREE.Mesh(courtGeo, courtMaterial);
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.y = 0.025;
  courtMesh.receiveShadow = true;
  group.add(courtMesh);
  disposables.push(courtGeo, courtMaterial);

  // Outer raised mat lip border trim
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.7,
    metalness: 0.2,
  });
  const matThickness = new THREE.BoxGeometry(
    COURT.outerWidth + 0.08,
    0.024,
    COURT.outerLength + 0.08,
  );
  const matBase = new THREE.Mesh(matThickness, trimMat);
  matBase.position.y = 0.012;
  matBase.receiveShadow = true;
  group.add(matBase);
  disposables.push(trimMat, matThickness);

  // 3. LED Perimeter Sponsor A-Boards
  const boardTexMain = createSponsorBoardTexture(
    'SMASH 3D  ·  BADMINTON CHAMPIONSHIP',
    '#f59e0b',
    maxAnisotropy,
  );
  const boardTexAlt = createSponsorBoardTexture(
    'COURT 01  ·  WORLD SERIES FINALS',
    '#10b981',
    maxAnisotropy,
  );
  const boardMatMain = new THREE.MeshStandardMaterial({
    map: boardTexMain,
    roughness: 0.4,
    metalness: 0.1,
    emissive: 0x1a2638,
    emissiveIntensity: 0.45,
  });
  const boardMatAlt = new THREE.MeshStandardMaterial({
    map: boardTexAlt,
    roughness: 0.4,
    metalness: 0.1,
    emissive: 0x122624,
    emissiveIntensity: 0.4,
  });
  const endBoardGeo = new THREE.BoxGeometry(COURT.outerWidth + 0.4, 0.78, 0.18);
  const sideBoardGeo = new THREE.BoxGeometry(0.18, 0.78, COURT.outerLength + 0.4);

  const northBoard = new THREE.Mesh(endBoardGeo, boardMatMain);
  northBoard.position.set(0, 0.39, -COURT.outerLength / 2 - 0.55);
  northBoard.receiveShadow = true;
  group.add(northBoard);

  const southBoard = new THREE.Mesh(endBoardGeo, boardMatMain);
  southBoard.position.set(0, 0.39, COURT.outerLength / 2 + 0.55);
  southBoard.rotation.y = Math.PI;
  group.add(southBoard);

  const westBoard = new THREE.Mesh(sideBoardGeo, boardMatAlt);
  westBoard.position.set(-COURT.outerWidth / 2 - 0.55, 0.39, 0);
  group.add(westBoard);

  const eastBoard = new THREE.Mesh(sideBoardGeo, boardMatAlt);
  eastBoard.position.set(COURT.outerWidth / 2 + 0.55, 0.39, 0);
  eastBoard.rotation.y = Math.PI;
  group.add(eastBoard);
  disposables.push(
    boardTexMain,
    boardTexAlt,
    boardMatMain,
    boardMatAlt,
    endBoardGeo,
    sideBoardGeo,
  );

  // 4. Umpire High Chair & Service Judge Chair (realistic tournament props)
  const umpireChair = buildUmpireChair();
  umpireChair.position.set(-COURT.halfDoublesWidth - 1.35, 0, 0);
  umpireChair.rotation.y = Math.PI / 2;
  group.add(umpireChair);

  const serviceJudgeChair = buildLowChair();
  serviceJudgeChair.position.set(COURT.halfDoublesWidth + 1.45, 0, 0);
  serviceJudgeChair.rotation.y = -Math.PI / 2;
  group.add(serviceJudgeChair);

  // 5. Indoor Stadium Walls & Architectural Columns
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x101c2d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const wallAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1b2b42,
    roughness: 0.55,
    metalness: 0.38,
  });
  const wallN = new THREE.BoxGeometry(50, 14, 0.6);
  const wallSide = new THREE.BoxGeometry(0.6, 14, 46);

  const backWall = new THREE.Mesh(wallN, wallMat);
  backWall.position.set(0, 7, -22.5);
  group.add(backWall);
  const frontWall = new THREE.Mesh(wallN, wallMat);
  frontWall.position.set(0, 7, 22.5);
  group.add(frontWall);
  const leftWall = new THREE.Mesh(wallSide, wallMat);
  leftWall.position.set(-24.5, 7, 0);
  group.add(leftWall);
  const rightWall = new THREE.Mesh(wallSide, wallMat);
  rightWall.position.set(24.5, 7, 0);
  group.add(rightWall);

  // Roof ceiling slab
  const ceilingGeo = new THREE.PlaneGeometry(52, 48);
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0b1320,
    roughness: 0.94,
    metalness: 0.06,
  });
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 13.8;
  group.add(ceiling);

  // Architectural roof trusses & vertical steel pillars
  const trussGeo = new THREE.BoxGeometry(49, 0.48, 0.36);
  const pillarGeo = new THREE.BoxGeometry(0.45, 13.8, 0.45);
  for (let z = -16; z <= 16; z += 8) {
    const truss = new THREE.Mesh(trussGeo, wallAccentMat);
    truss.position.set(0, 12.6, z);
    group.add(truss);

    const pL = new THREE.Mesh(pillarGeo, wallAccentMat);
    pL.position.set(-23.8, 6.9, z);
    group.add(pL);
    const pR = new THREE.Mesh(pillarGeo, wallAccentMat);
    pR.position.set(23.8, 6.9, z);
    group.add(pR);
  }
  disposables.push(
    wallMat,
    wallAccentMat,
    wallN,
    wallSide,
    ceilingGeo,
    ceilingMat,
    trussGeo,
    pillarGeo,
  );

  // 6. Hanging Stadium Floodlight Banks (warm-white emissive panels)
  const rigFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.65,
  });
  const lightPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d6,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.0,
  });
  const lampHousingGeo = new THREE.BoxGeometry(3.8, 0.22, 1.15);
  const lampFaceGeo = new THREE.PlaneGeometry(3.55, 0.92);
  const cableGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.3, 6);

  const lightBankPositions: Array<[number, number]> = [
    [-4.8, -5.2],
    [4.8, -5.2],
    [-4.8, 5.2],
    [4.8, 5.2],
    [0, -10.8],
    [0, 10.8],
  ];
  for (const [lx, lz] of lightBankPositions) {
    const housing = new THREE.Mesh(lampHousingGeo, rigFrameMat);
    housing.position.set(lx, 11.4, lz);
    group.add(housing);

    const face = new THREE.Mesh(lampFaceGeo, lightPanelMat);
    face.rotation.x = Math.PI / 2;
    face.position.set(lx, 11.28, lz);
    group.add(face);

    const c1 = new THREE.Mesh(cableGeo, rigFrameMat);
    c1.position.set(lx - 1.5, 12.6, lz);
    group.add(c1);
    const c2 = new THREE.Mesh(cableGeo, rigFrameMat);
    c2.position.set(lx + 1.5, 12.6, lz);
    group.add(c2);
  }
  disposables.push(rigFrameMat, lightPanelMat, lampHousingGeo, lampFaceGeo, cableGeo);

  // 7. Stepped Stadium Tribunes + Instanced Seats + Animated Crowd Silhouettes
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x162234,
    roughness: 0.85,
    metalness: 0.1,
  });
  const seatGeo = new THREE.BoxGeometry(0.56, 0.42, 0.48);
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.05,
  });

  const personGeo = new THREE.CylinderGeometry(0.17, 0.21, 0.72, 7);
  const personMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.75,
    metalness: 0.0,
  });

  const seatTransforms: THREE.Matrix4[] = [];
  const seatColors: THREE.Color[] = [];
  const spectatorTransforms: THREE.Matrix4[] = [];
  const spectatorColors: THREE.Color[] = [];
  const spectatorSeeds: number[] = [];

  const shirtPalette = [
    0x1e3a8a,
    0xb91c1c,
    0x0f766e,
    0xf1f5f9,
    0xd97706,
    0x334155,
    0x0284c7,
    0x475569,
  ];
  const seatPalette = [0x1e3a5f, 0x254975, 0x1a304d];

  const rows = 6;
  const rowStepH = 0.62;
  const rowStepD = 1.05;

  // Build concrete risers + populate seats on East, West, and North stands
  const buildStandRisers = (
    countX: number,
    baseOffset: number,
    axis: 'x' | 'z',
    sign: number,
  ) => {
    const length = countX * 0.92;
    for (let r = 0; r < rows; r++) {
      const h = (r + 1) * rowStepH;
      const dist = baseOffset + r * rowStepD;
      const riserGeo =
        axis === 'z'
          ? new THREE.BoxGeometry(length, h, rowStepD + 0.04)
          : new THREE.BoxGeometry(rowStepD + 0.04, h, length);
      const riser = new THREE.Mesh(riserGeo, stepMat);
      if (axis === 'z') {
        riser.position.set(0, h / 2, sign * dist);
      } else {
        riser.position.set(sign * dist, h / 2, 0);
      }
      riser.receiveShadow = true;
      group.add(riser);
      disposables.push(riserGeo);

      const slots = Math.floor((length - 0.8) / 0.86);
      for (let s = 0; s < slots; s++) {
        const along = -((slots - 1) * 0.86) / 2 + s * 0.86;
        const sx = axis === 'z' ? along : sign * dist;
        const sz = axis === 'z' ? sign * dist : along;
        const sy = h + 0.21;

        _dummy.position.set(sx, sy, sz);
        _dummy.rotation.set(0, axis === 'z' ? (sign < 0 ? 0 : Math.PI) : sign < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        const sc = 0.96 + Math.random() * 0.08;
        _dummy.scale.set(sc, sc, sc);
        _dummy.updateMatrix();
        seatTransforms.push(_dummy.matrix.clone());
        seatColors.push(
          _tempColor.setHex(seatPalette[(r + s) % seatPalette.length]).clone(),
        );

        // ~68% occupied seats with varied spectator crowd silhouettes
        if (Math.random() < 0.68) {
          _dummy.position.set(sx, h + 0.56, sz);
          _dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
          const pScaleY = 0.9 + Math.random() * 0.24;
          _dummy.scale.set(0.95 + Math.random() * 0.14, pScaleY, 0.95);
          _dummy.updateMatrix();
          spectatorTransforms.push(_dummy.matrix.clone());
          spectatorColors.push(
            _tempColor
              .setHex(shirtPalette[Math.floor(Math.random() * shirtPalette.length)])
              .clone(),
          );
          spectatorSeeds.push(Math.random() * Math.PI * 2);
        }
      }
    }
  };

  buildStandRisers(24, 12.6, 'z', -1); // North stand (behind AI, main camera view!)
  buildStandRisers(28, 9.2, 'x', -1); // West stand
  buildStandRisers(28, 9.2, 'x', 1); // East stand

  const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, seatTransforms.length);
  for (let i = 0; i < seatTransforms.length; i++) {
    seatInst.setMatrixAt(i, seatTransforms[i]);
    seatInst.setColorAt(i, seatColors[i]);
  }
  seatInst.instanceMatrix.needsUpdate = true;
  if (seatInst.instanceColor) seatInst.instanceColor.needsUpdate = true;
  seatInst.computeBoundingSphere();
  group.add(seatInst);

  const spectatorMesh = new THREE.InstancedMesh(
    personGeo,
    personMat,
    spectatorTransforms.length,
  );
  for (let i = 0; i < spectatorTransforms.length; i++) {
    spectatorMesh.setMatrixAt(i, spectatorTransforms[i]);
    spectatorMesh.setColorAt(i, spectatorColors[i]);
  }
  spectatorMesh.instanceMatrix.needsUpdate = true;
  if (spectatorMesh.instanceColor) spectatorMesh.instanceColor.needsUpdate = true;
  spectatorMesh.computeBoundingSphere();
  spectatorMesh.frustumCulled = false;
  group.add(spectatorMesh);

  disposables.push(stepMat, seatGeo, seatMat, personGeo, personMat);

  // Subtle North wall championship scoreboard emblem
  const bigBannerTex = createSponsorBoardTexture(
    'INDOOR ARENA  ·  SMASH 3D CHAMPIONSHIP',
    '#f59e0b',
    maxAnisotropy,
  );
  const bigBannerGeo = new THREE.PlaneGeometry(15.5, 2.05);
  const bigBannerMat = new THREE.MeshStandardMaterial({
    map: bigBannerTex,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0x20324a,
    emissiveIntensity: 0.55,
  });
  const bigBanner = new THREE.Mesh(bigBannerGeo, bigBannerMat);
  bigBanner.position.set(0, 7.6, -22.12);
  group.add(bigBanner);
  disposables.push(bigBannerTex, bigBannerGeo, bigBannerMat);

  // 8. Badminton Net (with realistic sagged mesh, top tape, and steel posts)
  const netGroup = buildNet(maxAnisotropy, disposables);
  group.add(netGroup);

  const posTemp = new THREE.Vector3();
  const quatTemp = new THREE.Quaternion();
  const scaleTemp = new THREE.Vector3();

  return {
    group,
    courtMaterial,
    courtTexture,
    spectatorMesh,
    spectatorBaseMatrices: spectatorTransforms,
    spectatorSeeds,
    disposables,
    setCourtTheme: (newTheme: CourtTheme, aniso: number) => {
      const nextTex = createCourtTexture(newTheme, aniso);
      courtMaterial.map = nextTex;
      courtMaterial.needsUpdate = true;
      courtTexture.dispose();
      courtTexture = nextTex;
    },
    updateCrowdCheer: (time: number, excitement: number) => {
      const amp = 0.02 + excitement * 0.18;
      const speed = 1.6 + excitement * 9.5;
      for (let i = 0; i < spectatorTransforms.length; i++) {
        spectatorTransforms[i].decompose(posTemp, quatTemp, scaleTemp);
        const wave = Math.sin(time * speed + spectatorSeeds[i]);
        posTemp.y += Math.max(0, wave) * amp;
        _dummy.position.copy(posTemp);
        _dummy.quaternion.copy(quatTemp);
        _dummy.scale.copy(scaleTemp);
        _dummy.updateMatrix();
        spectatorMesh.setMatrixAt(i, _dummy.matrix);
      }
      spectatorMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildNet(
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const netGroup = new THREE.Group();
  const postX = COURT.halfDoublesWidth + 0.08;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.34,
    metalness: 0.62,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.45,
  });
  const postGeo = new THREE.CylinderGeometry(0.028, 0.032, COURT.netHeightPost, 12);
  const capGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const baseGeo = new THREE.BoxGeometry(0.28, 0.08, 0.52);

  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(s * postX, COURT.netHeightPost / 2, 0);
    p.castShadow = true;
    netGroup.add(p);

    const cap = new THREE.Mesh(capGeo, baseMat);
    cap.position.set(s * postX, COURT.netHeightPost, 0);
    netGroup.add(cap);

    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(s * (postX + 0.1), 0.04, 0);
    base.castShadow = true;
    netGroup.add(base);
  }

  // Woven net mesh plane (0.76m deep) with subtle realistic center sag
  const netHeight = 0.76;
  const netWidth = postX * 2 - 0.04;
  const segX = 16;
  const netGeo = new THREE.PlaneGeometry(netWidth, netHeight, segX, 1);
  const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const topY = createNetHeightAtX(vx);
    const isTop = vy > 0;
    posAttr.setY(i, isTop ? topY : topY - netHeight);
  }
  netGeo.computeVertexNormals();

  const netTex = createNetTexture(maxAnisotropy);
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  });
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.castShadow = true;
  netGroup.add(netMesh);

  disposables.push(postMat, baseMat, postGeo, capGeo, baseGeo, netGeo, netTex, netMat);
  return netGroup;
}

function buildUmpireChair(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.6,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.62,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdba982,
    roughness: 0.72,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.78,
  });

  // 4 tall angled legs
  const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.9, 8);
  const legOffsets: Array<[number, number]> = [
    [-0.26, -0.26],
    [0.26, -0.26],
    [-0.26, 0.26],
    [0.26, 0.26],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, metal);
    leg.position.set(lx, 0.95, lz);
    leg.castShadow = true;
    g.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), seatMat);
  seat.position.set(0, 1.88, 0);
  g.add(seat);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.26), metal);
  desk.position.set(0, 2.28, 0.26);
  g.add(desk);

  // Umpire torso & head
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.22), jacketMat);
  torso.position.set(0, 2.22, -0.02);
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), skinMat);
  head.position.set(0, 2.66, -0.02);
  g.add(head);

  return g;
}

function buildLowChair(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.6,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.65,
  });
  const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6);
  for (const [lx, lz] of [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ]) {
    const leg = new THREE.Mesh(legGeo, metal);
    leg.position.set(lx, 0.26, lz);
    g.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), seatMat);
  seat.position.set(0, 0.52, 0);
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.05), seatMat);
  back.position.set(0, 0.72, -0.19);
  g.add(back);
  return g;
}

/**
 * Multi-part articulated badminton player holding a detailed procedural racket.
 * Bottom-center pivot sits flush on y = 0.
 */
export function buildPlayer(options: {
  jerseyColor: number;
  accentColor: number;
  shortsColor: number;
  skinColor: number;
  hairColor: number;
  shoeColor: number;
  racketColor: number;
}): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92; // pelvis / hip pivot height
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({
    color: options.skinColor,
    roughness: 0.62,
    metalness: 0.03,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: options.jerseyColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const jerseyTrimMat = new THREE.MeshStandardMaterial({
    color: options.accentColor,
    roughness: 0.5,
    metalness: 0.14,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: options.shortsColor,
    roughness: 0.8,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: options.hairColor,
    roughness: 0.68,
    metalness: 0.06,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: options.shoeColor,
    roughness: 0.42,
    metalness: 0.14,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.58,
  });

  // 1. Rounded sculpted pelvis / athletic shorts base
  const pelvisGeo = new THREE.CylinderGeometry(0.165, 0.175, 0.19, 14);
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.scale.set(1.06, 1, 0.76);
  pelvis.position.y = 0.0;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Waistband trim accent
  const waistBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.018, 8, 20),
    jerseyTrimMat,
  );
  waistBand.scale.set(1.06, 0.76, 1);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.y = 0.092;
  body.add(waistBand);

  // 2. Independent Chest / Upper Torso Pivot (allows authentic badminton shoulder coil & whip!)
  const chest = new THREE.Group();
  chest.position.y = 0.09;
  body.add(chest);

  // Smooth V-tapered athletic torso via LatheGeometry
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.148, 0.0),
    new THREE.Vector2(0.152, 0.09),
    new THREE.Vector2(0.172, 0.22),
    new THREE.Vector2(0.205, 0.36),
    new THREE.Vector2(0.198, 0.43),
    new THREE.Vector2(0.125, 0.47),
    new THREE.Vector2(0.068, 0.48),
    new THREE.Vector2(0.0, 0.48),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 16);
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.scale.set(1.08, 1.0, 0.72);
  torso.castShadow = true;
  chest.add(torso);

  // Dynamic athletic chest/back chevron stripe + collar
  const shoulderArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.208, 0.194, 0.075, 16, 1, false),
    jerseyTrimMat,
  );
  shoulderArc.scale.set(1.08, 1.0, 0.73);
  shoulderArc.position.y = 0.365;
  chest.add(shoulderArc);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.014, 8, 16),
    jerseyTrimMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.475;
  chest.add(collar);

  // Side accent stripes for sharp silhouette readability from broadcast cam
  for (const s of [-1, 1]) {
    const sideStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.34, 0.06),
      jerseyTrimMat,
    );
    sideStripe.position.set(s * 0.188, 0.2, 0);
    sideStripe.rotation.z = s * -0.14;
    chest.add(sideStripe);
  }

  // Back number plate
  const backPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.14, 0.016),
    jerseyTrimMat,
  );
  backPanel.position.set(0, 0.23, 0.132);
  chest.add(backPanel);

  // 3. Neck + Sculpted Head + Dynamic Headband Ribbon Tails
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.066, 0.11, 10),
    skinMat,
  );
  neck.position.y = 0.52;
  chest.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.645;
  chest.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 14), skinMat);
  cranium.scale.set(0.94, 1.06, 0.99);
  cranium.castShadow = true;
  head.add(cranium);

  // Subtle nose bridge facing -Z so head tracking direction is unmistakably readable
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 6), skinMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.012, -0.13);
  head.add(nose);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.026, 8, 8);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.0, 0.8);
    ear.position.set(s * 0.122, -0.005, 0);
    head.add(ear);
  }

  // Layered athletic hair cap + dynamic crown crest
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.137, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.position.y = 0.024;
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  head.add(hairCap);

  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.126, 10, 8),
    hairMat,
  );
  hairBack.scale.set(0.95, 0.72, 0.8);
  hairBack.position.set(0, -0.02, 0.048);
  head.add(hairBack);

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.131, 0.015, 8, 22),
    jerseyTrimMat,
  );
  band.rotation.x = Math.PI / 2 - 0.18;
  band.position.y = 0.036;
  head.add(band);

  // Trailing headband knot + fluttering ribbon tails at back (+Z) for lively secondary motion!
  const headbandTail = new THREE.Group();
  headbandTail.position.set(0, 0.02, 0.132);
  head.add(headbandTail);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), jerseyTrimMat);
  headbandTail.add(knot);
  const tailGeo = new THREE.BoxGeometry(0.022, 0.14, 0.006);
  const tailL = new THREE.Mesh(tailGeo, jerseyTrimMat);
  tailL.position.set(-0.018, -0.065, 0.012);
  tailL.rotation.z = -0.22;
  tailL.rotation.x = 0.25;
  headbandTail.add(tailL);
  const tailR = new THREE.Mesh(tailGeo, jerseyTrimMat);
  tailR.position.set(0.018, -0.075, 0.016);
  tailR.rotation.z = 0.24;
  tailR.rotation.x = 0.34;
  headbandTail.add(tailR);

  // 4. Sculpted Articulated Arms with Rounded Deltoid/Elbow Joints & Wrist Pivot
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.248, 0.405, 0);

    // Rounded deltoid shoulder ball inside jersey sleeve
    const shoulderBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 10),
      jerseyMat,
    );
    shoulderBall.castShadow = true;
    shoulder.add(shoulderBall);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.056, 0.11, 10),
      jerseyMat,
    );
    sleeve.position.y = -0.055;
    shoulder.add(sleeve);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.008, 6, 14),
      jerseyTrimMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.108;
    shoulder.add(cuff);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.042, 0.22, 10),
      skinMat,
    );
    upper.position.y = -0.165;
    upper.castShadow = true;
    shoulder.add(upper);

    const forePivot = new THREE.Group();
    forePivot.position.y = -0.27;
    shoulder.add(forePivot);

    // Smooth elbow joint sphere
    const elbowBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      skinMat,
    );
    forePivot.add(elbowBall);

    const fore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.032, 0.23, 10),
      skinMat,
    );
    fore.position.y = -0.115;
    fore.castShadow = true;
    forePivot.add(fore);

    const wristband = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.036, 0.052, 10),
      jerseyTrimMat,
    );
    wristband.position.y = -0.21;
    forePivot.add(wristband);

    const wrist = new THREE.Group();
    wrist.position.y = -0.245;
    forePivot.add(wrist);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat);
    hand.scale.set(0.9, 1.05, 0.78);
    hand.position.y = -0.018;
    wrist.add(hand);

    return { shoulder, forePivot, wrist };
  };

  const right = makeArm(1);
  chest.add(right.shoulder);
  const left = makeArm(-1);
  chest.add(left.shoulder);

  // Detailed Badminton Racket mounted in right wrist pivot
  const racket = buildRacket(options.racketColor);
  racket.position.set(0, -0.025, -0.015);
  racket.rotation.x = -Math.PI / 2.2;
  right.wrist.add(racket);

  // Crisp translucent swing arc swoosh attached to chest (flashes during rapid swings!)
  const swingArcGeo = new THREE.RingGeometry(0.62, 0.92, 24, 1, -0.45, 1.65);
  const swingArcMat = new THREE.MeshBasicMaterial({
    color: options.racketColor,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const swingArc = new THREE.Mesh(swingArcGeo, swingArcMat);
  swingArc.position.set(0.18, 0.36, -0.22);
  swingArc.visible = false;
  chest.add(swingArc);

  // 5. Sculpted Legs with Rounded Hip, Knee & Ankle Pivots + Athletic Sneakers
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.055, 0);

    const hipBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.086, 10, 8),
      shortsMat,
    );
    hip.add(hipBall);

    const shortLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.086, 0.08, 0.25, 12),
      shortsMat,
    );
    shortLeg.position.y = -0.12;
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    // Shorts hem stripe
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.008, 6, 14),
      jerseyTrimMat,
    );
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -0.242;
    hip.add(hem);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.056, 0.25, 10),
      skinMat,
    );
    thigh.position.y = -0.31;
    thigh.castShadow = true;
    hip.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.43;
    hip.add(shinPivot);

    // Rounded knee joint
    const kneeBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.056, 10, 8),
      skinMat,
    );
    shinPivot.add(kneeBall);

    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.039, 0.34, 10),
      skinMat,
    );
    calf.position.y = -0.165;
    calf.castShadow = true;
    shinPivot.add(calf);

    const sock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.04, 0.135, 10),
      soleMat,
    );
    sock.position.y = -0.315;
    shinPivot.add(sock);

    const anklePivot = new THREE.Group();
    anklePivot.position.y = -0.38;
    shinPivot.add(anklePivot);

    const ankleBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      soleMat,
    );
    anklePivot.add(ankleBall);

    // Contoured badminton court sneaker
    const heel = new THREE.Mesh(
      new THREE.BoxGeometry(0.108, 0.076, 0.14),
      shoeMat,
    );
    heel.position.set(0, -0.012, 0.015);
    heel.castShadow = true;
    anklePivot.add(heel);

    const toe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.052, 0.11, 10),
      shoeMat,
    );
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(1.06, 1, 0.65);
    toe.position.set(0, -0.02, -0.095);
    toe.castShadow = true;
    anklePivot.add(toe);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.114, 0.026, 0.245),
      soleMat,
    );
    sole.position.set(0, -0.052, -0.04);
    anklePivot.add(sole);

    return { hip, shinPivot, anklePivot };
  };

  const leftL = makeLeg(-1);
  body.add(leftL.hip);
  const rightL = makeLeg(1);
  body.add(rightL.hip);

  // Soft radial contact shadow decal grounded on the court mat
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.032;

  return {
    root,
    body,
    chest,
    head,
    headbandTail,
    leftArm: left.shoulder,
    leftForeArm: left.forePivot,
    rightArm: right.shoulder,
    rightForeArm: right.forePivot,
    wrist: right.wrist,
    racket,
    swingArc,
    leftLeg: leftL.hip,
    leftShin: leftL.shinPivot,
    leftAnkle: leftL.anklePivot,
    rightLeg: rightL.hip,
    rightShin: rightL.shinPivot,
    rightAnkle: rightL.anklePivot,
    shadow,
  };
}

function buildRacket(accentColor: number): THREE.Group {
  const g = new THREE.Group();

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.88,
    metalness: 0.0,
  });
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.78,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.65,
  });
  const stringMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    wireframe: true,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });

  // Grip handle (15cm)
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.016, 0.16, 8),
    gripMat,
  );
  grip.position.y = 0.08;
  g.add(grip);

  // Cone
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.015, 0.04, 8),
    frameMat,
  );
  cone.position.y = 0.18;
  g.add(cone);

  // Carbon shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.25, 6),
    shaftMat,
  );
  shaft.position.y = 0.32;
  g.add(shaft);

  // Isometric oval head frame
  const headFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.0085, 8, 22),
    frameMat,
  );
  headFrame.scale.set(0.88, 1.18, 1);
  headFrame.position.y = 0.575;
  headFrame.castShadow = true;
  g.add(headFrame);

  // String bed
  const strings = new THREE.Mesh(
    new THREE.CircleGeometry(0.108, 14),
    stringMat,
  );
  strings.scale.set(0.88, 1.18, 1);
  strings.position.y = 0.575;
  g.add(strings);

  return g;
}

/**
 * Authentic 3D badminton shuttlecock:
 * Rounded cork dome (`LatheGeometry`) + red/gold collar band + 16 fanned feather vanes.
 * Local +Y points toward the cork tip? Wait: cork sits at +Z so `lookAt` aligns cork-first!
 */
export function buildShuttlecock(): THREE.Group {
  const g = new THREE.Group();

  // Cork hemisphere (rounded front tip along +Z)
  const corkPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const angle = (t * Math.PI) / 2;
    corkPoints.push(new THREE.Vector2(Math.sin(angle) * 0.032, Math.cos(angle) * 0.034));
  }
  const corkGeo = new THREE.LatheGeometry(corkPoints, 14);
  corkGeo.rotateX(Math.PI / 2); // Tip points +Z
  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.04,
  });
  const cork = new THREE.Mesh(corkGeo, corkMat);
  cork.position.z = 0.015;
  cork.castShadow = true;
  g.add(cork);

  // Accent collar band (high contrast red/gold so shuttle reads vividly in air)
  const bandGeo = new THREE.CylinderGeometry(0.032, 0.031, 0.018, 12);
  bandGeo.rotateX(Math.PI / 2);
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.4,
    metalness: 0.1,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.z = 0.008;
  g.add(band);

  // Inner feather skirt cone for bright silhouette at long camera distance
  const skirtConeGeo = new THREE.CylinderGeometry(0.032, 0.072, 0.105, 16, 1, true);
  skirtConeGeo.rotateX(Math.PI / 2);
  const skirtConeMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff8dc,
    emissiveIntensity: 0.28,
    roughness: 0.72,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const skirt = new THREE.Mesh(skirtConeGeo, skirtConeMat);
  skirt.position.z = -0.05;
  skirt.castShadow = true;
  g.add(skirt);

  // 16 individual feather quills flaring outward
  const featherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.22,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const vaneGeo = new THREE.PlaneGeometry(0.022, 0.092);
  const count = 16;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = a;
    pivot.position.set(Math.cos(a) * 0.031, Math.sin(a) * 0.031, -0.005);

    const vane = new THREE.Mesh(vaneGeo, featherMat);
    vane.rotation.x = Math.PI / 2;
    vane.rotation.y = 0.12; // subtle aerodynamic overlap swirl
    vane.rotation.z = -0.34;
    vane.position.set(0.017, 0, -0.044);
    pivot.add(vane);
    g.add(pivot);
  }

  // Slight visual boost (1.42x) so shuttlecock reads clearly like pro sports games
  g.scale.setScalar(1.42);
  return g;
}

export function buildLandingRing(colorHex: number, inner = 0.28, outer = 0.36): THREE.Mesh {
  const geo = new THREE.RingGeometry(inner, outer, 32);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.036;
  return mesh;
}
