import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadAllPersistedGLBs } from '../utils/glbStorage';
import { createKurashAnimationClips, KurashClipName } from './kurashAnimations';

export const GLOBAL_GLB_KEY = '__global__';

export interface CustomGLBTemplate {
  name: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  boneCount: number;
  mappedBoneCount: number;
  hasSkinnedMesh: boolean;
  animationCount: number;
  rigStatus: 'ready' | 'partial' | 'unrigged';
}

const CANONICAL_BONE_ALIASES: Record<string, string> = {
  // Core spine & head
  hips: 'mixamorigHips',
  pelvis: 'mixamorigHips',
  hip: 'mixamorigHips',
  rootbone: 'mixamorigHips',
  spine: 'mixamorigSpine',
  spine01: 'mixamorigSpine',
  spine1: 'mixamorigSpine1',
  spine02: 'mixamorigSpine1',
  chest: 'mixamorigSpine1',
  spine2: 'mixamorigSpine2',
  spine03: 'mixamorigSpine2',
  upperchest: 'mixamorigSpine2',
  neck: 'mixamorigNeck',
  neck01: 'mixamorigNeck',
  head: 'mixamorigHead',
  // Left arm
  leftshoulder: 'mixamorigLeftShoulder',
  claviclel: 'mixamorigLeftShoulder',
  lclavicle: 'mixamorigLeftShoulder',
  shoulderl: 'mixamorigLeftShoulder',
  leftcollar: 'mixamorigLeftShoulder',
  leftarm: 'mixamorigLeftArm',
  leftupperarm: 'mixamorigLeftArm',
  upperarml: 'mixamorigLeftArm',
  lupperarm: 'mixamorigLeftArm',
  arml: 'mixamorigLeftArm',
  leftforearm: 'mixamorigLeftForeArm',
  leftlowerarm: 'mixamorigLeftForeArm',
  forearml: 'mixamorigLeftForeArm',
  lowerarml: 'mixamorigLeftForeArm',
  llowerarm: 'mixamorigLeftForeArm',
  lefthand: 'mixamorigLeftHand',
  handl: 'mixamorigLeftHand',
  lhand: 'mixamorigLeftHand',
  // Right arm
  rightshoulder: 'mixamorigRightShoulder',
  clavicler: 'mixamorigRightShoulder',
  rclavicle: 'mixamorigRightShoulder',
  shoulderr: 'mixamorigRightShoulder',
  rightcollar: 'mixamorigRightShoulder',
  rightarm: 'mixamorigRightArm',
  rightupperarm: 'mixamorigRightArm',
  upperarmr: 'mixamorigRightArm',
  rupperarm: 'mixamorigRightArm',
  armr: 'mixamorigRightArm',
  rightforearm: 'mixamorigRightForeArm',
  rightlowerarm: 'mixamorigRightForeArm',
  forearmr: 'mixamorigRightForeArm',
  lowerarmr: 'mixamorigRightForeArm',
  rlowerarm: 'mixamorigRightForeArm',
  righthand: 'mixamorigRightHand',
  handr: 'mixamorigRightHand',
  rhand: 'mixamorigRightHand',
  // Left leg
  leftupleg: 'mixamorigLeftUpLeg',
  leftupperleg: 'mixamorigLeftUpLeg',
  leftthigh: 'mixamorigLeftUpLeg',
  thighl: 'mixamorigLeftUpLeg',
  uplegl: 'mixamorigLeftUpLeg',
  lthigh: 'mixamorigLeftUpLeg',
  leftleg: 'mixamorigLeftLeg',
  leftlowerleg: 'mixamorigLeftLeg',
  leftcalf: 'mixamorigLeftLeg',
  calfl: 'mixamorigLeftLeg',
  shinl: 'mixamorigLeftLeg',
  legl: 'mixamorigLeftLeg',
  lcalf: 'mixamorigLeftLeg',
  leftfoot: 'mixamorigLeftFoot',
  footl: 'mixamorigLeftFoot',
  lfoot: 'mixamorigLeftFoot',
  lefttoebase: 'mixamorigLeftToeBase',
  lefttoes: 'mixamorigLeftToeBase',
  lefttoe: 'mixamorigLeftToeBase',
  toel: 'mixamorigLeftToeBase',
  toebasel: 'mixamorigLeftToeBase',
  balll: 'mixamorigLeftToeBase',
  // Right leg
  rightupleg: 'mixamorigRightUpLeg',
  rightupperleg: 'mixamorigRightUpLeg',
  rightthigh: 'mixamorigRightUpLeg',
  thighr: 'mixamorigRightUpLeg',
  uplegr: 'mixamorigRightUpLeg',
  rthigh: 'mixamorigRightUpLeg',
  rightleg: 'mixamorigRightLeg',
  rightlowerleg: 'mixamorigRightLeg',
  rightcalf: 'mixamorigRightLeg',
  calfr: 'mixamorigRightLeg',
  shinr: 'mixamorigRightLeg',
  legr: 'mixamorigRightLeg',
  rcalf: 'mixamorigRightLeg',
  rightfoot: 'mixamorigRightFoot',
  footr: 'mixamorigRightFoot',
  rfoot: 'mixamorigRightFoot',
  righttoebase: 'mixamorigRightToeBase',
  righttoes: 'mixamorigRightToeBase',
  righttoe: 'mixamorigRightToeBase',
  toer: 'mixamorigRightToeBase',
  toebaser: 'mixamorigRightToeBase',
  ballr: 'mixamorigRightToeBase',
};

function resolveCanonicalMixamoBoneName(rawName: string): string | null {
  if (!rawName) return null;
  // Strip Blender Mixamo prefix variants like "mixamorig:", "mixamorig1:", "Armature|"
  let cleaned = rawName
    .replace(/^.*\|/, '')
    .replace(/^mixamorig\d*[:._]?/i, '')
    .trim();

  // Convert ".L" / ".R" / "_L" / "_R" / "-L" / "-R" suffixes cleanly
  const compact = cleaned.replace(/[\s._-]+/g, '').toLowerCase();
  if (CANONICAL_BONE_ALIASES[compact]) {
    return CANONICAL_BONE_ALIASES[compact];
  }

  // Handle Left/Right prefix variants written as "L_UpperArm" or "R_Thigh"
  const sideMatch = cleaned.match(/^(l|r|left|right)[\s._-]+(.+)$/i);
  if (sideMatch) {
    const side = sideMatch[1].toLowerCase().startsWith('l') ? 'left' : 'right';
    const part = sideMatch[2].replace(/[\s._-]+/g, '').toLowerCase();
    const candidate = `${side}${part}`;
    if (CANONICAL_BONE_ALIASES[candidate]) {
      return CANONICAL_BONE_ALIASES[candidate];
    }
  }
  return null;
}

const customCharacterRegistry = new Map<string, CustomGLBTemplate>();
const externalAnimationRegistry = new Map<KurashClipName, THREE.AnimationClip>();

const CLIP_KEYWORD_MAP: Array<[KurashClipName, string[]]> = [
  ['idle', ['idle', 'stance', 'turish']],
  ['hero', ['hero', 'showcase']],
  ['move', ['walk', 'yurish']],
  ['run', ['run', 'sprint', 'yugurish']],
  ['zarba', ['punch', 'strike', 'attack', 'zarba']],
  ['ushlash', ['grab', 'reach', 'ushlash']],
  ['grappling', ['grapple', 'clinch', 'grappling']],
  ['left_hand_grip', ['left_grip', 'left_hand', 'chap_tutam']],
  ['right_hand_grip', ['right_grip', 'right_hand', 'ong_tutam']],
  ['tepish', ['kick', 'tepish']],
  ['usul', ['throw', 'slam', 'usul', 'yiqitish']],
  ['hip_throw', ['hip_throw', 'ogoshi', 'belidan']],
  ['shoulder_throw', ['shoulder_throw', 'seoi', 'yelkadan']],
  ['leg_trip', ['leg_trip', 'osoto', 'chalish']],
  ['foot_sweep', ['foot_sweep', 'deashi', 'supurish']],
  ['lifting_throw', ['lifting', 'lift_throw', 'kotarib']],
  ['side_throw', ['side_throw', 'yon_tomon', 'yoko']],
  ['backward_takedown', ['takedown', 'backward', 'orqaga']],
  ['balance_break', ['kuzushi', 'balance', 'muvozanat']],
  ['ear_collar_throw', ['ear_collar', 'quloqdan', 'collar_throw']],
  ['kneel_takedown', ['kneel_takedown', 'tizzalab', 'knee_drop']],
  ['inner_reap', ['inner_reap', 'ichdan', 'ouchi', 'chil']],
  ['belt_snap_slam', ['belt_snap', 'siltab', 'belbog']],
  ['thrown', ['thrown', 'yiqilish']],
  ['falling_forward', ['fall_forward', 'falling_forward', 'ukemi_front']],
  ['falling_backward', ['fall_backward', 'falling_backward', 'ukemi_back', 'fall']],
  ['grounded', ['grounded', 'lying', 'mat_lie']],
  ['knockdown', ['knockdown', 'down', 'yiqilgan']],
  ['getting_up', ['getup', 'get_up', 'stand', 'getting', 'qayta_turish']],
  ['victory', ['victory', 'win', 'cheer', 'galaba']],
  ['defeat', ['defeat', 'lose', 'maglubiyat']],
];

function mapAnimationsToKurashClips(
  animations: THREE.AnimationClip[],
  baseClips: Record<KurashClipName, THREE.AnimationClip>,
  hasHumanoidRig: boolean,
): Record<KurashClipName, THREE.AnimationClip> {
  const clips: Record<KurashClipName, THREE.AnimationClip> = { ...baseClips };
  const useEmbeddedSlots = !hasHumanoidRig || animations.length >= 3;
  for (const [slot, keywords] of CLIP_KEYWORD_MAP) {
    const ext = externalAnimationRegistry.get(slot);
    if (ext) clips[slot] = ext;
    if (useEmbeddedSlots) {
      const found = animations.find((c) => {
        const lower = c.name.toLowerCase();
        return keywords.some((k) => lower.includes(k));
      });
      if (found) clips[slot] = found;
    }
  }

  // Only fall back to a generic single embedded clip when rig is NOT humanoid
  if (animations.length === 1 && !hasHumanoidRig) {
    clips.idle = animations[0];
    clips.hero = animations[0];
  }

  return clips;
}

export function registerExternalAnimationClip(
  slot: KurashClipName,
  clip: THREE.AnimationClip,
): void {
  externalAnimationRegistry.set(slot, clip);
}

export function getMergedKurashClips(): Record<KurashClipName, THREE.AnimationClip> {
  const base = createKurashAnimationClips();
  externalAnimationRegistry.forEach((clip, slot) => {
    base[slot] = clip;
  });
  return base;
}

/**
 * Loads standalone Mixamo/Blender .glb/.gltf animation files and registers matching
 * clips into the modular Kurash animation registry.
 */
export async function importGLBAnimationsFile(file: File): Promise<KurashClipName[]> {
  const buffer = await file.arrayBuffer();
  const loader = getLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });
  const mapped: KurashClipName[] = [];
  for (const [slot, keywords] of CLIP_KEYWORD_MAP) {
    const found = (gltf.animations ?? []).find((c) => {
      const lower = c.name.toLowerCase();
      return keywords.some((k) => lower.includes(k));
    });
    if (found) {
      externalAnimationRegistry.set(slot, found);
      mapped.push(slot);
    }
  }
  return mapped;
}

export async function loadGLBAnimationsFromUrl(url: string): Promise<KurashClipName[]> {
  const loader = getLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
  const mapped: KurashClipName[] = [];
  for (const [slot, keywords] of CLIP_KEYWORD_MAP) {
    const found = (gltf.animations ?? []).find((c) => {
      const lower = c.name.toLowerCase();
      return keywords.some((k) => lower.includes(k));
    });
    if (found) {
      externalAnimationRegistry.set(slot, found);
      mapped.push(slot);
    }
  }
  return mapped;
}

let sharedLoader: GLTFLoader | null = null;
function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    sharedLoader.setDRACOLoader(draco);
  }
  return sharedLoader;
}

function computeMeshBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const sm = obj as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) {
      sm.skeleton.update();
    }
  });

  const box = new THREE.Box3();
  const tempBox = new THREE.Box3();
  const v = new THREE.Vector3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos || pos.count === 0) return;

    const sm = obj as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton && sm.skeleton.bones.length > 0) {
      sm.computeBoundingBox();
      if (sm.boundingBox && !sm.boundingBox.isEmpty()) {
        tempBox.copy(sm.boundingBox).applyMatrix4(sm.matrixWorld);
        if (
          Number.isFinite(tempBox.min.x) &&
          Number.isFinite(tempBox.min.y) &&
          Number.isFinite(tempBox.min.z) &&
          Number.isFinite(tempBox.max.x) &&
          Number.isFinite(tempBox.max.y) &&
          Number.isFinite(tempBox.max.z)
        ) {
          box.union(tempBox);
          return;
        }
      }
    }

    if (!mesh.geometry.boundingBox) {
      mesh.geometry.computeBoundingBox();
    }
    if (mesh.geometry.boundingBox && !mesh.geometry.boundingBox.isEmpty()) {
      tempBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      if (
        Number.isFinite(tempBox.min.x) &&
        Number.isFinite(tempBox.max.y)
      ) {
        box.union(tempBox);
        return;
      }
    }

    // Direct vertex fallback
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        box.expandByPoint(v);
      }
    }
  });

  return box;
}

/**
 * Normalizes any imported Mixamo or Blender GLB/GLTF character to 1.85m height,
 * bottom-center ground pivot (y = 0), shadows enabled, frustum culling disabled,
 * material visibility repaired, and canonical Mixamo bone names.
 */
function normalizeImportedGLTF(gltf: GLTF, name: string): CustomGLBTemplate {
  const rawScene = gltf.scene;

  // Strip stray cameras/lights exported from Blender scenes
  const toRemove: THREE.Object3D[] = [];
  rawScene.traverse((obj) => {
    if ((obj as THREE.Camera).isCamera || (obj as THREE.Light).isLight) {
      toRemove.push(obj);
    }
  });
  for (const stray of toRemove) {
    stray.parent?.remove(stray);
  }

  let boneCount = 0;
  let hasSkinnedMesh = false;
  const renamedBones = new Map<string, string>();
  const claimedTargets = new Set<string>();
  const bones: THREE.Bone[] = [];

  rawScene.traverse((obj) => {
    obj.visible = true;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      // Disable self-shadowing on custom GLBs to avoid shadow-acne stippling on belt tails, cuffs, and cheeks
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;

      const matLabelBase = (mesh.name || '').toLowerCase();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        const matLabel = `${(m.name || '').toLowerCase()} ${matLabelBase}`;
        const isHairOrLash = /hair|lash|brow|beard|fur|eyelash|eyebrow|soch|soqol/i.test(matLabel);
        if (typeof m.opacity === 'number' && m.opacity <= 0.05) {
          m.opacity = 1;
          m.transparent = false;
        }
        // Solid body/cloth/belt materials exported with GLTF BLEND or MASK cause Z-fighting speckles
        if (!isHairOrLash && !('alphaMap' in m && m.alphaMap)) {
          if (typeof m.opacity !== 'number' || m.opacity >= 0.92) {
            m.transparent = false;
            m.depthWrite = true;
            if (typeof m.alphaTest === 'number' && m.alphaTest > 0) {
              m.alphaTest = 0;
            }
          }
        } else if (typeof m.alphaTest === 'number' && m.alphaTest > 0.95) {
          m.alphaTest = 0.5;
        }
        if (/belt|sash|ribbon|kamar|belbog/i.test(matLabel)) {
          m.polygonOffset = true;
          m.polygonOffsetFactor = -2;
          m.polygonOffsetUnits = -2;
        }
        m.depthTest = true;
        m.needsUpdate = true;
      }
    }
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      hasSkinnedMesh = true;
    }
    if ((obj as THREE.Bone).isBone) {
      boneCount++;
      bones.push(obj as THREE.Bone);
      if (obj.name.startsWith('mixamorig') && !obj.name.includes(':')) {
        claimedTargets.add(obj.name);
      }
    }
  });

  // Remap non-standard or prefixed bone names to canonical mixamorig* names
  for (const bone of bones) {
    const canonical = resolveCanonicalMixamoBoneName(bone.name);
    if (!canonical) continue;
    if (bone.name === canonical) {
      claimedTargets.add(canonical);
      continue;
    }
    if (!claimedTargets.has(canonical)) {
      renamedBones.set(bone.name, canonical);
      bone.name = canonical;
      claimedTargets.add(canonical);
    }
  }

  // Update embedded animation tracks if any bone was renamed
  const animations = gltf.animations ?? [];
  if (renamedBones.size > 0 && animations.length > 0) {
    for (const clip of animations) {
      for (const track of clip.tracks) {
        const dotIdx = track.name.lastIndexOf('.');
        if (dotIdx <= 0) continue;
        const nodeName = track.name.slice(0, dotIdx);
        const prop = track.name.slice(dotIdx);
        const mappedName = renamedBones.get(nodeName);
        if (mappedName) {
          track.name = `${mappedName}${prop}`;
        }
      }
    }
  }

  // Wrap rawScene inside a clean origin container at (0,0,0) scale 1
  const container = new THREE.Group();
  container.add(rawScene);

  const box = computeMeshBounds(rawScene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  if (Number.isFinite(size.y) && maxDim > 0.0001) {
    const targetBasis = size.y > 0.01 ? size.y : maxDim;
    const scale = THREE.MathUtils.clamp(1.85 / targetBasis, 0.0001, 10000);
    rawScene.scale.multiplyScalar(scale);
    rawScene.position.set(
      rawScene.position.x * scale - center.x * scale,
      rawScene.position.y * scale - box.min.y * scale,
      rawScene.position.z * scale - center.z * scale,
    );

    // Fine second-pass align in case SkinnedMesh bind matrix shifted center slightly
    const postBox = computeMeshBounds(container);
    if (!postBox.isEmpty() && Number.isFinite(postBox.min.y)) {
      const postCenter = postBox.getCenter(new THREE.Vector3());
      rawScene.position.x -= postCenter.x;
      rawScene.position.z -= postCenter.z;
      rawScene.position.y -= postBox.min.y;
    }
  } else if (Number.isFinite(center.x) && Number.isFinite(center.y) && Number.isFinite(center.z)) {
    rawScene.position.sub(center);
  }
  container.updateMatrixWorld(true);

  const mappedBoneCount = claimedTargets.size;
  const rigStatus: CustomGLBTemplate['rigStatus'] =
    boneCount === 0 && !hasSkinnedMesh
      ? 'unrigged'
      : mappedBoneCount >= 12
        ? 'ready'
        : 'partial';

  return {
    name,
    scene: container,
    animations,
    boneCount,
    mappedBoneCount,
    hasSkinnedMesh,
    animationCount: animations.length,
    rigStatus,
  };
}

/**
 * Loads a rigged Mixamo / Blender .glb or .gltf from an ArrayBuffer into customCharacterRegistry.
 */
export async function importGLBCharacterBuffer(
  slotKey: string,
  buffer: ArrayBuffer,
  name: string,
): Promise<CustomGLBTemplate> {
  const loader = getLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });
  const template = normalizeImportedGLTF(gltf, name.replace(/\.(glb|gltf)$/i, ''));
  customCharacterRegistry.set(slotKey, template);
  return template;
}

/**
 * Loads a rigged Mixamo / Blender .glb or .gltf file chosen by the user.
 */
export async function importGLBCharacterFile(slotKey: string, file: File): Promise<CustomGLBTemplate> {
  const buffer = await file.arrayBuffer();
  return importGLBCharacterBuffer(slotKey, buffer, file.name);
}

/**
 * Loads a rigged .glb or .gltf character from a URL (for external hosted Mixamo/Blender assets).
 */
export async function loadGLBCharacterFromUrl(slotKey: string, url: string): Promise<CustomGLBTemplate> {
  const loader = getLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
  const urlBase = url.split('?')[0].split('/').pop()?.replace(/\.(glb|gltf)$/i, '') || slotKey;
  const template = normalizeImportedGLTF(gltf, urlBase);
  customCharacterRegistry.set(slotKey, template);
  return template;
}

/**
 * Restores all user-uploaded or URL-imported GLB characters saved in IndexedDB across refreshes.
 */
export async function hydratePersistedCustomGLBs(): Promise<number> {
  const records = await loadAllPersistedGLBs();
  let restored = 0;
  for (const rec of records) {
    try {
      if (rec.sourceType === 'file' && rec.buffer) {
        await importGLBCharacterBuffer(rec.slotKey, rec.buffer.slice(0), rec.name);
        restored++;
      } else if (rec.sourceType === 'url' && rec.url) {
        await loadGLBCharacterFromUrl(rec.slotKey, rec.url);
        restored++;
      }
    } catch {
      // Skip corrupted or unreachable saved entry without blocking startup
    }
  }
  return restored;
}

export function getCustomGLBCharacter(slotKey: string): CustomGLBTemplate | null {
  return customCharacterRegistry.get(slotKey) ?? null;
}

export function clearCustomGLBCharacter(slotKey: string): void {
  customCharacterRegistry.delete(slotKey);
}

const CANONICAL_LIMB_DIRECTIONS: Record<string, { child: string; dir: THREE.Vector3 }> = {
  mixamorigLeftArm: { child: 'mixamorigLeftForeArm', dir: new THREE.Vector3(1, 0, 0) },
  mixamorigLeftForeArm: { child: 'mixamorigLeftHand', dir: new THREE.Vector3(1, 0, 0) },
  mixamorigRightArm: { child: 'mixamorigRightForeArm', dir: new THREE.Vector3(-1, 0, 0) },
  mixamorigRightForeArm: { child: 'mixamorigRightHand', dir: new THREE.Vector3(-1, 0, 0) },
  mixamorigLeftUpLeg: { child: 'mixamorigLeftLeg', dir: new THREE.Vector3(0, -1, 0) },
  mixamorigLeftLeg: { child: 'mixamorigLeftFoot', dir: new THREE.Vector3(0, -1, 0) },
  mixamorigRightUpLeg: { child: 'mixamorigRightLeg', dir: new THREE.Vector3(0, -1, 0) },
  mixamorigRightLeg: { child: 'mixamorigRightFoot', dir: new THREE.Vector3(0, -1, 0) },
};

/**
 * Retargets our canonical mixamorig clips (which assume T-pose bone directions
 * and hips rest y=0.96m) onto any imported GLB skeleton, adapting A-pose/arms-down
 * limbs, Armature scale (e.g. Blender 0.01), and bone rest orientations cleanly.
 */
function retargetClipToSkeleton(
  clip: THREE.AnimationClip,
  boneMap: Map<string, THREE.Bone>,
  tPoseWorldQuats: Map<string, THREE.Quaternion>,
  tPoseParentWorldQuatInvs: Map<string, THREE.Quaternion>,
  restHipsPos: THREE.Vector3 | null,
  hipsParentDirInv: THREE.Matrix3 | null,
  legScaleRatio: number,
  hipsRestWorldY: number,
): THREE.AnimationClip {
  const qAnim = new THREE.Quaternion();
  const qOut = new THREE.Quaternion();
  const vDelta = new THREE.Vector3();
  const vOut = new THREE.Vector3();
  const hipsYScale = hipsRestWorldY > 0.4 ? hipsRestWorldY / 0.96 : legScaleRatio;

  const newTracks: THREE.KeyframeTrack[] = [];

  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const boneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx);
    const bone = boneMap.get(boneName);
    if (!bone) continue;

    if (prop === '.position' && boneName === 'mixamorigHips' && restHipsPos && hipsParentDirInv) {
      const values = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 3) {
        const canonY = track.values[i + 1];
        const matBlend = THREE.MathUtils.clamp((canonY - 0.2) / 0.25, 0, 1);
        const targetWorldY = THREE.MathUtils.lerp(canonY, canonY * hipsYScale, matBlend);
        vDelta.set(
          track.values[i] * legScaleRatio,
          targetWorldY - hipsRestWorldY,
          track.values[i + 2] * legScaleRatio,
        );
        vDelta.applyMatrix3(hipsParentDirInv);
        vOut.copy(restHipsPos).add(vDelta);
        values[i] = vOut.x;
        values[i + 1] = vOut.y;
        values[i + 2] = vOut.z;
      }
      newTracks.push(
        new THREE.VectorKeyframeTrack(track.name, track.times, values, track.getInterpolation()),
      );
    } else if (prop === '.quaternion') {
      const restWorldQ = tPoseWorldQuats.get(boneName);
      const parentWorldInv = tPoseParentWorldQuatInvs.get(boneName);
      if (!restWorldQ || !parentWorldInv) continue;

      const values = new Float32Array(track.values.length);
      let prevX = 0;
      let prevY = 0;
      let prevZ = 0;
      let prevW = 1;
      for (let i = 0; i < track.values.length; i += 4) {
        qAnim.set(track.values[i], track.values[i + 1], track.values[i + 2], track.values[i + 3]);
        // q_tgt = W_T(parent)^(-1) * q_anim * W_T(bone)
        qOut.copy(parentWorldInv).multiply(qAnim).multiply(restWorldQ).normalize();
        if (i > 0 && prevX * qOut.x + prevY * qOut.y + prevZ * qOut.z + prevW * qOut.w < 0) {
          qOut.set(-qOut.x, -qOut.y, -qOut.z, -qOut.w);
        }
        prevX = qOut.x;
        prevY = qOut.y;
        prevZ = qOut.z;
        prevW = qOut.w;
        values[i] = qOut.x;
        values[i + 1] = qOut.y;
        values[i + 2] = qOut.z;
        values[i + 3] = qOut.w;
      }
      newTracks.push(
        new THREE.QuaternionKeyframeTrack(
          track.name,
          track.times,
          values,
          track.getInterpolation(),
        ),
      );
    }
  }

  return new THREE.AnimationClip(clip.name, clip.duration, newTracks);
}

export interface CustomGLBColorOptions {
  chapanColor: string;
  trimColor?: string;
  beltColor: string;
  anisotropy?: number;
}

const recoloredTextureCache = new Map<string, THREE.CanvasTexture>();
const _tmpChapanColor = new THREE.Color();
const _tmpBeltColor = new THREE.Color();
const _tmpRgb = { r: 0, g: 0, b: 0 };

function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function getRecoloredTexture(
  origMap: THREE.Texture,
  chapanColor: string,
  beltColor: string,
  anisotropy = 4,
): THREE.Texture {
  if (typeof document === 'undefined') return origMap;
  const img = origMap.image as (HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined);
  if (!img) return origMap;

  const chapanNorm = chapanColor.trim().toLowerCase();
  const beltNorm = beltColor.trim().toLowerCase();
  const cacheKey = `${origMap.uuid}|${chapanNorm}|${beltNorm}`;
  const cached = recoloredTextureCache.get(cacheKey);
  if (cached) {
    if (anisotropy > cached.anisotropy) {
      cached.anisotropy = anisotropy;
    }
    return cached;
  }

  const rawW =
    (img as HTMLImageElement).naturalWidth ||
    (img as { width?: number }).width ||
    0;
  const rawH =
    (img as HTMLImageElement).naturalHeight ||
    (img as { height?: number }).height ||
    0;
  if (rawW <= 0 || rawH <= 0) return origMap;

  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const w = Math.max(1, Math.round(rawW * scale));
  const h = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return origMap;

  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return origMap;
  }

  _tmpChapanColor.set(chapanColor);
  _tmpChapanColor.getRGB(_tmpRgb, THREE.SRGBColorSpace);
  const cR = _tmpRgb.r;
  const cG = _tmpRgb.g;
  const cB = _tmpRgb.b;

  _tmpBeltColor.set(beltColor);
  _tmpBeltColor.getRGB(_tmpRgb, THREE.SRGBColorSpace);
  const bR = _tmpRgb.r;
  const bG = _tmpRgb.g;
  const bB = _tmpRgb.b;

  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const max = Math.max(r, g, b);
    if (max < 0.08) continue;
    const min = Math.min(r, g, b);
    const d = max - min;
    const sat = d / max;
    if (sat < 0.25) continue;

    let hue = 0;
    if (max === r) {
      hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      hue = ((b - r) / d + 2) * 60;
    } else {
      hue = ((r - g) / d + 4) * 60;
    }

    // Detect royal-blue Kurash jacket fabric while sparing dark charcoal do'ppi & hair
    const chromaB = b - Math.max(r, g);
    if (hue >= 190 && hue <= 262 && chromaB > 0.055 && max > 0.18) {
      const hWeight = smoothStep(190, 204, hue) * (1 - smoothStep(248, 262, hue));
      const wBlue =
        hWeight *
        smoothStep(0.055, 0.16, chromaB) *
        smoothStep(0.28, 0.45, sat) *
        smoothStep(0.17, 0.28, max);
      if (wBlue > 0.01) {
        const vNorm = THREE.MathUtils.clamp(max / 0.78, 0.24, 1.26);
        const whiteness = THREE.MathUtils.clamp((min / max) * 0.38, 0, 0.32);
        const nr = Math.min(1, cR * vNorm + whiteness * (1 - cR));
        const ng = Math.min(1, cG * vNorm + whiteness * (1 - cG));
        const nb = Math.min(1, cB * vNorm + whiteness * (1 - cB));
        data[i] = Math.round((r * (1 - wBlue) + nr * wBlue) * 255);
        data[i + 1] = Math.round((g * (1 - wBlue) + ng * wBlue) * 255);
        data[i + 2] = Math.round((b * (1 - wBlue) + nb * wBlue) * 255);
        continue;
      }
    }

    // Detect vivid crimson/scarlet belt while sparing warm peach skin & lips
    const chromaR = r - Math.max(g, b);
    if ((hue <= 16 || hue >= 336) && r > g * 1.88 && r > b * 1.88 && chromaR > 0.14) {
      const hueDist = hue <= 16 ? hue : 360 - hue;
      const wRed =
        (1 - smoothStep(10, 17, hueDist)) *
        smoothStep(0.14, 0.25, chromaR) *
        smoothStep(0.50, 0.66, sat);
      if (wRed > 0.01) {
        const vNorm = THREE.MathUtils.clamp(max / 0.76, 0.26, 1.24);
        const whiteness = THREE.MathUtils.clamp((min / max) * 0.3, 0, 0.25);
        const nr = Math.min(1, bR * vNorm + whiteness * (1 - bR));
        const ng = Math.min(1, bG * vNorm + whiteness * (1 - bG));
        const nb = Math.min(1, bB * vNorm + whiteness * (1 - bB));
        data[i] = Math.round((r * (1 - wRed) + nr * wRed) * 255);
        data[i + 1] = Math.round((g * (1 - wRed) + ng * wRed) * 255);
        data[i + 2] = Math.round((b * (1 - wRed) + nb * wRed) * 255);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const recolored = new THREE.CanvasTexture(canvas);
  recolored.colorSpace = THREE.SRGBColorSpace;
  recolored.flipY = origMap.flipY;
  recolored.wrapS = origMap.wrapS;
  recolored.wrapT = origMap.wrapT;
  recolored.minFilter = origMap.minFilter;
  recolored.magFilter = origMap.magFilter;
  recolored.anisotropy = Math.max(anisotropy, origMap.anisotropy || 1);
  recolored.needsUpdate = true;

  // Guard cache size to keep memory bounded
  if (recoloredTextureCache.size > 48) {
    const oldestKey = recoloredTextureCache.keys().next().value;
    if (oldestKey) recoloredTextureCache.delete(oldestKey);
  }
  recoloredTextureCache.set(cacheKey, recolored);
  return recolored;
}

/**
 * Clones a loaded GLB/GLTF template using SkeletonUtils (preserving bone skin bindings)
 * and retargets Kurash clips cleanly to the imported skeleton's T-pose, scale, and rest pose.
 */
export function instantiateCustomGLB(
  template: CustomGLBTemplate,
  colorOptions?: CustomGLBColorOptions,
): {
  group: THREE.Group;
  clips: Record<KurashClipName, THREE.AnimationClip>;
  setColors: (
    chapanColor: string,
    trimColor: string,
    beltColor: string,
    anisotropy: number,
  ) => void;
  setWireframe: (enabled: boolean) => void;
  setHitFlash: (amount: number) => void;
  dispose: () => void;
} {
  const cloned = SkeletonUtils.clone(template.scene) as THREE.Group;
  cloned.updateMatrixWorld(true);

  const boneMap = new Map<string, THREE.Bone>();
  const restWorldQuats = new Map<string, THREE.Quaternion>();
  interface ClonedMaterialEntry {
    mat: THREE.MeshStandardMaterial;
    label: string;
    baseMap: THREE.Texture | null;
    baseColor: THREE.Color;
  }
  const mats: ClonedMaterialEntry[] = [];

  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.frustumCulled = false;
      const meshLabel = (m.name || '').toLowerCase();
      if (Array.isArray(m.material)) {
        const clonedArr = m.material.map((orig) => {
          if (!orig) return orig;
          const copy = orig.clone();
          if ((copy as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = copy as THREE.MeshStandardMaterial;
            mats.push({
              mat: std,
              label: `${(std.name || '').toLowerCase()} ${meshLabel}`,
              baseMap: std.map ?? null,
              baseColor: std.color.clone(),
            });
          }
          return copy;
        });
        m.material = clonedArr;
      } else if (m.material) {
        const copy = m.material.clone();
        m.material = copy;
        if ((copy as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = copy as THREE.MeshStandardMaterial;
          mats.push({
            mat: std,
            label: `${(std.name || '').toLowerCase()} ${meshLabel}`,
            baseMap: std.map ?? null,
            baseColor: std.color.clone(),
          });
        }
      }
    }
    if ((obj as THREE.Bone).isBone && obj.name) {
      const b = obj as THREE.Bone;
      if (!boneMap.has(b.name)) {
        boneMap.set(b.name, b);
        const wq = new THREE.Quaternion();
        b.getWorldQuaternion(wq);
        restWorldQuats.set(b.name, wq);
      }
    }
  });

  const applyColors = (
    chapanColor: string,
    _trimColor: string,
    beltColor: string,
    anisotropy = 4,
  ) => {
    for (const entry of mats) {
      const { mat, label, baseMap, baseColor } = entry;
      if (baseMap) {
        const nextMap = getRecoloredTexture(baseMap, chapanColor, beltColor, anisotropy);
        if (mat.map !== nextMap) {
          mat.map = nextMap;
          mat.needsUpdate = true;
        }
      } else {
        if (/belt|sash|obi|belbog|kamar/i.test(label)) {
          mat.color.set(beltColor);
        } else if (/jacket|coat|chapan|kimono|gi|top|shirt/i.test(label)) {
          mat.color.set(chapanColor);
        } else {
          const br = baseColor.r;
          const bg = baseColor.g;
          const bb = baseColor.b;
          if (bb - Math.max(br, bg) > 0.14) {
            mat.color.set(chapanColor);
          } else if (br > bg * 1.85 && br > bb * 1.85 && br > 0.25) {
            mat.color.set(beltColor);
          } else {
            mat.color.copy(baseColor);
          }
        }
      }
    }
  };

  if (colorOptions) {
    applyColors(
      colorOptions.chapanColor,
      colorOptions.trimColor ?? '#eab349',
      colorOptions.beltColor,
      colorOptions.anisotropy ?? 4,
    );
  }

  // Compute virtual T-pose world orientations so A-pose / arms-down rigs animate cleanly forward
  const tPoseWorldQuats = new Map<string, THREE.Quaternion>();
  const tPoseParentWorldQuatInvs = new Map<string, THREE.Quaternion>();
  const boneFixQuats = new Map<string, THREE.Quaternion>();
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const dirActual = new THREE.Vector3();
  const fixQ = new THREE.Quaternion();

  boneMap.forEach((bone, name) => {
    const wq = (restWorldQuats.get(name) ?? new THREE.Quaternion()).clone();
    const spec = CANONICAL_LIMB_DIRECTIONS[name];
    if (spec) {
      const child = boneMap.get(spec.child);
      if (child) {
        bone.getWorldPosition(pA);
        child.getWorldPosition(pB);
        dirActual.subVectors(pB, pA);
        if (dirActual.lengthSq() > 0.0004) {
          dirActual.normalize();
          if (dirActual.dot(spec.dir) < -0.999) {
            fixQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
          } else {
            fixQ.setFromUnitVectors(dirActual, spec.dir);
          }
          boneFixQuats.set(name, fixQ.clone());
          wq.premultiply(fixQ);
        }
      }
    }
    tPoseWorldQuats.set(name, wq);
  });

  // Propagate parent limb T-pose fix onto terminal end-effectors (hands, feet, toes)
  // so wrists stay straight along forearms instead of drooping -90 deg relative to A-pose/arms-down rest.
  const inheritFixPairs: Array<[string, string[]]> = [
    ['mixamorigLeftHand', ['mixamorigLeftForeArm', 'mixamorigLeftArm']],
    ['mixamorigRightHand', ['mixamorigRightForeArm', 'mixamorigRightArm']],
    ['mixamorigLeftFoot', ['mixamorigLeftLeg', 'mixamorigLeftUpLeg']],
    ['mixamorigLeftToeBase', ['mixamorigLeftLeg', 'mixamorigLeftUpLeg']],
    ['mixamorigRightFoot', ['mixamorigRightLeg', 'mixamorigRightUpLeg']],
    ['mixamorigRightToeBase', ['mixamorigRightLeg', 'mixamorigRightUpLeg']],
  ];
  for (const [targetName, fallbackSources] of inheritFixPairs) {
    const wq = tPoseWorldQuats.get(targetName);
    if (!wq) continue;
    for (const srcName of fallbackSources) {
      const inheritedFix = boneFixQuats.get(srcName);
      if (inheritedFix) {
        wq.premultiply(inheritedFix);
        break;
      }
    }
  }

  boneMap.forEach((bone, name) => {
    const pq = new THREE.Quaternion();
    if (bone.parent) {
      const parentT = tPoseWorldQuats.get(bone.parent.name);
      if (parentT) pq.copy(parentT);
      else bone.parent.getWorldQuaternion(pq);
    }
    tPoseParentWorldQuatInvs.set(name, pq.invert());
  });

  const hipsBone = boneMap.get('mixamorigHips') ?? null;
  let restHipsPos: THREE.Vector3 | null = null;
  let hipsParentDirInv: THREE.Matrix3 | null = null;
  let legScaleRatio = 1;
  let hipsRestWorldY = 0.96;
  if (hipsBone) {
    restHipsPos = hipsBone.position.clone();
    const pMat = hipsBone.parent ? hipsBone.parent.matrixWorld : cloned.matrixWorld;
    const invMat = new THREE.Matrix4().copy(pMat).invert();
    hipsParentDirInv = new THREE.Matrix3().setFromMatrix4(invMat);

    const hipsW = hipsBone.getWorldPosition(new THREE.Vector3());
    if (hipsW.y > 0.45 && hipsW.y < 1.45) {
      hipsRestWorldY = hipsW.y;
    }
    const footBone = boneMap.get('mixamorigLeftFoot') ?? boneMap.get('mixamorigRightFoot');
    if (footBone) {
      const footW = footBone.getWorldPosition(new THREE.Vector3());
      const actualLeg = hipsW.y - footW.y;
      if (actualLeg > 0.3 && actualLeg < 1.5) {
        legScaleRatio = THREE.MathUtils.clamp(actualLeg / 0.86, 0.65, 1.35);
      }
    }
  }

  const hasHumanoidRig = boneMap.has('mixamorigHips') || template.mappedBoneCount >= 6;
  const fallbackClips = getMergedKurashClips();
  const embeddedSet = new Set<THREE.AnimationClip>(template.animations);
  const mappedClips = mapAnimationsToKurashClips(template.animations, fallbackClips, hasHumanoidRig);

  const clips = {} as Record<KurashClipName, THREE.AnimationClip>;
  (Object.keys(mappedClips) as KurashClipName[]).forEach((key) => {
    const srcClip = mappedClips[key];
    if (embeddedSet.has(srcClip)) {
      clips[key] = srcClip;
    } else if (hasHumanoidRig) {
      clips[key] = retargetClipToSkeleton(
        srcClip,
        boneMap,
        tPoseWorldQuats,
        tPoseParentWorldQuatInvs,
        restHipsPos,
        hipsParentDirInv,
        legScaleRatio,
        hipsRestWorldY,
      );
    } else {
      // Static / unrigged model: keep empty clip so wrestler rests visibly at y=0
      clips[key] = new THREE.AnimationClip(key, srcClip.duration, []);
    }
  });

  return {
    group: cloned,
    clips,
    setColors: applyColors,
    setWireframe: (enabled) => {
      for (const { mat } of mats) mat.wireframe = enabled;
    },
    setHitFlash: (amount) => {
      const c = Math.max(0, Math.min(1, amount));
      for (const { mat } of mats) {
        if (mat.emissive) mat.emissive.setRGB(c * 0.8, c * 0.25, c * 0.1);
      }
    },
    dispose: () => {
      for (const { mat } of mats) {
        mat.dispose();
      }
      cloned.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
        }
      });
    },
  };
}

/**
 * Exports a rigged Kurash wrestler group + AnimationClips as a binary .glb file
 * ready for Blender or external pipelines.
 */
export function exportWrestlerAsGLB(
  modelGroup: THREE.Group,
  animations: THREE.AnimationClip[],
  filename: string,
): void {
  const exporter = new GLTFExporter();
  exporter.parse(
    modelGroup,
    (result) => {
      if (result instanceof ArrayBuffer) {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename}.glb`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    },
    (err) => {
      console.error('GLB export failed:', err);
    },
    { binary: true, animations },
  );
}
