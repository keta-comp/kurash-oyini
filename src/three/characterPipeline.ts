import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createKurashAnimationClips, KurashClipName } from './kurashAnimations';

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
): Record<KurashClipName, THREE.AnimationClip> {
  const clips: Record<KurashClipName, THREE.AnimationClip> = { ...baseClips };
  for (const [slot, keywords] of CLIP_KEYWORD_MAP) {
    const ext = externalAnimationRegistry.get(slot);
    if (ext) clips[slot] = ext;
    const found = animations.find((c) => {
      const lower = c.name.toLowerCase();
      return keywords.some((k) => lower.includes(k));
    });
    if (found) clips[slot] = found;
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

/**
 * Normalizes any imported Mixamo or Blender GLB/GLTF character to 1.85m height,
 * bottom-center ground pivot (y = 0), shadows enabled, and canonical Mixamo bone names.
 */
function normalizeImportedGLTF(gltf: GLTF, name: string): CustomGLBTemplate {
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  if (size.y > 0.01) {
    const scale = 1.85 / size.y;
    root.scale.multiplyScalar(scale);
    root.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(root);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    root.position.x -= scaledCenter.x;
    root.position.z -= scaledCenter.z;
    root.position.y -= scaledBox.min.y;
  } else {
    root.position.sub(center);
  }

  let boneCount = 0;
  let hasSkinnedMesh = false;
  const renamedBones = new Map<string, string>();
  const claimedTargets = new Set<string>();
  const bones: THREE.Bone[] = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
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

  const mappedBoneCount = claimedTargets.size;
  const rigStatus: CustomGLBTemplate['rigStatus'] =
    boneCount === 0 && !hasSkinnedMesh
      ? 'unrigged'
      : mappedBoneCount >= 12
        ? 'ready'
        : 'partial';

  return {
    name,
    scene: root,
    animations,
    boneCount,
    mappedBoneCount,
    hasSkinnedMesh,
    animationCount: animations.length,
    rigStatus,
  };
}

/**
 * Loads a rigged Mixamo / Blender .glb or .gltf file chosen by the user.
 */
export async function importGLBCharacterFile(slotKey: string, file: File): Promise<CustomGLBTemplate> {
  const buffer = await file.arrayBuffer();
  const loader = getLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });
  const template = normalizeImportedGLTF(gltf, file.name.replace(/\.(glb|gltf)$/i, ''));
  customCharacterRegistry.set(slotKey, template);
  return template;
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

export function getCustomGLBCharacter(slotKey: string): CustomGLBTemplate | null {
  return customCharacterRegistry.get(slotKey) ?? null;
}

export function clearCustomGLBCharacter(slotKey: string): void {
  customCharacterRegistry.delete(slotKey);
}

/**
 * Clones a loaded GLB/GLTF template using SkeletonUtils (preserving bone skin bindings)
 * and maps embedded Mixamo/Blender animations to KurashClipName, falling back to
 * our Mixamo-compatible Kurash AnimationClips when needed.
 */
export function instantiateCustomGLB(
  template: CustomGLBTemplate,
): {
  group: THREE.Group;
  clips: Record<KurashClipName, THREE.AnimationClip>;
  setWireframe: (enabled: boolean) => void;
  setHitFlash: (amount: number) => void;
  dispose: () => void;
} {
  const cloned = SkeletonUtils.clone(template.scene) as THREE.Group;
  const fallbackClips = getMergedKurashClips();
  const clips = mapAnimationsToKurashClips(template.animations, fallbackClips);

  const mats: THREE.MeshStandardMaterial[] = [];
  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      const arr = Array.isArray(m.material) ? m.material : [m.material];
      arr.forEach((mat) => {
        if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          mats.push(mat as THREE.MeshStandardMaterial);
        }
      });
    }
  });

  return {
    group: cloned,
    clips,
    setWireframe: (enabled) => {
      for (const mat of mats) mat.wireframe = enabled;
    },
    setHitFlash: (amount) => {
      const c = Math.max(0, Math.min(1, amount));
      for (const mat of mats) {
        if (mat.emissive) mat.emissive.setRGB(c * 0.8, c * 0.25, c * 0.1);
      }
    },
    dispose: () => {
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
