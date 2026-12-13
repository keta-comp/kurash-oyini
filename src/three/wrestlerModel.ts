import * as THREE from 'three';
import { CombatActionType, FighterConfig, OutfitConfig } from '../types/game';
import {
  exportWrestlerAsGLB,
  getCustomGLBCharacter,
  getMergedKurashClips,
  GLOBAL_GLB_KEY,
  instantiateCustomGLB,
} from './characterPipeline';
import { buildAnatomicalSkinnedWrestler, SkinnedWrestlerBundle } from './humanoidSkeleton';
import { KurashClipName } from './kurashAnimations';
import { createContactShadowTexture } from './textures';

export type WrestlerActionKey = CombatActionType | 'hero' | 'vs';

const LOOPING_CLIPS = new Set<KurashClipName>([
  'hero',
  'idle',
  'move',
  'run',
  'grappling',
  'left_hand_grip',
  'right_hand_grip',
  'grounded',
  'victory',
  'defeat',
]);

let allowProceduralFallback = false;

export function setProceduralFallbackAllowed(allowed: boolean): void {
  allowProceduralFallback = allowed;
}

export function isProceduralFallbackAllowed(): boolean {
  return allowProceduralFallback;
}

export interface WrestlerRig {
  root: THREE.Group;
  modelGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  mixer: THREE.AnimationMixer;
  clips: Record<KurashClipName, THREE.AnimationClip>;
  isCustomGLB: boolean;
  isPlaceholder?: boolean;
  playAction: (
    action: WrestlerActionKey,
    opts?: { forceRestart?: boolean; speedScale?: number; fadeDuration?: number },
  ) => void;
  update: (dt: number) => void;
  setColors: (
    chapanColor: string,
    trimColor: string,
    beltColor: string,
    anisotropy: number,
  ) => void;
  setHitFlash: (amount: number) => void;
  setWireframe: (enabled: boolean) => void;
  exportGLB: (filename: string) => void;
  dispose: () => void;
}

function mapActionToClipName(action: WrestlerActionKey): KurashClipName {
  if (action === 'vs') return 'idle';
  return action;
}

export function createWrestlerRig(
  fighter: FighterConfig,
  outfit: OutfitConfig | null,
  anisotropy = 4,
  slot?: 1 | 2,
): WrestlerRig {
  const root = new THREE.Group();

  // Grounded contact shadow beneath feet
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  root.add(shadowMesh);

  // Check if user imported a custom Mixamo/Blender .glb for this fighter, slot, or globally
  const customTemplate =
    getCustomGLBCharacter(fighter.id) ??
    (slot ? getCustomGLBCharacter(`slot_${slot}`) : null) ??
    getCustomGLBCharacter(GLOBAL_GLB_KEY);

  // Do NOT show the old procedural wrestler while waiting for the global GLB to sync from cloud
  if (!customTemplate && !allowProceduralFallback) {
    const emptyGroup = new THREE.Group();
    shadowMesh.visible = false;
    root.add(emptyGroup);
    const mixer = new THREE.AnimationMixer(emptyGroup);
    const emptyClips = {} as Record<KurashClipName, THREE.AnimationClip>;
    return {
      root,
      modelGroup: emptyGroup,
      shadowMesh,
      mixer,
      clips: emptyClips,
      isCustomGLB: false,
      isPlaceholder: true,
      playAction: () => {},
      update: () => {
        shadowMesh.visible = false;
      },
      setColors: () => {},
      setHitFlash: () => {},
      setWireframe: () => {},
      exportGLB: () => {},
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(emptyGroup);
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
      },
    };
  }

  let modelGroup: THREE.Group;
  let clips: Record<KurashClipName, THREE.AnimationClip>;
  let skinnedBundle: SkinnedWrestlerBundle | null = null;
  let customHandle: ReturnType<typeof instantiateCustomGLB> | null = null;
  let isCustomGLB = false;

  if (customTemplate) {
    isCustomGLB = true;
    customHandle = instantiateCustomGLB(customTemplate, {
      chapanColor: outfit?.chapanColor ?? fighter.chapanColor,
      trimColor: outfit?.trimColor ?? fighter.trimColor,
      beltColor: outfit?.beltColor ?? fighter.beltColor,
      anisotropy,
    });
    modelGroup = customHandle.group;
    modelGroup.scale.multiplyScalar(fighter.scale);
    clips = customHandle.clips;
  } else {
    const overrideColors = outfit
      ? {
          chapan: outfit.chapanColor,
          trim: outfit.trimColor,
          belt: outfit.beltColor,
        }
      : null;
    skinnedBundle = buildAnatomicalSkinnedWrestler(fighter, overrideColors, anisotropy);
    modelGroup = skinnedBundle.group;
    clips = getMergedKurashClips();
  }

  root.add(modelGroup);

  const mixer = new THREE.AnimationMixer(modelGroup);
  const actionCache = new Map<KurashClipName, THREE.AnimationAction>();

  let currentKey: KurashClipName | null = null;
  let currentAnimAction: THREE.AnimationAction | null = null;

  const getOrCreateAnimAction = (key: KurashClipName): THREE.AnimationAction => {
    let cached = actionCache.get(key);
    if (!cached) {
      cached = mixer.clipAction(clips[key]);
      actionCache.set(key, cached);
    }
    return cached;
  };

  const getDefaultFadeDuration = (key: KurashClipName): number => {
    switch (key) {
      case 'zarba':
      case 'tepish':
      case 'qochish':
      case 'hit':
      case 'ushlash':
      case 'balance_break':
        return 0.06;
      case 'hip_throw':
      case 'shoulder_throw':
      case 'leg_trip':
      case 'foot_sweep':
      case 'lifting_throw':
      case 'side_throw':
      case 'backward_takedown':
      case 'ear_collar_throw':
      case 'kneel_takedown':
      case 'inner_reap':
      case 'belt_snap_slam':
      case 'usul':
      case 'falling_forward':
      case 'falling_backward':
      case 'thrown':
      case 'knockdown':
        return 0.075;
      case 'grounded':
        return 0.07;
      case 'getting_up':
        return 0.11;
      case 'move':
      case 'run':
      case 'idle':
        return 0.17;
      default:
        return 0.16;
    }
  };

  const playAction: WrestlerRig['playAction'] = (action, opts) => {
    const targetKey = mapActionToClipName(action);
    const forceRestart = opts?.forceRestart ?? false;
    const speedScale = opts?.speedScale ?? 1;
    const fadeDuration = opts?.fadeDuration ?? getDefaultFadeDuration(targetKey);

    if (currentKey === targetKey && !forceRestart) {
      if (currentAnimAction) {
        currentAnimAction.setEffectiveTimeScale(speedScale);
      }
      return;
    }

    const nextAnim = getOrCreateAnimAction(targetKey);
    const isLoop = LOOPING_CLIPS.has(targetKey);

    nextAnim.reset();
    nextAnim.enabled = true;
    nextAnim.setEffectiveWeight(1);
    nextAnim.setEffectiveTimeScale(speedScale);
    nextAnim.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
    nextAnim.clampWhenFinished = !isLoop;
    nextAnim.play();

    if (currentAnimAction && currentAnimAction !== nextAnim) {
      currentAnimAction.crossFadeTo(nextAnim, fadeDuration, false);
    }

    currentKey = targetKey;
    currentAnimAction = nextAnim;
  };

  // Start immediately in neutral Kurash stance so bone transforms are valid on frame 0
  playAction('idle', { forceRestart: true, fadeDuration: 0 });
  mixer.update(0.016);

  return {
    root,
    modelGroup,
    shadowMesh,
    mixer,
    clips,
    isCustomGLB,
    playAction,
    update: (dt: number) => {
      mixer.update(dt);
      // Keep contact shadow pinned onto mat floor (y=0.02 world) even when wrestler is lifted
      const liftY = Math.max(0, root.position.y);
      shadowMesh.position.y = 0.02 - liftY;
      const scale = Math.max(0.48, 1 - liftY * 0.35);
      shadowMesh.scale.setScalar(scale);
      shadowMat.opacity = Math.max(0.22, 0.56 - liftY * 0.28);
      shadowMesh.visible = true;
    },
    setColors: (newChapan, newTrim, newBelt, aniso) => {
      skinnedBundle?.setColors(newChapan, newTrim, newBelt, aniso);
      customHandle?.setColors(newChapan, newTrim, newBelt, aniso);
    },
    setHitFlash: (amount) => {
      if (skinnedBundle) skinnedBundle.setHitFlash(amount);
      else customHandle?.setHitFlash(amount);
    },
    setWireframe: (enabled) => {
      if (skinnedBundle) skinnedBundle.setWireframe(enabled);
      else customHandle?.setWireframe(enabled);
    },
    exportGLB: (filename: string) => {
      exportWrestlerAsGLB(modelGroup, Object.values(clips), filename);
    },
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(modelGroup);
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      skinnedBundle?.dispose();
      customHandle?.dispose();
    },
  };
}
