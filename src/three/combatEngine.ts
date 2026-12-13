import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { getFighterById, getOutfitById } from '../data/gameData';
import { getTechniqueById, WRESTLING_TECHNIQUES } from '../data/wrestlingTechniques';
import {
  ArenaId,
  CombatActionType,
  CombatCallout,
  CombatSnapshot,
  Difficulty,
  FighterConfig,
  GameMode,
  InspectorViewMode,
  MatchResult,
  OnlineCombatState,
  OnlineGuestInput,
  OnlineRole,
  WrestlingTechniqueConfig,
  WrestlingTechniqueId,
} from '../types/game';
import { ArenaSceneHandle, buildArenaEnvironment, MAT_RADIUS } from './arenaBuilder';
import { createWrestlerRig, WrestlerRig } from './wrestlerModel';

export type EngineCameraMode =
  | 'title'
  | 'pedestal'
  | 'arena_preview'
  | 'vs'
  | 'combat'
  | 'training'
  | 'result';

interface ActorState {
  slot: 1 | 2;
  config: FighterConfig;
  rig: WrestlerRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  balance: number;
  maxBalance: number;
  usul: number;
  score: number;
  roundsWon: number;
  action: CombatActionType;
  actionTimer: number;
  actionDuration: number;
  hitApplied: boolean;
  hitFlash: number;
  invulnTimer: number;
  stunTimer: number;
  groundedTimer: number;
  aiCooldown: number;
  aiStrafeDir: number;
  aiStrafeTimer: number;
  aiLastTechniques: WrestlingTechniqueId[];
}

interface ThrowSequence {
  attackerSlot: 1 | 2;
  defenderSlot: 1 | 2;
  technique: WrestlingTechniqueConfig;
  elapsed: number;
  duration: number;
  startAttackerX: number;
  startAttackerZ: number;
  startDefenderX: number;
  startDefenderZ: number;
  anchorYaw: number;
  committed: boolean;
  impacted: boolean;
}

interface GrappleSession {
  initiatorSlot: 1 | 2;
  gripSide: 'left' | 'right';
  timer: number;
  maxDuration: number;
  aiDecideTimer: number;
  aiCounterAttempted: boolean;
  activeThrow: ThrowSequence | null;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface CombatCallbacks {
  onSnapshot: (snap: CombatSnapshot) => void;
  onCallout: (callout: CombatCallout) => void;
  onMatchEnd: (result: MatchResult) => void;
  onHostSyncState?: (state: Omit<OnlineCombatState, 'seq'>) => void;
  onGuestSendInput?: (input: {
    moveX: number;
    moveZ: number;
    action: CombatActionType | '';
    techniqueId: WrestlingTechniqueId | '';
    actionSeq: number;
    immediate?: boolean;
  }) => void;
}

// Pre-allocated math helpers (zero GC in loop)
const _camPosTarget = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const GRAVITY = 17.5;
const CLINCH_DISTANCE = 0.60;

function detectSoftwareWebGL(): boolean {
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

function clampToMat(x: number, z: number): [number, number] {
  const d = Math.hypot(x, z);
  if (d > MAT_RADIUS) {
    const s = MAT_RADIUS / d;
    return [x * s, z * s];
  }
  return [x, z];
}

export class KuresEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private resizeObserver: ResizeObserver | null = null;
  private anisotropy: number;

  private arenaHandle: ArenaSceneHandle | null = null;
  private currentArenaId: ArenaId = 'sport_zali';

  private pedestalGroup: THREE.Group;
  private pedestalMesh: THREE.Mesh;

  private p1: ActorState | null = null;
  private p2: ActorState | null = null;

  private particles: Particle[] = [];
  private particleGeo: THREE.SphereGeometry;
  private particleMatDust: THREE.MeshBasicMaterial;
  private particleMatGold: THREE.MeshBasicMaterial;

  private telegraphRing: THREE.Mesh;
  private telegraphMat: THREE.MeshBasicMaterial;
  private impactRing: THREE.Mesh;
  private impactRingMat: THREE.MeshBasicMaterial;
  private impactRingTimer = 0;

  private cameraMode: EngineCameraMode = 'title';
  private gameMode: GameMode = 'ai';
  private onlineRole: OnlineRole = 'none';
  private difficulty: Difficulty = 'medium';
  private roundSeconds = 120;

  // Online multiplayer sync state
  private remoteMoveVec = { x: 0, z: 0 };
  private lastRemoteActionSeq = 0;
  private guestSelectedTechniqueId: WrestlingTechniqueId = 'belidan_oshirish';
  private guestInputActionSeq = 0;
  private lastGuestInputPush = 0;
  private lastHostSyncPush = 0;
  private onlineLastSentMove = { x: 0, z: 0 };
  private onlineEventSeq = 0;
  private lastOnlineEvent = {
    seq: 0,
    kind: '',
    text: '',
    sub: '',
    color: '',
    x: 0,
    z: 0,
  };
  private lastGuestHandledEventSeq = 0;
  private guestMatchEnded = false;
  private onlineGuestTarget: {
    p1X: number;
    p1Y: number;
    p1Z: number;
    p1Yaw: number;
    p2X: number;
    p2Y: number;
    p2Z: number;
    p2Yaw: number;
  } | null = null;

  // Model Sheet Inspector state
  private inspectorView: InspectorViewMode = 'free';
  private inspectorAnim: CombatActionType | 'hero' = 'hero';
  private inspectorWireframe = false;
  private inspectorLoopTimer = 0;

  // Match simulation state
  private phase: 'intro' | 'fighting' | 'round_end' | 'match_end' = 'intro';
  private phaseTimer = 0;
  private round = 1;
  private maxRounds = 3;
  private timeRemaining = 120;
  private paused = false;
  private bannerText: string | null = null;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private throwCamZoom = 0;
  private isTrainingMode = false;
  private trainingTimeScale: 0.5 | 1 = 1;

  // Synchronized Grappling & Selected Technique
  private grapple: GrappleSession | null = null;
  private selectedTechniqueId: WrestlingTechniqueId = 'belidan_oshirish';

  // Match telemetry
  private matchElapsed = 0;
  private totalStrikesLanded = 0;
  private totalGrapplesLanded = 0;
  private totalThrowsLanded = 0;
  private lastWinnerSlot: 1 | 2 = 1;

  // Input state
  private heldKeys = new Set<string>();
  private joyVec = { x: 0, y: 0 };

  private callbacks: CombatCallbacks;
  private lastHudPush = 0;
  private calloutSeq = 1;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTime = 0;

  constructor(container: HTMLElement, callbacks: CombatCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)')?.matches ||
        Math.min(window.innerWidth, window.innerHeight) < 768);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, this.isMobileDevice ? 1.5 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobileDevice
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH);

    this.anisotropy = Math.min(
      this.isMobileDevice ? 4 : 8,
      this.renderer.capabilities.getMaxAnisotropy() || 1,
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initAspect = initW / Math.max(1, initH);
    this.camera = new THREE.PerspectiveCamera(
      this.computeResponsiveFov(initAspect),
      initAspect,
      0.1,
      140,
    );
    this.camera.position.set(-0.22, 1.32, 3.92);
    _camLookCurrent.set(0.32, 0.94, -0.35);
    this.camera.lookAt(_camLookCurrent);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Pedestal for Fighter Select
    this.pedestalGroup = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.24, 32);
    const pedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.72,
      roughness: 0.28,
    });
    this.pedestalMesh = new THREE.Mesh(pedGeo, pedMat);
    this.pedestalMesh.position.y = -0.12;
    const pedRingGeo = new THREE.TorusGeometry(1.18, 0.04, 10, 36);
    const pedRingMat = new THREE.MeshStandardMaterial({
      color: '#eab349',
      metalness: 0.88,
      roughness: 0.2,
    });
    const pedRing = new THREE.Mesh(pedRingGeo, pedRingMat);
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    const pedHemi = new THREE.HemisphereLight('#e2e8f0', '#1e293b', 0.72);
    const pedKey = new THREE.DirectionalLight('#fff6eb', 2.35);
    pedKey.position.set(2.8, 3.3, 2.6);
    const pedRim = new THREE.DirectionalLight('#93c5fd', 1.45);
    pedRim.position.set(-2.4, 2.9, -2.5);
    const pedFill = new THREE.DirectionalLight('#ffe4c4', 0.54);
    pedFill.position.set(-2.4, 1.7, 2.9);
    this.pedestalGroup.add(this.pedestalMesh, pedRing, pedHemi, pedKey, pedRim, pedFill);
    this.pedestalGroup.visible = false;
    this.scene.add(this.pedestalGroup);

    // Pooled particle burst system
    this.particleGeo = new THREE.SphereGeometry(0.09, 6, 6);
    this.particleMatDust = new THREE.MeshBasicMaterial({
      color: '#e2d4b7',
      transparent: true,
      opacity: 0.75,
    });
    this.particleMatGold = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(
        this.particleGeo,
        i % 2 === 0 ? this.particleMatDust : this.particleMatGold,
      );
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
    }

    // Telegraph ring
    const teleGeo = new THREE.RingGeometry(0.65, 0.88, 28);
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.telegraphRing = new THREE.Mesh(teleGeo, this.telegraphMat);
    this.telegraphRing.rotation.x = -Math.PI / 2;
    this.telegraphRing.position.y = 0.03;
    this.telegraphRing.visible = false;
    this.scene.add(this.telegraphRing);

    // Mat throw impact shockwave ring
    const impGeo = new THREE.RingGeometry(0.35, 0.75, 36);
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.impactRing = new THREE.Mesh(impGeo, this.impactRingMat);
    this.impactRing.rotation.x = -Math.PI / 2;
    this.impactRing.position.y = 0.036;
    this.impactRing.visible = false;
    this.scene.add(this.impactRing);

    this.setArena('sport_zali');
    this.setShowcaseFighters('nuras', 'bolat', null);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private computeResponsiveFov(aspect: number): number {
    if (aspect >= 1.05) return 41;
    return THREE.MathUtils.clamp(41 + (1.05 - aspect) * 20, 41, 56);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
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
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    this.camera.fov = this.computeResponsiveFov(aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const wasHeld = this.heldKeys.has(code);
    this.heldKeys.add(code);
    if (
      (this.cameraMode !== 'combat' && this.cameraMode !== 'training') ||
      this.paused ||
      this.phase !== 'fighting' ||
      wasHeld
    ) {
      return;
    }

    const localSlot: 1 | 2 = this.onlineRole === 'guest' ? 2 : 1;

    // Local player edge-triggered combat actions
    if (code === 'KeyJ' || code === 'KeyF') this.triggerPlayerAction(localSlot, 'zarba');
    else if (code === 'KeyK' || code === 'KeyG') this.triggerPlayerAction(localSlot, 'ushlash');
    else if (code === 'KeyL' || code === 'KeyH') this.triggerPlayerAction(localSlot, 'tepish');
    else if (code === 'KeyU' || code === 'KeyR') this.triggerPlayerAction(localSlot, 'usul');
    else if (code === 'Space') {
      e.preventDefault();
      this.triggerPlayerAction(localSlot, 'qochish');
    }

    // Number keys 1..9, 0, -, = select & execute the 12 wrestling techniques
    const numMap: Record<string, WrestlingTechniqueId> = {
      Digit1: 'yelkadan_oshirish',
      Digit2: 'belidan_oshirish',
      Digit3: 'oyoqdan_chalish',
      Digit4: 'oyoqni_supurish',
      Digit5: 'kotarib_uloqtirish',
      Digit6: 'yon_tomonga',
      Digit7: 'orqaga_yiqitish',
      Digit8: 'muvozanatdan_chiqarish',
      Digit9: 'quloqdan_olish',
      Digit0: 'tizzalab_yiqitish',
      Minus: 'ichdan_chil',
      Equal: 'belbogdan_siltash',
    };
    if (numMap[code]) {
      this.triggerWrestlingTechnique(localSlot, numMap[code]);
    }

    // Player 2 in local2p mode
    if (this.gameMode === 'local2p') {
      if (code === 'Numpad1' || code === 'KeyB') this.triggerPlayerAction(2, 'zarba');
      else if (code === 'Numpad2' || code === 'KeyN') this.triggerPlayerAction(2, 'ushlash');
      else if (code === 'Numpad3' || code === 'KeyM') this.triggerPlayerAction(2, 'tepish');
      else if (code === 'Numpad4' || code === 'Comma') this.triggerPlayerAction(2, 'usul');
      else if (code === 'ShiftRight' || code === 'Enter') this.triggerPlayerAction(2, 'qochish');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  public setVirtualJoystick(x: number, y: number): void {
    this.joyVec.x = Math.max(-1, Math.min(1, x));
    this.joyVec.y = Math.max(-1, Math.min(1, y));
  }

  public applyRemoteGuestInput(input: OnlineGuestInput): void {
    if (this.onlineRole !== 'host' || this.cameraMode !== 'combat') return;
    this.remoteMoveVec.x = THREE.MathUtils.clamp(Number(input.moveX) || 0, -1, 1);
    this.remoteMoveVec.z = THREE.MathUtils.clamp(Number(input.moveZ) || 0, -1, 1);
    if (input.actionSeq > this.lastRemoteActionSeq) {
      this.lastRemoteActionSeq = input.actionSeq;
      if (input.techniqueId) {
        this.guestSelectedTechniqueId = input.techniqueId;
        this.triggerWrestlingTechnique(2, input.techniqueId);
      } else if (input.action) {
        this.triggerPlayerAction(2, input.action);
      }
    }
  }

  public applyRemoteHostState(st: OnlineCombatState): void {
    if (this.onlineRole !== 'guest' || !this.p1 || !this.p2 || this.cameraMode !== 'combat') return;

    this.round = st.round;
    this.maxRounds = st.maxRounds;
    this.timeRemaining = st.timeRemaining;
    this.phase = st.phase;
    this.bannerText = st.bannerText;
    this.selectedTechniqueId = this.selectedTechniqueId || st.selectedTech;
    this.totalStrikesLanded = st.strikesLanded;
    this.totalGrapplesLanded = st.grapplesLanded;
    this.totalThrowsLanded = st.throwsLanded;

    this.onlineGuestTarget = {
      p1X: st.p1X,
      p1Y: st.p1Y,
      p1Z: st.p1Z,
      p1Yaw: st.p1Yaw,
      p2X: st.p2X,
      p2Y: st.p2Y,
      p2Z: st.p2Z,
      p2Yaw: st.p2Yaw,
    };

    const syncActor = (
      actor: ActorState,
      hp: number,
      maxHp: number,
      stam: number,
      bal: number,
      usul: number,
      score: number,
      roundsWon: number,
      flash: number,
      action: CombatActionType,
    ) => {
      actor.hp = hp;
      actor.maxHp = maxHp;
      actor.stamina = stam;
      actor.balance = bal;
      actor.usul = usul;
      actor.score = score;
      actor.roundsWon = roundsWon;
      actor.hitFlash = flash;
      actor.rig.setHitFlash(flash);
      if (actor.action !== action) {
        actor.action = action;
        const oneShot =
          action !== 'idle' &&
          action !== 'move' &&
          action !== 'run' &&
          action !== 'grappling' &&
          action !== 'left_hand_grip' &&
          action !== 'right_hand_grip' &&
          action !== 'grounded' &&
          action !== 'victory' &&
          action !== 'defeat';
        actor.rig.playAction(action, { forceRestart: oneShot });
      }
    };

    syncActor(
      this.p1,
      st.p1Hp,
      st.p1MaxHp,
      st.p1Stam,
      st.p1Bal,
      st.p1Usul,
      st.p1Score,
      st.p1Rounds,
      st.p1Flash,
      st.p1Action,
    );
    syncActor(
      this.p2,
      st.p2Hp,
      st.p2MaxHp,
      st.p2Stam,
      st.p2Bal,
      st.p2Usul,
      st.p2Score,
      st.p2Rounds,
      st.p2Flash,
      st.p2Action,
    );

    if (st.gActive) {
      this.grapple = {
        initiatorSlot: st.gInit,
        gripSide: st.gSide,
        timer: st.gTime,
        maxDuration: st.gMaxTime || 3.6,
        aiDecideTimer: 1,
        aiCounterAttempted: true,
        activeThrow: st.gThrow && st.gTech
          ? {
              attackerSlot: st.gInit,
              defenderSlot: st.gInit === 1 ? 2 : 1,
              technique: getTechniqueById(st.gTech),
              elapsed: 0.2,
              duration: 1.0,
              startAttackerX: st.p1X,
              startAttackerZ: st.p1Z,
              startDefenderX: st.p2X,
              startDefenderZ: st.p2Z,
              anchorYaw: st.p1Yaw,
              committed: st.gCounterSlot === null,
              impacted: false,
            }
          : null,
      };
    } else {
      this.grapple = null;
    }

    if (st.lastEventSeq > this.lastGuestHandledEventSeq) {
      this.lastGuestHandledEventSeq = st.lastEventSeq;
      if (st.lastEventText) {
        this.emitCalloutWorld(
          st.lastEventX,
          1.9,
          st.lastEventZ,
          st.lastEventText,
          st.lastEventColor || '#facc15',
          st.lastEventSub || undefined,
          false,
        );
      }
      if (st.lastEventKind === 'slam') {
        soundEngine.playMatSlam();
        this.triggerImpactRing(st.lastEventX, st.lastEventZ, '#facc15');
        this.spawnBurst(st.lastEventX, 0.2, st.lastEventZ, 14, true);
        this.shakeIntensity = 0.16;
      } else if (st.lastEventKind === 'strike') {
        soundEngine.playImpact(false);
        this.spawnBurst(st.lastEventX, 1.05, st.lastEventZ, 7, false);
      } else if (st.lastEventKind === 'kick') {
        soundEngine.playImpact(true);
        this.spawnBurst(st.lastEventX, 1.05, st.lastEventZ, 12, true);
        this.shakeIntensity = 0.14;
      } else if (st.lastEventKind === 'grapple') {
        soundEngine.playGripLock();
      } else if (st.lastEventKind === 'counter' || st.lastEventKind === 'break') {
        soundEngine.playCounterClang();
      } else if (st.lastEventKind === 'gong') {
        soundEngine.playRoundGong();
      } else if (st.lastEventKind === 'victory') {
        soundEngine.playVictoryFanfare();
      }
    }

    if (st.phase === 'match_end' && st.winnerSlot && !this.guestMatchEnded) {
      this.guestMatchEnded = true;
      this.lastWinnerSlot = st.winnerSlot;
      const winner = st.winnerSlot === 1 ? this.p1 : this.p2;
      const loser = st.winnerSlot === 1 ? this.p2 : this.p1;
      const guestWon = st.winnerSlot === 2;
      this.callbacks.onMatchEnd({
        winnerSlot: st.winnerSlot,
        winnerId: winner.config.id,
        loserId: loser.config.id,
        p1Rounds: st.p1Rounds,
        p2Rounds: st.p2Rounds,
        durationSeconds: Math.max(1, Math.round(this.matchElapsed)),
        strikesLanded: st.strikesLanded,
        grapplesLanded: st.grapplesLanded,
        throwsLanded: st.throwsLanded,
        coinsEarned: guestWon ? 450 + st.throwsLanded * 45 : 130,
        gemsEarned: guestWon ? 15 : 3,
        xpEarned: guestWon ? 320 + st.throwsLanded * 20 : 115,
      });
    }

    this.pushHudSnapshot(true);
  }

  public setArena(arenaId: ArenaId): void {
    if (this.currentArenaId === arenaId && this.arenaHandle) return;
    this.currentArenaId = arenaId;
    if (this.arenaHandle) {
      this.scene.remove(this.arenaHandle.group);
      this.arenaHandle.dispose();
    }
    this.arenaHandle = buildArenaEnvironment(
      arenaId,
      this.scene,
      this.anisotropy,
      this.isSoftwareGl,
      this.isMobileDevice,
    );
    this.scene.add(this.arenaHandle.group);
  }

  private createActor(slot: 1 | 2, fighterId: string, outfitId: string | null): ActorState {
    const config = getFighterById(fighterId);
    const outfit = slot === 1 ? getOutfitById(outfitId) : null;
    const rig = createWrestlerRig(config, outfit, this.anisotropy, slot);

    if (slot === 2 && this.p1 && this.p1.config.id === config.id) {
      const p1Chapan = this.p1.config.chapanColor;
      const altChapan = p1Chapan.toLowerCase() === '#15803d' ? '#dc2626' : '#15803d';
      const altBelt = altChapan === '#dc2626' ? '#1d4ed8' : '#c81e1e';
      rig.setColors(altChapan, '#eab349', altBelt, this.anisotropy);
    }

    this.scene.add(rig.root);
    const maxHp = Math.round(100 + config.stats.chidamliq * 0.55);
    return {
      slot,
      config,
      rig,
      x: slot === 1 ? -1.8 : 1.8,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: slot === 1 ? Math.PI / 2 : -Math.PI / 2,
      hp: maxHp,
      maxHp,
      stamina: 100,
      maxStamina: 100,
      balance: 100,
      maxBalance: 100,
      usul: 40,
      score: 0,
      roundsWon: 0,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0.4,
      hitApplied: false,
      hitFlash: 0,
      invulnTimer: 0,
      stunTimer: 0,
      groundedTimer: 0,
      aiCooldown: 0.45,
      aiStrafeDir: 1,
      aiStrafeTimer: 1.2,
      aiLastTechniques: [],
    };
  }

  private clearActors(): void {
    if (this.p1) {
      this.scene.remove(this.p1.rig.root);
      this.p1.rig.dispose();
      this.p1 = null;
    }
    if (this.p2) {
      this.scene.remove(this.p2.rig.root);
      this.p2.rig.dispose();
      this.p2 = null;
    }
  }

  public setShowcaseFighters(p1Id: string, p2Id: string, equippedOutfitId: string | null): void {
    this.clearActors();
    this.p1 = this.createActor(1, p1Id, equippedOutfitId);
    this.p2 = this.createActor(2, p2Id, null);
    if (this.cameraMode === 'pedestal') {
      this.p1.rig.setWireframe(this.inspectorWireframe);
      this.p2.rig.setWireframe(this.inspectorWireframe);
    }
    this.syncShowcasePositions();
  }

  public refreshActiveRigModels(equippedOutfitId: string | null): void {
    if (!this.p1 || !this.p2) return;
    if (this.cameraMode !== 'combat') {
      this.setShowcaseFighters(this.p1.config.id, this.p2.config.id, equippedOutfitId);
      return;
    }

    for (const actor of [this.p1, this.p2]) {
      const outfit = actor.slot === 1 ? getOutfitById(equippedOutfitId) : null;
      const nextRig = createWrestlerRig(actor.config, outfit, this.anisotropy, actor.slot);
      if (actor.slot === 2 && this.p1.config.id === actor.config.id) {
        const p1Chapan = this.p1.config.chapanColor;
        const altChapan = p1Chapan.toLowerCase() === '#15803d' ? '#dc2626' : '#15803d';
        const altBelt = altChapan === '#dc2626' ? '#1d4ed8' : '#c81e1e';
        nextRig.setColors(altChapan, '#eab349', altBelt, this.anisotropy);
      }
      nextRig.root.position.set(actor.x, actor.y, actor.z);
      nextRig.root.rotation.y = actor.yaw;
      nextRig.root.visible = actor.rig.root.visible;
      nextRig.setHitFlash(actor.hitFlash);
      nextRig.playAction(actor.action, { fadeDuration: 0 });
      this.scene.add(nextRig.root);
      this.scene.remove(actor.rig.root);
      actor.rig.dispose();
      actor.rig = nextRig;
    }
  }

  public setInspectorState(
    view: InspectorViewMode,
    anim: CombatActionType | 'hero',
    wireframe: boolean,
  ): void {
    const animChanged = this.inspectorAnim !== anim;
    this.inspectorView = view;
    this.inspectorAnim = anim;
    this.inspectorWireframe = wireframe;
    if (animChanged) {
      this.inspectorLoopTimer = 0;
      if (this.p1) {
        this.p1.rig.playAction(anim, { forceRestart: true });
      }
    }
    if (this.p1) this.p1.rig.setWireframe(wireframe && this.cameraMode === 'pedestal');
    if (this.p2) this.p2.rig.setWireframe(wireframe && this.cameraMode === 'pedestal');
    this.syncShowcasePositions();
  }

  public exportActiveFighterGLB(): void {
    if (!this.p1) return;
    this.p1.rig.exportGLB(`kurash_${this.p1.config.id}`);
  }

  private syncShowcasePositions(): void {
    if (!this.p1 || !this.p2) return;
    if (this.cameraMode === 'title') {
      this.p1.rig.setWireframe(false);
      this.p2.rig.setWireframe(false);
      this.p1.rig.root.position.set(-0.88, 0, 0.22);
      this.p1.rig.root.rotation.y = 0.34;
      this.p1.rig.root.visible = true;
      this.p2.rig.root.visible = false;
      this.p1.rig.playAction('hero', { fadeDuration: 0 });
    } else if (this.cameraMode === 'pedestal') {
      this.p1.rig.setWireframe(this.inspectorWireframe);
      this.p2.rig.setWireframe(this.inspectorWireframe);
      this.p1.rig.root.visible = true;
      const isThrowPreview =
        this.inspectorAnim === 'usul' ||
        this.inspectorAnim === 'hip_throw' ||
        this.inspectorAnim === 'shoulder_throw' ||
        this.inspectorAnim === 'leg_trip' ||
        this.inspectorAnim === 'foot_sweep' ||
        this.inspectorAnim === 'lifting_throw' ||
        this.inspectorAnim === 'side_throw' ||
        this.inspectorAnim === 'backward_takedown' ||
        this.inspectorAnim === 'balance_break' ||
        this.inspectorAnim === 'ear_collar_throw' ||
        this.inspectorAnim === 'kneel_takedown' ||
        this.inspectorAnim === 'inner_reap' ||
        this.inspectorAnim === 'belt_snap_slam';
      const showPaired =
        this.inspectorAnim === 'ushlash' ||
        this.inspectorAnim === 'grappling' ||
        this.inspectorAnim === 'zarba' ||
        this.inspectorAnim === 'tepish' ||
        isThrowPreview;
      this.p2.rig.root.visible = showPaired;
      if (showPaired) {
        this.p1.rig.root.position.set(-0.42, 0, 0);
        this.p1.rig.root.rotation.y = Math.PI * 0.5;
        this.p2.rig.root.position.set(0.42, 0, 0);
        this.p2.rig.root.rotation.y = -Math.PI * 0.5;
      } else {
        this.p1.rig.root.position.set(0, 0, 0);
        if (this.inspectorView === 'front' || this.inspectorView === 'head') {
          this.p1.rig.root.rotation.y = 0;
        } else if (this.inspectorView === 'side') {
          this.p1.rig.root.rotation.y = Math.PI / 2;
        } else if (this.inspectorView === 'back') {
          this.p1.rig.root.rotation.y = Math.PI;
        }
      }
    } else if (this.cameraMode === 'arena_preview') {
      this.p1.rig.root.visible = false;
      this.p2.rig.root.visible = false;
    } else if (this.cameraMode === 'vs') {
      this.p1.rig.setWireframe(false);
      this.p2.rig.setWireframe(false);
      this.p1.rig.root.visible = true;
      this.p2.rig.root.visible = true;
      this.p1.rig.root.position.set(-1.08, 0, 0.35);
      this.p1.rig.root.rotation.y = Math.PI * 0.4;
      this.p2.rig.root.position.set(1.08, 0, 0.35);
      this.p2.rig.root.rotation.y = -Math.PI * 0.4;
    } else if (this.cameraMode === 'result') {
      this.p1.rig.setWireframe(false);
      this.p2.rig.setWireframe(false);
      const winner = this.lastWinnerSlot === 1 ? this.p1 : this.p2;
      const loser = this.lastWinnerSlot === 1 ? this.p2 : this.p1;
      winner.rig.root.visible = true;
      loser.rig.root.visible = false;
      winner.rig.root.position.set(-0.92, 0, 0.35);
      winner.rig.root.rotation.y = 0.16;
      winner.action = 'victory';
      winner.rig.playAction('victory');
    }
  }

  public setCameraMode(mode: EngineCameraMode): void {
    this.cameraMode = mode;
    this.isTrainingMode = mode === 'training';
    if (!this.isTrainingMode) {
      this.trainingTimeScale = 1;
    }
    this.pedestalGroup.visible = mode === 'pedestal';
    if (this.arenaHandle) {
      this.arenaHandle.group.visible = mode !== 'pedestal';
    }
    this.telegraphRing.visible = false;
    this.impactRing.visible = false;
    this.syncShowcasePositions();
  }

  public startTraining(params: {
    p1Id: string;
    p2Id: string;
    equippedOutfitId: string | null;
    arenaId: ArenaId;
  }): void {
    this.setArena(params.arenaId);
    this.gameMode = 'ai';
    this.onlineRole = 'none';
    this.difficulty = 'easy';
    this.roundSeconds = 999;
    this.isTrainingMode = true;
    this.trainingTimeScale = 1;

    this.setShowcaseFighters(params.p1Id, params.p2Id, params.equippedOutfitId);
    this.cameraMode = 'training';
    this.pedestalGroup.visible = false;
    if (this.arenaHandle) this.arenaHandle.group.visible = true;

    this.round = 1;
    this.maxRounds = 1;
    this.paused = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.throwCamZoom = 0;
    this.grapple = null;
    this.matchElapsed = 0;

    this.resetTrainingPositions();
  }

  public setTrainingSpeed(scale: 0.5 | 1): void {
    this.trainingTimeScale = scale;
  }

  public resetTrainingPositions(): void {
    if (!this.p1 || !this.p2) return;
    this.grapple = null;
    this.throwCamZoom = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.impactRing.visible = false;
    this.telegraphRing.visible = false;

    for (const [actor, x, yaw] of [
      [this.p1, -0.82, Math.PI / 2],
      [this.p2, 0.82, -Math.PI / 2],
    ] as const) {
      actor.x = x;
      actor.y = 0;
      actor.z = 0;
      actor.vx = 0;
      actor.vy = 0;
      actor.vz = 0;
      actor.yaw = yaw;
      actor.hp = actor.maxHp;
      actor.stamina = actor.maxStamina;
      actor.balance = actor.maxBalance;
      actor.usul = 100;
      actor.score = 0;
      actor.roundsWon = 0;
      actor.action = 'idle';
      actor.actionTimer = 0;
      actor.stunTimer = 0;
      actor.groundedTimer = 0;
      actor.invulnTimer = 0;
      actor.hitFlash = 0;
      actor.rig.setHitFlash(0);
      actor.rig.root.position.set(x, 0, 0);
      actor.rig.root.rotation.y = yaw;
      actor.rig.playAction('idle', { forceRestart: true, fadeDuration: 0.08 });
    }

    this.timeRemaining = 999;
    this.phase = 'fighting';
    this.phaseTimer = 0;
    this.bannerText = null;
    this.pushHudSnapshot(true);
  }

  public triggerTrainingDemo(
    target: WrestlingTechniqueId | 'siltash' | 'chalish' | 'ushlash',
  ): boolean {
    if (!this.isTrainingMode || !this.p1 || !this.p2) return false;
    this.paused = false;
    this.grapple = null;
    this.hitstopTimer = 0;
    this.throwCamZoom = 0;
    this.impactRing.visible = false;
    this.telegraphRing.visible = false;

    // Position both wrestlers face-to-face at arena center so every throw lands cleanly on the mat
    this.p1.x = -0.34;
    this.p1.y = 0;
    this.p1.z = 0;
    this.p1.vx = 0;
    this.p1.vz = 0;
    this.p1.vy = 0;
    this.p1.yaw = Math.PI / 2;
    this.p1.hp = this.p1.maxHp;
    this.p1.stamina = this.p1.maxStamina;
    this.p1.balance = this.p1.maxBalance;
    this.p1.usul = 100;
    this.p1.stunTimer = 0;
    this.p1.groundedTimer = 0;
    this.p1.invulnTimer = 0;
    this.p1.hitFlash = 0;
    this.p1.action = 'idle';
    this.p1.actionTimer = 0;
    this.p1.rig.setHitFlash(0);
    this.p1.rig.root.position.set(this.p1.x, 0, 0);
    this.p1.rig.root.rotation.y = this.p1.yaw;

    this.p2.x = 0.34;
    this.p2.y = 0;
    this.p2.z = 0;
    this.p2.vx = 0;
    this.p2.vz = 0;
    this.p2.vy = 0;
    this.p2.yaw = -Math.PI / 2;
    this.p2.hp = this.p2.maxHp;
    this.p2.stamina = this.p2.maxStamina;
    this.p2.balance = 42;
    this.p2.stunTimer = 0;
    this.p2.groundedTimer = 0;
    this.p2.invulnTimer = 0;
    this.p2.hitFlash = 0;
    this.p2.action = 'idle';
    this.p2.actionTimer = 0;
    this.p2.rig.setHitFlash(0);
    this.p2.rig.root.position.set(this.p2.x, 0, 0);
    this.p2.rig.root.rotation.y = this.p2.yaw;

    if (target === 'siltash') {
      this.p2.balance = 44;
      this.p2.rig.playAction('idle', { fadeDuration: 0.05 });
      const ok = this.startAction(this.p1, 'zarba');
      this.pushHudSnapshot(true);
      return ok;
    }

    if (target === 'chalish') {
      this.p2.balance = 46;
      this.p2.rig.playAction('idle', { fadeDuration: 0.05 });
      const ok = this.startAction(this.p1, 'tepish');
      this.pushHudSnapshot(true);
      return ok;
    }

    if (target === 'ushlash') {
      this.p2.balance = 80;
      this.enterGrapple(this.p1, this.p2, true);
      return true;
    }

    this.selectedTechniqueId = target;
    this.enterGrapple(this.p1, this.p2, false);
    const ok = this.triggerWrestlingTechnique(1, target);
    this.pushHudSnapshot(true);
    return ok;
  }

  public startMatch(params: {
    p1Id: string;
    p2Id: string;
    equippedOutfitId: string | null;
    arenaId: ArenaId;
    gameMode: GameMode;
    difficulty: Difficulty;
    roundSeconds: number;
    onlineRole?: OnlineRole;
  }): void {
    this.isTrainingMode = false;
    this.trainingTimeScale = 1;
    this.setArena(params.arenaId);
    this.gameMode = params.gameMode;
    this.onlineRole = params.gameMode === 'online' ? (params.onlineRole ?? 'host') : 'none';
    this.difficulty = params.difficulty;
    this.roundSeconds = params.roundSeconds;

    this.remoteMoveVec = { x: 0, z: 0 };
    this.lastRemoteActionSeq = 0;
    this.guestSelectedTechniqueId = 'belidan_oshirish';
    this.guestInputActionSeq = 0;
    this.lastGuestHandledEventSeq = 0;
    this.guestMatchEnded = false;
    this.onlineGuestTarget = null;
    this.onlineEventSeq = 0;
    this.lastOnlineEvent = { seq: 0, kind: '', text: '', sub: '', color: '', x: 0, z: 0 };

    this.setShowcaseFighters(params.p1Id, params.p2Id, params.equippedOutfitId);
    this.cameraMode = 'combat';
    this.pedestalGroup.visible = false;
    if (this.arenaHandle) this.arenaHandle.group.visible = true;

    this.round = 1;
    this.maxRounds = 3;
    this.paused = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.throwCamZoom = 0;
    this.grapple = null;
    this.matchElapsed = 0;
    this.totalStrikesLanded = 0;
    this.totalGrapplesLanded = 0;
    this.totalThrowsLanded = 0;

    if (this.p1 && this.p2) {
      this.p1.roundsWon = 0;
      this.p2.roundsWon = 0;
      this.resetRoundPositions();
    }

    this.pushHudSnapshot(true);
    if (this.onlineRole === 'host') {
      this.emitHostSyncSnapshot(true);
    }
  }

  private resetRoundPositions(): void {
    if (!this.p1 || !this.p2) return;
    this.grapple = null;
    this.throwCamZoom = 0;
    this.impactRing.visible = false;

    for (const [actor, x, yaw] of [
      [this.p1, -1.55, Math.PI / 2],
      [this.p2, 1.55, -Math.PI / 2],
    ] as const) {
      actor.x = x;
      actor.y = 0;
      actor.z = 0;
      actor.vx = 0;
      actor.vy = 0;
      actor.vz = 0;
      actor.yaw = yaw;
      actor.hp = actor.maxHp;
      actor.stamina = actor.maxStamina;
      actor.balance = actor.maxBalance;
      actor.usul = Math.max(actor.usul, 40);
      actor.score = 0;
      actor.action = 'idle';
      actor.actionTimer = 0;
      actor.stunTimer = 0;
      actor.groundedTimer = 0;
      actor.invulnTimer = 0;
      actor.hitFlash = 0;
      actor.rig.root.position.set(x, 0, 0);
      actor.rig.root.rotation.y = yaw;
      actor.rig.modelGroup.rotation.set(0, 0, 0);
    }

    this.timeRemaining = this.roundSeconds;
    this.phase = 'intro';
    this.phaseTimer = 1.35;
    this.bannerText = `RAUND ${this.round} — TAYYORLAN!`;
    soundEngine.playRoundGong();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.heldKeys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    }
    this.pushHudSnapshot(true);
  }

  public togglePaused(): boolean {
    this.setPaused(!this.paused);
    return this.paused;
  }

  public selectTechnique(id: WrestlingTechniqueId): void {
    this.selectedTechniqueId = id;
    this.pushHudSnapshot(true);
  }

  public triggerPlayerAction(slot: 1 | 2, action: CombatActionType): void {
    if (
      (this.cameraMode !== 'combat' && this.cameraMode !== 'training') ||
      this.paused ||
      this.phase !== 'fighting'
    ) {
      return;
    }

    if (this.onlineRole === 'guest') {
      const mv = this.readP1Input();
      this.guestInputActionSeq += 1;
      this.callbacks.onGuestSendInput?.({
        moveX: mv.x,
        moveZ: mv.z,
        action,
        techniqueId: '',
        actionSeq: this.guestInputActionSeq,
        immediate: true,
      });
      return;
    }

    const actor = slot === 1 ? this.p1 : this.p2;
    const opponent = slot === 1 ? this.p2 : this.p1;
    if (!actor || !opponent) return;

    // 1. Handle Counter / Grip-Break inputs during an active grapple or throw entry window!
    if (this.grapple) {
      const th = this.grapple.activeThrow;
      if (th) {
        const prog = th.elapsed / th.duration;
        if (th.defenderSlot === slot && !th.committed && prog <= th.technique.counterWindowEnd) {
          if (action === 'qochish' || action === 'ushlash') {
            this.executeGripBreak(actor, opponent);
            return;
          }
          if (action === 'usul') {
            this.executeCounterReversal(actor, opponent);
            return;
          }
        }
        return;
      }

      // Inside neutral clinch
      if (action === 'qochish') {
        this.executeGripBreak(actor, opponent);
        return;
      }
      if (action === 'ushlash') {
        if (this.grapple.initiatorSlot === slot) {
          // Switch left/right grip side inside clinch to break opponent balance
          this.switchGrappleGrip(actor, opponent);
        } else {
          this.executeGripBreak(actor, opponent);
        }
        return;
      }
      if (action === 'usul') {
        const chosen = slot === 1 ? this.selectedTechniqueId : this.guestSelectedTechniqueId;
        this.triggerWrestlingTechnique(slot, chosen);
        return;
      }
      if (action === 'zarba' || action === 'tepish') {
        // Quick close-range knee/balance snap inside clinch maps to Balance Break or Leg Trip
        this.triggerWrestlingTechnique(
          slot,
          action === 'tepish' ? 'oyoqni_supurish' : 'muvozanatdan_chiqarish',
        );
        return;
      }
      return;
    }

    // 2. Outside grapple: pressing USUL in real frontal contact range enters grapple & launches technique; otherwise step-in grab
    if (action === 'usul') {
      const dx = opponent.x - actor.x;
      const dz = opponent.z - actor.z;
      const dist = Math.hypot(dx, dz);
      const dot = (dx * Math.sin(actor.yaw) + dz * Math.cos(actor.yaw)) / Math.max(0.01, dist);
      if (opponent.groundedTimer > 0 || opponent.y >= 0.05) {
        return;
      }
      if (actor.usul < 35) {
        if (slot === 1) {
          this.emitCalloutWorld(actor.x, 1.95, actor.z, 'USUL YIG‘ILMOQDA!', '#94a3b8');
        }
        return;
      }
      // Allow crisp combo follow-up right after landing a strike or kick!
      const canComboIntoGrapple =
        (actor.action === 'zarba' || actor.action === 'tepish') &&
        actor.hitApplied &&
        actor.actionTimer >= actor.actionDuration * 0.44;
      if (dist <= 1.28 && dot >= 0.46 && (canComboIntoGrapple || actor.stunTimer <= 0)) {
        const chosen = slot === 1 ? this.selectedTechniqueId : this.guestSelectedTechniqueId;
        this.enterGrapple(actor, opponent, false);
        if (this.grapple) {
          actor.usul = Math.max(0, actor.usul - 35);
          this.triggerWrestlingTechnique(slot, chosen);
        }
        return;
      }
      // Out of real hand-to-collar contact -> perform closing ushlash step-in instead of grabbing from afar
      if (slot === 1 && dist > 1.72) {
        this.emitCalloutWorld(actor.x, 1.95, actor.z, 'YAQINROQ KELING!', '#fbbf24');
      }
      this.startAction(actor, 'ushlash');
      return;
    }

    this.startAction(actor, action);
  }

  public triggerWrestlingTechnique(slot: 1 | 2, techniqueId: WrestlingTechniqueId): boolean {
    if (
      (this.cameraMode !== 'combat' && this.cameraMode !== 'training') ||
      this.paused ||
      this.phase !== 'fighting'
    ) {
      return false;
    }

    if (this.onlineRole === 'guest') {
      this.selectedTechniqueId = techniqueId;
      const mv = this.readP1Input();
      this.guestInputActionSeq += 1;
      this.callbacks.onGuestSendInput?.({
        moveX: mv.x,
        moveZ: mv.z,
        action: 'usul',
        techniqueId,
        actionSeq: this.guestInputActionSeq,
        immediate: true,
      });
      this.pushHudSnapshot(true);
      return true;
    }

    const attacker = slot === 1 ? this.p1 : this.p2;
    const defender = slot === 1 ? this.p2 : this.p1;
    if (!attacker || !defender) return false;

    if (slot === 1) this.selectedTechniqueId = techniqueId;
    else this.guestSelectedTechniqueId = techniqueId;
    const tech = getTechniqueById(techniqueId);

    // If inside an active throw counter window as defender, pressing a technique triggers counter reversal!
    if (this.grapple?.activeThrow) {
      const th = this.grapple.activeThrow;
      const prog = th.elapsed / th.duration;
      if (th.defenderSlot === slot && !th.committed && prog <= th.technique.counterWindowEnd) {
        return this.executeCounterReversal(attacker, defender);
      }
      return false;
    }

    // If not in grapple yet, auto-clinch cleanly when within real close arm reach
    if (!this.grapple) {
      const dx = defender.x - attacker.x;
      const dz = defender.z - attacker.z;
      const dist = Math.hypot(dx, dz);
      const dot = (dx * Math.sin(attacker.yaw) + dz * Math.cos(attacker.yaw)) / Math.max(0.01, dist);
      if (dist > 1.28 || dot < 0.46 || attacker.stunTimer > 0 || defender.groundedTimer > 0) {
        return this.startAction(attacker, 'ushlash');
      }
      this.enterGrapple(attacker, defender, false);
    }

    if (!this.grapple || this.grapple.activeThrow) return false;
    if (attacker.stamina < tech.staminaCost) {
      this.emitCalloutWorld(attacker.x, 1.95, attacker.z, 'CHARCHADI!', '#94a3b8');
      return false;
    }

    attacker.stamina = Math.max(0, attacker.stamina - tech.staminaCost);
    const fatiguedScale = attacker.stamina < 25 ? 0.85 : 1.0;
    const anchorYaw = Math.atan2(defender.x - attacker.x, defender.z - attacker.z);

    this.grapple.activeThrow = {
      attackerSlot: slot,
      defenderSlot: defender.slot,
      technique: tech,
      elapsed: 0,
      duration: tech.duration / fatiguedScale,
      startAttackerX: attacker.x,
      startAttackerZ: attacker.z,
      startDefenderX: defender.x,
      startDefenderZ: defender.z,
      anchorYaw,
      committed: false,
      impacted: false,
    };

    attacker.action = tech.animClip;
    attacker.actionTimer = 0;
    attacker.actionDuration = tech.duration / fatiguedScale;
    attacker.rig.playAction(tech.animClip, { forceRestart: true, speedScale: fatiguedScale, fadeDuration: 0.08 });

    const kuzushiDur = Math.max(0.16, tech.commitTime * (tech.duration / fatiguedScale));
    const hitScale = Math.min(1.0, 0.28 / kuzushiDur);
    defender.action = 'hit';
    defender.rig.playAction('hit', { forceRestart: true, fadeDuration: 0.07, speedScale: hitScale });
    soundEngine.playWhoosh(210);
    this.pushHudSnapshot(true);
    return true;
  }

  private startAction(actor: ActorState, action: CombatActionType): boolean {
    if (actor.stunTimer > 0 || actor.groundedTimer > 0) return false;

    // Allow responsive Kurash combo chaining out of snatch-pull / ankle-sweep into Ushlash, follow-up Trip, or Dodge!
    const isNeutralState = actor.action === 'idle' || actor.action === 'move' || actor.action === 'run';
    const isHitComboCancel =
      (actor.action === 'zarba' || actor.action === 'tepish') &&
      actor.hitApplied &&
      actor.actionTimer >= actor.actionDuration * 0.44 &&
      (action === 'ushlash' ||
        action === 'qochish' ||
        (actor.action === 'zarba' && action === 'tepish') ||
        (actor.action === 'tepish' && action === 'zarba'));
    if (!isNeutralState && !isHitComboCancel) return false;

    if (action !== 'zarba' && action !== 'ushlash' && action !== 'tepish' && action !== 'qochish') {
      return false;
    }

    const costs: Record<'zarba' | 'ushlash' | 'tepish' | 'qochish', number> = {
      zarba: 10,
      ushlash: 13,
      tepish: 14,
      qochish: 13,
    };
    const cost = costs[action];
    if (actor.stamina < cost) return false;

    actor.stamina = Math.max(0, actor.stamina - cost);
    actor.action = action;
    actor.actionTimer = 0;
    actor.hitApplied = false;

    if (action === 'zarba') {
      actor.actionDuration = 0.48;
      soundEngine.playWhoosh(280);
    } else if (action === 'ushlash') {
      actor.actionDuration = 0.44;
      soundEngine.playWhoosh(250);
    } else if (action === 'tepish') {
      actor.actionDuration = 0.56;
      soundEngine.playWhoosh(220);
    } else if (action === 'qochish') {
      actor.actionDuration = 0.34;
      actor.invulnTimer = 0.28;
      // Set initial burst velocity right at dodge start for smooth exponential dash decay
      const inputVec = actor.slot === 1 ? this.readP1Input() : this.gameMode === 'local2p' ? this.readP2Input() : { x: 0, z: 0 };
      const inLen = Math.hypot(inputVec.x, inputVec.z);
      if (inLen > 0.2) {
        actor.vx = (inputVec.x / inLen) * 7.6;
        actor.vz = (inputVec.z / inLen) * 7.6;
      } else {
        const side = actor.slot === 1 ? 1 : -1;
        const fx = Math.sin(actor.yaw);
        const fz = Math.cos(actor.yaw);
        const lx = fz;
        const lz = -fx;
        actor.vx = (-fx * 0.72 + lx * side * 0.68) * 7.2;
        actor.vz = (-fz * 0.72 + lz * side * 0.68) * 7.2;
      }
      soundEngine.playWhoosh(450);
      this.spawnBurst(actor.x, 0.18, actor.z, 7, false);
    }
    actor.rig.playAction(action, { forceRestart: true, fadeDuration: 0.06 });
    return true;
  }

  private enterGrapple(attacker: ActorState, defender: ActorState, playSound = true): void {
    if (defender.invulnTimer > 0 || defender.groundedTimer > 0 || defender.y > 0.08) return;
    const gripSide: 'left' | 'right' = Math.random() < 0.5 ? 'right' : 'left';
    const aiReact = this.difficulty === 'easy' ? 0.95 : this.difficulty === 'hard' ? 0.42 : 0.68;

    this.grapple = {
      initiatorSlot: attacker.slot,
      gripSide,
      timer: 3.6,
      maxDuration: 3.6,
      aiDecideTimer: aiReact,
      aiCounterAttempted: false,
      activeThrow: null,
    };

    defender.balance = Math.max(0, defender.balance - 14);
    attacker.usul = Math.min(100, attacker.usul + 14);
    if (attacker.slot === 1) this.totalGrapplesLanded++;

    const attackerClip: CombatActionType = gripSide === 'left' ? 'left_hand_grip' : 'right_hand_grip';
    const defenderClip: CombatActionType = gripSide === 'left' ? 'right_hand_grip' : 'left_hand_grip';
    attacker.action = attackerClip;
    defender.action = defenderClip;
    attacker.rig.playAction(attackerClip, { forceRestart: true, fadeDuration: 0.14 });
    defender.rig.playAction(defenderClip, { forceRestart: true, fadeDuration: 0.14 });

    if (playSound) {
      soundEngine.playGripLock();
      this.emitCalloutWorld(
        (attacker.x + defender.x) * 0.5,
        1.92,
        (attacker.z + defender.z) * 0.5,
        'USHLASH!',
        '#fbbf24',
        'USUL TANLANG',
      );
    }
    this.pushHudSnapshot(true);
  }

  private switchGrappleGrip(attacker: ActorState, defender: ActorState): void {
    if (!this.grapple || this.grapple.activeThrow || attacker.stamina < 8) return;
    attacker.stamina = Math.max(0, attacker.stamina - 8);
    this.grapple.gripSide = this.grapple.gripSide === 'left' ? 'right' : 'left';
    this.grapple.timer = Math.min(this.grapple.maxDuration, this.grapple.timer + 0.6);
    defender.balance = Math.max(0, defender.balance - 16);

    const aClip: CombatActionType = this.grapple.gripSide === 'left' ? 'left_hand_grip' : 'right_hand_grip';
    const dClip: CombatActionType = this.grapple.gripSide === 'left' ? 'right_hand_grip' : 'left_hand_grip';
    attacker.action = aClip;
    defender.action = dClip;
    attacker.rig.playAction(aClip, { forceRestart: true });
    defender.rig.playAction(dClip, { forceRestart: true });
    soundEngine.playGripLock();
    this.emitCalloutWorld(defender.x, 1.88, defender.z, 'USHLASH O‘ZGARDI!', '#38bdf8');
  }

  private executeGripBreak(defender: ActorState, attacker: ActorState): void {
    if (!this.grapple) return;
    this.grapple = null;
    defender.stamina = Math.max(0, defender.stamina - 10);
    defender.invulnTimer = 0.25;
    defender.action = 'qochish';
    defender.actionTimer = 0;
    defender.actionDuration = 0.34;
    defender.rig.playAction('qochish', { forceRestart: true });

    attacker.stunTimer = 0.32;
    attacker.action = 'hit';
    attacker.actionTimer = 0;
    attacker.actionDuration = 0.32;
    attacker.rig.playAction('hit', { forceRestart: true });

    const dx = defender.x - attacker.x;
    const dz = defender.z - attacker.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    defender.vx = (dx / len) * 3.8;
    defender.vz = (dz / len) * 3.8;
    attacker.vx = -(dx / len) * 2.4;
    attacker.vz = -(dz / len) * 2.4;

    soundEngine.playCounterClang();
    this.emitCalloutWorld(defender.x, 1.95, defender.z, 'USHLASH BUZILDI!', '#38bdf8');
    this.pushHudSnapshot(true);
  }

  private executeCounterReversal(defender: ActorState, attacker: ActorState): boolean {
    if (!this.grapple || defender.stamina < 16) return false;
    defender.stamina = Math.max(0, defender.stamina - 16);

    const reversalTech =
      Math.random() < 0.5 ? getTechniqueById('belidan_oshirish') : getTechniqueById('oyoqdan_chalish');
    const anchorYaw = Math.atan2(attacker.x - defender.x, attacker.z - defender.z);

    this.grapple.initiatorSlot = defender.slot;
    this.grapple.activeThrow = {
      attackerSlot: defender.slot,
      defenderSlot: attacker.slot,
      technique: reversalTech,
      elapsed: reversalTech.duration * reversalTech.commitTime,
      duration: reversalTech.duration,
      startAttackerX: defender.x,
      startAttackerZ: defender.z,
      startDefenderX: attacker.x,
      startDefenderZ: attacker.z,
      anchorYaw,
      committed: true,
      impacted: false,
    };

    defender.action = reversalTech.animClip;
    defender.actionTimer = reversalTech.duration * reversalTech.commitTime;
    defender.actionDuration = reversalTech.duration;
    defender.rig.playAction(reversalTech.animClip, { forceRestart: true, fadeDuration: 0.06 });
    defender.rig.mixer.update(reversalTech.duration * reversalTech.commitTime);

    const revKakeDur = Math.max(0.18, (reversalTech.impactTime - reversalTech.commitTime) * reversalTech.duration);
    const revFallRatio = reversalTech.defenderFallClip === 'falling_forward' ? 0.76 : 0.74;
    const revFallScale = revFallRatio / revKakeDur;
    attacker.action = reversalTech.defenderFallClip;
    attacker.actionTimer = 0;
    attacker.actionDuration = 1 / revFallScale;
    attacker.rig.playAction(reversalTech.defenderFallClip, {
      forceRestart: true,
      fadeDuration: 0.06,
      speedScale: revFallScale,
    });

    soundEngine.playCounterClang();
    soundEngine.playThrowWhoosh();
    this.spawnBurst((attacker.x + defender.x) * 0.5, 1.15, (attacker.z + defender.z) * 0.5, 12, true);
    this.emitCalloutWorld(defender.x, 2.05, defender.z, 'QARSHI USUL!', '#facc15', 'QAYTARISH');
    this.pushHudSnapshot(true);
    return true;
  }

  private spawnBurst(x: number, y: number, z: number, count: number, gold: boolean): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.4;
      p.mesh.position.set(x, y, z);
      p.mesh.material = gold ? this.particleMatGold : this.particleMatDust;
      p.mesh.scale.setScalar(gold ? 1.15 : 0.9);
      p.mesh.visible = true;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.6 + Math.random() * 2.5;
      p.vz = Math.sin(angle) * spd;
      p.maxLife = 0.36 + Math.random() * 0.25;
      p.life = p.maxLife;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private triggerImpactRing(x: number, z: number, color: string): void {
    this.impactRing.visible = true;
    this.impactRing.position.set(x, 0.036, z);
    this.impactRing.scale.setScalar(0.5);
    this.impactRingMat.color.set(color);
    this.impactRingMat.opacity = 0.85;
    this.impactRingTimer = 0.42;
  }

  private emitCalloutWorld(
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    subtext?: string,
    recordForOnline = true,
  ): void {
    if (recordForOnline && this.onlineRole === 'host') {
      this.recordOnlineEvent('callout', text, subtext ?? '', color, x, z);
    }
    _projVec.set(x, y, z).project(this.camera);
    const xPct = Math.max(18, Math.min(82, (_projVec.x * 0.5 + 0.5) * 100));
    const yPct = Math.max(18, Math.min(72, (-_projVec.y * 0.5 + 0.5) * 100));
    this.callbacks.onCallout({
      id: this.calloutSeq++,
      text,
      subtext,
      color,
      xPercent: xPct,
      yPercent: yPct,
    });
  }

  private recordOnlineEvent(
    kind: string,
    text: string,
    sub: string,
    color: string,
    x: number,
    z: number,
  ): void {
    this.onlineEventSeq += 1;
    this.lastOnlineEvent = {
      seq: this.onlineEventSeq,
      kind,
      text,
      sub,
      color,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
    };
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const s = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }

    if (this.impactRingTimer > 0) {
      this.impactRingTimer -= dt;
      if (this.impactRingTimer <= 0) {
        this.impactRing.visible = false;
      } else {
        const t = 1 - this.impactRingTimer / 0.42;
        this.impactRing.scale.setScalar(0.6 + t * 2.5);
        this.impactRingMat.opacity = (1 - t) * 0.8;
      }
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.paused || this.gameMode === 'online') {
      this.elapsedTime += dt;
      if (this.arenaHandle) {
        this.arenaHandle.update(this.elapsedTime);
      }

      if (this.cameraMode === 'combat' || this.cameraMode === 'training') {
        const simDt = this.isTrainingMode ? dt * this.trainingTimeScale : dt;
        this.updateCombat(simDt);
      } else {
        this.updateShowcase(dt);
      }
      this.updateParticles(this.isTrainingMode ? dt * this.trainingTimeScale : dt);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateShowcase(dt: number): void {
    if (!this.p1 || !this.p2) return;
    if (this.cameraMode === 'pedestal') {
      const isThrowPreview =
        this.inspectorAnim === 'usul' ||
        this.inspectorAnim === 'hip_throw' ||
        this.inspectorAnim === 'shoulder_throw' ||
        this.inspectorAnim === 'leg_trip' ||
        this.inspectorAnim === 'foot_sweep' ||
        this.inspectorAnim === 'lifting_throw' ||
        this.inspectorAnim === 'side_throw' ||
        this.inspectorAnim === 'backward_takedown' ||
        this.inspectorAnim === 'balance_break' ||
        this.inspectorAnim === 'ear_collar_throw' ||
        this.inspectorAnim === 'kneel_takedown' ||
        this.inspectorAnim === 'inner_reap' ||
        this.inspectorAnim === 'belt_snap_slam';
      const showPaired =
        this.inspectorAnim === 'ushlash' ||
        this.inspectorAnim === 'grappling' ||
        this.inspectorAnim === 'zarba' ||
        this.inspectorAnim === 'tepish' ||
        isThrowPreview;
      if (this.inspectorView === 'free' && !showPaired) {
        this.p1.rig.root.rotation.y += dt * 0.65;
      }

      const pairedDefenderClip: CombatActionType =
        this.inspectorAnim === 'ushlash' || this.inspectorAnim === 'grappling'
          ? 'grappling'
          : this.inspectorAnim === 'balance_break' || this.inspectorAnim === 'zarba' || this.inspectorAnim === 'tepish'
            ? 'hit'
            : this.inspectorAnim === 'leg_trip' ||
                this.inspectorAnim === 'foot_sweep' ||
                this.inspectorAnim === 'lifting_throw' ||
                this.inspectorAnim === 'backward_takedown' ||
                this.inspectorAnim === 'kneel_takedown' ||
                this.inspectorAnim === 'inner_reap'
              ? 'falling_backward'
              : 'falling_forward';

      const isOneShot =
        this.inspectorAnim !== 'hero' &&
        this.inspectorAnim !== 'idle' &&
        this.inspectorAnim !== 'move' &&
        this.inspectorAnim !== 'run' &&
        this.inspectorAnim !== 'grappling' &&
        this.inspectorAnim !== 'victory' &&
        this.inspectorAnim !== 'defeat';

      this.inspectorLoopTimer += dt;
      if (isOneShot && this.inspectorLoopTimer > 1.45) {
        this.inspectorLoopTimer = 0;
        this.p1.rig.playAction(this.inspectorAnim, { forceRestart: true });
        if (showPaired) {
          this.p2.rig.playAction(pairedDefenderClip, { forceRestart: true });
        }
      } else {
        this.p1.rig.playAction(this.inspectorAnim);
        if (showPaired) {
          this.p2.rig.playAction(pairedDefenderClip);
        }
      }

      this.p1.rig.update(dt);
      if (showPaired) {
        this.p2.rig.update(dt);
      }
    } else if (this.cameraMode === 'title') {
      this.p1.rig.playAction('hero');
      this.p1.rig.update(dt);
    } else if (this.cameraMode === 'vs') {
      this.p1.rig.playAction('vs');
      this.p2.rig.playAction('vs');
      this.p1.rig.update(dt);
      this.p2.rig.update(dt);
    } else if (this.cameraMode === 'result') {
      const winner = this.lastWinnerSlot === 1 ? this.p1 : this.p2;
      winner.rig.playAction('victory');
      winner.rig.update(dt);
    }
  }

  private emitHostSyncSnapshot(force = false): void {
    if (this.onlineRole !== 'host' || !this.p1 || !this.p2 || !this.callbacks.onHostSyncState) return;
    if (!force && this.elapsedTime - this.lastHostSyncPush < 0.04) return;
    this.lastHostSyncPush = this.elapsedTime;

    const g = this.grapple;
    const th = g?.activeThrow ?? null;
    const inCounterWindow =
      th && !th.committed && th.elapsed / th.duration <= th.technique.counterWindowEnd;

    this.callbacks.onHostSyncState({
      round: this.round,
      maxRounds: this.maxRounds,
      timeRemaining: Math.ceil(this.timeRemaining),
      phase: this.phase,
      bannerText: this.bannerText,
      p1X: Number(this.p1.x.toFixed(3)),
      p1Y: Number(this.p1.y.toFixed(3)),
      p1Z: Number(this.p1.z.toFixed(3)),
      p1Yaw: Number(this.p1.yaw.toFixed(3)),
      p1Action: this.p1.action,
      p1Hp: Math.ceil(this.p1.hp),
      p1MaxHp: this.p1.maxHp,
      p1Stam: Math.round(this.p1.stamina),
      p1Bal: Math.round(this.p1.balance),
      p1Usul: Math.round(this.p1.usul),
      p1Score: this.p1.score,
      p1Rounds: this.p1.roundsWon,
      p1Flash: Number(this.p1.hitFlash.toFixed(2)),
      p2X: Number(this.p2.x.toFixed(3)),
      p2Y: Number(this.p2.y.toFixed(3)),
      p2Z: Number(this.p2.z.toFixed(3)),
      p2Yaw: Number(this.p2.yaw.toFixed(3)),
      p2Action: this.p2.action,
      p2Hp: Math.ceil(this.p2.hp),
      p2MaxHp: this.p2.maxHp,
      p2Stam: Math.round(this.p2.stamina),
      p2Bal: Math.round(this.p2.balance),
      p2Usul: Math.round(this.p2.usul),
      p2Score: this.p2.score,
      p2Rounds: this.p2.roundsWon,
      p2Flash: Number(this.p2.hitFlash.toFixed(2)),
      gActive: Boolean(g),
      gInit: g ? g.initiatorSlot : 1,
      gSide: g ? g.gripSide : 'right',
      gTime: g ? Math.max(0, Number(g.timer.toFixed(1))) : 0,
      gMaxTime: g ? g.maxDuration : 3.6,
      gThrow: Boolean(th),
      gTech: th ? th.technique.id : null,
      gCounterSlot: inCounterWindow ? th!.defenderSlot : null,
      gCounterTime: inCounterWindow
        ? Math.max(0, Number((th!.duration * th!.technique.counterWindowEnd - th!.elapsed).toFixed(2)))
        : 0,
      selectedTech: this.selectedTechniqueId,
      lastEventSeq: this.lastOnlineEvent.seq,
      lastEventKind: this.lastOnlineEvent.kind,
      lastEventText: this.lastOnlineEvent.text,
      lastEventSub: this.lastOnlineEvent.sub,
      lastEventColor: this.lastOnlineEvent.color,
      lastEventX: this.lastOnlineEvent.x,
      lastEventZ: this.lastOnlineEvent.z,
      winnerSlot: this.phase === 'match_end' ? this.lastWinnerSlot : null,
      strikesLanded: this.totalStrikesLanded,
      grapplesLanded: this.totalGrapplesLanded,
      throwsLanded: this.totalThrowsLanded,
    });
  }

  private updateOnlineGuest(dt: number): void {
    if (!this.p1 || !this.p2) return;
    if (this.phase === 'fighting') {
      this.matchElapsed += dt;
      const mv = this.readP1Input();
      const movedChanged =
        Math.hypot(mv.x - this.onlineLastSentMove.x, mv.z - this.onlineLastSentMove.z) > 0.08 ||
        ((mv.x === 0 && mv.z === 0) !== (this.onlineLastSentMove.x === 0 && this.onlineLastSentMove.z === 0));

      if (movedChanged || this.elapsedTime - this.lastGuestInputPush >= 0.035) {
        this.lastGuestInputPush = this.elapsedTime;
        this.onlineLastSentMove = { x: mv.x, z: mv.z };
        this.callbacks.onGuestSendInput?.({
          moveX: mv.x,
          moveZ: mv.z,
          action: '',
          techniqueId: '',
          actionSeq: this.guestInputActionSeq,
        });
      }
    }

    if (this.onlineGuestTarget) {
      const k = 1 - Math.exp(-22 * dt);
      const t = this.onlineGuestTarget;
      this.p1.x = THREE.MathUtils.lerp(this.p1.x, t.p1X, k);
      this.p1.y = THREE.MathUtils.lerp(this.p1.y, t.p1Y, k);
      this.p1.z = THREE.MathUtils.lerp(this.p1.z, t.p1Z, k);
      let dYaw1 = t.p1Yaw - this.p1.yaw;
      while (dYaw1 > Math.PI) dYaw1 -= Math.PI * 2;
      while (dYaw1 < -Math.PI) dYaw1 += Math.PI * 2;
      this.p1.yaw += dYaw1 * k;

      this.p2.x = THREE.MathUtils.lerp(this.p2.x, t.p2X, k);
      this.p2.y = THREE.MathUtils.lerp(this.p2.y, t.p2Y, k);
      this.p2.z = THREE.MathUtils.lerp(this.p2.z, t.p2Z, k);
      let dYaw2 = t.p2Yaw - this.p2.yaw;
      while (dYaw2 > Math.PI) dYaw2 -= Math.PI * 2;
      while (dYaw2 < -Math.PI) dYaw2 += Math.PI * 2;
      this.p2.yaw += dYaw2 * k;

      this.p1.rig.root.position.set(this.p1.x, this.p1.y, this.p1.z);
      this.p1.rig.root.rotation.y = this.p1.yaw;
      this.p2.rig.root.position.set(this.p2.x, this.p2.y, this.p2.z);
      this.p2.rig.root.rotation.y = this.p2.yaw;
    }

    this.p1.rig.update(dt);
    this.p2.rig.update(dt);
    this.updateTelegraphRing();

    if (this.elapsedTime - this.lastHudPush >= 0.045) {
      this.pushHudSnapshot(false);
    }
  }

  private updateCombat(dt: number): void {
    if (!this.p1 || !this.p2) return;

    if (this.onlineRole === 'guest') {
      this.updateOnlineGuest(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.6);
      return;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    this.throwCamZoom = Math.max(0, this.throwCamZoom - dt * 1.4);

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      this.p1.rig.playAction('idle');
      this.p2.rig.playAction('idle');
      this.p1.rig.update(dt);
      this.p2.rig.update(dt);
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.bannerText = 'OLG‘A!';
        this.phaseTimer = 0.7;
        this.pushHudSnapshot(true);
      }
      this.emitHostSyncSnapshot(false);
      return;
    }

    if (this.phase === 'round_end') {
      this.phaseTimer -= dt;
      this.p1.rig.playAction(this.p1.action);
      this.p2.rig.playAction(this.p2.action);
      this.p1.rig.update(dt);
      this.p2.rig.update(dt);
      if (this.phaseTimer <= 0) {
        if (this.p1.roundsWon >= 2 || this.p2.roundsWon >= 2) {
          this.finishMatch();
        } else {
          this.round += 1;
          this.resetRoundPositions();
          this.pushHudSnapshot(true);
        }
      }
      this.emitHostSyncSnapshot(false);
      return;
    }

    if (this.phase === 'match_end') {
      const winner = this.lastWinnerSlot === 1 ? this.p1 : this.p2;
      const loser = this.lastWinnerSlot === 1 ? this.p2 : this.p1;
      winner.rig.playAction('victory');
      loser.rig.playAction('defeat');
      winner.rig.update(dt);
      loser.rig.update(dt);
      this.emitHostSyncSnapshot(false);
      return;
    }

    if (this.bannerText && this.phaseTimer > 0) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.bannerText = null;
    }

    this.matchElapsed += dt;
    if (!this.isTrainingMode) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        const p1Pts = this.p1.hp / this.p1.maxHp + this.p1.score * 0.01;
        const p2Pts = this.p2.hp / this.p2.maxHp + this.p2.score * 0.01;
        this.concludeRound(p1Pts >= p2Pts ? 1 : 2, 'VAQT TUGADI!');
        return;
      }
    }

    const p1In = this.readP1Input();

    if (this.grapple) {
      this.updateGrapple(p1In.x, p1In.z, dt);
    } else {
      this.stepActor(this.p1, this.p2, p1In.x, p1In.z, dt);

      if (this.isTrainingMode) {
        this.stepTrainingPartner(this.p2, this.p1, dt);
      } else if (this.gameMode === 'local2p') {
        const p2In = this.readP2Input();
        this.stepActor(this.p2, this.p1, p2In.x, p2In.z, dt);
      } else if (this.gameMode === 'online') {
        this.stepActor(this.p2, this.p1, this.remoteMoveVec.x, this.remoteMoveVec.z, dt);
      } else {
        this.stepAi(this.p2, this.p1, dt);
      }

      this.resolveCollision(this.p1, this.p2);
    }

    this.updateTelegraphRing();

    if (this.isTrainingMode) {
      // Keep sparring actors healthy, energized, and ready for repeated technique practice
      this.p1.usul = 100;
      this.p1.stamina = Math.min(this.p1.maxStamina, this.p1.stamina + 35 * dt);
      this.p1.hp = Math.min(this.p1.maxHp, this.p1.hp + 50 * dt);
      if (this.p2.groundedTimer <= 0 && !this.grapple?.activeThrow) {
        this.p2.hp = Math.min(this.p2.maxHp, this.p2.hp + 65 * dt);
        this.p2.stamina = Math.min(this.p2.maxStamina, this.p2.stamina + 35 * dt);
      }
    } else {
      if (this.p1.hp <= 0 && !this.grapple?.activeThrow) {
        this.concludeRound(2, 'HALOL G‘ALABA!');
      } else if (this.p2.hp <= 0 && !this.grapple?.activeThrow) {
        this.concludeRound(1, 'HALOL G‘ALABA!');
      }
    }

    if (this.elapsedTime - this.lastHudPush >= 0.045) {
      this.pushHudSnapshot(false);
    }
    this.emitHostSyncSnapshot(false);
  }

  private readP1Input(): { x: number; z: number } {
    let x = this.joyVec.x;
    let z = this.joyVec.y;
    if (this.heldKeys.has('KeyA') || (this.gameMode !== 'local2p' && this.heldKeys.has('ArrowLeft'))) x -= 1;
    if (this.heldKeys.has('KeyD') || (this.gameMode !== 'local2p' && this.heldKeys.has('ArrowRight'))) x += 1;
    if (this.heldKeys.has('KeyW') || (this.gameMode !== 'local2p' && this.heldKeys.has('ArrowUp'))) z -= 1;
    if (this.heldKeys.has('KeyS') || (this.gameMode !== 'local2p' && this.heldKeys.has('ArrowDown'))) z += 1;
    return { x, z };
  }

  private readP2Input(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.heldKeys.has('ArrowLeft')) x -= 1;
    if (this.heldKeys.has('ArrowRight')) x += 1;
    if (this.heldKeys.has('ArrowUp')) z -= 1;
    if (this.heldKeys.has('ArrowDown')) z += 1;
    return { x, z };
  }

  private updateGrapple(p1InX: number, p1InZ: number, dt: number): void {
    if (!this.p1 || !this.p2 || !this.grapple) return;
    const g = this.grapple;

    // Gentle stamina & balance update while locked in clinch
    for (const actor of [this.p1, this.p2]) {
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + 4.5 * dt);
      actor.balance = Math.min(actor.maxBalance, actor.balance + 3.5 * dt);
      actor.hitFlash = Math.max(0, actor.hitFlash - dt * 5);
      actor.rig.setHitFlash(actor.hitFlash);
    }

    if (g.activeThrow) {
      const th = g.activeThrow;
      const attacker = th.attackerSlot === 1 ? this.p1 : this.p2;
      const defender = th.defenderSlot === 1 ? this.p1 : this.p2;
      const tech = th.technique;

      th.elapsed += dt;
      const prog = Math.min(1, th.elapsed / th.duration);

      // AI defender timing-based counter check during counter window (disabled in Training)
      if (
        !this.isTrainingMode &&
        (this.gameMode === 'ai' || this.gameMode === 'tournament') &&
        defender.slot === 2 &&
        !th.committed &&
        !g.aiCounterAttempted &&
        prog >= 0.1 &&
        prog <= tech.counterWindowEnd
      ) {
        g.aiCounterAttempted = true;
        const diffCounter =
          this.difficulty === 'easy' ? 0.12 : this.difficulty === 'hard' ? 0.46 : 0.26;
        const balBonus = defender.balance > tech.maxTargetBalance ? 0.18 : -0.14;
        const stamPenalty = defender.stamina < 25 ? -0.2 : 0;
        const chance = Math.max(0.04, diffCounter + balBonus + stamPenalty);
        if (Math.random() < chance) {
          if (Math.random() < 0.48 && defender.stamina >= 18) {
            this.executeCounterReversal(defender, attacker);
          } else {
            this.executeGripBreak(defender, attacker);
          }
          return;
        }
      }

      // Commit check right after counter window ends
      if (!th.committed && prog >= tech.commitTime) {
        th.committed = true;

        // Balance-based passive resistance check (disabled in Training & Balance Breaking)
        const overThreshold = defender.balance - tech.maxTargetBalance;
        if (
          !this.isTrainingMode &&
          tech.id !== 'muvozanatdan_chiqarish' &&
          overThreshold > 0 &&
          defender.stamina >= 22 &&
          Math.random() < (overThreshold / 42) * 0.58
        ) {
          defender.balance = Math.max(0, defender.balance - 24);
          defender.stamina = Math.max(0, defender.stamina - 14);
          soundEngine.playCounterClang();
          this.emitCalloutWorld(defender.x, 1.95, defender.z, 'QARSHILIK!', '#38bdf8', 'MUVOZANAT YUQORI');
          this.grapple = null;
          attacker.action = 'idle';
          defender.action = 'idle';
          attacker.vx = -Math.sin(th.anchorYaw) * 2.2;
          attacker.vz = -Math.cos(th.anchorYaw) * 2.2;
          defender.vx = Math.sin(th.anchorYaw) * 2.0;
          defender.vz = Math.cos(th.anchorYaw) * 2.0;
          this.pushHudSnapshot(true);
          return;
        }

        // Throw commits! Sync defender fall clip speed so ukemi impact hits mat cleanly at tech.impactTime
        soundEngine.playThrowWhoosh();
        this.throwCamZoom = 0.85;
        if (tech.id !== 'muvozanatdan_chiqarish') {
          const kakeDuration = Math.max(0.18, (tech.impactTime - tech.commitTime) * th.duration);
          const fallImpactRatio = tech.defenderFallClip === 'falling_forward' ? 0.76 : 0.74;
          const fallSpeedScale = fallImpactRatio / kakeDuration;
          defender.action = tech.defenderFallClip;
          defender.actionTimer = 0;
          defender.actionDuration = 1 / fallSpeedScale;
          defender.rig.playAction(tech.defenderFallClip, {
            forceRestart: true,
            fadeDuration: 0.06,
            speedScale: fallSpeedScale,
          });
        } else {
          defender.action = 'hit';
          defender.rig.playAction('hit', { forceRestart: true, fadeDuration: 0.06 });
        }
      }

      // Synchronized Kuzushi (pull-in/load) & Kake (throw arc) trajectory
      const fx = Math.sin(th.anchorYaw);
      const fz = Math.cos(th.anchorYaw);
      const lx = fz; // Character's LEFT vector perpendicular to throw axis
      const lz = -fx;

      // Technique-specific Kuzushi load pocket and attacker footwork (snug body contact)
      let pullDist = 0.34;
      let pullLeft = 0.0;
      let pullLift = 0.1;
      let attStepEnd = 0.14;
      let attSideEnd = 0.0;
      if (tech.id === 'yelkadan_oshirish') {
        pullDist = 0.24;
        pullLeft = -0.06;
        pullLift = 0.18;
        attStepEnd = 0.12;
      } else if (tech.id === 'belidan_oshirish') {
        pullDist = 0.26;
        pullLeft = -0.10;
        pullLift = 0.15;
        attStepEnd = 0.12;
      } else if (tech.id === 'oyoqdan_chalish') {
        pullDist = 0.44;
        pullLeft = 0.04;
        pullLift = 0.02;
        attStepEnd = 0.34;
        attSideEnd = -0.08;
      } else if (tech.id === 'oyoqni_supurish') {
        pullDist = 0.44;
        pullLeft = 0.06;
        pullLift = 0.02;
        attStepEnd = 0.22;
      } else if (tech.id === 'kotarib_uloqtirish') {
        pullDist = 0.40;
        pullLeft = 0.0;
        pullLift = 0.12;
        attStepEnd = 0.18;
        attSideEnd = 0.12;
      } else if (tech.id === 'yon_tomonga') {
        pullDist = 0.40;
        pullLeft = -0.10;
        pullLift = 0.08;
        attStepEnd = 0.14;
      } else if (tech.id === 'orqaga_yiqitish') {
        pullDist = 0.42;
        pullLeft = 0.0;
        pullLift = 0.02;
        attStepEnd = 0.62;
      } else if (tech.id === 'muvozanatdan_chiqarish') {
        pullDist = 0.52;
        pullLeft = 0.06;
        pullLift = 0.0;
        attStepEnd = 0.1;
      } else if (tech.id === 'quloqdan_olish') {
        pullDist = 0.25;
        pullLeft = -0.08;
        pullLift = 0.19;
        attStepEnd = 0.12;
      } else if (tech.id === 'tizzalab_yiqitish') {
        pullDist = 0.4;
        pullLeft = 0.04;
        pullLift = 0.04;
        attStepEnd = 0.54;
        attSideEnd = -0.06;
      } else if (tech.id === 'ichdan_chil') {
        pullDist = 0.44;
        pullLeft = -0.05;
        pullLift = 0.02;
        attStepEnd = 0.36;
        attSideEnd = 0.08;
      } else if (tech.id === 'belbogdan_siltash') {
        pullDist = 0.34;
        pullLeft = 0.0;
        pullLift = 0.14;
        attStepEnd = 0.16;
        attSideEnd = -0.1;
      }

      const commitX = th.startAttackerX + fx * pullDist + lx * pullLeft;
      const commitZ = th.startAttackerZ + fz * pullDist + lz * pullLeft;

      // Keep attacker aligned to throw axis; let defender add authentic throw spin in Kake
      let yawDiffA = th.anchorYaw - attacker.yaw;
      while (yawDiffA > Math.PI) yawDiffA -= Math.PI * 2;
      while (yawDiffA < -Math.PI) yawDiffA += Math.PI * 2;
      attacker.yaw += yawDiffA * (1 - Math.exp(-14 * dt));

      let yawSpinOffset = 0;

      if (!th.committed) {
        // Phase 1: Kuzushi — pull opponent snugly onto shoulder/hip/belt before committing
        const kuzU = Math.max(0, Math.min(1, prog / Math.max(0.05, tech.commitTime)));
        const kSmooth = kuzU * kuzU * (3 - 2 * kuzU);
        const attPreStep =
          (tech.id === 'oyoqdan_chalish' || tech.id === 'ichdan_chil'
            ? 0.12
            : tech.id === 'tizzalab_yiqitish'
              ? 0.16
              : 0.05) * kSmooth;
        const [ax, az] = clampToMat(th.startAttackerX + fx * attPreStep, th.startAttackerZ + fz * attPreStep);
        attacker.x = ax;
        attacker.z = az;
        attacker.y = 0;

        const [dxC, dzC] = clampToMat(
          THREE.MathUtils.lerp(th.startDefenderX, commitX, kSmooth),
          THREE.MathUtils.lerp(th.startDefenderZ, commitZ, kSmooth),
        );
        defender.x = dxC;
        defender.z = dzC;
        defender.y = pullLift * kSmooth;

        const kuzPitch =
          tech.defenderFallClip === 'falling_forward' ? 0.16 * kSmooth : -0.1 * kSmooth;
        defender.rig.modelGroup.rotation.x = THREE.MathUtils.lerp(
          defender.rig.modelGroup.rotation.x,
          kuzPitch,
          1 - Math.exp(-12 * dt),
        );
        defender.rig.modelGroup.rotation.z *= Math.exp(-12 * dt);
        attacker.rig.modelGroup.rotation.x *= Math.exp(-12 * dt);
        attacker.rig.modelGroup.rotation.z *= Math.exp(-12 * dt);
      } else if (tech.id !== 'muvozanatdan_chiqarish') {
        // Phase 2: Kake — authentic over-body Bezier trajectory
        const span = Math.max(0.05, tech.impactTime - tech.commitTime);
        const u = Math.max(0, Math.min(1, (prog - tech.commitTime) / span));
        const smoothU = u * u * (3 - 2 * u);

        const attPreStep =
          tech.id === 'oyoqdan_chalish' || tech.id === 'ichdan_chil'
            ? 0.12
            : tech.id === 'tizzalab_yiqitish'
              ? 0.16
              : 0.05;
        const attFollow = Math.sin(u * Math.PI * 0.5);
        const [ax, az] = clampToMat(
          th.startAttackerX + fx * THREE.MathUtils.lerp(attPreStep, attStepEnd, attFollow) + lx * (attSideEnd * attFollow),
          th.startAttackerZ + fz * THREE.MathUtils.lerp(attPreStep, attStepEnd, attFollow) + lz * (attSideEnd * attFollow),
        );
        attacker.x = ax;
        attacker.z = az;
        attacker.y = 0;

        const endX = th.startAttackerX + fx * tech.throwDistance + lx * tech.sideOffset;
        const endZ = th.startAttackerZ + fz * tech.throwDistance + lz * tech.sideOffset;

        let curX = endX;
        let curZ = endZ;
        let curY = 0;

        if (tech.id === 'kotarib_uloqtirish' || tech.id === 'belbogdan_siltash') {
          // Two-stage belt hoist & rotational slam (right side for Ko'tarib, sharp left snap for Siltab)
          const hoistSplit = tech.id === 'belbogdan_siltash' ? 0.38 : 0.44;
          const sideSign = tech.id === 'belbogdan_siltash' ? -1 : 1;
          if (u < hoistSplit) {
            const hU = u / hoistSplit;
            const hEase = Math.sin(hU * Math.PI * 0.5);
            const curF = THREE.MathUtils.lerp(pullDist, 0.42, hEase);
            const curL = THREE.MathUtils.lerp(pullLeft, 0.12 * sideSign, hEase);
            curX = th.startAttackerX + fx * curF + lx * curL;
            curZ = th.startAttackerZ + fz * curF + lz * curL;
            curY = THREE.MathUtils.lerp(pullLift, tech.peakHeight, hEase);
            yawSpinOffset = 0.24 * sideSign * hEase;
          } else {
            const sU = (u - hoistSplit) / (1 - hoistSplit);
            const sEase = sU * sU * (3 - 2 * sU);
            const apexX = th.startAttackerX + fx * 0.42 + lx * (0.12 * sideSign);
            const apexZ = th.startAttackerZ + fz * 0.42 + lz * (0.12 * sideSign);
            curX = THREE.MathUtils.lerp(apexX, endX, sEase) + (fx * 0.16 + lx * (0.16 * sideSign)) * Math.sin(sU * Math.PI);
            curZ = THREE.MathUtils.lerp(apexZ, endZ, sEase) + (fz * 0.16 + lz * (0.16 * sideSign)) * Math.sin(sU * Math.PI);
            curY = tech.peakHeight * Math.cos(sU * Math.PI * 0.5);
            yawSpinOffset = (0.24 + 0.82 * sEase) * sideSign;
          }
        } else if (
          tech.id === 'yelkadan_oshirish' ||
          tech.id === 'belidan_oshirish' ||
          tech.id === 'yon_tomonga' ||
          tech.id === 'quloqdan_olish'
        ) {
          // Centered quadratic Bezier arc cleanly OVER Attacker's bent back/shoulder/hip
          const ctrlX =
            tech.id === 'yelkadan_oshirish'
              ? th.startAttackerX - fx * 0.06 - lx * 0.08
              : tech.id === 'quloqdan_olish'
                ? th.startAttackerX - fx * 0.04 + lx * 0.16
                : tech.id === 'belidan_oshirish'
                  ? th.startAttackerX - fx * 0.04 - lx * 0.16
                  : th.startAttackerX + fx * 0.38 + lx * 0.36;
          const ctrlZ =
            tech.id === 'yelkadan_oshirish'
              ? th.startAttackerZ - fz * 0.06 - lz * 0.08
              : tech.id === 'quloqdan_olish'
                ? th.startAttackerZ - fz * 0.04 + lz * 0.16
                : tech.id === 'belidan_oshirish'
                  ? th.startAttackerZ - fz * 0.04 - lz * 0.16
                  : th.startAttackerZ + fz * 0.38 + lz * 0.36;
          const omt = 1 - smoothU;
          curX = omt * omt * commitX + 2 * omt * smoothU * ctrlX + smoothU * smoothU * endX;
          curZ = omt * omt * commitZ + 2 * omt * smoothU * ctrlZ + smoothU * smoothU * endZ;
          curY = THREE.MathUtils.lerp(pullLift, 0, smoothU) + Math.sin(u * Math.PI) * (tech.peakHeight - pullLift * 0.35);
          yawSpinOffset =
            tech.id === 'yelkadan_oshirish'
              ? 0.14 * smoothU
              : tech.id === 'quloqdan_olish'
                ? 0.34 * smoothU
                : tech.id === 'belidan_oshirish'
                  ? -0.26 * smoothU
                  : -0.68 * smoothU;
        } else {
          // Leg trip / Foot sweep / Backward takedown / Kneel takedown / Inner reap forward drive
          const sweepBow =
            tech.id === 'oyoqni_supurish'
              ? Math.sin(u * Math.PI) * 0.12
              : tech.id === 'ichdan_chil'
                ? Math.sin(u * Math.PI) * 0.14
                : 0;
          curX = THREE.MathUtils.lerp(commitX, endX, smoothU) + lx * sweepBow;
          curZ = THREE.MathUtils.lerp(commitZ, endZ, smoothU) + lz * sweepBow;
          curY = THREE.MathUtils.lerp(pullLift, 0, smoothU) + Math.sin(u * Math.PI) * tech.peakHeight;
          if (tech.id === 'oyoqni_supurish') {
            yawSpinOffset = 0.55 * smoothU;
          } else if (tech.id === 'oyoqdan_chalish') {
            yawSpinOffset = -0.18 * smoothU;
          } else if (tech.id === 'ichdan_chil') {
            yawSpinOffset = 0.24 * smoothU;
          } else if (tech.id === 'tizzalab_yiqitish') {
            yawSpinOffset = -0.24 * smoothU;
          }
        }

        const [dxClamped, dzClamped] = clampToMat(curX, curZ);
        defender.x = dxClamped;
        defender.z = dzClamped;
        defender.y = Math.max(0, curY);
      } else {
        // Muvozanatdan chiqarish: sharp pull-and-turn snap
        const span = Math.max(0.05, tech.impactTime - tech.commitTime);
        const u = Math.max(0, Math.min(1, (prog - tech.commitTime) / span));
        const snapEase = Math.sin(u * Math.PI * 0.5);
        const endX = th.startAttackerX + fx * tech.throwDistance + lx * tech.sideOffset;
        const endZ = th.startAttackerZ + fz * tech.throwDistance + lz * tech.sideOffset;
        const [dxC, dzC] = clampToMat(
          THREE.MathUtils.lerp(commitX, endX, snapEase),
          THREE.MathUtils.lerp(commitZ, endZ, snapEase),
        );
        defender.x = dxC;
        defender.z = dzC;
        defender.y = 0;
        yawSpinOffset = 0.32 * snapEase;
      }

      const defTargetYaw = th.anchorYaw + Math.PI + yawSpinOffset;
      let yawDiffD = defTargetYaw - defender.yaw;
      while (yawDiffD > Math.PI) yawDiffD -= Math.PI * 2;
      while (yawDiffD < -Math.PI) yawDiffD += Math.PI * 2;
      defender.yaw += yawDiffD * (1 - Math.exp(-12 * dt));

      // Mat impact frame
      if (!th.impacted && prog >= tech.impactTime) {
        th.impacted = true;
        defender.y = 0;

        const techFactor = 0.82 + attacker.config.stats.texnika / 135;
        const lowBalanceBonus = defender.balance < 35 ? 1.2 : 1.0;
        const dmg = Math.round(tech.damage * techFactor * lowBalanceBonus);
        defender.hp = Math.max(this.isTrainingMode ? 15 : 0, defender.hp - dmg);
        defender.balance = Math.max(0, defender.balance - tech.balanceDamage);
        defender.hitFlash = 0.9;
        attacker.score += tech.scorePoints;
        attacker.usul = Math.min(100, attacker.usul + 16);

        if (tech.id === 'muvozanatdan_chiqarish') {
          soundEngine.playGripLock();
          defender.stunTimer = 0.65;
          this.emitCalloutWorld(defender.x, 1.9, defender.z, tech.kurashCallout, '#38bdf8', `-${tech.balanceDamage} MUVOZANAT`);
          if (this.onlineRole === 'host') this.lastOnlineEvent.kind = 'grapple';
        } else {
          if (attacker.slot === 1) this.totalThrowsLanded++;
          soundEngine.playMatSlam();
          this.triggerImpactRing(defender.x, defender.z, '#facc15');
          this.spawnBurst(defender.x, 0.2, defender.z, 16, true);
          this.throwCamZoom = 1.0;
          this.shakeIntensity = 0.16; // crisp subtle impact thud (not overused!)
          this.hitstopTimer = 0.045;
          this.emitCalloutWorld(defender.x, 1.85, defender.z, `${tech.kurashCallout}`, '#facc15', `-${dmg} JON · +${tech.scorePoints}`);
          if (this.onlineRole === 'host') this.lastOnlineEvent.kind = 'slam';
        }
      }

      attacker.rig.root.position.set(attacker.x, attacker.y, attacker.z);
      attacker.rig.root.rotation.y = attacker.yaw;
      defender.rig.root.position.set(defender.x, defender.y, defender.z);
      defender.rig.root.rotation.y = defender.yaw;
      if (th.committed) {
        const settleDamp = Math.exp(-14 * dt);
        attacker.rig.modelGroup.rotation.x *= settleDamp;
        attacker.rig.modelGroup.rotation.z *= settleDamp;
        defender.rig.modelGroup.rotation.x *= settleDamp;
        defender.rig.modelGroup.rotation.z *= settleDamp;
      }
      attacker.rig.update(dt);
      defender.rig.update(dt);

      if (th.elapsed >= th.duration) {
        this.grapple = null;
        attacker.action = 'idle';
        attacker.actionTimer = 0;
        attacker.y = 0;
        attacker.rig.playAction('idle', { fadeDuration: 0.16 });

        if (tech.id === 'muvozanatdan_chiqarish') {
          defender.y = 0;
          defender.stunTimer = 0.45;
          defender.action = 'hit';
          defender.rig.playAction('hit', { fadeDuration: 0.12 });
        } else {
          // Defender rests grounded on the mat briefly before getting_up
          defender.y = 0;
          defender.vy = 0;
          defender.groundedTimer = defender.hp > 0 ? 0.62 : 999;
          defender.stunTimer = defender.hp > 0 ? 0.62 : 999;
          defender.action = defender.hp > 0 ? 'grounded' : 'defeat';
          defender.rig.playAction(defender.action, { fadeDuration: 0.1 });
        }
        this.pushHudSnapshot(true);
      }
      return;
    }

    // Active neutral grappling clinch (no throw launched yet)
    g.timer -= dt;
    if (g.timer <= 0) {
      // Clinch timeout -> clean referee break apart
      const initiator = g.initiatorSlot === 1 ? this.p1 : this.p2;
      const other = g.initiatorSlot === 1 ? this.p2 : this.p1;
      this.executeGripBreak(other, initiator);
      return;
    }

    // Coupled pair tug-of-war movement & circling while keeping exact chest-to-chest grip distance
    let oppInX = 0;
    let oppInZ = 0;
    if (this.gameMode === 'local2p') {
      const p2In = this.readP2Input();
      oppInX = p2In.x;
      oppInZ = p2In.z;
    } else if (this.gameMode === 'online') {
      oppInX = this.remoteMoveVec.x;
      oppInZ = this.remoteMoveVec.z;
    } else {
      // AI gently pushes back or circles dynamically during clinch jockeying
      const sway = Math.sin(this.elapsedTime * 3.1) * 0.55;
      oppInX = sway;
      oppInZ = Math.cos(this.elapsedTime * 2.3) * 0.35;
    }

    const netPushX = p1InX * 1.05 - oppInX * 0.55;
    const netPushZ = p1InZ * 1.05 - oppInZ * 0.55;
    const midX = (this.p1.x + this.p2.x) * 0.5 + netPushX * 0.92 * dt;
    const midZ = (this.p1.z + this.p2.z) * 0.5 + netPushZ * 0.92 * dt;
    const [clampedMidX, clampedMidZ] = clampToMat(midX, midZ);

    const dx = this.p2.x - this.p1.x;
    const dz = this.p2.z - this.p1.z;
    const angle = Math.atan2(dx, dz) + (p1InX * 0.42 - oppInX * 0.22) * dt;
    const nx = Math.sin(angle);
    const nz = Math.cos(angle);

    const targetP1X = clampedMidX - nx * (CLINCH_DISTANCE * 0.5);
    const targetP1Z = clampedMidZ - nz * (CLINCH_DISTANCE * 0.5);
    const targetP2X = clampedMidX + nx * (CLINCH_DISTANCE * 0.5);
    const targetP2Z = clampedMidZ + nz * (CLINCH_DISTANCE * 0.5);

    const k = 1 - Math.exp(-16 * dt);
    this.p1.x = THREE.MathUtils.lerp(this.p1.x, targetP1X, k);
    this.p1.z = THREE.MathUtils.lerp(this.p1.z, targetP1Z, k);
    this.p2.x = THREE.MathUtils.lerp(this.p2.x, targetP2X, k);
    this.p2.z = THREE.MathUtils.lerp(this.p2.z, targetP2Z, k);
    this.p1.y = 0;
    this.p2.y = 0;

    this.p1.yaw = Math.atan2(this.p2.x - this.p1.x, this.p2.z - this.p1.z);
    this.p2.yaw = Math.atan2(this.p1.x - this.p2.x, this.p1.z - this.p2.z);

    this.p1.rig.root.position.set(this.p1.x, 0, this.p1.z);
    this.p1.rig.root.rotation.y = this.p1.yaw;
    this.p2.rig.root.position.set(this.p2.x, 0, this.p2.z);
    this.p2.rig.root.rotation.y = this.p2.yaw;
    const clinchDamp = Math.exp(-10 * dt);
    this.p1.rig.modelGroup.rotation.x *= clinchDamp;
    this.p1.rig.modelGroup.rotation.z *= clinchDamp;
    this.p2.rig.modelGroup.rotation.x *= clinchDamp;
    this.p2.rig.modelGroup.rotation.z *= clinchDamp;
    this.p1.rig.update(dt);
    this.p2.rig.update(dt);

    // AI action inside neutral clinch (skipped in Training)
    if (!this.isTrainingMode && (this.gameMode === 'ai' || this.gameMode === 'tournament')) {
      g.aiDecideTimer -= dt;
      if (g.aiDecideTimer <= 0) {
        const diffRate = this.difficulty === 'easy' ? 0.85 : this.difficulty === 'hard' ? 0.38 : 0.6;
        g.aiDecideTimer = diffRate + Math.random() * 0.35;

        if (g.initiatorSlot === 2 || Math.random() < 0.62) {
          const chosen = this.pickAiTechnique(this.p2, this.p1);
          this.triggerWrestlingTechnique(2, chosen);
        } else if (this.p2.stamina >= 12) {
          this.executeGripBreak(this.p2, this.p1);
        }
      }
    }
  }

  private pickAiTechnique(ai: ActorState, target: ActorState): WrestlingTechniqueId {
    const candidates = WRESTLING_TECHNIQUES.filter((t) => {
      if (ai.stamina < t.staminaCost) return false;
      if (ai.aiLastTechniques.includes(t.id)) return false;
      return true;
    });
    const pool = candidates.length > 0 ? candidates : WRESTLING_TECHNIQUES.filter((t) => ai.stamina >= t.staminaCost);
    if (pool.length === 0) return 'muvozanatdan_chiqarish';

    // Strategic choice: break balance when target balance is high; throw big when target balance is low!
    let picked: WrestlingTechniqueConfig;
    if (target.balance > 68 && Math.random() < 0.6) {
      picked =
        pool.find((t) => t.id === 'muvozanatdan_chiqarish') ??
        pool.find((t) => t.id === 'oyoqni_supurish') ??
        pool[0];
    } else if (target.balance <= 55) {
      const heavy = pool.filter((t) =>
        [
          'yelkadan_oshirish',
          'belidan_oshirish',
          'kotarib_uloqtirish',
          'yon_tomonga',
          'quloqdan_olish',
          'tizzalab_yiqitish',
          'belbogdan_siltash',
        ].includes(t.id),
      );
      picked = heavy.length > 0 ? heavy[Math.floor(Math.random() * heavy.length)] : pool[0];
    } else {
      picked = pool[Math.floor(Math.random() * pool.length)];
    }

    ai.aiLastTechniques = [...ai.aiLastTechniques.slice(-2), picked.id];
    return picked.id;
  }

  private stepActor(actor: ActorState, opponent: ActorState, inX: number, inZ: number, dt: number): void {
    const stamRegen = actor.action === 'idle' ? 19 : 13;
    actor.stamina = Math.min(actor.maxStamina, actor.stamina + stamRegen * dt);
    const balRegen = actor.stamina < 25 ? 4 : actor.action === 'idle' ? 12 : 7;
    if (actor.groundedTimer <= 0 && actor.stunTimer <= 0) {
      actor.balance = Math.min(actor.maxBalance, actor.balance + balRegen * dt);
    }
    actor.usul = Math.min(100, actor.usul + 2.8 * dt);
    actor.invulnTimer = Math.max(0, actor.invulnTimer - dt);
    actor.hitFlash = Math.max(0, actor.hitFlash - dt * 5);
    actor.rig.setHitFlash(actor.hitFlash);

    // Real gravity & mat collision physics when airborne outside throw sequence
    if (actor.y > 0 || actor.vy !== 0) {
      actor.vy -= GRAVITY * dt;
      actor.y += actor.vy * dt;
      if (actor.y <= 0) {
        actor.y = 0;
        actor.vy = Math.abs(actor.vy) > 3.2 ? -actor.vy * 0.18 : 0;
      }
    }

    if (actor.groundedTimer > 0) {
      actor.groundedTimer -= dt;
      actor.stunTimer = Math.max(0, actor.stunTimer - dt);
      actor.vx *= Math.exp(-9 * dt);
      actor.vz *= Math.exp(-9 * dt);
      if (actor.groundedTimer <= 0 && actor.hp > 0) {
        actor.action = 'getting_up';
        actor.actionTimer = 0;
        actor.actionDuration = 1.05;
        actor.stunTimer = 1.05;
        actor.invulnTimer = 1.1;
        actor.balance = Math.max(actor.balance, 68);
        actor.rig.playAction('getting_up', { forceRestart: true, fadeDuration: 0.12 });
      }
    } else if (actor.stunTimer > 0) {
      actor.stunTimer -= dt;
      actor.vx *= Math.exp(-8 * dt);
      actor.vz *= Math.exp(-8 * dt);
      if (actor.stunTimer <= 0) {
        if ((actor.action === 'thrown' || actor.action === 'knockdown') && actor.hp > 0) {
          actor.action = 'getting_up';
          actor.actionTimer = 0;
          actor.actionDuration = 1.05;
          actor.stunTimer = 1.05;
          actor.invulnTimer = 1.1;
          actor.rig.playAction('getting_up', { forceRestart: true, fadeDuration: 0.12 });
        } else {
          actor.action = 'idle';
          actor.actionTimer = 0;
        }
      }
    } else if (actor.action === 'idle' || actor.action === 'move' || actor.action === 'run') {
      const len = Math.hypot(inX, inZ);
      const nx = len > 1 ? inX / len : inX;
      const nz = len > 1 ? inZ / len : inZ;
      const fatigueFactor = actor.stamina < 25 ? 0.72 : 1.0;
      const moveSpeed = (2.8 + (actor.config.stats.tezlik / 100) * 1.45) * fatigueFactor;
      actor.vx = THREE.MathUtils.lerp(actor.vx, nx * moveSpeed, 1 - Math.exp(-11 * dt));
      actor.vz = THREE.MathUtils.lerp(actor.vz, nz * moveSpeed, 1 - Math.exp(-11 * dt));
      const curSpeed = Math.hypot(actor.vx, actor.vz);
      if (len > 0.12) {
        if (actor.action === 'run') {
          actor.action = curSpeed < 2.95 ? 'move' : 'run';
        } else {
          actor.action = curSpeed > 3.35 ? 'run' : 'move';
        }
      } else {
        actor.action = curSpeed > 0.35 ? 'move' : 'idle';
      }

      const targetYaw = Math.atan2(opponent.x - actor.x, opponent.z - actor.z);
      let diff = targetYaw - actor.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.yaw += diff * (1 - Math.exp(-10 * dt));
    } else {
      actor.actionTimer += dt;
      const prog = Math.min(1, actor.actionTimer / actor.actionDuration);

      if (actor.action === 'qochish') {
        actor.vx *= Math.exp(-5.5 * dt);
        actor.vz *= Math.exp(-5.5 * dt);
      } else if (actor.action === 'zarba' || actor.action === 'ushlash' || actor.action === 'tepish') {
        const dxOpp = opponent.x - actor.x;
        const dzOpp = opponent.z - actor.z;
        const distOpp = Math.hypot(dxOpp, dzOpp);
        const dirToOppX = dxOpp / Math.max(0.01, distOpp);
        const dirToOppZ = dzOpp / Math.max(0.01, distOpp);
        const facingDot = dirToOppX * Math.sin(actor.yaw) + dirToOppZ * Math.cos(actor.yaw);

        // Track toward opponent center on approach so grabs & strikes never brush past the flank
        if (prog < 0.46 && facingDot > -0.25) {
          const aimYaw = Math.atan2(dxOpp, dzOpp);
          let diff = aimYaw - actor.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          actor.yaw += diff * (1 - Math.exp(-18 * dt));
        }

        const approachEnd = actor.action === 'tepish' ? 0.42 : 0.48;
        if (prog < approachEnd && facingDot > 0.1) {
          const stopDist = actor.action === 'ushlash' ? 0.54 : actor.action === 'zarba' ? 0.56 : 0.62;
          const gap = Math.max(0, distOpp - stopDist);
          const maxStepSpeed = actor.action === 'ushlash' ? 3.8 : actor.action === 'zarba' ? 3.1 : 2.6;
          const stepSpeed = Math.min(maxStepSpeed, gap / Math.max(0.05, dt * 3.2));
          actor.vx = dirToOppX * stepSpeed;
          actor.vz = dirToOppZ * stepSpeed;
        } else {
          actor.vx *= Math.exp(-13 * dt);
          actor.vz *= Math.exp(-13 * dt);
        }
      } else {
        actor.vx *= Math.exp(-10 * dt);
        actor.vz *= Math.exp(-10 * dt);
      }

      const hitWindow = actor.action === 'zarba' ? 0.38
        : actor.action === 'ushlash' ? 0.45
        : actor.action === 'tepish' ? 0.44
        : 2;

      if (!actor.hitApplied && prog >= hitWindow) {
        actor.hitApplied = true;
        this.resolveAttackHit(actor, opponent);
      }

      if (actor.actionTimer >= actor.actionDuration) {
        actor.action = 'idle';
        actor.actionTimer = 0;
      }
    }

    const [nxPos, nzPos] = clampToMat(actor.x + actor.vx * dt, actor.z + actor.vz * dt);
    actor.x = nxPos;
    actor.z = nzPos;

    actor.rig.root.position.set(actor.x, actor.y, actor.z);
    actor.rig.root.rotation.y = actor.yaw;

    // Subtle athletic directional lean & lateral strafe bank (zero GC)
    const sinY = Math.sin(actor.yaw);
    const cosY = Math.cos(actor.yaw);
    const curSpeed = Math.hypot(actor.vx, actor.vz);
    const vFwd = actor.vx * sinY + actor.vz * cosY;
    const vSide = actor.vx * cosY - actor.vz * sinY;
    const canLean =
      actor.groundedTimer <= 0 &&
      actor.y <= 0.02 &&
      (actor.action === 'move' || actor.action === 'run' || actor.action === 'qochish');
    const targetPitch = canLean ? THREE.MathUtils.clamp(vFwd * 0.018, -0.05, 0.075) : 0;
    const targetRoll = canLean ? THREE.MathUtils.clamp(-vSide * 0.022, -0.075, 0.075) : 0;
    const tiltDamp = 1 - Math.exp(-11 * dt);
    actor.rig.modelGroup.rotation.x = THREE.MathUtils.lerp(actor.rig.modelGroup.rotation.x, targetPitch, tiltDamp);
    actor.rig.modelGroup.rotation.z = THREE.MathUtils.lerp(actor.rig.modelGroup.rotation.z, targetRoll, tiltDamp);

    const speedScale =
      actor.action === 'move'
        ? THREE.MathUtils.clamp(curSpeed / 2.65, 0.56, 1.24)
        : actor.action === 'run'
          ? THREE.MathUtils.clamp(curSpeed / 3.95, 0.86, 1.3)
          : 1;
    actor.rig.playAction(actor.action, { speedScale });
    actor.rig.update(dt);
  }

  private resolveAttackHit(attacker: ActorState, defender: ActorState): void {
    const dx = defender.x - attacker.x;
    const dz = defender.z - attacker.z;
    const dist = Math.hypot(dx, dz);

    // Genuine collar/sleeve grab & low leg-sweep physical reach
    const reach = attacker.action === 'tepish' ? 1.32
      : attacker.action === 'ushlash' ? 1.24
      : 1.22;

    if (dist > reach || defender.groundedTimer > 0) return;

    const fx = Math.sin(attacker.yaw);
    const fz = Math.cos(attacker.yaw);
    const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
    if (dot < 0.48) return;

    if (defender.invulnTimer > 0) {
      this.emitCalloutWorld(defender.x, 1.85, defender.z, 'QOCHDI!', '#38bdf8');
      return;
    }

    // USHLASH connects -> enter synchronized Kurash grappling clinch!
    if (attacker.action === 'ushlash') {
      this.enterGrapple(attacker, defender, true);
      return;
    }

    const kushFactor = 0.8 + attacker.config.stats.kush / 130;
    const techFactor = 0.8 + attacker.config.stats.texnika / 130;
    const dirX = dx / Math.max(0.01, dist);
    const dirZ = dz / Math.max(0.01, dist);
    const perpX = dirZ;
    const perpZ = -dirX;

    let dmg = 0;
    let balDmg = 0;
    let knockX = 0;
    let knockZ = 0;
    let stun = 0.3;
    let heavy = false;
    let toppled = false;

    if (attacker.action === 'zarba') {
      // Kurash Siltash: seize yakhtak collar/sleeve & yank opponent forward-sideways off balance
      balDmg = 26;
      const nextBal = Math.max(0, defender.balance - balDmg);
      const canTopple = nextBal <= 34 || (nextBal <= 44 && defender.stamina < 28);
      if (canTopple) {
        toppled = true;
        heavy = true;
        dmg = Math.round(14 * (kushFactor * 0.55 + techFactor * 0.45));
        // Yank forward-sideways down onto the mat
        knockX = -dirX * 1.35 + perpX * 2.1;
        knockZ = -dirZ * 1.35 + perpZ * 2.1;
        attacker.score += 3;
        attacker.usul = Math.min(100, attacker.usul + 16);
        if (attacker.slot === 1) this.totalStrikesLanded++;
        this.emitCalloutWorld(defender.x, 1.88, defender.z, 'CHALA! SILTAB QULATDI!', '#facc15', `-${dmg} JON`);
      } else {
        dmg = Math.round(6 * kushFactor);
        // Pull opponent IN & sideways off their center of gravity instead of boxing knockback
        knockX = -dirX * 1.85 + perpX * 1.75;
        knockZ = -dirZ * 1.85 + perpZ * 1.75;
        stun = 0.3;
        attacker.score += 1;
        attacker.usul = Math.min(100, attacker.usul + 15);
        if (attacker.slot === 1) this.totalStrikesLanded++;
        this.emitCalloutWorld(defender.x, 1.85, defender.z, 'SILTASH!', '#38bdf8', `-${balDmg} MUVOZANAT`);
      }
    } else if (attacker.action === 'tepish') {
      // Kurash Chalish: grip upper body & sweep ankle out from underneath to topple opponent
      balDmg = 32;
      defender.stamina = Math.max(0, defender.stamina - 14);
      const nextBal = Math.max(0, defender.balance - balDmg);
      const canTopple = nextBal <= 46;
      if (canTopple) {
        toppled = true;
        heavy = true;
        dmg = Math.round(16 * (kushFactor * 0.45 + techFactor * 0.55));
        knockX = perpX * 2.55 + dirX * 1.1;
        knockZ = perpZ * 2.55 + dirZ * 1.1;
        attacker.score += 4;
        attacker.usul = Math.min(100, attacker.usul + 18);
        if (attacker.slot === 1) this.totalStrikesLanded++;
        this.emitCalloutWorld(defender.x, 1.88, defender.z, 'CHALA! CHALIB YIQITDI!', '#facc15', `-${dmg} JON`);
      } else {
        heavy = true;
        dmg = Math.round(9 * techFactor);
        knockX = perpX * 2.35 + dirX * 0.9;
        knockZ = perpZ * 2.35 + dirZ * 0.9;
        stun = 0.38;
        attacker.score += 1;
        attacker.usul = Math.min(100, attacker.usul + 15);
        if (attacker.slot === 1) this.totalStrikesLanded++;
        this.emitCalloutWorld(defender.x, 1.85, defender.z, 'OYOQ CHALISH!', '#fb923c', `-${balDmg} MUVOZANAT`);
      }
    }

    defender.hp = Math.max(this.isTrainingMode ? 15 : 0, defender.hp - dmg);
    defender.balance = Math.max(0, defender.balance - balDmg);
    defender.hitFlash = 1.0;
    defender.vx = knockX;
    defender.vz = knockZ;

    if (toppled) {
      const groundHold = defender.hp > 0 ? 0.94 : 999;
      defender.groundedTimer = groundHold;
      defender.stunTimer = groundHold;
      defender.action = 'knockdown';
      defender.actionTimer = 0;
      defender.actionDuration = 0.65;
      defender.rig.playAction('knockdown', { forceRestart: true, fadeDuration: 0.08 });
      soundEngine.playGripLock();
      soundEngine.playMatSlam();
      this.triggerImpactRing(defender.x, defender.z, '#facc15');
      this.spawnBurst(defender.x, 0.22, defender.z, 14, true);
      if (this.onlineRole === 'host') {
        this.lastOnlineEvent.kind = 'slam';
      }
      this.hitstopTimer = 0.045;
      this.shakeIntensity = 0.16;
    } else {
      defender.stunTimer = stun;
      defender.action = 'hit';
      defender.actionTimer = 0;
      defender.actionDuration = stun;
      defender.rig.playAction('hit', { forceRestart: true });
      soundEngine.playGripLock();
      if (heavy) {
        soundEngine.playImpact(true);
      }
      if (this.onlineRole === 'host') {
        this.lastOnlineEvent.kind = heavy ? 'kick' : 'grapple';
      }
      this.spawnBurst((attacker.x + defender.x) * 0.5, 0.95, (attacker.z + defender.z) * 0.5, heavy ? 10 : 7, heavy);
      if (heavy) {
        this.hitstopTimer = 0.035;
        this.shakeIntensity = 0.12;
      } else {
        this.shakeIntensity = 0.07;
      }
    }
  }

  private stepTrainingPartner(partner: ActorState, player: ActorState, dt: number): void {
    const dx = player.x - partner.x;
    const dz = player.z - partner.z;
    const dist = Math.hypot(dx, dz);
    let moveX = 0;
    let moveZ = 0;
    // Stay gently within sparring range if player backs very far away
    if (partner.groundedTimer <= 0 && partner.stunTimer <= 0 && dist > 2.4) {
      moveX = (dx / Math.max(0.01, dist)) * 0.52;
      moveZ = (dz / Math.max(0.01, dist)) * 0.52;
    }
    this.stepActor(partner, player, moveX, moveZ, dt);
  }

  private stepAi(ai: ActorState, target: ActorState, dt: number): void {
    const dx = target.x - ai.x;
    const dz = target.z - ai.z;
    const dist = Math.hypot(dx, dz);
    const nx = dx / Math.max(0.01, dist);
    const nz = dz / Math.max(0.01, dist);

    ai.aiCooldown = Math.max(0, ai.aiCooldown - dt);
    ai.aiStrafeTimer -= dt;
    if (ai.aiStrafeTimer <= 0) {
      ai.aiStrafeDir = Math.random() < 0.5 ? 1 : -1;
      ai.aiStrafeTimer = 0.75 + Math.random() * 1.1;
    }

    const diffScale = this.difficulty === 'easy' ? 0.65 : this.difficulty === 'hard' ? 1.32 : 1.0;

    // Reactive dodge against strikes or lunges
    if (
      ai.aiCooldown <= 0.12 &&
      dist < 2.1 &&
      (target.action === 'tepish' || target.action === 'ushlash') &&
      Math.random() < 0.065 * diffScale
    ) {
      this.startAction(ai, 'qochish');
      ai.aiCooldown = 0.6 / diffScale;
    }

    let moveX = 0;
    let moveZ = 0;
    if (target.groundedTimer > 0) {
      // Back off respectfully while opponent gets up
      moveX = -nx * 0.5 + -nz * 0.6 * ai.aiStrafeDir;
      moveZ = -nz * 0.5 + nx * 0.6 * ai.aiStrafeDir;
    } else if (ai.stamina < 25 || ai.balance < 30) {
      // Recover breath & balance carefully
      moveX = -nx * 0.7 + -nz * 0.65 * ai.aiStrafeDir;
      moveZ = -nz * 0.7 + nx * 0.65 * ai.aiStrafeDir;
    } else if (dist > 1.32) {
      moveX = nx * 0.92 + -nz * 0.28 * ai.aiStrafeDir;
      moveZ = nz * 0.92 + nx * 0.28 * ai.aiStrafeDir;
    } else if (dist < 0.74) {
      moveX = -nx * 0.45 + -nz * 0.75 * ai.aiStrafeDir;
      moveZ = -nz * 0.45 + nx * 0.75 * ai.aiStrafeDir;
    } else {
      moveX = -nz * 0.78 * ai.aiStrafeDir;
      moveZ = nx * 0.78 * ai.aiStrafeDir;
    }

    // Smart AI combo & attack selection (mixes yakhtak snatches, ankle sweeps, and clinches smoothly)
    const canAiFollowup =
      ai.action === 'zarba' && ai.hitApplied && ai.actionTimer >= ai.actionDuration * 0.48 && dist < 1.32;
    if (
      ((ai.aiCooldown <= 0 && dist < 1.44) || canAiFollowup) &&
      ai.stunTimer <= 0 &&
      target.groundedTimer <= 0
    ) {
      const roll = Math.random();
      let chosen: CombatActionType = 'zarba';
      if (canAiFollowup) chosen = target.balance <= 55 && Math.random() < 0.55 ? 'tepish' : 'ushlash';
      else if (roll < 0.46) chosen = 'ushlash';
      else if (roll < 0.74) chosen = 'tepish';

      if (this.startAction(ai, chosen)) {
        ai.aiCooldown = (0.56 + Math.random() * 0.48) / diffScale;
      }
    }

    this.stepActor(ai, target, moveX, moveZ, dt);
  }

  private resolveCollision(a: ActorState, b: ActorState): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const engaging =
      a.action === 'ushlash' ||
      b.action === 'ushlash' ||
      a.action === 'zarba' ||
      b.action === 'zarba' ||
      a.action === 'tepish' ||
      b.action === 'tepish';
    const minDist = engaging ? 0.56 : 0.70;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      const push = (minDist - dist) * 0.5;
      const [ax, az] = clampToMat(a.x - nx * push, a.z - nz * push);
      const [bx, bz] = clampToMat(b.x + nx * push, b.z + nz * push);
      a.x = ax;
      a.z = az;
      b.x = bx;
      b.z = bz;
      a.rig.root.position.set(a.x, a.y, a.z);
      b.rig.root.position.set(b.x, b.y, b.z);
    }
  }

  private updateTelegraphRing(): void {
    if (!this.p1 || !this.p2) return;
    const th = this.grapple?.activeThrow;
    if (th && !th.committed) {
      const att = th.attackerSlot === 1 ? this.p1 : this.p2;
      this.telegraphRing.visible = true;
      this.telegraphRing.position.set(att.x, 0.035, att.z);
      this.telegraphMat.color.set('#facc15');
      this.telegraphMat.opacity = 0.72;
      this.telegraphRing.scale.setScalar(1.0 + (th.elapsed / th.duration) * 0.55);
      return;
    }

    const teleActor =
      this.p2.action === 'tepish' ? this.p2 : this.p1.action === 'tepish' ? this.p1 : null;
    if (teleActor && teleActor.actionTimer < teleActor.actionDuration * 0.45) {
      this.telegraphRing.visible = true;
      this.telegraphRing.position.set(teleActor.x, 0.035, teleActor.z);
      this.telegraphMat.color.set('#fb923c');
      this.telegraphMat.opacity = 0.6;
      this.telegraphRing.scale.setScalar(1 + (teleActor.actionTimer / teleActor.actionDuration) * 0.45);
    } else {
      this.telegraphRing.visible = false;
    }
  }

  private concludeRound(winnerSlot: 1 | 2, banner: string): void {
    if (!this.p1 || !this.p2 || this.phase !== 'fighting') return;
    this.phase = 'round_end';
    this.phaseTimer = 2.1;
    this.bannerText = banner;
    this.grapple = null;
    this.telegraphRing.visible = false;

    if (winnerSlot === 1) {
      this.p1.roundsWon += 1;
      this.p1.action = 'victory';
      this.p2.action = 'defeat';
    } else {
      this.p2.roundsWon += 1;
      this.p2.action = 'victory';
      this.p1.action = 'defeat';
    }

    soundEngine.playVictoryFanfare();
    if (this.onlineRole === 'host') {
      this.recordOnlineEvent('victory', banner, '', '#facc15', 0, 0);
      this.emitHostSyncSnapshot(true);
    }
    this.pushHudSnapshot(true);
  }

  private finishMatch(): void {
    if (!this.p1 || !this.p2) return;
    this.phase = 'match_end';
    this.lastWinnerSlot = this.p1.roundsWon >= this.p2.roundsWon ? 1 : 2;
    const winner = this.lastWinnerSlot === 1 ? this.p1 : this.p2;
    const loser = this.lastWinnerSlot === 1 ? this.p2 : this.p1;
    const p1Won = this.lastWinnerSlot === 1;

    const coinsEarned = p1Won ? 450 + this.totalThrowsLanded * 45 : 130;
    const gemsEarned = p1Won ? 15 : 3;
    const xpEarned = p1Won ? 320 + this.totalThrowsLanded * 20 : 115;

    if (this.onlineRole === 'host') {
      this.emitHostSyncSnapshot(true);
    }
    this.pushHudSnapshot(true);
    this.callbacks.onMatchEnd({
      winnerSlot: this.lastWinnerSlot,
      winnerId: winner.config.id,
      loserId: loser.config.id,
      p1Rounds: this.p1.roundsWon,
      p2Rounds: this.p2.roundsWon,
      durationSeconds: Math.max(1, Math.round(this.matchElapsed)),
      strikesLanded: this.totalStrikesLanded,
      grapplesLanded: this.totalGrapplesLanded,
      throwsLanded: this.totalThrowsLanded,
      coinsEarned,
      gemsEarned,
      xpEarned,
    });
  }

  private updateCamera(dt: number): void {
    const damp = 1 - Math.exp(-7.5 * dt);
    const aspect = this.camera.aspect || 1;
    const viewH = this.container.clientHeight || window.innerHeight;
    const isPortrait = aspect < 0.92;
    const isLandscapeCompact = !isPortrait && viewH <= 540;
    const narrowPullback = aspect < 1.0 ? 1 + (1.0 - aspect) * 0.68 : 1;

    if (this.cameraMode === 'title') {
      const pan = Math.sin(this.elapsedTime * 0.25) * 0.14;
      if (isPortrait) {
        // Frame hero clearly and large in upper-center above compact portrait menu
        _camPosTarget.set(-0.32 + pan * 0.35, 1.24, 3.25 * narrowPullback * 0.78);
        _camLookTarget.set(-0.26, 0.74, 0.14);
      } else if (isLandscapeCompact) {
        // Hero stands large and prominent on left open mat on mobile landscape
        _camPosTarget.set(-0.2 + pan * 0.35, 1.22, 2.95);
        _camLookTarget.set(0.36, 0.94, -0.22);
      } else {
        // Cinematic hero 3/4 framing
        _camPosTarget.set(-0.22 + pan, 1.24, 3.28);
        _camLookTarget.set(0.28, 0.96, -0.26);
      }
    } else if (this.cameraMode === 'pedestal') {
      if (this.inspectorView === 'head') {
        _camPosTarget.set(isLandscapeCompact ? 0.3 : 0.14, 1.76, isPortrait ? 1.18 : 1.02);
        _camLookTarget.set(isLandscapeCompact ? 0.24 : 0, 1.68, 0);
      } else if (isLandscapeCompact) {
        // Large pedestal wrestler clearly filling left viewport beside grid/stats on mobile
        _camPosTarget.set(0.5, 1.24, 2.92);
        _camLookTarget.set(0.74, 0.96, 0);
      } else {
        _camPosTarget.set(0, 1.28, 3.18 * (isPortrait ? 1.18 : 1));
        _camLookTarget.set(0, isPortrait ? 0.76 : 0.96, 0);
      }
    } else if (this.cameraMode === 'arena_preview') {
      const angle = this.elapsedTime * 0.28;
      const previewRad = isPortrait ? 10.2 : isLandscapeCompact ? 8.8 : 8.4;
      _camPosTarget.set(
        Math.sin(angle) * previewRad,
        isPortrait ? 5.1 : isLandscapeCompact ? 4.6 : 4.55,
        Math.cos(angle) * previewRad,
      );
      _camLookTarget.set(0, isPortrait ? 0.55 : isLandscapeCompact ? 0.82 : 1.02, 0);
    } else if (this.cameraMode === 'vs') {
      _camPosTarget.set(0, 1.28, 3.92 * (isPortrait ? 1.24 : isLandscapeCompact ? 0.88 : 0.98));
      _camLookTarget.set(0, 0.98, 0.25);
    } else if (this.cameraMode === 'result') {
      if (isPortrait) {
        _camPosTarget.set(0, 1.26, 3.65);
        _camLookTarget.set(0, 0.72, 0.0);
      } else if (isLandscapeCompact) {
        _camPosTarget.set(0.05, 1.22, 3.25);
        _camLookTarget.set(0.32, 0.96, 0.0);
      } else {
        _camPosTarget.set(-0.08, 1.26, 3.68);
        _camLookTarget.set(0.16, 1.0, 0.0);
      }
    } else if (this.cameraMode === 'training' && this.p1 && this.p2) {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = (this.p1.y + this.p2.y) * 0.35;
      const midZ = (this.p1.z + this.p2.z) * 0.5;
      const sep = Math.hypot(this.p1.x - this.p2.x, this.p1.z - this.p2.z);
      const baseDist =
        THREE.MathUtils.clamp(3.35 + sep * 0.5 - this.throwCamZoom * 0.65, 2.85, 5.6) *
        (isPortrait ? 1.08 : isLandscapeCompact ? 0.78 : 0.88);
      _camPosTarget.set(
        midX * 0.72 + 0.42,
        1.72 + sep * 0.1 - this.throwCamZoom * 0.2,
        midZ * 0.55 + baseDist,
      );
      _camLookTarget.set(
        midX,
        (isPortrait ? 0.68 : isLandscapeCompact ? 0.7 : 0.82) + midY,
        midZ,
      );
    } else if (this.cameraMode === 'combat' && this.p1 && this.p2) {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = (this.p1.y + this.p2.y) * 0.35;
      const midZ = (this.p1.z + this.p2.z) * 0.5;
      const sep = Math.hypot(this.p1.x - this.p2.x, this.p1.z - this.p2.z);
      const grappleZoom = this.grapple ? 0.78 : 0;
      const baseDist =
        THREE.MathUtils.clamp(3.85 + sep * 0.56 - grappleZoom - this.throwCamZoom * 0.85, 3.25, 7.6) *
        (isPortrait ? 1.12 : isLandscapeCompact ? 0.84 : 0.92);
      _camPosTarget.set(
        midX * 0.72,
        1.98 + sep * 0.14 - this.throwCamZoom * 0.26 + (isPortrait ? 0.35 : isLandscapeCompact ? 0.08 : 0),
        midZ * 0.55 + baseDist,
      );
      _camLookTarget.set(midX, (isPortrait ? 0.86 : isLandscapeCompact ? 0.92 : 0.98) + midY, midZ);
    }

    this.camera.position.lerp(_camPosTarget, damp);
    _camLookCurrent.lerp(_camLookTarget, damp);

    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    this.camera.lookAt(_camLookCurrent);
  }

  private pushHudSnapshot(force: boolean): void {
    if (!this.p1 || !this.p2) return;
    if (!force && this.elapsedTime - this.lastHudPush < 0.045) return;
    this.lastHudPush = this.elapsedTime;

    const g = this.grapple;
    const th = g?.activeThrow ?? null;
    const inCounterWindow =
      th && !th.committed && th.elapsed / th.duration <= th.technique.counterWindowEnd;

    this.callbacks.onSnapshot({
      p1: {
        id: this.p1.config.id,
        name: this.p1.config.name,
        hp: Math.ceil(this.p1.hp),
        maxHp: this.p1.maxHp,
        stamina: Math.round(this.p1.stamina),
        maxStamina: this.p1.maxStamina,
        balance: Math.round(this.p1.balance),
        maxBalance: this.p1.maxBalance,
        usul: Math.round(this.p1.usul),
        score: this.p1.score,
        roundsWon: this.p1.roundsWon,
        action: this.p1.action,
        chapanColor: this.p1.config.chapanColor,
        trimColor: this.p1.config.trimColor,
        fatigued: this.p1.stamina < 25,
      },
      p2: {
        id: this.p2.config.id,
        name: this.p2.config.name,
        hp: Math.ceil(this.p2.hp),
        maxHp: this.p2.maxHp,
        stamina: Math.round(this.p2.stamina),
        maxStamina: this.p2.maxStamina,
        balance: Math.round(this.p2.balance),
        maxBalance: this.p2.maxBalance,
        usul: Math.round(this.p2.usul),
        score: this.p2.score,
        roundsWon: this.p2.roundsWon,
        action: this.p2.action,
        chapanColor: this.p2.config.chapanColor,
        trimColor: this.p2.config.trimColor,
        fatigued: this.p2.stamina < 25,
      },
      round: this.round,
      maxRounds: this.maxRounds,
      timeRemaining: Math.ceil(this.timeRemaining),
      phase: this.phase,
      bannerText: this.bannerText,
      paused: this.paused,
      grapple: g
        ? {
            active: true,
            initiatorSlot: g.initiatorSlot,
            gripSide: g.gripSide,
            timeLeft: Math.max(0, Number(g.timer.toFixed(1))),
            maxTime: g.maxDuration,
            inThrow: Boolean(th),
            activeTechniqueId: th ? th.technique.id : null,
            counterWindowForSlot: inCounterWindow ? th!.defenderSlot : null,
            counterTimeLeft: inCounterWindow
              ? Math.max(0, th!.duration * th!.technique.counterWindowEnd - th!.elapsed)
              : 0,
          }
        : null,
      selectedTechniqueId: this.selectedTechniqueId,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);

    this.clearActors();
    if (this.arenaHandle) {
      this.arenaHandle.dispose();
    }
    this.particleGeo.dispose();
    this.particleMatDust.dispose();
    this.particleMatGold.dispose();
    this.telegraphRing.geometry.dispose();
    this.telegraphMat.dispose();
    this.impactRing.geometry.dispose();
    this.impactRingMat.dispose();
    this.pedestalMesh.geometry.dispose();
    (this.pedestalMesh.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
