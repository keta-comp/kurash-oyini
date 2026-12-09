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
 * bottom-center ground pivot (y = 0), shadows enabled, and clean PBR materials.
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

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return {
    name,
    scene: root,
    animations: gltf.animations ?? [],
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
  const template = normalizeImportedGLTF(gltf, slotKey);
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
