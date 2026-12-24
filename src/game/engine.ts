import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BadmintonAudio } from './audio';
import {
  COURT,
  DIFFICULTY_CONFIGS,
  PLAYER_MOVE,
  RULES,
  SHOT_SPECS,
} from './constants';
import {
  buildArena,
  buildLandingRing,
  buildPlayer,
  buildShuttlecock,
  type ArenaHandles,
  type PlayerRig,
} from './models';
import {
  computeShotVelocity,
  isInsideServiceBox,
  isInsideSinglesCourt,
  predictShuttleLanding,
  stepShuttlePhysics,
} from './physics';
import {
  loadCareerStats,
  loadSettings,
  saveCareerStats,
  saveSettings,
} from './storage';
import { createNetHeightAtX } from './textures';
import type {
  CameraMode,
  CareerStats,
  CourtTheme,
  Difficulty,
  GamePhase,
  GameSettings,
  HudCallout,
  HudSnapshot,
  MatchStats,
  ShotType,
  Side,
} from './types';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ActorState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingY: number;
  bodyYaw: number;
  wasAirborne: boolean;
  squashY: number;
  lungeTimer: number;
  lungeDirX: number;
  lungeDirZ: number;
  swingTimer: number;
  swingDuration: number;
  swingType: ShotType;
  hitCooldown: number;
  animPhase: number;
  celebrateTimer: number;
  rig: PlayerRig;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _mouseNdc = new THREE.Vector2();
const _courtPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.03);
const _hitPoint = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _fwd = new THREE.Vector3(0, 0, 1);
const _targetQuat = new THREE.Quaternion();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BadmintonEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private maxAnisotropy = 4;

  private arena!: ArenaHandles;
  private player!: ActorState;
  private ai!: ActorState;
  private shuttleMesh!: THREE.Group;
  private shuttleShadow!: THREE.Mesh;
  private landingRing!: THREE.Mesh;
  private landingDropLine!: THREE.Line;
  private aimRing!: THREE.Mesh;
  private serveBoxHighlight!: THREE.Mesh;

  private trailMeshes: THREE.Mesh[] = [];
  private trailPositions: Array<{ x: number; y: number; z: number; active: boolean }> = [];
  private trailTick = 0;

  private particles: Particle[] = [];
  private audio = new BadmintonAudio();

  private phase: GamePhase = 'title';
  private phaseBeforePause: GamePhase = 'rally';
  private settings: GameSettings = loadSettings();
  private careerStats: CareerStats = loadCareerStats();
  private matchStats: MatchStats = this.freshMatchStats();

  private playerScore = 0;
  private aiScore = 0;
  private server: Side = 'player';
  private rallyCount = 0;
  private winner: Side | null = null;
  private lastShotType: ShotType | null = null;
  private lastShotSpeedKmh = 0;
  private lastHitter: Side = 'player';
  private isServeFlight = false;
  private serveReceiver: Side = 'ai';
  private serveRightCourt = true;
  private callout: HudCallout | null = null;
  private calloutId = 0;
  private calloutTimer = 0;

  // Shuttle physics state
  private sx = 0;
  private sy = 1.2;
  private sz = 4.0;
  private svx = 0;
  private svy = 0;
  private svz = 0;
  private shuttleSpin = 0;
  private shuttleActive = false;
  private isSmashFlight = false;
  private predictedLand = { x: 0, z: 0, time: 0 };

  // Timers & game feel
  private pointResetTimer = 0;
  private aiServeTimer = 0;
  private aiThinkTimer = 0;
  private aiPlannedTarget = { x: 0, z: 3.5 };
  private aiPlannedShot: ShotType = 'forehand';
  private aiDecisionLocked = false;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private fovKick = 0;
  private crowdExcitement = 0;
  private elapsedTime = 0;
  private demoRallyTimer = 0;
  private squeakCooldown = 0;
  private lastHudEmitTime = 0;
  private hudDirty = true;

  // Inputs
  private keys = new Set<string>();
  private virtualMove = { x: 0, z: 0 };
  private aimWorld = { x: 0, z: -4.2 };
  private usingMouseAim = false;
  private bufferedShot: { type: ShotType; timer: number } | null = null;
  private jumpBufferTimer = 0;
  private isTouchDevice = false;
  private webglError: string | null = null;

  // Loop
  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.audio.setMuted(this.settings.muted);

    this.initScene();
    if (!this.webglError) {
      this.bindEvents();
      this.resetTitleDemo();
      this.emitHud(true);
      this.lastFrameTime = performance.now();
      this.startLoop();
    } else {
      this.emitHud(true);
    }
  }

  private freshMatchStats(): MatchStats {
    return {
      smashes: 0,
      winners: 0,
      errors: 0,
      rallyHits: 0,
      maxRally: 0,
      fastestSmashKmh: 0,
      currentStreak: 0,
      bestStreak: 0,
    };
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'Browser Anda tidak mendukung akselerasi grafis WebGL.';
      return;
    }

    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy() || 4;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    this.container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1625);
    scene.fog = new THREE.FogExp2(0x0c1625, 0.0175);
    this.scene = scene;

    // Zero-dependency procedural studio reflection environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 90);
    camera.position.set(0, 5.8, 12.2);
    camera.lookAt(0, 1.1, -1.2);
    this.camera = camera;

    // Balanced 3-point indoor arena lighting rig (warm overhead key + cool stadium fill + crisp rim)
    const hemi = new THREE.HemisphereLight(0xb9d6ff, 0x1a2638, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(5.5, 13.5, 7.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8ec5ff, 0.85);
    rimLight.position.set(-7, 8, -11);
    scene.add(rimLight);

    // Arena & Court
    this.arena = buildArena(this.settings.courtTheme, this.maxAnisotropy);
    scene.add(this.arena.group);

    // Players
    const playerRig = buildPlayer({
      jerseyColor: 0xdc2626, // Indonesia-inspired crimson red
      accentColor: 0xf8fafc,
      shortsColor: 0x0f172a,
      skinColor: 0xd69e72,
      hairColor: 0x151518,
      shoeColor: 0xf59e0b,
      racketColor: 0xf59e0b,
    });
    scene.add(playerRig.root);
    scene.add(playerRig.shadow);

    const aiRig = buildPlayer({
      jerseyColor: 0x1d4ed8, // Championship royal blue
      accentColor: 0x38bdf8,
      shortsColor: 0xf1f5f9,
      skinColor: 0xdeb28b,
      hairColor: 0x22201d,
      shoeColor: 0x0ea5e9,
      racketColor: 0x38bdf8,
    });
    scene.add(aiRig.root);
    scene.add(aiRig.shadow);

    this.player = {
      x: 0.9,
      y: 0,
      z: 4.5,
      vx: 0,
      vy: 0,
      vz: 0,
      facingY: 0,
      bodyYaw: 0,
      wasAirborne: false,
      squashY: 1,
      lungeTimer: 0,
      lungeDirX: 0,
      lungeDirZ: 0,
      swingTimer: 0,
      swingDuration: 0.34,
      swingType: 'forehand',
      hitCooldown: 0,
      animPhase: 0,
      celebrateTimer: 0,
      rig: playerRig,
    };

    this.ai = {
      x: -0.9,
      y: 0,
      z: -4.5,
      vx: 0,
      vy: 0,
      vz: 0,
      facingY: Math.PI,
      bodyYaw: Math.PI,
      wasAirborne: false,
      squashY: 1,
      lungeTimer: 0,
      lungeDirX: 0,
      lungeDirZ: 0,
      swingTimer: 0,
      swingDuration: 0.34,
      swingType: 'forehand',
      hitCooldown: 0,
      animPhase: 1.5,
      celebrateTimer: 0,
      rig: aiRig,
    };

    // Shuttlecock & shadow
    this.shuttleMesh = buildShuttlecock();
    scene.add(this.shuttleMesh);

    const sShadowGeo = new THREE.CircleGeometry(0.14, 16);
    const sShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.shuttleShadow = new THREE.Mesh(sShadowGeo, sShadowMat);
    this.shuttleShadow.rotation.x = -Math.PI / 2;
    this.shuttleShadow.position.y = 0.035;
    scene.add(this.shuttleShadow);

    // Diegetic incoming landing prediction ring + vertical guide line
    this.landingRing = buildLandingRing(0xfacc15, 0.26, 0.34);
    this.landingRing.visible = false;
    scene.add(this.landingRing);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, 2.0, 0),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.35,
    });
    this.landingDropLine = new THREE.Line(lineGeo, lineMat);
    this.landingDropLine.visible = false;
    scene.add(this.landingDropLine);

    // Aim target reticle projected on opponent court
    this.aimRing = buildLandingRing(0x38bdf8, 0.22, 0.31);
    this.aimRing.visible = false;
    scene.add(this.aimRing);

    // Diagonal service box indicator plane when serving
    const boxW = COURT.halfSinglesWidth;
    const boxL = COURT.halfLength - COURT.shortServiceLine;
    const serveBoxGeo = new THREE.PlaneGeometry(boxW, boxL);
    const serveBoxMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.serveBoxHighlight = new THREE.Mesh(serveBoxGeo, serveBoxMat);
    this.serveBoxHighlight.rotation.x = -Math.PI / 2;
    this.serveBoxHighlight.position.y = 0.031;
    this.serveBoxHighlight.visible = false;
    scene.add(this.serveBoxHighlight);

    // Pooled shuttlecock speed trail spheres
    const trailGeo = new THREE.SphereGeometry(0.048, 8, 6);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(trailGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.trailMeshes.push(mesh);
      this.trailPositions.push({ x: 0, y: 0, z: 0, active: false });
    }

    // Pooled hit burst particles
    const partGeo = new THREE.BoxGeometry(0.06, 0.02, 0.09);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(partGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35 });
    }

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    document.addEventListener('fullscreenchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );
  }

  private handleOrientationChange = (): void => {
    this.handleResize();
    window.setTimeout(() => this.handleResize(), 180);
    window.setTimeout(() => this.handleResize(), 450);
  };

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(
      1,
      this.container.clientWidth ||
        window.visualViewport?.width ||
        window.innerWidth,
    );
    const height = Math.max(
      1,
      this.container.clientHeight ||
        window.visualViewport?.height ||
        window.innerHeight,
    );
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.virtualMove.x = 0;
    this.virtualMove.z = 0;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastFrameTime = performance.now();
    this.startLoop();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'rally' && this.phase !== 'serving') return;
    if (e.pointerType === 'touch') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_mouseNdc, this.camera);
    if (_raycaster.ray.intersectPlane(_courtPlane, _hitPoint)) {
      this.aimWorld.x = THREE.MathUtils.clamp(
        _hitPoint.x,
        -COURT.halfSinglesWidth + 0.15,
        COURT.halfSinglesWidth - 0.15,
      );
      this.aimWorld.z = THREE.MathUtils.clamp(
        _hitPoint.z,
        -COURT.halfLength + 0.25,
        -0.75,
      );
      this.usingMouseAim = true;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (e.pointerType === 'touch') return;
    if (e.button !== 0) return;
    if (this.phase === 'serving' && this.server === 'player') {
      this.queueShot('serve');
    } else if (this.phase === 'rally') {
      // Contextual mouse click shot: jump smash if airborne or shuttle high, else forehand/backhand
      const isBackhand = this.sx < this.player.x - 0.15;
      if (this.player.y > 0.2 || (this.sy > 2.05 && this.sz > 0.2 && this.sz < 5.6)) {
        this.queueShot('smash');
      } else {
        this.queueShot(isBackhand ? 'backhand' : 'forehand');
      }
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }
    if (code === 'KeyC' && !e.repeat) {
      this.cycleCameraMode();
      return;
    }
    if (code === 'Escape' && !e.repeat) {
      if (this.phase === 'rally' || this.phase === 'serving' || this.phase === 'point_scored') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space') && !e.repeat) {
      this.startNewMatch();
      return;
    }

    if (this.phase === 'match_over' && (code === 'Enter' || code === 'Space') && !e.repeat) {
      this.startNewMatch();
      return;
    }

    const wasHeld = this.keys.has(code);
    this.keys.add(code);

    if (!wasHeld && (this.phase === 'rally' || this.phase === 'serving')) {
      if (code === 'Space') {
        if (this.phase === 'serving' && this.server === 'player') {
          this.queueShot('serve');
        } else {
          this.jumpBufferTimer = 0.16;
        }
      } else if (code === 'KeyJ') {
        this.queueShot(this.phase === 'serving' && this.server === 'player' ? 'serve' : 'forehand');
      } else if (code === 'KeyK') {
        this.queueShot(this.phase === 'serving' && this.server === 'player' ? 'serve' : 'backhand');
      } else if (code === 'KeyL') {
        this.queueShot(this.phase === 'serving' && this.server === 'player' ? 'serve' : 'smash');
      } else if (code === 'KeyU') {
        this.queueShot(this.phase === 'serving' && this.server === 'player' ? 'serve' : 'drop');
      } else if (code === 'KeyI') {
        this.queueShot(this.phase === 'serving' && this.server === 'player' ? 'serve' : 'clear');
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // --- Public UI Controls ---

  public startNewMatch(): void {
    this.audio.unlock();
    this.playerScore = 0;
    this.aiScore = 0;
    this.server = 'player';
    this.winner = null;
    this.rallyCount = 0;
    this.lastShotType = null;
    this.lastShotSpeedKmh = 0;
    this.matchStats = this.freshMatchStats();
    this.crowdExcitement = 0.25;
    this.clearTrail();
    this.setupServe();
    this.showCallout('MULAI!', 'Giliran servis Anda', 'accent');
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.resetTitleDemo();
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (
      this.phase === 'rally' ||
      this.phase === 'serving' ||
      this.phase === 'point_scored'
    ) {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.keys.clear();
      this.virtualMove.x = 0;
      this.virtualMove.z = 0;
      this.emitHud(true);
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = this.phaseBeforePause;
      this.lastFrameTime = performance.now();
      this.emitHud(true);
    }
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.settings.difficulty = difficulty;
    saveSettings(this.settings);
    this.emitHud(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.settings.cameraMode = mode;
    saveSettings(this.settings);
    this.emitHud(true);
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['thirdperson', 'broadcast', 'side'];
    const idx = order.indexOf(this.settings.cameraMode);
    this.setCameraMode(order[(idx + 1) % order.length]);
  }

  public setCourtTheme(theme: CourtTheme): void {
    this.settings.courtTheme = theme;
    saveSettings(this.settings);
    this.arena.setCourtTheme(theme, this.maxAnisotropy);
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setMuted(this.settings.muted);
    saveSettings(this.settings);
    this.emitHud(true);
  }

  public toggleMobileControls(): void {
    this.settings.showMobileControls = !this.settings.showMobileControls;
    saveSettings(this.settings);
    this.emitHud(true);
  }

  public setVirtualMove(dx: number, dz: number): void {
    this.virtualMove.x = THREE.MathUtils.clamp(dx, -1, 1);
    this.virtualMove.z = THREE.MathUtils.clamp(dz, -1, 1);
  }

  public triggerAction(action: ShotType | 'jump'): void {
    this.audio.unlock();
    if (this.phase === 'title') return;
    if (action === 'jump') {
      if (this.phase === 'serving' && this.server === 'player') {
        this.queueShot('serve');
      } else {
        this.jumpBufferTimer = 0.16;
      }
      return;
    }
    if (this.phase === 'serving' && this.server === 'player') {
      this.queueShot('serve');
    } else if (this.phase === 'rally') {
      this.queueShot(action);
    }
  }

  private queueShot(type: ShotType): void {
    this.bufferedShot = { type, timer: 0.18 };
  }

  // --- Match Setup & Rules ---

  private resetTitleDemo(): void {
    this.player.x = 0.8;
    this.player.y = 0;
    this.player.z = 4.2;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.facingY = 0;

    this.ai.x = -0.8;
    this.ai.y = 0;
    this.ai.z = -4.2;
    this.ai.vx = 0;
    this.ai.vy = 0;
    this.ai.vz = 0;
    this.ai.facingY = Math.PI;

    this.sx = 0.8;
    this.sy = 1.6;
    this.sz = 3.8;
    const launch = computeShotVelocity(
      { x: this.sx, y: this.sy, z: this.sz },
      -0.9,
      -4.6,
      'clear',
    );
    this.svx = launch.vx;
    this.svy = launch.vy;
    this.svz = launch.vz;
    this.lastHitter = 'player';
    this.shuttleActive = true;
    this.isSmashFlight = false;
    this.demoRallyTimer = 0;
    this.landingRing.visible = false;
    this.landingDropLine.visible = false;
    this.aimRing.visible = false;
    this.serveBoxHighlight.visible = false;
    this.clearTrail();
  }

  private setupServe(): void {
    this.phase = 'serving';
    this.rallyCount = 0;
    this.shuttleActive = false;
    this.isServeFlight = false;
    this.isSmashFlight = false;
    this.aiDecisionLocked = false;
    this.bufferedShot = null;
    this.clearTrail();

    const serverScore = this.server === 'player' ? this.playerScore : this.aiScore;
    this.serveRightCourt = serverScore % 2 === 0;
    this.serveReceiver = this.server === 'player' ? 'ai' : 'player';

    // BWF singles positioning: right court for player is +X, for AI is -X
    const pServeX = this.serveRightCourt ? 1.15 : -1.15;
    const aServeX = this.serveRightCourt ? -1.15 : 1.15;

    if (this.server === 'player') {
      this.player.x = pServeX;
      this.player.z = 2.95;
      this.ai.x = -pServeX * 0.95;
      this.ai.z = -4.25;
      this.sx = this.player.x + 0.16;
      this.sy = 1.18;
      this.sz = this.player.z - 0.36;
      this.aimWorld.x = -pServeX * 0.95;
      this.aimWorld.z = -3.85;
      this.updateServeBoxHighlight('ai', this.serveRightCourt);
    } else {
      this.ai.x = aServeX;
      this.ai.z = -2.95;
      this.player.x = -aServeX * 0.95;
      this.player.z = 4.25;
      this.sx = this.ai.x - 0.16;
      this.sy = 1.18;
      this.sz = this.ai.z + 0.36;
      this.aiServeTimer = 0.85;
      this.updateServeBoxHighlight('player', this.serveRightCourt);
    }

    this.player.y = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.facingY = 0;

    this.ai.y = 0;
    this.ai.vx = 0;
    this.ai.vy = 0;
    this.ai.vz = 0;
    this.ai.facingY = Math.PI;

    this.svx = 0;
    this.svy = 0;
    this.svz = 0;
    this.landingRing.visible = false;
    this.landingDropLine.visible = false;
    this.hudDirty = true;
  }

  private updateServeBoxHighlight(receiverSide: Side, rightCourt: boolean): void {
    const boxW = COURT.halfSinglesWidth;
    const boxL = COURT.halfLength - COURT.shortServiceLine;
    const targetZ =
      receiverSide === 'ai'
        ? -(COURT.shortServiceLine + boxL / 2)
        : COURT.shortServiceLine + boxL / 2;
    const targetRightForPlayer = receiverSide === 'ai' ? !rightCourt : rightCourt;
    const targetX = targetRightForPlayer ? boxW / 2 : -boxW / 2;
    this.serveBoxHighlight.position.set(targetX, 0.031, targetZ);
    this.serveBoxHighlight.visible = true;
  }

  private getMatchPointSide(): Side | null {
    const { targetPoints, winBy, maxPoints } = RULES;
    const p = this.playerScore;
    const a = this.aiScore;
    const pNextWins = p + 1 >= maxPoints || (p + 1 >= targetPoints && p + 1 - a >= winBy);
    const aNextWins = a + 1 >= maxPoints || (a + 1 >= targetPoints && a + 1 - p >= winBy);
    if (pNextWins && !aNextWins) return 'player';
    if (aNextWins && !pNextWins) return 'ai';
    return null;
  }

  private isMatchWonBy(score: number, opp: number): boolean {
    if (score >= RULES.maxPoints) return true;
    return score >= RULES.targetPoints && score - opp >= RULES.winBy;
  }

  private awardPoint(winner: Side, reasonTitle: string, reasonSub?: string): void {
    if (this.phase === 'point_scored' || this.phase === 'match_over') return;
    this.shuttleActive = false;
    this.serveBoxHighlight.visible = false;
    this.landingRing.visible = false;
    this.landingDropLine.visible = false;

    if (winner === 'player') {
      this.playerScore += 1;
      this.player.celebrateTimer = 1.25;
      this.matchStats.currentStreak += 1;
      this.matchStats.bestStreak = Math.max(
        this.matchStats.bestStreak,
        this.matchStats.currentStreak,
      );
      if (this.lastHitter === 'player') {
        this.matchStats.winners += 1;
      }
      this.crowdExcitement = 1.0;
    } else {
      this.aiScore += 1;
      this.ai.celebrateTimer = 1.25;
      this.matchStats.currentStreak = 0;
      if (this.lastHitter === 'player') {
        this.matchStats.errors += 1;
      }
      this.crowdExcitement = 0.5;
    }

    this.matchStats.maxRally = Math.max(this.matchStats.maxRally, this.rallyCount);
    this.server = winner; // BWF rule: rally winner serves next!

    const pWonMatch = this.isMatchWonBy(this.playerScore, this.aiScore);
    const aWonMatch = this.isMatchWonBy(this.aiScore, this.playerScore);

    if (pWonMatch || aWonMatch) {
      this.winner = pWonMatch ? 'player' : 'ai';
      this.phase = 'match_over';
      this.audio.playMatchEnd(pWonMatch);
      this.showCallout(
        pWonMatch ? 'JUARA!' : 'PERTANDINGAN SELESAI',
        pWonMatch
          ? `Anda menang ${this.playerScore} – ${this.aiScore}`
          : `Skor akhir ${this.playerScore} – ${this.aiScore}`,
        pWonMatch ? 'good' : 'bad',
      );
      this.persistCareerStats(pWonMatch);
    } else {
      this.phase = 'point_scored';
      this.pointResetTimer = 1.35;
      this.audio.playPoint(winner === 'player');

      const mp = this.getMatchPointSide();
      let sub = reasonSub ?? (winner === 'player' ? 'Poin untuk Anda' : 'Poin untuk AI');
      if (this.playerScore >= 20 && this.playerScore === this.aiScore) {
        sub = 'DEUCE! Butuh unggul 2 poin';
      } else if (mp === 'player') {
        sub = 'GAME POINT untuk Anda!';
      } else if (mp === 'ai') {
        sub = 'GAME POINT untuk AI!';
      }

      this.showCallout(reasonTitle, sub, winner === 'player' ? 'good' : 'bad');
    }

    this.emitHud(true);
  }

  private persistCareerStats(playerWon: boolean): void {
    this.careerStats.wins += playerWon ? 1 : 0;
    this.careerStats.losses += playerWon ? 0 : 1;
    this.careerStats.totalPointsWon += this.playerScore;
    this.careerStats.totalRallies += this.matchStats.rallyHits;
    this.careerStats.fastestSmashKmh = Math.max(
      this.careerStats.fastestSmashKmh,
      this.matchStats.fastestSmashKmh,
    );
    this.careerStats.longestRally = Math.max(
      this.careerStats.longestRally,
      this.matchStats.maxRally,
    );
    this.careerStats.bestStreak = Math.max(
      this.careerStats.bestStreak,
      this.matchStats.bestStreak,
    );
    saveCareerStats(this.careerStats);
  }

  private showCallout(
    title: string,
    subtitle: string | undefined,
    tone: HudCallout['tone'],
  ): void {
    this.calloutId += 1;
    this.callout = { id: this.calloutId, title, subtitle, tone };
    this.calloutTimer = this.phase === 'match_over' ? 99 : 1.15;
    this.hudDirty = true;
  }

  // --- Loop & Simulation ---

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Fade callout timer
    if (this.callout && this.calloutTimer < 50) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.callout = null;
        this.hudDirty = true;
      }
    }

    // Decay camera shake, FOV kick, crowd excitement
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 8, dt);
    this.crowdExcitement = THREE.MathUtils.damp(this.crowdExcitement, 0.08, 1.8, dt);

    if (this.phase === 'paused') {
      this.updateCamera(dt);
      return;
    }

    // Hitstop micro-freeze on heavy smashes for crisp tactile punch!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.25);
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'title') {
      this.updateTitleDemo(dt);
    } else if (this.phase === 'serving') {
      this.updatePlayerMovement(dt, true);
      this.updateServingState(dt);
    } else if (this.phase === 'rally') {
      this.updatePlayerMovement(dt, false);
      this.updatePlayerAction(dt);
      this.updateAI(dt);
      this.updateShuttle(dt);
    } else if (this.phase === 'point_scored') {
      this.updatePlayerMovement(dt, false);
      this.pointResetTimer -= dt;
      if (this.pointResetTimer <= 0) {
        this.setupServe();
      }
    }

    this.updateActorAnimation(this.player, dt);
    this.updateActorAnimation(this.ai, dt);
    this.syncShuttleVisuals(dt);
    this.updateTrail(dt);
    this.updateParticles(dt);
    this.arena.updateCrowdCheer(this.elapsedTime, this.crowdExcitement);
    this.updateCamera(dt);

    // Throttled HUD updates during active play
    if (this.hudDirty && this.elapsedTime - this.lastHudEmitTime > 0.06) {
      this.emitHud(false);
    }
  }

  private updateTitleDemo(dt: number): void {
    this.demoRallyTimer += dt;
    this.updateShuttle(dt, true);

    // Gentle auto-tracking bots for a live animated championship court backdrop
    const pTargetX =
      this.lastHitter === 'ai' ? THREE.MathUtils.clamp(this.predictedLand.x, -2.2, 2.2) : 0.4;
    const pTargetZ =
      this.lastHitter === 'ai' ? THREE.MathUtils.clamp(this.predictedLand.z, 1.4, 5.6) : 4.1;
    this.player.x = THREE.MathUtils.damp(this.player.x, pTargetX, 3.8, dt);
    this.player.z = THREE.MathUtils.damp(this.player.z, pTargetZ, 3.8, dt);

    const aTargetX =
      this.lastHitter === 'player'
        ? THREE.MathUtils.clamp(this.predictedLand.x, -2.2, 2.2)
        : -0.4;
    const aTargetZ =
      this.lastHitter === 'player'
        ? THREE.MathUtils.clamp(this.predictedLand.z, -5.6, -1.4)
        : -4.1;
    this.ai.x = THREE.MathUtils.damp(this.ai.x, aTargetX, 3.8, dt);
    this.ai.z = THREE.MathUtils.damp(this.ai.z, aTargetZ, 3.8, dt);

    // Demo auto-hits
    if (this.lastHitter === 'ai' && this.sz > 1.0 && this.sy < 2.25 && this.svz > 0) {
      const dist = Math.hypot(this.sx - this.player.x, this.sz - this.player.z);
      if (dist < 1.9) {
        const shots: ShotType[] = ['clear', 'forehand', 'drop', 'smash'];
        const s = shots[Math.floor(Math.random() * shots.length)];
        const tx = (Math.random() * 2 - 1) * 1.9;
        const tz = s === 'drop' ? -1.4 : s === 'clear' ? -5.6 : -3.9;
        this.launchShuttle('player', s, tx, tz, true);
      }
    } else if (this.lastHitter === 'player' && this.sz < -1.0 && this.sy < 2.25 && this.svz < 0) {
      const dist = Math.hypot(this.sx - this.ai.x, this.sz - this.ai.z);
      if (dist < 1.9) {
        const shots: ShotType[] = ['clear', 'forehand', 'drop'];
        const s = shots[Math.floor(Math.random() * shots.length)];
        const tx = (Math.random() * 2 - 1) * 1.9;
        const tz = s === 'drop' ? 1.4 : s === 'clear' ? 5.6 : 3.9;
        this.launchShuttle('ai', s, tx, tz, true);
      }
    }
  }

  private updateServingState(dt: number): void {
    if (this.server === 'player') {
      // Keep shuttle floating right beside player's racket
      this.sx = this.player.x + 0.16;
      this.sy = 1.18 + Math.sin(this.elapsedTime * 3.5) * 0.03;
      this.sz = this.player.z - 0.36;

      // Update aim reticle inside diagonal opponent service box
      if (this.bufferedShot) {
        this.bufferedShot = null;
        const boxW = COURT.halfSinglesWidth - 0.28;
        const targetRightForPlayer = !this.serveRightCourt; // diagonal
        let tx = this.aimWorld.x;
        let tz = this.aimWorld.z;
        if (!this.usingMouseAim) {
          tx = targetRightForPlayer ? boxW * 0.56 : -boxW * 0.56;
          tz = -(COURT.shortServiceLine + 1.85);
        } else {
          // Gently clamp serve inside court depth unless player aims wide
          tx = THREE.MathUtils.clamp(tx, -COURT.halfSinglesWidth + 0.1, COURT.halfSinglesWidth - 0.1);
          tz = THREE.MathUtils.clamp(tz, -COURT.halfLength + 0.25, -COURT.shortServiceLine - 0.12);
          // Snap slightly into diagonal service box for great UX feel
          if (targetRightForPlayer && tx < 0.18) tx = Math.abs(tx) + 0.35;
          if (!targetRightForPlayer && tx > -0.18) tx = -Math.abs(tx) - 0.35;
        }
        this.isServeFlight = true;
        this.phase = 'rally';
        this.serveBoxHighlight.visible = false;
        this.launchShuttle('player', 'serve', tx, tz, false);
        this.emitHud(true);
      }
      this.aimRing.visible = true;
      this.aimRing.position.set(this.aimWorld.x, 0.038, this.aimWorld.z);
    } else {
      this.aimRing.visible = false;
      this.sx = this.ai.x - 0.16;
      this.sy = 1.18 + Math.sin(this.elapsedTime * 3.5) * 0.03;
      this.sz = this.ai.z + 0.36;
      this.aiServeTimer -= dt;
      if (this.aiServeTimer <= 0) {
        const targetRightForPlayer = this.serveRightCourt; // AI diagonal to player
        const tx =
          (targetRightForPlayer ? 1 : -1) *
          (0.65 + Math.random() * 1.45);
        const tz = COURT.shortServiceLine + 0.9 + Math.random() * 2.4;
        this.isServeFlight = true;
        this.phase = 'rally';
        this.serveBoxHighlight.visible = false;
        this.launchShuttle('ai', 'serve', tx, tz, false);
        this.emitHud(true);
      }
    }
  }

  private updatePlayerMovement(dt: number, serveLock: boolean): void {
    let moveX = this.virtualMove.x;
    let moveZ = this.virtualMove.z;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    // Normalize diagonal movement
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const sprinting =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = sprinting ? PLAYER_MOVE.sprintSpeed : PLAYER_MOVE.baseSpeed;
    const desiredVx = moveX * maxSpeed;
    const desiredVz = moveZ * maxSpeed;

    const accel = len > 0.05 ? PLAYER_MOVE.acceleration : PLAYER_MOVE.deceleration;
    const prevSpeed = Math.hypot(this.player.vx, this.player.vz);
    this.player.vx = THREE.MathUtils.damp(this.player.vx, desiredVx, accel * 0.65, dt);
    this.player.vz = THREE.MathUtils.damp(this.player.vz, desiredVz, accel * 0.65, dt);

    // Subtle shoe squeak when cutting hard
    this.squeakCooldown = Math.max(0, this.squeakCooldown - dt);
    if (
      this.player.y <= 0.01 &&
      sprinting &&
      prevSpeed > 3.5 &&
      len > 0.5 &&
      this.squeakCooldown <= 0
    ) {
      const dot = (this.player.vx * moveX + this.player.vz * moveZ) / (prevSpeed * len);
      if (dot < 0.35) {
        this.audio.playShoeSqueak();
        this.squeakCooldown = 0.38;
      }
    }

    this.player.x += this.player.vx * dt;
    this.player.z += this.player.vz * dt;

    // Restrict server inside their service box until serve is struck
    if (serveLock && this.server === 'player') {
      const minX = this.serveRightCourt ? 0.2 : -COURT.halfSinglesWidth + 0.2;
      const maxX = this.serveRightCourt ? COURT.halfSinglesWidth - 0.2 : -0.2;
      this.player.x = THREE.MathUtils.clamp(this.player.x, minX, maxX);
      this.player.z = THREE.MathUtils.clamp(
        this.player.z,
        COURT.shortServiceLine + 0.22,
        COURT.halfLength - 0.25,
      );
    } else {
      this.player.x = THREE.MathUtils.clamp(
        this.player.x,
        -PLAYER_MOVE.boundX,
        PLAYER_MOVE.boundX,
      );
      this.player.z = THREE.MathUtils.clamp(
        this.player.z,
        PLAYER_MOVE.boundZMin,
        PLAYER_MOVE.boundZMax,
      );
    }

    // Jump physics + input buffer + takeoff stretch & landing squash puff
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.player.y <= 0.02) {
        this.player.vy = RULES.jumpVelocity;
        this.player.squashY = 1.12;
        this.jumpBufferTimer = 0;
        this.audio.playJump();
        this.spawnBurst(this.player.x, 0.05, this.player.z, 0xe2e8f0, 4);
      }
    }

    if (this.player.y > 0 || this.player.vy > 0) {
      this.player.wasAirborne = true;
      this.player.vy -= RULES.gravity * 1.45 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= 0) {
        this.player.y = 0;
        this.player.vy = 0;
        if (this.player.wasAirborne) {
          this.player.wasAirborne = false;
          this.player.squashY = 0.86;
          this.spawnBurst(this.player.x, 0.05, this.player.z, 0xe2e8f0, 5);
        }
      }
    }

    // Aim reticle follows keyboard gently if mouse hasn't moved recently
    if (!this.usingMouseAim) {
      this.aimWorld.x = THREE.MathUtils.damp(
        this.aimWorld.x,
        THREE.MathUtils.clamp(-moveX * 2.1, -2.35, 2.35),
        6,
        dt,
      );
      this.aimWorld.z = THREE.MathUtils.damp(this.aimWorld.z, -4.1, 4, dt);
    }
    this.aimRing.visible = this.phase === 'rally';
    this.aimRing.position.set(this.aimWorld.x, 0.038, this.aimWorld.z);

    this.player.hitCooldown = Math.max(0, this.player.hitCooldown - dt);
  }

  private canPlayerHit(shot: ShotType): boolean {
    if (!this.shuttleActive || this.lastHitter === 'player') return false;
    if (this.player.hitCooldown > 0) return false;
    if (this.sz < -0.15) return false; // shuttle must cross near/over net
    const spec = SHOT_SPECS[shot];
    const distXZ = Math.hypot(this.sx - this.player.x, this.sz - this.player.z);
    const maxY = this.player.y + RULES.playerReachY;
    const minY = Math.max(0.05, this.player.y - 0.15);
    return distXZ <= RULES.playerReachXZ + spec.reachBonus && this.sy <= maxY && this.sy >= minY;
  }

  private updatePlayerAction(dt: number): void {
    const prevCanHit = this.lastShotType !== null; // trigger dirty check via local state
    void prevCanHit;

    if (this.bufferedShot) {
      this.bufferedShot.timer -= dt;
      const sType = this.bufferedShot.type;
      if (this.canPlayerHit(sType)) {
        this.bufferedShot = null;
        this.executePlayerShot(sType);
        return;
      }
      if (this.bufferedShot.timer <= 0) {
        // Still play a visual swing whiff so controls feel responsive & physical!
        this.triggerSwingAnim(this.player, sType);
        this.bufferedShot = null;
      }
    }
    this.hudDirty = true;
  }

  private executePlayerShot(shotType: ShotType): void {
    const spec = SHOT_SPECS[shotType];
    const isJumpSmash = shotType === 'smash' && this.player.y > 0.28;

    // Target X uses player's aim reticle with slight human timing jitter
    let tx = this.aimWorld.x + (Math.random() - 0.5) * spec.jitter * 2;
    let tz: number;

    if (this.usingMouseAim) {
      // Blend mouse depth smoothly with the shot type's natural depth profile
      const [minD, maxD] = spec.depthRange;
      const mouseDepth = THREE.MathUtils.clamp(-this.aimWorld.z, 0.7, 6.45);
      const tBlend = shotType === 'drop' || shotType === 'clear' ? 0.35 : 0.65;
      const targetDepth = THREE.MathUtils.lerp(
        (minD + maxD) * 0.5,
        THREE.MathUtils.clamp(mouseDepth, minD, maxD),
        tBlend,
      );
      tz = -targetDepth + (Math.random() - 0.5) * spec.jitter;
    } else {
      const [minD, maxD] = spec.depthRange;
      tz = -(minD + Math.random() * (maxD - minD));
    }

    // Penalize smashing from very low ankle height (realistic badminton shot selection!)
    let effectiveShot: ShotType = shotType;
    if (shotType === 'smash' && this.sy < 1.38 && this.player.y < 0.15) {
      effectiveShot = 'forehand';
      this.showCallout('DRIVE!', 'Terlalu rendah untuk smash', 'neutral');
    }

    tx = THREE.MathUtils.clamp(tx, -COURT.halfSinglesWidth + 0.12, COURT.halfSinglesWidth - 0.12);
    tz = THREE.MathUtils.clamp(tz, -COURT.halfLength + 0.18, -0.75);

    this.isServeFlight = false;
    const speedKmh = this.launchShuttle('player', effectiveShot, tx, tz, false);
    this.matchStats.rallyHits += 1;

    if (effectiveShot === 'smash') {
      this.matchStats.smashes += 1;
      this.matchStats.fastestSmashKmh = Math.max(
        this.matchStats.fastestSmashKmh,
        speedKmh,
      );
      this.hitstopTimer = isJumpSmash ? 0.062 : 0.044;
      this.shakeIntensity = isJumpSmash ? 0.24 : 0.16;
      this.fovKick = isJumpSmash ? 4.2 : 2.8;
      this.showCallout(
        isJumpSmash ? 'JUMP SMASH!' : 'SMASH!',
        `${speedKmh} km/jam`,
        'accent',
      );
    }
    this.emitHud(true);
  }

  private updateAI(dt: number): void {
    const cfg = DIFFICULTY_CONFIGS[this.settings.difficulty];
    this.ai.hitCooldown = Math.max(0, this.ai.hitCooldown - dt);

    // Jump gravity for AI
    if (this.ai.y > 0 || this.ai.vy > 0) {
      this.ai.vy -= RULES.gravity * 1.45 * dt;
      this.ai.y += this.ai.vy * dt;
      if (this.ai.y <= 0) {
        this.ai.y = 0;
        this.ai.vy = 0;
      }
    }

    const shuttleComingToAi = this.shuttleActive && this.lastHitter === 'player';

    let desiredX = 0;
    let desiredZ = -3.85;

    if (shuttleComingToAi) {
      if (!this.aiDecisionLocked) {
        this.aiThinkTimer += dt;
        if (this.aiThinkTimer >= cfg.aiReactionDelay) {
          this.aiDecisionLocked = true;
          // Choose shot & target based on where shuttle will arrive
          const landing = this.predictedLand;
          this.aiPlannedTarget.x = THREE.MathUtils.clamp(
            landing.x + (Math.random() - 0.5) * 0.25,
            -COURT.halfSinglesWidth - 0.4,
            COURT.halfSinglesWidth + 0.4,
          );
          this.aiPlannedTarget.z = THREE.MathUtils.clamp(
            landing.z - 0.22,
            -COURT.halfLength - 0.5,
            -0.85,
          );

          // Decide shot type tactically
          const roll = Math.random();
          if (this.aiPlannedTarget.z < -4.2 && roll < cfg.aiSmashChance * 0.75) {
            this.aiPlannedShot = 'clear';
          } else if (this.aiPlannedTarget.z > -2.3) {
            this.aiPlannedShot = roll < 0.48 ? 'drop' : 'clear';
          } else if (roll < cfg.aiSmashChance) {
            this.aiPlannedShot = 'smash';
          } else if (roll < cfg.aiSmashChance + 0.24) {
            this.aiPlannedShot = 'drop';
          } else if (roll < cfg.aiSmashChance + 0.46) {
            this.aiPlannedShot = 'clear';
          } else {
            this.aiPlannedShot = this.aiPlannedTarget.x > this.ai.x ? 'backhand' : 'forehand';
          }
        }
      } else {
        desiredX = this.aiPlannedTarget.x;
        desiredZ = this.aiPlannedTarget.z;
      }
    } else {
      this.aiDecisionLocked = false;
      this.aiThinkTimer = 0;
      // Recover toward tactical center base
      desiredX = THREE.MathUtils.clamp(-this.player.x * 0.22, -0.7, 0.7);
      desiredZ = -3.75;
    }

    const dx = desiredX - this.ai.x;
    const dz = desiredZ - this.ai.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.08) {
      const moveSpeed = Math.min(cfg.aiSpeed, dist * 7.5);
      this.ai.vx = THREE.MathUtils.damp(this.ai.vx, (dx / dist) * moveSpeed, 12, dt);
      this.ai.vz = THREE.MathUtils.damp(this.ai.vz, (dz / dist) * moveSpeed, 12, dt);
    } else {
      this.ai.vx = THREE.MathUtils.damp(this.ai.vx, 0, 14, dt);
      this.ai.vz = THREE.MathUtils.damp(this.ai.vz, 0, 14, dt);
    }

    this.ai.x += this.ai.vx * dt;
    this.ai.z += this.ai.vz * dt;
    this.ai.x = THREE.MathUtils.clamp(this.ai.x, -PLAYER_MOVE.boundX, PLAYER_MOVE.boundX);
    this.ai.z = THREE.MathUtils.clamp(this.ai.z, -PLAYER_MOVE.boundZMax, -PLAYER_MOVE.boundZMin);

    // Check if AI jumps to smash high clear
    if (
      shuttleComingToAi &&
      this.aiPlannedShot === 'smash' &&
      this.sz < -1.0 &&
      this.sy > 2.35 &&
      this.svy < 2.0 &&
      this.ai.y <= 0.02 &&
      Math.hypot(this.sx - this.ai.x, this.sz - this.ai.z) < 1.35 &&
      Math.random() < cfg.aiJumpChance
    ) {
      this.ai.vy = RULES.jumpVelocity * 0.92;
      this.audio.playJump();
    }

    // Strike shuttle when in range
    if (shuttleComingToAi && this.ai.hitCooldown <= 0 && this.sz < -0.25) {
      const hitDist = Math.hypot(this.sx - this.ai.x, this.sz - this.ai.z);
      if (hitDist <= RULES.playerReachXZ * 0.98 && this.sy <= this.ai.y + 2.75 && this.sy >= 0.25) {
        this.isServeFlight = false;
        let shot = this.aiPlannedShot;
        if (shot === 'smash' && this.sy < 1.48) {
          shot = 'forehand';
        }
        // Aim away from player
        const openSideX = this.player.x > 0 ? -1 : 1;
        let tx =
          openSideX * (0.9 + Math.random() * 1.45) +
          (Math.random() - 0.5) * cfg.aiAimJitter;
        const [minD, maxD] = SHOT_SPECS[shot].depthRange;
        let tz = minD + Math.random() * (maxD - minD);

        // Occasional realistic AI unforced error (hits slightly wide or long)
        if (Math.random() < cfg.aiMistakeRate * 0.55) {
          if (Math.random() < 0.5) {
            tx = (Math.random() < 0.5 ? -1 : 1) * (COURT.halfSinglesWidth + 0.35);
          } else {
            tz = COURT.halfLength + 0.42;
          }
        }

        const speedKmh = this.launchShuttle('ai', shot, tx, tz, false);
        if (shot === 'smash') {
          this.shakeIntensity = 0.14;
          this.showCallout('SMASH LAWAN!', `${speedKmh} km/jam`, 'bad');
        }
        this.emitHud(true);
      }
    }
  }

  private launchShuttle(
    hitter: Side,
    shotType: ShotType,
    targetX: number,
    targetZ: number,
    silent: boolean,
  ): number {
    const actor = hitter === 'player' ? this.player : this.ai;
    const hitPos = { x: this.sx, y: Math.max(0.75, this.sy), z: this.sz };

    // On serve ensure launch starts from waist height cleanly
    if (shotType === 'serve') {
      hitPos.y = 1.15;
      this.sy = hitPos.y;
    }

    const res = computeShotVelocity(hitPos, targetX, targetZ, shotType);
    this.svx = res.vx;
    this.svy = res.vy;
    this.svz = res.vz;
    this.lastHitter = hitter;
    this.lastShotType = shotType;
    this.lastShotSpeedKmh = res.displaySpeedKmh;
    this.isSmashFlight = shotType === 'smash';
    this.shuttleActive = true;
    this.rallyCount += shotType === 'serve' ? 0 : 1;
    actor.hitCooldown = 0.42;
    this.aiDecisionLocked = false;
    this.aiThinkTimer = 0;

    this.triggerSwingAnim(actor, shotType);
    this.predictedLand = predictShuttleLanding(
      { x: this.sx, y: this.sy, z: this.sz },
      { x: this.svx, y: this.svy, z: this.svz },
    );

    if (!silent) {
      this.audio.playShot(shotType, shotType === 'smash' ? 1.15 : 1.0);
      this.spawnBurst(
        this.sx,
        this.sy,
        this.sz,
        shotType === 'smash' ? 0xfb923c : 0xfef08a,
        shotType === 'smash' ? 14 : 7,
      );
    }

    return res.displaySpeedKmh;
  }

  private updateShuttle(dt: number, isDemo = false): void {
    if (!this.shuttleActive) return;

    // 2 substeps for razor-sharp net & floor collision detection even on blazing smashes
    const subDt = dt / 2;
    for (let s = 0; s < 2; s++) {
      const prevZ = this.sz;
      const prevY = this.sy;
      const p = { x: this.sx, y: this.sy, z: this.sz };
      const v = { x: this.svx, y: this.svy, z: this.svz };
      stepShuttlePhysics(p, v, subDt);
      this.sx = p.x;
      this.sy = p.y;
      this.sz = p.z;
      this.svx = v.x;
      this.svy = v.y;
      this.svz = v.z;

      // Net collision check (crossing z = 0)
      if ((prevZ > 0 && this.sz <= 0) || (prevZ < 0 && this.sz >= 0)) {
        const netH = createNetHeightAtX(this.sx);
        const crossFrac = Math.abs(this.sz - prevZ) > 1e-6 ? -prevZ / (this.sz - prevZ) : 0.5;
        const crossY = prevY + (this.sy - prevY) * crossFrac;
        if (Math.abs(this.sx) <= COURT.halfDoublesWidth + 0.14 && crossY < netH) {
          // Top-tape kiss rollover for authentic drama!
          if (crossY > netH - 0.055 && Math.random() < 0.45) {
            this.svy = Math.max(1.2, this.svy * 0.5 + 1.2);
            this.svz *= 0.48;
            if (!isDemo) this.audio.playNetHit();
          } else {
            this.svz = -this.svz * 0.22;
            this.svy = -1.2;
            this.sz = prevZ > 0 ? 0.06 : -0.06;
            if (isDemo) {
              this.resetTitleDemo();
              return;
            }
            this.audio.playNetHit();
            this.spawnBurst(this.sx, crossY, 0, 0xf8fafc, 8);
            const pointWinner: Side = this.lastHitter === 'player' ? 'ai' : 'player';
            this.awardPoint(pointWinner, 'NET!', 'Shuttlecock menyentuh net');
            return;
          }
        }
      }

      // Floor collision check
      if (this.sy <= 0.036) {
        this.sy = 0.036;
        if (isDemo) {
          this.resetTitleDemo();
          return;
        }
        this.audio.playFloorBounce();
        this.spawnBurst(this.sx, 0.06, this.sz, 0xe2e8f0, 6);

        const landedOnAiSide = this.sz < 0;
        const hitter = this.lastHitter;
        const isOwnSideFault =
          (hitter === 'player' && !landedOnAiSide) ||
          (hitter === 'ai' && landedOnAiSide);

        if (isOwnSideFault) {
          const winner: Side = hitter === 'player' ? 'ai' : 'player';
          this.awardPoint(winner, 'KESALAHAN', 'Gagal melewati net');
        } else if (this.isServeFlight) {
          const inBox = isInsideServiceBox(
            this.sx,
            this.sz,
            this.serveReceiver,
            this.serveRightCourt,
          );
          if (inBox) {
            // Ace / missed serve!
            this.awardPoint(hitter, 'SERVIS ACE!', 'Lawan gagal mengembalikan servis');
          } else {
            const winner: Side = hitter === 'player' ? 'ai' : 'player';
            this.awardPoint(winner, 'SERVIS KELUAR', 'Di luar kotak servis diagonal');
          }
        } else {
          const inCourt = isInsideSinglesCourt(this.sx, this.sz);
          if (inCourt) {
            this.awardPoint(
              hitter,
              hitter === 'player' ? 'MASUK!' : 'POIN LAWAN',
              hitter === 'player' ? 'Pukulan tepat di dalam garis' : 'Jatuh di area Anda',
            );
          } else {
            const winner: Side = hitter === 'player' ? 'ai' : 'player';
            this.awardPoint(winner, 'KELUAR!', 'Shuttlecock melewati garis lapangan');
          }
        }
        return;
      }
    }

    // Update incoming landing indicator ring for the player
    if (this.phase === 'rally' && this.lastHitter === 'ai' && this.svz > 0) {
      this.landingRing.visible = true;
      this.landingRing.position.set(this.predictedLand.x, 0.038, this.predictedLand.z);
      const pulse = 0.92 + Math.sin(this.elapsedTime * 10) * 0.08;
      this.landingRing.scale.setScalar(pulse);

      // Vertical drop guide when shuttle is high in the air
      if (this.sy > 0.65) {
        this.landingDropLine.visible = true;
        const pos = this.landingDropLine.geometry.attributes
          .position as THREE.BufferAttribute;
        pos.setXYZ(0, this.sx, 0.04, this.sz);
        pos.setXYZ(1, this.sx, this.sy, this.sz);
        pos.needsUpdate = true;
      } else {
        this.landingDropLine.visible = false;
      }
    } else {
      this.landingRing.visible = false;
      this.landingDropLine.visible = false;
    }

    // Refresh shuttle trail buffer
    this.trailTick += 1;
    if (this.trailTick % 1 === 0) {
      for (let i = this.trailPositions.length - 1; i > 0; i--) {
        this.trailPositions[i].x = this.trailPositions[i - 1].x;
        this.trailPositions[i].y = this.trailPositions[i - 1].y;
        this.trailPositions[i].z = this.trailPositions[i - 1].z;
        this.trailPositions[i].active = this.trailPositions[i - 1].active;
      }
      this.trailPositions[0].x = this.sx;
      this.trailPositions[0].y = this.sy;
      this.trailPositions[0].z = this.sz;
      this.trailPositions[0].active = true;
    }
  }

  private clearTrail(): void {
    for (let i = 0; i < this.trailPositions.length; i++) {
      this.trailPositions[i].active = false;
      this.trailMeshes[i].visible = false;
    }
  }

  private updateTrail(_dt: number): void {
    const showCount = this.isSmashFlight ? 16 : 9;
    const baseColor = this.isSmashFlight ? 0xf97316 : 0xfef3c7;
    for (let i = 0; i < this.trailMeshes.length; i++) {
      const m = this.trailMeshes[i];
      const pt = this.trailPositions[i];
      if (!this.shuttleActive || !pt.active || i >= showCount) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(pt.x, pt.y, pt.z);
      const frac = 1 - i / showCount;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i < 4 && this.isSmashFlight ? 0xfef08a : baseColor);
      mat.opacity = frac * (this.isSmashFlight ? 0.78 : 0.34);
      m.scale.setScalar(frac * (this.isSmashFlight ? 1.55 : 0.85));
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life > 0) continue;
      p.life = 0.28 + Math.random() * 0.2;
      p.maxLife = p.life;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 1;
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.8;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.2 + Math.random() * 2.8;
      p.vz = Math.sin(ang) * spd;
      spawned++;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 8 * dt;
      p.mesh.rotation.y += 6 * dt;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = p.life / p.maxLife;
    }
  }

  private triggerSwingAnim(actor: ActorState, type: ShotType): void {
    actor.swingType = type;
    actor.swingDuration =
      type === 'smash'
        ? 0.36
        : type === 'clear'
          ? 0.42
          : type === 'drop'
            ? 0.32
            : type === 'serve'
              ? 0.34
              : 0.35;
    actor.swingTimer = actor.swingDuration;

    // Trigger dynamic badminton lunge when striking low/forward or hitting fast
    const spd = Math.hypot(actor.vx, actor.vz);
    if (actor.y <= 0.08 && (type === 'drop' || spd > 2.8)) {
      actor.lungeTimer = 0.36;
      const dirLen = spd > 0.4 ? spd : 1;
      actor.lungeDirX = spd > 0.4 ? actor.vx / dirLen : 0;
      actor.lungeDirZ = spd > 0.4 ? actor.vz / dirLen : actor.facingY === 0 ? -1 : 1;
    }
    if (type === 'smash' && actor.y <= 0.08) {
      actor.squashY = 0.9;
    }
  }

  private updateActorAnimation(actor: ActorState, dt: number): void {
    const r = actor.rig;
    const speed = Math.hypot(actor.vx, actor.vz);
    const isPlayer = actor.facingY === 0;

    // Convert world velocity into actor's local facing frame (+localX right, -localZ forward)
    const localVx = isPlayer ? actor.vx : -actor.vx;
    const localVz = isPlayer ? actor.vz : -actor.vz;

    // 1. Dynamic hip yaw smoothly angles into lateral/diagonal sprint while keeping court awareness
    const travelYawOffset =
      speed > 0.65
        ? THREE.MathUtils.clamp(-localVx * 0.095, -0.52, 0.52)
        : 0;
    // Slight athletic side-on stance during idle/ready so chest faces shuttle cleanly
    const readyStanceOffset = isPlayer ? -0.14 : 0.14;
    const targetYaw =
      actor.facingY + (speed > 0.65 ? travelYawOffset : readyStanceOffset);
    actor.bodyYaw = THREE.MathUtils.damp(actor.bodyYaw, targetYaw, 11, dt);

    // Squash & stretch elastic spring recovery
    actor.squashY = THREE.MathUtils.damp(actor.squashY, 1.0, 14, dt);
    const invXZ = 1 / Math.sqrt(Math.max(0.75, actor.squashY));
    r.root.position.set(actor.x, actor.y, actor.z);
    r.root.rotation.y = actor.bodyYaw;
    r.root.scale.set(invXZ, actor.squashY, invXZ);

    // Grounded contact shadow responds crisply to jumps
    r.shadow.position.set(actor.x, 0.032, actor.z);
    const shScale = Math.max(0.52, 1.05 - actor.y * 0.28);
    r.shadow.scale.setScalar(shScale);
    (r.shadow.material as THREE.MeshBasicMaterial).opacity =
      0.56 * Math.max(0.32, 1 - actor.y * 0.34);

    // Advance stride / ready-bounce phase scaled smoothly to actual ground speed
    const freq = speed > 0.4 ? 6.5 + speed * 1.65 : 4.2;
    actor.animPhase += dt * freq;

    // Decay lunge timer
    if (actor.lungeTimer > 0) actor.lungeTimer = Math.max(0, actor.lungeTimer - dt);
    const lungeBlend =
      actor.lungeTimer > 0
        ? Math.sin(Math.min(1, actor.lungeTimer / 0.36) * Math.PI)
        : 0;

    // 2. Pelvis height, bounce, athletic ready crouch & lunge drop
    const baseHipY = 0.87; // athletic slightly bent-knee baseline (never stiff locked legs!)
    if (actor.celebrateTimer > 0) {
      actor.celebrateTimer -= dt;
      const bounce = Math.abs(Math.sin(actor.celebrateTimer * 10.5)) * 0.16;
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.9 + bounce, 18, dt);
    } else if (actor.y > 0.06) {
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.94, 14, dt);
    } else if (lungeBlend > 0.05) {
      r.body.position.y = THREE.MathUtils.damp(
        r.body.position.y,
        baseHipY - lungeBlend * 0.19,
        16,
        dt,
      );
    } else if (speed > 0.4) {
      const bob = Math.abs(Math.sin(actor.animPhase)) * Math.min(0.068, speed * 0.011);
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, baseHipY + bob - 0.02, 16, dt);
    } else {
      // Split-step athletic ready bounce
      const readyHop = Math.abs(Math.sin(actor.animPhase * 0.85)) * 0.022;
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, baseHipY + readyHop, 12, dt);
    }

    // 3. Pelvis lean & twist into movement
    const leanFwdTarget = THREE.MathUtils.clamp(localVz * 0.048, -0.28, 0.2);
    const leanSideTarget = THREE.MathUtils.clamp(-localVx * 0.052, -0.24, 0.24);
    r.body.rotation.x = THREE.MathUtils.damp(
      r.body.rotation.x,
      leanFwdTarget - 0.1 - lungeBlend * 0.12,
      13,
      dt,
    );
    r.body.rotation.z = THREE.MathUtils.damp(
      r.body.rotation.z,
      leanSideTarget,
      13,
      dt,
    );

    // 4. Leg & Ankle Footwork (supports sprint, side-shuffle, lunge & airborne scissor jump!)
    const isMoving = speed > 0.4;
    const isSideShuffle = isMoving && Math.abs(localVx) > Math.abs(localVz) * 1.15;
    const strideAmp = Math.min(1, speed / 5.2) * 0.78;
    const sinP = Math.sin(actor.animPhase);
    const cosP = Math.cos(actor.animPhase);

    if (actor.y > 0.08) {
      // Dynamic jump-smash scissor kick arch
      const rising = actor.vy > 0;
      const tL = rising ? -0.58 : -0.22;
      const tR = rising ? 0.34 : -0.56;
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, tL, 14, dt);
      r.leftLeg.rotation.z = THREE.MathUtils.damp(r.leftLeg.rotation.z, -0.1, 12, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, rising ? 0.92 : 0.68, 14, dt);
      r.leftAnkle.rotation.x = THREE.MathUtils.damp(r.leftAnkle.rotation.x, 0.32, 12, dt);

      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, tR, 14, dt);
      r.rightLeg.rotation.z = THREE.MathUtils.damp(r.rightLeg.rotation.z, 0.1, 12, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, rising ? 0.85 : 0.62, 14, dt);
      r.rightAnkle.rotation.x = THREE.MathUtils.damp(r.rightAnkle.rotation.x, 0.36, 12, dt);
    } else if (lungeBlend > 0.12) {
      // Deep pro badminton lunge: right leg steps forward bent, left leg trails behind straight!
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.88 * lungeBlend, 16, dt);
      r.rightLeg.rotation.z = THREE.MathUtils.damp(r.rightLeg.rotation.z, 0.14 * lungeBlend, 14, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, 1.02 * lungeBlend, 16, dt);
      r.rightAnkle.rotation.x = THREE.MathUtils.damp(r.rightAnkle.rotation.x, -0.18 * lungeBlend, 14, dt);

      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0.56 * lungeBlend, 16, dt);
      r.leftLeg.rotation.z = THREE.MathUtils.damp(r.leftLeg.rotation.z, -0.16 * lungeBlend, 14, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, 0.25 * lungeBlend, 16, dt);
      r.leftAnkle.rotation.x = THREE.MathUtils.damp(r.leftAnkle.rotation.x, 0.24 * lungeBlend, 14, dt);
    } else if (isSideShuffle) {
      // Springy lateral crab-step footwork
      const spread = 0.22 + Math.abs(sinP) * strideAmp * 0.38;
      r.leftLeg.rotation.z = THREE.MathUtils.damp(r.leftLeg.rotation.z, -spread, 16, dt);
      r.rightLeg.rotation.z = THREE.MathUtils.damp(r.rightLeg.rotation.z, spread, 16, dt);
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, -0.28 + cosP * 0.14, 16, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.28 - cosP * 0.14, 16, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, 0.56, 16, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, 0.56, 16, dt);
      r.leftAnkle.rotation.x = THREE.MathUtils.damp(r.leftAnkle.rotation.x, -0.18, 14, dt);
      r.rightAnkle.rotation.x = THREE.MathUtils.damp(r.rightAnkle.rotation.x, -0.18, 14, dt);
    } else if (isMoving) {
      // Energetic forward/back sprint stride with heel-to-toe knee lift
      const dirSign = localVz <= 0.1 ? 1 : -1;
      const swing = sinP * strideAmp * dirSign;
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, swing - 0.1, 18, dt);
      r.leftLeg.rotation.z = THREE.MathUtils.damp(r.leftLeg.rotation.z, -0.05, 14, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(
        r.leftShin.rotation.x,
        Math.max(0.18, -sinP * dirSign * 0.85 + 0.28),
        18,
        dt,
      );
      r.leftAnkle.rotation.x = THREE.MathUtils.damp(
        r.leftAnkle.rotation.x,
        cosP * 0.22 - 0.08,
        16,
        dt,
      );

      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -swing - 0.1, 18, dt);
      r.rightLeg.rotation.z = THREE.MathUtils.damp(r.rightLeg.rotation.z, 0.05, 14, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(
        r.rightShin.rotation.x,
        Math.max(0.18, sinP * dirSign * 0.85 + 0.28),
        18,
        dt,
      );
      r.rightAnkle.rotation.x = THREE.MathUtils.damp(
        r.rightAnkle.rotation.x,
        -cosP * 0.22 - 0.08,
        16,
        dt,
      );
    } else {
      // Athletic ready stance (knees bent wide, heels lightly lifted, ready to explode!)
      const pulse = Math.abs(Math.sin(actor.animPhase * 0.85));
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, -0.26 - pulse * 0.06, 12, dt);
      r.leftLeg.rotation.z = THREE.MathUtils.damp(r.leftLeg.rotation.z, -0.14, 12, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, 0.52 + pulse * 0.1, 12, dt);
      r.leftAnkle.rotation.x = THREE.MathUtils.damp(r.leftAnkle.rotation.x, -0.22, 12, dt);

      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.22 - pulse * 0.06, 12, dt);
      r.rightLeg.rotation.z = THREE.MathUtils.damp(r.rightLeg.rotation.z, 0.14, 12, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, 0.48 + pulse * 0.1, 12, dt);
      r.rightAnkle.rotation.x = THREE.MathUtils.damp(r.rightAnkle.rotation.x, -0.2, 12, dt);
    }

    // 5. Independent Chest Twist + 3-Phase Explosive Arm/Wrist Swing + Swoosh Arc
    const arcMat = r.swingArc.material as THREE.MeshBasicMaterial;
    if (actor.swingTimer > 0) {
      actor.swingTimer = Math.max(0, actor.swingTimer - dt);
      const u = 1 - actor.swingTimer / actor.swingDuration; // 0 -> 1

      // 3-phase curve: 0..0.22 windup coil, 0.22..0.52 explosive snap, 0.52..1.0 follow-through
      let k = 0;
      let arcOpacity = 0;
      if (u < 0.22) {
        const w = u / 0.22;
        k = -0.35 * Math.sin(w * Math.PI * 0.5);
      } else if (u < 0.52) {
        const s = (u - 0.22) / 0.3;
        // Fast ease-out cubic snap
        k = THREE.MathUtils.lerp(-0.35, 1.0, 1 - Math.pow(1 - s, 3));
        arcOpacity = Math.sin(s * Math.PI) * (actor.swingType === 'smash' ? 0.86 : 0.48);
      } else {
        const f = (u - 0.52) / 0.48;
        k = THREE.MathUtils.lerp(1.0, 0.82, f);
        arcOpacity = Math.max(0, (1 - f * 1.4) * 0.28);
      }

      if (actor.swingType === 'smash' || actor.swingType === 'clear') {
        const isSmash = actor.swingType === 'smash';
        // Deep shoulder coil back -> whip over top -> chest snaps forward
        const chestTwist = THREE.MathUtils.lerp(-0.55, 0.48, Math.max(0, Math.min(1, (k + 0.35) / 1.35)));
        const chestArch = isSmash
          ? THREE.MathUtils.lerp(-0.38, 0.32, Math.max(0, Math.min(1, (k + 0.35) / 1.35)))
          : THREE.MathUtils.lerp(-0.28, 0.14, Math.max(0, Math.min(1, (k + 0.35) / 1.35)));
        r.chest.rotation.set(chestArch, chestTwist, -0.14 * (1 - k));

        r.rightArm.rotation.set(
          THREE.MathUtils.lerp(-2.75, 0.88, Math.max(0, Math.min(1, (k + 0.35) / 1.35))),
          -0.18,
          THREE.MathUtils.lerp(0.55, -0.25, Math.max(0, k)),
        );
        r.rightForeArm.rotation.set(
          THREE.MathUtils.lerp(-1.2, -0.08, Math.max(0, Math.min(1, (k + 0.35) / 1.35))),
          0,
          0,
        );
        // Snappy badminton wrist pronation!
        r.wrist.rotation.set(
          THREE.MathUtils.lerp(-0.55, 0.65, Math.max(0, k)),
          0,
          0,
        );
        r.leftArm.rotation.set(
          THREE.MathUtils.lerp(-1.15, 0.48, Math.max(0, k)),
          0.18,
          -0.52,
        );
        r.leftForeArm.rotation.set(-0.45, 0, 0);

        r.swingArc.rotation.set(0.15, Math.PI / 2, THREE.MathUtils.lerp(1.4, -0.9, u));
        r.swingArc.position.set(0.24, 0.42, -0.18);
        arcMat.color.setHex(isSmash ? 0xf97316 : 0xfef08a);
        r.swingArc.scale.setScalar(isSmash ? 1.28 : 1.0);
      } else if (actor.swingType === 'backhand') {
        const p = Math.max(0, Math.min(1, (k + 0.35) / 1.35));
        r.chest.rotation.set(-0.18, THREE.MathUtils.lerp(0.62, -0.58, p), 0.1);
        r.rightArm.rotation.set(
          THREE.MathUtils.lerp(-0.55, -1.35, p),
          THREE.MathUtils.lerp(-1.15, 1.05, p),
          -0.38,
        );
        r.rightForeArm.rotation.set(-0.55 + p * 0.42, 0, 0);
        r.wrist.rotation.set(0, THREE.MathUtils.lerp(-0.45, 0.58, p), 0);
        r.leftArm.rotation.set(-0.32, 0, -0.68);
        r.leftForeArm.rotation.set(-0.35, 0, 0);

        r.swingArc.rotation.set(Math.PI / 2.2, 0.15, THREE.MathUtils.lerp(2.0, -0.6, u));
        r.swingArc.position.set(0.0, 0.25, -0.25);
        arcMat.color.setHex(0x38bdf8);
        r.swingArc.scale.setScalar(0.95);
      } else if (actor.swingType === 'drop') {
        const p = Math.max(0, Math.min(1, (k + 0.35) / 1.35));
        r.chest.rotation.set(-0.22 - lungeBlend * 0.16, THREE.MathUtils.lerp(-0.26, 0.12, p), -0.06);
        r.rightArm.rotation.set(THREE.MathUtils.lerp(-1.45, -0.52, p), 0.12, 0.22);
        r.rightForeArm.rotation.set(-0.45, 0, 0);
        r.wrist.rotation.set(THREE.MathUtils.lerp(-0.25, 0.22, p), 0, 0);
        r.leftArm.rotation.set(0.18, 0, -0.78);
        r.leftForeArm.rotation.set(-0.22, 0, 0);
        arcOpacity *= 0.45;
        arcMat.color.setHex(0x34d399);
        r.swingArc.scale.setScalar(0.8);
      } else if (actor.swingType === 'serve') {
        const p = Math.max(0, Math.min(1, (k + 0.35) / 1.35));
        r.chest.rotation.set(-0.14, THREE.MathUtils.lerp(-0.34, 0.22, p), 0);
        r.rightArm.rotation.set(THREE.MathUtils.lerp(0.68, -0.92, p), 0.08, 0.18);
        r.rightForeArm.rotation.set(-0.38, 0, 0);
        r.wrist.rotation.set(THREE.MathUtils.lerp(-0.18, 0.32, p), 0, 0);
        r.leftArm.rotation.set(-0.68, 0.28, -0.25);
        r.leftForeArm.rotation.set(-0.45, 0, 0);
        arcOpacity *= 0.35;
        arcMat.color.setHex(0xfef3c7);
        r.swingArc.scale.setScalar(0.82);
      } else {
        // Forehand whip
        const p = Math.max(0, Math.min(1, (k + 0.35) / 1.35));
        r.chest.rotation.set(-0.16, THREE.MathUtils.lerp(-0.56, 0.48, p), -0.08);
        r.rightArm.rotation.set(
          THREE.MathUtils.lerp(-0.35, -1.55, p),
          THREE.MathUtils.lerp(1.12, -0.98, p),
          0.42,
        );
        r.rightForeArm.rotation.set(THREE.MathUtils.lerp(-0.68, -0.14, p), 0, 0);
        r.wrist.rotation.set(0, THREE.MathUtils.lerp(0.45, -0.55, p), 0);
        r.leftArm.rotation.set(-0.28, -0.12, -0.68);
        r.leftForeArm.rotation.set(-0.42, 0, 0);

        r.swingArc.rotation.set(Math.PI / 2.2, -0.18, THREE.MathUtils.lerp(-1.2, 1.4, u));
        r.swingArc.position.set(0.14, 0.26, -0.25);
        arcMat.color.setHex(0xfacc15);
        r.swingArc.scale.setScalar(1.0);
      }

      r.racket.rotation.x = -Math.PI / 2.2 + Math.sin(u * Math.PI) * 0.38;
      arcMat.opacity = arcOpacity;
      r.swingArc.visible = arcOpacity > 0.02;
    } else {
      // Smooth elastic recovery to athletic ready stance (counter-swings arms with stride!)
      const readySway = Math.sin(this.elapsedTime * 3.8 + (isPlayer ? 0 : 1.7)) * 0.05;
      const runArmSwing = isMoving && !isSideShuffle ? sinP * 0.35 : 0;

      // Subtle chest counter-rotation against hip travel yaw so shoulders stay locked toward the net
      const chestCounterY = -(actor.bodyYaw - actor.facingY) * 0.65;
      r.chest.rotation.x = THREE.MathUtils.damp(r.chest.rotation.x, -0.08 - lungeBlend * 0.1, 10, dt);
      r.chest.rotation.y = THREE.MathUtils.damp(r.chest.rotation.y, chestCounterY, 10, dt);
      r.chest.rotation.z = THREE.MathUtils.damp(r.chest.rotation.z, 0, 10, dt);

      r.rightArm.rotation.x = THREE.MathUtils.damp(
        r.rightArm.rotation.x,
        -0.68 + readySway - runArmSwing * 0.45,
        10,
        dt,
      );
      r.rightArm.rotation.y = THREE.MathUtils.damp(r.rightArm.rotation.y, 0.24, 10, dt);
      r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.34, 10, dt);
      r.rightForeArm.rotation.x = THREE.MathUtils.damp(r.rightForeArm.rotation.x, -0.68, 10, dt);
      r.wrist.rotation.x = THREE.MathUtils.damp(r.wrist.rotation.x, -0.1, 10, dt);
      r.wrist.rotation.y = THREE.MathUtils.damp(r.wrist.rotation.y, 0, 10, dt);

      r.leftArm.rotation.x = THREE.MathUtils.damp(
        r.leftArm.rotation.x,
        -0.46 - readySway + runArmSwing * 0.65,
        10,
        dt,
      );
      r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.44, 10, dt);
      r.leftForeArm.rotation.x = THREE.MathUtils.damp(r.leftForeArm.rotation.x, -0.52, 10, dt);
      r.racket.rotation.x = THREE.MathUtils.damp(r.racket.rotation.x, -Math.PI / 2.25, 10, dt);

      arcMat.opacity = 0;
      r.swingArc.visible = false;
    }

    // 6. Live Head Tracking toward the shuttlecock (makes athletes look genuinely aware!)
    const dxToShuttle = this.sx - actor.x;
    const dzToShuttle = this.sz - actor.z;
    const dyToShuttle = this.sy - (actor.y + 1.55);
    const localShuttleX = isPlayer ? dxToShuttle : -dxToShuttle;
    const localShuttleZ = isPlayer ? dzToShuttle : -dzToShuttle;
    const distXZ = Math.max(0.5, Math.hypot(localShuttleX, localShuttleZ));
    const lookYaw = THREE.MathUtils.clamp(
      Math.atan2(-localShuttleX, Math.max(0.4, -localShuttleZ)) -
        r.chest.rotation.y * 0.5,
      -0.65,
      0.65,
    );
    const lookPitch = THREE.MathUtils.clamp(Math.atan2(dyToShuttle, distXZ), -0.35, 0.58);
    r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, lookYaw, 10, dt);
    r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, lookPitch * 0.72, 10, dt);

    // 7. Secondary Motion: fluttering headband tails reacting to run speed & jump air!
    const flutter =
      Math.sin(this.elapsedTime * (8 + speed * 2.2) + (isPlayer ? 0 : 1.3)) *
      (0.08 + speed * 0.032);
    const liftBack = THREE.MathUtils.clamp(
      speed * 0.1 + Math.max(0, -actor.vy) * 0.08,
      0,
      0.95,
    );
    r.headbandTail.rotation.x = THREE.MathUtils.damp(
      r.headbandTail.rotation.x,
      0.16 + liftBack + flutter * 0.4,
      12,
      dt,
    );
    r.headbandTail.rotation.z = THREE.MathUtils.damp(
      r.headbandTail.rotation.z,
      THREE.MathUtils.clamp(localVx * 0.08, -0.45, 0.45) + flutter * 0.35,
      12,
      dt,
    );
  }

  private syncShuttleVisuals(dt: number): void {
    this.shuttleMesh.position.set(this.sx, this.sy, this.sz);
    this.shuttleShadow.position.set(this.sx, 0.035, this.sz);
    const shScale = Math.max(0.45, 1.15 - this.sy * 0.12);
    this.shuttleShadow.scale.setScalar(shScale);
    (this.shuttleShadow.material as THREE.MeshBasicMaterial).opacity =
      Math.max(0.14, 0.48 - this.sy * 0.06);

    // Orient shuttlecock cork-first (+Z) smoothly along its velocity vector + axial feather spin
    const spd = Math.hypot(this.svx, this.svy, this.svz);
    if (this.shuttleActive && spd > 0.35) {
      _velDir.set(this.svx, this.svy, this.svz).normalize();
      _targetQuat.setFromUnitVectors(_fwd, _velDir);
      this.shuttleMesh.quaternion.slerp(_targetQuat, 1 - Math.exp(-18 * dt));
      this.shuttleSpin += dt * (this.isSmashFlight ? 28 : 14);
      this.shuttleMesh.rotateZ(this.shuttleSpin * 0.04);
    } else {
      this.shuttleMesh.rotation.set(-Math.PI / 2, 0, this.elapsedTime * 1.2);
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Atmospheric slow broadcast camera pan over the live active stadium
      const angle = Math.sin(this.elapsedTime * 0.16) * 0.72;
      _camPos.set(Math.sin(angle) * 11.4, 5.2 + Math.cos(this.elapsedTime * 0.22) * 0.55, Math.cos(angle) * 10.6);
      _camTarget.set(0, 1.2, -0.6);
    } else {
      const mode = this.settings.cameraMode;
      if (mode === 'thirdperson') {
        _camPos.set(
          this.player.x * 0.46,
          4.85,
          Math.max(9.6, this.player.z + 5.75),
        );
        _camTarget.set(this.player.x * 0.28 + this.sx * 0.1, 1.05, -1.65);
      } else if (mode === 'broadcast') {
        _camPos.set(
          this.player.x * 0.22 + 0.0,
          7.6,
          12.4,
        );
        _camTarget.set(this.sx * 0.08, 0.9, -0.4);
      } else {
        // Side TV court angle
        _camPos.set(11.6, 4.45, 0.8 + this.sz * 0.16);
        _camTarget.set(0, 1.25, this.sz * 0.22);
      }
    }

    const dampK = this.phase === 'title' ? 2.4 : 5.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPos.x, dampK, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPos.y, dampK, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPos.z, dampK, dt);

    // Apply decaying smash camera shake
    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.8;
    }

    const baseFov = this.settings.cameraMode === 'side' ? 43 : 46;
    const nextFov = baseFov + this.fovKick;
    if (Math.abs(this.camera.fov - nextFov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    _lookTarget.x = THREE.MathUtils.damp(_lookTarget.x, _camTarget.x, dampK + 1.5, dt);
    _lookTarget.y = THREE.MathUtils.damp(_lookTarget.y, _camTarget.y, dampK + 1.5, dt);
    _lookTarget.z = THREE.MathUtils.damp(_lookTarget.z, _camTarget.z, dampK + 1.5, dt);
    this.camera.lookAt(_lookTarget);
  }

  private emitHud(force: boolean): void {
    if (!force && !this.hudDirty) return;
    this.hudDirty = false;
    this.lastHudEmitTime = this.elapsedTime;

    const canHit =
      this.phase === 'rally' &&
      this.shuttleActive &&
      this.lastHitter === 'ai' &&
      this.sz >= -0.15 &&
      Math.hypot(this.sx - this.player.x, this.sz - this.player.z) <=
        RULES.playerReachXZ + 0.35;

    this.onHudUpdate({
      phase: this.phase,
      playerScore: this.playerScore,
      aiScore: this.aiScore,
      server: this.server,
      serviceCourtRight: this.serveRightCourt,
      rallyCount: this.rallyCount,
      matchPointSide: this.getMatchPointSide(),
      isDeuce: this.playerScore >= 20 && this.playerScore === this.aiScore,
      lastShotType: this.lastShotType,
      lastShotSpeedKmh: this.lastShotSpeedKmh,
      canHitShuttle: canHit,
      isServeWait: this.phase === 'serving',
      playerServing: this.phase === 'serving' && this.server === 'player',
      winner: this.winner,
      callout: this.callout,
      matchStats: { ...this.matchStats },
      settings: { ...this.settings },
      careerStats: { ...this.careerStats },
      isTouchDevice: this.isTouchDevice,
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    document.removeEventListener('fullscreenchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        this.handleContextLost,
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored,
      );
      this.renderer.domElement.parentNode?.removeChild(this.renderer.domElement);
    }

    this.arena?.disposables.forEach((d) => d.dispose());
    this.arena?.courtTexture.dispose();
    this.renderer?.dispose();
    this.audio.dispose();
  }
}
