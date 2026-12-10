import * as THREE from 'three';

export type KurashClipName =
  | 'hero'
  | 'idle'
  | 'move'
  | 'run'
  | 'zarba'
  | 'ushlash'
  | 'grappling'
  | 'left_hand_grip'
  | 'right_hand_grip'
  | 'tepish'
  | 'usul'
  | 'hip_throw'
  | 'shoulder_throw'
  | 'leg_trip'
  | 'foot_sweep'
  | 'lifting_throw'
  | 'side_throw'
  | 'backward_takedown'
  | 'balance_break'
  | 'thrown'
  | 'falling_forward'
  | 'falling_backward'
  | 'grounded'
  | 'qochish'
  | 'hit'
  | 'knockdown'
  | 'getting_up'
  | 'victory'
  | 'defeat';

type EulerPose = [number, number, number]; // [rx, ry, rz] radians

interface BonePoseFrame {
  time: number;
  hipsPos?: [number, number, number];
  bones: Record<string, EulerPose>;
}

const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _quat = new THREE.Quaternion();
const _mHips = new THREE.Matrix4();
const _mTemp = new THREE.Matrix4();
const _vTemp = new THREE.Vector3();

// Exact bone rest offsets matching humanoidSkeleton.ts for FK mat-grounding
const LEG_CHAIN_OFFSETS = {
  hipsToUpLegL: new THREE.Vector3(0.115, -0.04, 0),
  hipsToUpLegR: new THREE.Vector3(-0.115, -0.04, 0),
  upLegToLeg: new THREE.Vector3(0, -0.44, 0),
  legToFoot: new THREE.Vector3(0, -0.42, 0),
  footToToe: new THREE.Vector3(0, -0.055, 0.115),
  heelLocal: new THREE.Vector3(0, -0.06, -0.045),
  midSoleLocal: new THREE.Vector3(0, -0.06, 0.03),
  toeTipLocal: new THREE.Vector3(0, -0.005, 0.09),
};

function composeLocal(pos: THREE.Vector3, rot: EulerPose): THREE.Matrix4 {
  _euler.set(rot[0], rot[1], rot[2], 'XYZ');
  _quat.setFromEuler(_euler);
  return _mTemp.compose(pos, _quat, _vTemp.set(1, 1, 1)).clone();
}

function measureMinFootSoleY(bones: Record<string, EulerPose>, hipsPosY: number): number {
  const hipsRot = bones.mixamorigHips ?? [0, 0, 0];
  _euler.set(hipsRot[0], hipsRot[1], hipsRot[2], 'XYZ');
  _quat.setFromEuler(_euler);
  _mHips.compose(_vTemp.set(0, hipsPosY, 0), _quat, new THREE.Vector3(1, 1, 1));

  let minY = Infinity;
  const sides: Array<['L' | 'R', THREE.Vector3]> = [
    ['L', LEG_CHAIN_OFFSETS.hipsToUpLegL],
    ['R', LEG_CHAIN_OFFSETS.hipsToUpLegR],
  ];

  for (const [side, hipOffset] of sides) {
    const upName = side === 'L' ? 'mixamorigLeftUpLeg' : 'mixamorigRightUpLeg';
    const legName = side === 'L' ? 'mixamorigLeftLeg' : 'mixamorigRightLeg';
    const footName = side === 'L' ? 'mixamorigLeftFoot' : 'mixamorigRightFoot';
    const toeName = side === 'L' ? 'mixamorigLeftToeBase' : 'mixamorigRightToeBase';

    const mUp = _mHips.clone().multiply(composeLocal(hipOffset, bones[upName] ?? [0, 0, 0]));
    const mLeg = mUp.clone().multiply(composeLocal(LEG_CHAIN_OFFSETS.upLegToLeg, bones[legName] ?? [0, 0, 0]));
    const mFoot = mLeg.clone().multiply(composeLocal(LEG_CHAIN_OFFSETS.legToFoot, bones[footName] ?? [0, 0, 0]));
    const mToe = mFoot.clone().multiply(composeLocal(LEG_CHAIN_OFFSETS.footToToe, bones[toeName] ?? [0, 0, 0]));

    const heelY = LEG_CHAIN_OFFSETS.heelLocal.clone().applyMatrix4(mFoot).y;
    const midY = LEG_CHAIN_OFFSETS.midSoleLocal.clone().applyMatrix4(mFoot).y;
    const toeY = LEG_CHAIN_OFFSETS.toeTipLocal.clone().applyMatrix4(mToe).y;
    const kneeY = mLeg.elements[13] - 0.065;
    minY = Math.min(minY, heelY, midY, toeY, kneeY);
  }
  return minY;
}

/**
 * Ensures grounded frames never push feet/knees below y=0 (soles sit squarely on the mat).
 * Also samples midpoints between adjacent keyframes so SLERP swing arcs stay above the mat!
 */
function groundKeyframes(
  frames: BonePoseFrame[],
  opts: { targetY?: number; snapFeet?: boolean; skipIndices?: number[] } = {},
): BonePoseFrame[] {
  const targetY = opts.targetY ?? 0.002;
  const snapFeet = opts.snapFeet ?? true;
  const skip = new Set(opts.skipIndices ?? []);

  // Pass 1: adjust each explicit keyframe
  const adjusted = frames.map((f, idx) => {
    if (!f.hipsPos || skip.has(idx)) return f;
    const minY = measureMinFootSoleY(f.bones, f.hipsPos[1]);
    if (snapFeet || minY < targetY) {
      const delta = targetY - minY;
      const nextY = snapFeet ? f.hipsPos[1] + delta : f.hipsPos[1] + Math.max(0, delta);
      return {
        ...f,
        hipsPos: [f.hipsPos[0], Number(nextY.toFixed(4)), f.hipsPos[2]] as [number, number, number],
      };
    }
    return f;
  });

  // Pass 2: check SLERP midpoints between adjacent keyframes & gently lift endpoints if an arc dips < -0.008
  const qA = new THREE.Quaternion();
  const qB = new THREE.Quaternion();
  const qMid = new THREE.Quaternion();
  const eTmp = new THREE.Euler(0, 0, 0, 'XYZ');

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < adjusted.length - 1; i++) {
      const a = adjusted[i];
      const b = adjusted[i + 1];
      if (!a.hipsPos || !b.hipsPos) continue;
      for (const frac of [0.33, 0.5, 0.67]) {
        const midBones: Record<string, EulerPose> = {};
        const keys = new Set([...Object.keys(a.bones), ...Object.keys(b.bones)]);
        for (const k of keys) {
          const ra = a.bones[k] ?? [0, 0, 0];
          const rb = b.bones[k] ?? [0, 0, 0];
          qA.setFromEuler(eTmp.set(ra[0], ra[1], ra[2], 'XYZ'));
          qB.setFromEuler(eTmp.set(rb[0], rb[1], rb[2], 'XYZ'));
          qMid.copy(qA).slerp(qB, frac);
          eTmp.setFromQuaternion(qMid, 'XYZ');
          midBones[k] = [eTmp.x, eTmp.y, eTmp.z];
        }
        const midHipsY = a.hipsPos[1] * (1 - frac) + b.hipsPos[1] * frac;
        const minY = measureMinFootSoleY(midBones, midHipsY);
        if (minY < -0.006) {
          const lift = -0.004 - minY;
          if (!skip.has(i) && frac <= 0.6) {
            a.hipsPos = [a.hipsPos[0], Number((a.hipsPos[1] + lift).toFixed(4)), a.hipsPos[2]];
          }
          if (!skip.has(i + 1) && frac >= 0.4) {
            b.hipsPos = [b.hipsPos[0], Number((b.hipsPos[1] + lift).toFixed(4)), b.hipsPos[2]];
          }
        }
      }
    }
  }

  return adjusted;
}

function buildClipFromFrames(
  name: string,
  duration: number,
  frames: BonePoseFrame[],
): THREE.AnimationClip {
  const boneNames = new Set<string>();
  let hasHipsPos = false;
  for (const f of frames) {
    if (f.hipsPos) hasHipsPos = true;
    Object.keys(f.bones).forEach((bn) => boneNames.add(bn));
  }

  const tracks: THREE.KeyframeTrack[] = [];

  if (hasHipsPos) {
    const times: number[] = [];
    const values: number[] = [];
    for (const f of frames) {
      if (f.hipsPos) {
        times.push(f.time);
        values.push(f.hipsPos[0], f.hipsPos[1], f.hipsPos[2]);
      }
    }
    tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, values));
  }

  for (const bn of boneNames) {
    const times: number[] = [];
    const values: number[] = [];
    for (const f of frames) {
      const rot = f.bones[bn] ?? [0, 0, 0];
      _euler.set(rot[0], rot[1], rot[2], 'XYZ');
      _quat.setFromEuler(_euler);
      times.push(f.time);
      values.push(_quat.x, _quat.y, _quat.z, _quat.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bn}.quaternion`, times, values));
  }

  return new THREE.AnimationClip(name, duration, tracks);
}

// Grounded Kurash wrestling stance (flat planted feet, chest/collar-level guard hands at y≈1.22m)
const STANCE_BASE: Record<string, EulerPose> = {
  mixamorigHips: [0, -0.22, 0],
  mixamorigSpine: [0.1, 0.08, 0],
  mixamorigSpine1: [0.08, 0.08, 0],
  mixamorigSpine2: [0.05, 0.05, 0],
  mixamorigNeck: [-0.09, -0.04, 0],
  mixamorigHead: [-0.08, -0.04, 0],
  mixamorigLeftShoulder: [0, -0.14, 0.08],
  mixamorigLeftArm: [0.34, -0.92, -0.36],
  mixamorigLeftForeArm: [0, -1.32, 0.28],
  mixamorigLeftHand: [0, 0, 0.14],
  mixamorigRightShoulder: [0, 0.14, -0.08],
  mixamorigRightArm: [0.36, 1.0, 0.34],
  mixamorigRightForeArm: [0, 1.38, -0.26],
  mixamorigRightHand: [0, 0, -0.14],
  mixamorigLeftUpLeg: [-0.34, 0.14, 0.06],
  mixamorigLeftLeg: [0.6, 0, 0],
  mixamorigLeftFoot: [-0.26, 0, 0],
  mixamorigLeftToeBase: [0, 0, 0],
  mixamorigRightUpLeg: [0.22, -0.14, -0.06],
  mixamorigRightLeg: [0.34, 0, 0],
  mixamorigRightFoot: [-0.46, 0, 0],
  mixamorigRightToeBase: [-0.1, 0, 0],
};

function mergePose(overrides: Record<string, EulerPose>, base = STANCE_BASE): Record<string, EulerPose> {
  return { ...base, ...overrides };
}

const HERO_BASE: Record<string, EulerPose> = {
  mixamorigHips: [0, -0.08, 0],
  mixamorigSpine: [-0.025, 0.03, 0],
  mixamorigSpine1: [-0.025, 0.03, 0],
  mixamorigSpine2: [0, 0.02, 0],
  mixamorigNeck: [0.01, -0.03, 0],
  mixamorigHead: [0.02, -0.04, 0],
  mixamorigLeftShoulder: [0, -0.04, -0.05],
  mixamorigLeftArm: [0.12, -0.26, -1.16],
  mixamorigLeftForeArm: [0, -0.58, 0.12],
  mixamorigLeftHand: [0, 0, 0.12],
  mixamorigRightShoulder: [0, 0.04, 0.05],
  mixamorigRightArm: [0.16, 0.34, 1.12],
  mixamorigRightForeArm: [0, 0.68, -0.14],
  mixamorigRightHand: [0, 0, -0.14],
  mixamorigLeftUpLeg: [-0.08, 0.10, 0.07],
  mixamorigLeftLeg: [0.15, 0, 0],
  mixamorigLeftFoot: [-0.07, 0, 0],
  mixamorigRightUpLeg: [0.04, -0.10, -0.07],
  mixamorigRightLeg: [0.12, 0, 0],
  mixamorigRightFoot: [-0.16, 0, 0],
};

// Base grounded mat-lie pose (hips at y=0.20, limbs safely above mat floor)
const GROUNDED_BASE: Record<string, EulerPose> = mergePose({
  mixamorigHips: [-1.48, 0, 0.08],
  mixamorigSpine: [0.08, 0, 0],
  mixamorigSpine1: [0.06, 0, 0],
  mixamorigHead: [0.22, 0, 0],
  mixamorigLeftShoulder: [0, 0, 0],
  mixamorigLeftArm: [0.08, -0.35, -0.95],
  mixamorigLeftForeArm: [0, -0.35, 0],
  mixamorigRightShoulder: [0, 0, 0],
  mixamorigRightArm: [0.08, 0.35, 0.95],
  mixamorigRightForeArm: [0, 0.35, 0],
  mixamorigLeftUpLeg: [-0.14, 0, 0.1],
  mixamorigLeftLeg: [0.22, 0, 0],
  mixamorigLeftFoot: [-0.08, 0, 0],
  mixamorigRightUpLeg: [-0.12, 0, -0.1],
  mixamorigRightLeg: [0.18, 0, 0],
  mixamorigRightFoot: [-0.08, 0, 0],
});

/**
 * Creates all skeletal AnimationClips for our Mixamo-compatible Kurash skeleton.
 */
export function createKurashAnimationClips(): Record<KurashClipName, THREE.AnimationClip> {
  // 1. Hero Upright Championship Showcase with Natural Multi-Bone Breathing Cycle
  const hero = buildClipFromFrames(
    'Hero',
    3.8,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.955, 0], bones: HERO_BASE },
        {
          time: 1.0,
          hipsPos: [0.004, 0.958, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.035, 0.04, 0],
              mixamorigSpine1: [-0.048, 0.04, 0],
              mixamorigSpine2: [-0.038, 0.03, 0],
              mixamorigNeck: [0.02, -0.035, 0],
              mixamorigHead: [0.03, -0.045, 0],
              mixamorigLeftShoulder: [0, -0.05, -0.025],
              mixamorigLeftArm: [0.14, -0.28, -1.14],
              mixamorigLeftForeArm: [0, -0.60, 0.12],
              mixamorigRightShoulder: [0, 0.05, 0.025],
              mixamorigRightArm: [0.18, 0.36, 1.10],
              mixamorigRightForeArm: [0, 0.70, -0.14],
            },
            HERO_BASE,
          ),
        },
        {
          time: 1.9,
          hipsPos: [0.006, 0.96, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.042, 0.05, 0],
              mixamorigSpine1: [-0.06, 0.05, 0],
              mixamorigSpine2: [-0.048, 0.035, 0],
              mixamorigNeck: [0.028, -0.04, 0],
              mixamorigHead: [0.036, -0.05, 0],
              mixamorigLeftShoulder: [0, -0.05, -0.015],
              mixamorigLeftArm: [0.15, -0.30, -1.12],
              mixamorigLeftForeArm: [0, -0.62, 0.13],
              mixamorigRightShoulder: [0, 0.05, 0.015],
              mixamorigRightArm: [0.19, 0.38, 1.08],
              mixamorigRightForeArm: [0, 0.72, -0.15],
            },
            HERO_BASE,
          ),
        },
        {
          time: 2.85,
          hipsPos: [0.002, 0.956, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.028, 0.03, 0],
              mixamorigSpine1: [-0.032, 0.03, 0],
              mixamorigSpine2: [-0.012, 0.02, 0],
              mixamorigLeftShoulder: [0, -0.04, -0.045],
              mixamorigLeftArm: [0.12, -0.26, -1.155],
              mixamorigRightShoulder: [0, 0.04, 0.045],
              mixamorigRightArm: [0.16, 0.34, 1.115],
            },
            HERO_BASE,
          ),
        },
        { time: 3.8, hipsPos: [0, 0.955, 0], bones: HERO_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 2. Idle (Kurash Fighting Stance with realistic chest-high guard hands)
  const idle = buildClipFromFrames(
    'Idle',
    1.8,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.45,
          hipsPos: [0.008, 0.925, 0],
          bones: mergePose({
            mixamorigSpine1: [0.09, 0.06, 0],
            mixamorigSpine2: [0.04, 0.04, 0],
            mixamorigLeftArm: [0.24, -0.9, -0.54],
            mixamorigLeftForeArm: [0, -1.26, 0.22],
            mixamorigRightArm: [0.25, 1.0, 0.52],
            mixamorigRightForeArm: [0, 1.32, -0.2],
          }),
        },
        {
          time: 0.9,
          hipsPos: [0, 0.915, 0.006],
          bones: mergePose({
            mixamorigSpine1: [0.07, 0.1, 0],
            mixamorigLeftUpLeg: [-0.36, 0.14, 0.06],
            mixamorigLeftLeg: [0.64, 0, 0],
            mixamorigLeftFoot: [-0.28, 0, 0],
            mixamorigLeftArm: [0.2, -0.82, -0.6],
            mixamorigRightArm: [0.21, 0.92, 0.58],
          }),
        },
        {
          time: 1.35,
          hipsPos: [-0.008, 0.925, 0],
          bones: mergePose({
            mixamorigSpine1: [0.1, 0.09, 0],
            mixamorigSpine2: [0.05, 0.05, 0],
            mixamorigLeftArm: [0.25, -0.88, -0.55],
            mixamorigRightArm: [0.26, 0.98, 0.53],
          }),
        },
        { time: 1.8, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 3. Walking (Yurish)
  const move = buildClipFromFrames(
    'Walking',
    0.96,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.93, 0],
          bones: mergePose({
            mixamorigHips: [0, 0.06, 0],
            mixamorigSpine1: [0.1, -0.08, 0],
            mixamorigLeftUpLeg: [-0.42, 0.04, 0.04],
            mixamorigLeftLeg: [0.36, 0, 0],
            mixamorigLeftFoot: [0.06, 0, 0],
            mixamorigRightUpLeg: [0.28, -0.04, -0.04],
            mixamorigRightLeg: [0.28, 0, 0],
            mixamorigRightFoot: [-0.36, 0, 0],
            mixamorigRightToeBase: [-0.18, 0, 0],
            mixamorigLeftArm: [0.18, -0.68, -0.62],
            mixamorigRightArm: [0.22, 0.98, 0.58],
          }),
        },
        {
          time: 0.24,
          hipsPos: [0.012, 0.945, 0],
          bones: mergePose({
            mixamorigHips: [0, 0, 0],
            mixamorigSpine1: [0.08, 0, 0],
            mixamorigLeftUpLeg: [-0.1, 0.04, 0.04],
            mixamorigLeftLeg: [0.18, 0, 0],
            mixamorigLeftFoot: [-0.08, 0, 0],
            mixamorigRightUpLeg: [-0.14, -0.04, -0.04],
            mixamorigRightLeg: [0.72, 0, 0],
            mixamorigRightFoot: [-0.35, 0, 0],
            mixamorigLeftArm: [0.2, -0.82, -0.6],
            mixamorigRightArm: [0.2, 0.82, 0.6],
          }),
        },
        {
          time: 0.48,
          hipsPos: [0, 0.93, 0],
          bones: mergePose({
            mixamorigHips: [0, -0.06, 0],
            mixamorigSpine1: [0.1, 0.08, 0],
            mixamorigLeftUpLeg: [0.28, 0.04, 0.04],
            mixamorigLeftLeg: [0.28, 0, 0],
            mixamorigLeftFoot: [-0.36, 0, 0],
            mixamorigLeftToeBase: [-0.18, 0, 0],
            mixamorigRightUpLeg: [-0.42, -0.04, -0.04],
            mixamorigRightLeg: [0.36, 0, 0],
            mixamorigRightFoot: [0.06, 0, 0],
            mixamorigLeftArm: [0.22, -0.98, -0.58],
            mixamorigRightArm: [0.18, 0.68, 0.62],
          }),
        },
        {
          time: 0.72,
          hipsPos: [-0.012, 0.945, 0],
          bones: mergePose({
            mixamorigHips: [0, 0, 0],
            mixamorigSpine1: [0.08, 0, 0],
            mixamorigLeftUpLeg: [-0.14, 0.04, 0.04],
            mixamorigLeftLeg: [0.72, 0, 0],
            mixamorigLeftFoot: [-0.35, 0, 0],
            mixamorigRightUpLeg: [-0.1, -0.04, -0.04],
            mixamorigRightLeg: [0.18, 0, 0],
            mixamorigRightFoot: [-0.08, 0, 0],
            mixamorigLeftArm: [0.2, -0.82, -0.6],
            mixamorigRightArm: [0.2, 0.82, 0.6],
          }),
        },
        {
          time: 0.96,
          hipsPos: [0, 0.93, 0],
          bones: mergePose({
            mixamorigHips: [0, 0.06, 0],
            mixamorigSpine1: [0.1, -0.08, 0],
            mixamorigLeftUpLeg: [-0.42, 0.04, 0.04],
            mixamorigLeftLeg: [0.36, 0, 0],
            mixamorigLeftFoot: [0.06, 0, 0],
            mixamorigRightUpLeg: [0.28, -0.04, -0.04],
            mixamorigRightLeg: [0.28, 0, 0],
            mixamorigRightFoot: [-0.36, 0, 0],
            mixamorigRightToeBase: [-0.18, 0, 0],
            mixamorigLeftArm: [0.18, -0.68, -0.62],
            mixamorigRightArm: [0.22, 0.98, 0.58],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 4. Running (Yugurish)
  const run = buildClipFromFrames(
    'Running',
    0.6,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.91, 0],
          bones: mergePose({
            mixamorigHips: [0, 0.1, 0],
            mixamorigSpine: [0.2, -0.14, 0],
            mixamorigSpine1: [0.16, -0.12, 0],
            mixamorigLeftUpLeg: [-0.72, 0, 0.04],
            mixamorigLeftLeg: [0.88, 0, 0],
            mixamorigLeftFoot: [-0.15, 0, 0],
            mixamorigRightUpLeg: [0.46, 0, -0.04],
            mixamorigRightLeg: [0.52, 0, 0],
            mixamorigRightFoot: [0.18, 0, 0],
            mixamorigLeftArm: [0.16, -0.45, -0.78],
            mixamorigLeftForeArm: [0, -1.55, 0],
            mixamorigRightArm: [0.16, 1.1, 0.72],
            mixamorigRightForeArm: [0, 1.55, 0],
          }),
        },
        {
          time: 0.15,
          hipsPos: [0, 0.95, 0],
          bones: mergePose({
            mixamorigHips: [0, 0, 0],
            mixamorigSpine: [0.2, 0, 0],
            mixamorigSpine1: [0.16, 0, 0],
            mixamorigLeftUpLeg: [-0.18, 0, 0.04],
            mixamorigLeftLeg: [0.35, 0, 0],
            mixamorigLeftFoot: [-0.17, 0, 0],
            mixamorigRightUpLeg: [-0.35, 0, -0.04],
            mixamorigRightLeg: [1.18, 0, 0],
            mixamorigRightFoot: [-0.25, 0, 0],
            mixamorigLeftArm: [0.18, -0.82, -0.72],
            mixamorigLeftForeArm: [0, -1.5, 0],
            mixamorigRightArm: [0.18, 0.82, 0.72],
            mixamorigRightForeArm: [0, 1.5, 0],
          }),
        },
        {
          time: 0.3,
          hipsPos: [0, 0.91, 0],
          bones: mergePose({
            mixamorigHips: [0, -0.1, 0],
            mixamorigSpine: [0.2, 0.14, 0],
            mixamorigSpine1: [0.16, 0.12, 0],
            mixamorigLeftUpLeg: [0.46, 0, 0.04],
            mixamorigLeftLeg: [0.52, 0, 0],
            mixamorigLeftFoot: [0.18, 0, 0],
            mixamorigRightUpLeg: [-0.72, 0, -0.04],
            mixamorigRightLeg: [0.88, 0, 0],
            mixamorigRightFoot: [-0.15, 0, 0],
            mixamorigLeftArm: [0.16, -1.1, -0.72],
            mixamorigLeftForeArm: [0, -1.55, 0],
            mixamorigRightArm: [0.16, 0.45, 0.78],
            mixamorigRightForeArm: [0, 1.55, 0],
          }),
        },
        {
          time: 0.45,
          hipsPos: [0, 0.95, 0],
          bones: mergePose({
            mixamorigHips: [0, 0, 0],
            mixamorigSpine: [0.2, 0, 0],
            mixamorigSpine1: [0.16, 0, 0],
            mixamorigLeftUpLeg: [-0.35, 0, 0.04],
            mixamorigLeftLeg: [1.18, 0, 0],
            mixamorigLeftFoot: [-0.25, 0, 0],
            mixamorigRightUpLeg: [-0.18, 0, -0.04],
            mixamorigRightLeg: [0.35, 0, 0],
            mixamorigRightFoot: [-0.17, 0, 0],
            mixamorigLeftArm: [0.18, -0.82, -0.72],
            mixamorigLeftForeArm: [0, -1.5, 0],
            mixamorigRightArm: [0.18, 0.82, 0.72],
            mixamorigRightForeArm: [0, 1.5, 0],
          }),
        },
        {
          time: 0.6,
          hipsPos: [0, 0.91, 0],
          bones: mergePose({
            mixamorigHips: [0, 0.1, 0],
            mixamorigSpine: [0.2, -0.14, 0],
            mixamorigSpine1: [0.16, -0.12, 0],
            mixamorigLeftUpLeg: [-0.72, 0, 0.04],
            mixamorigLeftLeg: [0.88, 0, 0],
            mixamorigLeftFoot: [-0.15, 0, 0],
            mixamorigRightUpLeg: [0.46, 0, -0.04],
            mixamorigRightLeg: [0.52, 0, 0],
            mixamorigRightFoot: [0.18, 0, 0],
            mixamorigLeftArm: [0.16, -0.45, -0.78],
            mixamorigLeftForeArm: [0, -1.55, 0],
            mixamorigRightArm: [0.16, 1.1, 0.72],
            mixamorigRightForeArm: [0, 1.55, 0],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 5. Strike (Zarba — realistic hip coil, shoulder snap, extended jab/cross, crisp guard recoil)
  const zarba = buildClipFromFrames(
    'Strike',
    0.44,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.11,
          hipsPos: [0, 0.89, -0.02],
          bones: mergePose({
            mixamorigHips: [0, -0.44, 0],
            mixamorigSpine: [0.14, -0.22, 0],
            mixamorigSpine1: [0.16, -0.34, 0],
            mixamorigRightArm: [0.12, 0.18, 0.34],
            mixamorigRightForeArm: [0, 1.56, 0],
            mixamorigLeftArm: [0.22, -1.04, -0.46],
            mixamorigLeftForeArm: [0, -1.42, 0],
            mixamorigRightUpLeg: [0.26, -0.14, -0.06],
            mixamorigRightLeg: [0.44, 0, 0],
          }),
        },
        {
          time: 0.21,
          hipsPos: [0, 0.88, 0.11],
          bones: mergePose({
            mixamorigHips: [0, 0.22, 0],
            mixamorigSpine: [0.2, 0.24, 0],
            mixamorigSpine1: [0.22, 0.42, 0],
            mixamorigRightShoulder: [0, 0.28, 0],
            mixamorigRightArm: [0.06, 1.48, 0.12],
            mixamorigRightForeArm: [0, 0.08, 0],
            mixamorigLeftArm: [0.2, -0.78, -0.62],
            mixamorigLeftForeArm: [0, -1.45, 0],
            mixamorigLeftUpLeg: [-0.54, 0.1, 0.06],
            mixamorigLeftLeg: [0.84, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
          }),
        },
        {
          time: 0.31,
          hipsPos: [0, 0.9, 0.06],
          bones: mergePose({
            mixamorigHips: [0, 0.04, 0],
            mixamorigSpine1: [0.14, 0.18, 0],
            mixamorigRightArm: [0.18, 1.18, 0.26],
            mixamorigRightForeArm: [0, 0.95, 0],
          }),
        },
        { time: 0.44, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 6. Grapple Reach / Lunge (Ushlash — level-drop step-in wrapping both arms onto lapel & belt)
  const ushlash = buildClipFromFrames(
    'GrappleReach',
    0.46,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.14,
          hipsPos: [0, 0.87, 0.06],
          bones: mergePose({
            mixamorigSpine: [0.2, 0, 0],
            mixamorigSpine1: [0.16, 0, 0],
            mixamorigLeftArm: [0.2, -1.24, -0.32],
            mixamorigLeftForeArm: [0, -0.72, 0],
            mixamorigRightArm: [0.2, 1.24, 0.32],
            mixamorigRightForeArm: [0, 0.72, 0],
            mixamorigLeftUpLeg: [-0.48, 0.1, 0.06],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
          }),
        },
        {
          time: 0.26,
          hipsPos: [0, 0.88, 0.13],
          bones: mergePose({
            mixamorigSpine: [0.22, 0, 0],
            mixamorigSpine1: [0.18, 0, 0],
            mixamorigLeftArm: [0.16, -1.36, -0.14],
            mixamorigLeftForeArm: [0, -0.44, 0],
            mixamorigRightArm: [0.16, 1.36, 0.14],
            mixamorigRightForeArm: [0, 0.44, 0],
            mixamorigLeftUpLeg: [-0.56, 0.1, 0.06],
            mixamorigLeftLeg: [0.88, 0, 0],
            mixamorigLeftFoot: [-0.32, 0, 0],
          }),
        },
        {
          time: 0.46,
          hipsPos: [0, 0.89, 0.06],
          bones: mergePose({
            mixamorigSpine: [0.16, 0, 0],
            mixamorigLeftArm: [0.18, -1.24, -0.18],
            mixamorigLeftForeArm: [0, -0.82, 0],
            mixamorigRightArm: [0.18, 1.24, 0.18],
            mixamorigRightForeArm: [0, 0.82, 0],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 7. Grappling Clinch Loop (close chest-to-chest grip, hands planted directly onto collar & belt)
  const grappling = buildClipFromFrames(
    'Grappling',
    1.4,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, -0.06, 0],
            mixamorigSpine: [0.18, 0.04, 0],
            mixamorigSpine1: [0.14, 0.04, 0],
            mixamorigHead: [-0.14, 0.06, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.22, -1.26, -0.18],
            mixamorigLeftForeArm: [0, -0.78, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.22, 1.26, 0.18],
            mixamorigRightForeArm: [0, 0.78, 0],
            mixamorigLeftUpLeg: [-0.46, 0.12, 0.08],
            mixamorigLeftLeg: [0.76, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
            mixamorigRightUpLeg: [0.2, -0.12, -0.08],
            mixamorigRightLeg: [0.42, 0, 0],
            mixamorigRightFoot: [-0.52, 0, 0],
          }),
        },
        {
          time: 0.7,
          hipsPos: [0.015, 0.88, 0.06],
          bones: mergePose({
            mixamorigHips: [0, 0.06, 0],
            mixamorigSpine: [0.22, -0.06, 0],
            mixamorigSpine1: [0.16, -0.05, 0],
            mixamorigHead: [-0.16, -0.06, 0],
            mixamorigLeftShoulder: [0, -0.2, 0.04],
            mixamorigLeftArm: [0.24, -1.28, -0.2],
            mixamorigLeftForeArm: [0, -0.82, 0],
            mixamorigRightShoulder: [0, 0.2, -0.04],
            mixamorigRightArm: [0.24, 1.28, 0.2],
            mixamorigRightForeArm: [0, 0.82, 0],
            mixamorigLeftUpLeg: [-0.5, 0.12, 0.08],
            mixamorigLeftLeg: [0.84, 0, 0],
            mixamorigLeftFoot: [-0.34, 0, 0],
            mixamorigRightUpLeg: [0.24, -0.12, -0.08],
            mixamorigRightLeg: [0.46, 0, 0],
            mixamorigRightFoot: [-0.56, 0, 0],
          }),
        },
        {
          time: 1.4,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, -0.06, 0],
            mixamorigSpine: [0.18, 0.04, 0],
            mixamorigSpine1: [0.14, 0.04, 0],
            mixamorigHead: [-0.14, 0.06, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.22, -1.26, -0.18],
            mixamorigLeftForeArm: [0, -0.78, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.22, 1.26, 0.18],
            mixamorigRightForeArm: [0, 0.78, 0],
            mixamorigLeftUpLeg: [-0.46, 0.12, 0.08],
            mixamorigLeftLeg: [0.76, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
            mixamorigRightUpLeg: [0.2, -0.12, -0.08],
            mixamorigRightLeg: [0.42, 0, 0],
            mixamorigRightFoot: [-0.52, 0, 0],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 8. Left-Hand High Collar & Right Belt Grip (reaches directly onto opponent lapel & belt at 0.62m)
  const left_hand_grip = buildClipFromFrames(
    'LeftHandGrip',
    1.2,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, 0.1, 0],
            mixamorigSpine: [0.18, -0.06, 0],
            mixamorigSpine1: [0.14, -0.06, 0],
            mixamorigHead: [-0.14, -0.04, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.24, -1.24, -0.06],
            mixamorigLeftForeArm: [0, -0.96, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.06, 1.20, -0.34],
            mixamorigRightForeArm: [0, 0.94, 0],
            mixamorigLeftUpLeg: [-0.48, 0.12, 0.08],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
          }),
        },
        {
          time: 0.6,
          hipsPos: [-0.012, 0.88, 0.06],
          bones: mergePose({
            mixamorigHips: [0, 0.14, 0],
            mixamorigSpine: [0.22, -0.1, 0],
            mixamorigSpine1: [0.16, -0.08, 0],
            mixamorigLeftShoulder: [0, -0.2, 0.04],
            mixamorigLeftArm: [0.26, -1.26, -0.04],
            mixamorigLeftForeArm: [0, -1.0, 0],
            mixamorigRightShoulder: [0, 0.2, -0.04],
            mixamorigRightArm: [0.08, 1.22, -0.32],
            mixamorigRightForeArm: [0, 0.98, 0],
            mixamorigLeftUpLeg: [-0.52, 0.12, 0.08],
            mixamorigLeftLeg: [0.84, 0, 0],
            mixamorigLeftFoot: [-0.32, 0, 0],
          }),
        },
        {
          time: 1.2,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, 0.1, 0],
            mixamorigSpine: [0.18, -0.06, 0],
            mixamorigSpine1: [0.14, -0.06, 0],
            mixamorigHead: [-0.14, -0.04, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.24, -1.24, -0.06],
            mixamorigLeftForeArm: [0, -0.96, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.06, 1.20, -0.34],
            mixamorigRightForeArm: [0, 0.94, 0],
            mixamorigLeftUpLeg: [-0.48, 0.12, 0.08],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 9. Right-Hand High Collar & Left Belt Grip
  const right_hand_grip = buildClipFromFrames(
    'RightHandGrip',
    1.2,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, -0.1, 0],
            mixamorigSpine: [0.18, 0.06, 0],
            mixamorigSpine1: [0.14, 0.06, 0],
            mixamorigHead: [-0.14, 0.04, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.24, 1.24, 0.06],
            mixamorigRightForeArm: [0, 0.96, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.06, -1.20, 0.34],
            mixamorigLeftForeArm: [0, -0.94, 0],
            mixamorigRightUpLeg: [-0.44, -0.12, -0.08],
            mixamorigRightLeg: [0.74, 0, 0],
            mixamorigRightFoot: [-0.3, 0, 0],
          }),
        },
        {
          time: 0.6,
          hipsPos: [0.012, 0.88, 0.06],
          bones: mergePose({
            mixamorigHips: [0, -0.14, 0],
            mixamorigSpine: [0.22, 0.1, 0],
            mixamorigSpine1: [0.16, 0.08, 0],
            mixamorigRightShoulder: [0, 0.2, -0.04],
            mixamorigRightArm: [0.26, 1.26, 0.04],
            mixamorigRightForeArm: [0, 1.0, 0],
            mixamorigLeftShoulder: [0, -0.2, 0.04],
            mixamorigLeftArm: [0.08, -1.22, 0.32],
            mixamorigLeftForeArm: [0, -0.98, 0],
            mixamorigRightUpLeg: [-0.48, -0.12, -0.08],
            mixamorigRightLeg: [0.8, 0, 0],
            mixamorigRightFoot: [-0.32, 0, 0],
          }),
        },
        {
          time: 1.2,
          hipsPos: [0, 0.89, 0.05],
          bones: mergePose({
            mixamorigHips: [0, -0.1, 0],
            mixamorigSpine: [0.18, 0.06, 0],
            mixamorigSpine1: [0.14, 0.06, 0],
            mixamorigHead: [-0.14, 0.04, 0],
            mixamorigRightShoulder: [0, 0.18, -0.04],
            mixamorigRightArm: [0.24, 1.24, 0.06],
            mixamorigRightForeArm: [0, 0.96, 0],
            mixamorigLeftShoulder: [0, -0.18, 0.04],
            mixamorigLeftArm: [0.06, -1.20, 0.34],
            mixamorigLeftForeArm: [0, -0.94, 0],
            mixamorigRightUpLeg: [-0.44, -0.12, -0.08],
            mixamorigRightLeg: [0.74, 0, 0],
            mixamorigRightFoot: [-0.3, 0, 0],
          }),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 10. Kick / Foot attack (Tepish — knee chamber, crisp snap, balanced recoil)
  const tepish = buildClipFromFrames(
    'Sweep',
    0.58,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.14,
          hipsPos: [0, 0.91, 0.02],
          bones: mergePose({
            mixamorigHips: [0, 0.28, 0],
            mixamorigSpine: [-0.06, -0.24, -0.1],
            mixamorigRightUpLeg: [-1.18, 0.22, -0.16],
            mixamorigRightLeg: [1.48, 0, 0],
            mixamorigLeftUpLeg: [-0.42, 0, 0.08],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.36, 0, 0],
          }),
        },
        {
          time: 0.26,
          hipsPos: [0, 0.9, 0.08],
          bones: mergePose({
            mixamorigHips: [0, 0.46, 0],
            mixamorigSpine: [-0.14, -0.4, -0.18],
            mixamorigRightUpLeg: [-1.05, 0.38, -0.26],
            mixamorigRightLeg: [0.16, 0, 0],
            mixamorigRightFoot: [0.18, 0, 0],
            mixamorigLeftUpLeg: [-0.46, 0, 0.08],
            mixamorigLeftLeg: [0.82, 0, 0],
            mixamorigLeftFoot: [-0.36, 0, 0],
            mixamorigLeftArm: [0.12, -0.65, -0.65],
            mixamorigRightArm: [0.12, 0.65, 0.65],
          }),
        },
        {
          time: 0.42,
          hipsPos: [0, 0.91, 0.03],
          bones: mergePose({
            mixamorigHips: [0, 0.22, 0],
            mixamorigRightUpLeg: [-0.95, 0.18, -0.12],
            mixamorigRightLeg: [1.28, 0, 0],
          }),
        },
        { time: 0.58, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 11. Technique 1: Yelkadan oshirib uloqtirish (Shoulder Throw / Yelka osha, 1.32s)
  // Attacker drops cleanly under opponent's waist & bends forward so opponent travels directly OVER back/shoulder
  const shoulder_throw = buildClipFromFrames(
    'ShoulderThrow',
    1.32,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          // Kuzushi pull-in & rapid 180-degree entry turn
          time: 0.18,
          hipsPos: [0, 0.83, 0.06],
          bones: mergePose({
            mixamorigHips: [0, -1.62, 0],
            mixamorigSpine: [0.22, -0.16, 0],
            mixamorigRightArm: [0.16, 1.24, 0.08],
            mixamorigRightForeArm: [0, 1.48, 0],
            mixamorigLeftArm: [0.14, -1.2, -0.26],
            mixamorigLeftUpLeg: [-0.68, 0, 0.08],
            mixamorigLeftLeg: [1.14, 0, 0],
            mixamorigLeftFoot: [-0.46, 0, 0],
            mixamorigRightUpLeg: [-0.62, 0, -0.08],
            mixamorigRightLeg: [1.06, 0, 0],
            mixamorigRightFoot: [-0.44, 0, 0],
          }),
        },
        {
          // Deep squat loading opponent tightly onto back/shoulder (commitTime ≈ 0.28 -> t=0.37)
          time: 0.37,
          hipsPos: [0, 0.71, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -2.92, 0],
            mixamorigSpine: [0.38, -0.14, 0],
            mixamorigSpine1: [0.36, -0.12, 0],
            mixamorigHead: [-0.16, -0.14, 0],
            mixamorigRightArm: [0.2, 1.24, -0.16],
            mixamorigRightForeArm: [0, 1.56, 0],
            mixamorigLeftArm: [0.18, -1.24, -0.28],
            mixamorigLeftForeArm: [0, -1.32, 0],
            mixamorigLeftUpLeg: [-1.02, 0, 0.1],
            mixamorigLeftLeg: [1.68, 0, 0],
            mixamorigLeftFoot: [-0.66, 0, 0],
            mixamorigRightUpLeg: [-0.96, 0, -0.1],
            mixamorigRightLeg: [1.6, 0, 0],
            mixamorigRightFoot: [-0.64, 0, 0],
          }),
        },
        {
          // Explosive leg extension + deep forward chest bend hoisting opponent straight OVER shoulder!
          time: 0.68,
          hipsPos: [0, 0.88, 0.12],
          bones: mergePose({
            mixamorigHips: [0, -3.08, 0],
            mixamorigSpine: [0.76, -0.1, 0.1],
            mixamorigSpine1: [0.68, -0.08, 0.08],
            mixamorigHead: [0.14, -0.2, 0],
            mixamorigRightArm: [0.32, 1.48, 0.44],
            mixamorigRightForeArm: [0, 1.12, 0],
            mixamorigLeftArm: [0.28, -1.48, -0.14],
            mixamorigLeftForeArm: [0, -0.96, 0],
            mixamorigLeftUpLeg: [-0.34, 0, 0.08],
            mixamorigLeftLeg: [0.54, 0, 0],
            mixamorigLeftFoot: [-0.2, 0, 0],
            mixamorigRightUpLeg: [-0.28, 0, -0.08],
            mixamorigRightLeg: [0.46, 0, 0],
            mixamorigRightFoot: [-0.18, 0, 0],
          }),
        },
        {
          // Follow-through driving defender cleanly onto mat ahead
          time: 1.0,
          hipsPos: [0, 0.89, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -1.65, 0],
            mixamorigSpine: [0.32, 0.22, 0],
            mixamorigRightArm: [0.18, 1.15, 0.42],
            mixamorigLeftArm: [0.14, -0.95, -0.52],
          }),
        },
        { time: 1.32, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 12. Technique 2: Belidan oshirib uloqtirish (Hip Throw / Bel osha, 1.26s)
  const hip_throw = buildClipFromFrames(
    'HipThrow',
    1.26,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          // Pivot inside and wrap right arm tightly around opponent's red belt
          time: 0.28,
          hipsPos: [-0.04, 0.78, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -1.58, 0],
            mixamorigSpine: [0.26, -0.24, 0],
            mixamorigSpine1: [0.22, -0.18, 0],
            mixamorigRightArm: [0.16, 1.34, -0.34],
            mixamorigRightForeArm: [0, 1.38, 0],
            mixamorigLeftArm: [0.2, -1.26, -0.28],
            mixamorigLeftForeArm: [0, -1.14, 0],
            mixamorigLeftUpLeg: [-0.84, 0, 0.09],
            mixamorigLeftLeg: [1.36, 0, 0],
            mixamorigLeftFoot: [-0.52, 0, 0],
            mixamorigRightUpLeg: [-0.76, 0, -0.09],
            mixamorigRightLeg: [1.26, 0, 0],
            mixamorigRightFoot: [-0.5, 0, 0],
          }),
        },
        {
          // Load opponent squarely across hip and drive upward
          time: 0.52,
          hipsPos: [-0.02, 0.88, 0.1],
          bones: mergePose({
            mixamorigHips: [0, -2.84, 0],
            mixamorigSpine: [0.46, -0.14, 0.12],
            mixamorigSpine1: [0.38, -0.1, 0.08],
            mixamorigRightArm: [0.22, 1.38, -0.08],
            mixamorigLeftArm: [0.24, -1.34, -0.36],
            mixamorigLeftUpLeg: [-0.42, 0, 0.08],
            mixamorigLeftLeg: [0.7, 0, 0],
            mixamorigLeftFoot: [-0.28, 0, 0],
            mixamorigRightUpLeg: [-0.34, 0, -0.08],
            mixamorigRightLeg: [0.6, 0, 0],
            mixamorigRightFoot: [-0.26, 0, 0],
          }),
        },
        {
          // Forward-rotational hip snap whipping opponent cleanly over hip
          time: 0.78,
          hipsPos: [0, 0.9, 0.12],
          bones: mergePose({
            mixamorigHips: [0, -2.96, 0],
            mixamorigSpine: [0.62, 0.2, 0.14],
            mixamorigSpine1: [0.48, 0.16, 0.1],
            mixamorigRightArm: [0.24, 1.42, 0.28],
            mixamorigLeftArm: [0.26, -1.42, -0.45],
            mixamorigLeftUpLeg: [-0.32, 0, 0.08],
            mixamorigLeftLeg: [0.54, 0, 0],
            mixamorigLeftFoot: [-0.22, 0, 0],
            mixamorigRightUpLeg: [-0.24, 0, -0.08],
            mixamorigRightLeg: [0.42, 0, 0],
            mixamorigRightFoot: [-0.18, 0, 0],
          }),
        },
        {
          time: 1.02,
          hipsPos: [0, 0.9, 0.06],
          bones: mergePose({
            mixamorigHips: [0, -1.55, 0],
            mixamorigSpine: [0.22, 0.15, 0],
          }),
        },
        { time: 1.26, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 13. Technique 3: Oyoqdan chalish (Leg Trip / Osoto-gari, 1.04s — hooked directly behind defender's knee/calf)
  const leg_trip = buildClipFromFrames(
    'LegTrip',
    1.04,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          // Close side-step & hook right shin directly behind opponent's calf at commitTime (t=0.27)
          time: 0.27,
          hipsPos: [-0.04, 0.89, 0.12],
          bones: mergePose({
            mixamorigHips: [0, 0.18, 0],
            mixamorigSpine: [0.16, 0.16, -0.06],
            mixamorigLeftUpLeg: [-0.46, 0, 0.08],
            mixamorigLeftLeg: [0.76, 0, 0],
            mixamorigLeftFoot: [-0.3, 0, 0],
            mixamorigRightUpLeg: [-0.96, -0.06, -0.06],
            mixamorigRightLeg: [0.38, 0, 0],
            mixamorigLeftArm: [0.22, -1.28, -0.2],
            mixamorigRightArm: [0.24, 1.32, 0.18],
          }),
        },
        {
          // Contact reap right through opponent's calf + chest drive (t=0.44)
          time: 0.44,
          hipsPos: [-0.04, 0.88, 0.18],
          bones: mergePose({
            mixamorigHips: [0, 0.02, 0],
            mixamorigSpine: [0.34, 0.22, 0.06],
            mixamorigSpine1: [0.28, 0.18, 0],
            mixamorigLeftUpLeg: [-0.54, 0, 0.08],
            mixamorigLeftLeg: [0.88, 0, 0],
            mixamorigLeftFoot: [-0.34, 0, 0],
            mixamorigRightUpLeg: [0.16, 0.04, -0.06],
            mixamorigRightLeg: [0.34, 0, 0],
            mixamorigLeftArm: [0.24, -1.36, -0.34],
            mixamorigRightArm: [0.24, 1.36, 0.34],
          }),
        },
        {
          // Full backward leg extension follow-through
          time: 0.66,
          hipsPos: [-0.04, 0.88, 0.22],
          bones: mergePose({
            mixamorigHips: [0, -0.14, 0],
            mixamorigSpine: [0.46, 0.28, 0.1],
            mixamorigSpine1: [0.38, 0.22, 0],
            mixamorigLeftUpLeg: [-0.58, 0, 0.08],
            mixamorigLeftLeg: [0.92, 0, 0],
            mixamorigLeftFoot: [-0.34, 0, 0],
            mixamorigRightUpLeg: [0.74, 0.08, -0.08],
            mixamorigRightLeg: [0.22, 0, 0],
            mixamorigLeftArm: [0.24, -1.38, -0.4],
            mixamorigRightArm: [0.24, 1.38, 0.42],
          }),
        },
        { time: 1.04, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 14. Technique 4: Oyoqni supurish (Foot Sweep / De-ashi-barai, 0.98s — extended forward sole sweep across ankle)
  const foot_sweep = buildClipFromFrames(
    'FootSweep',
    0.98,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          time: 0.22,
          hipsPos: [-0.06, 0.89, 0.06],
          bones: mergePose({
            mixamorigHips: [0, -0.28, -0.05],
            mixamorigSpine: [0.16, 0.3, -0.12],
            mixamorigLeftArm: [0.22, -1.28, -0.22],
            mixamorigRightArm: [0.16, 1.16, 0.5],
            mixamorigLeftUpLeg: [-0.42, 0, 0.08],
            mixamorigLeftLeg: [0.7, 0, 0],
            mixamorigLeftFoot: [-0.28, 0, 0],
            mixamorigRightUpLeg: [-0.36, -0.18, -0.34],
            mixamorigRightLeg: [0.24, 0, 0],
          }),
        },
        {
          // Extended sweeping crescent foot making direct contact across opponent's lead ankle
          time: 0.46,
          hipsPos: [0.02, 0.88, 0.14],
          bones: mergePose({
            mixamorigHips: [0, 0.42, 0.06],
            mixamorigSpine: [0.2, -0.42, 0.16],
            mixamorigLeftArm: [0.2, -1.04, -0.62],
            mixamorigRightArm: [0.26, 1.38, 0.18],
            mixamorigLeftUpLeg: [-0.46, 0, 0.08],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.32, 0, 0],
            mixamorigRightUpLeg: [-0.66, 0.42, 0.22],
            mixamorigRightLeg: [0.12, 0, 0],
          }),
        },
        { time: 0.98, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 15. Technique 5: Ko'tarib uloqtirish (Lifting Belt Throw, 1.42s)
  const lifting_throw = buildClipFromFrames(
    'LiftingThrow',
    1.42,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          // Deep squat wrapping both arms tightly onto opponent's red belt
          time: 0.34,
          hipsPos: [0, 0.72, 0.12],
          bones: mergePose({
            mixamorigHips: [0, 0, 0],
            mixamorigSpine: [0.3, 0, 0],
            mixamorigSpine1: [0.24, 0, 0],
            mixamorigLeftArm: [0.08, -1.28, -0.36],
            mixamorigLeftForeArm: [0, -1.24, 0],
            mixamorigRightArm: [0.08, 1.28, 0.36],
            mixamorigRightForeArm: [0, 1.24, 0],
            mixamorigLeftUpLeg: [-0.94, 0.08, 0.1],
            mixamorigLeftLeg: [1.56, 0, 0],
            mixamorigLeftFoot: [-0.62, 0, 0],
            mixamorigRightUpLeg: [-0.9, -0.08, -0.1],
            mixamorigRightLeg: [1.52, 0, 0],
            mixamorigRightFoot: [-0.62, 0, 0],
          }),
        },
        {
          // Full leg drive + chest arch hoisting opponent off the mat inside locked belt grip
          time: 0.66,
          hipsPos: [0, 0.98, 0.06],
          bones: mergePose({
            mixamorigHips: [0, 0.34, 0],
            mixamorigSpine: [-0.24, 0.18, 0],
            mixamorigSpine1: [-0.26, 0.16, 0],
            mixamorigHead: [-0.2, 0, 0],
            mixamorigLeftArm: [0.44, -1.2, 0.16],
            mixamorigLeftForeArm: [0, -1.26, 0],
            mixamorigRightArm: [0.44, 1.2, -0.16],
            mixamorigRightForeArm: [0, 1.26, 0],
            mixamorigLeftUpLeg: [-0.08, 0.06, 0.08],
            mixamorigLeftLeg: [0.16, 0, 0],
            mixamorigLeftFoot: [-0.08, 0, 0],
            mixamorigRightUpLeg: [-0.08, -0.06, -0.08],
            mixamorigRightLeg: [0.16, 0, 0],
            mixamorigRightFoot: [-0.08, 0, 0],
          }),
        },
        {
          // 105-deg rotational whip slamming opponent onto side mat
          time: 1.0,
          hipsPos: [0, 0.87, 0.12],
          bones: mergePose({
            mixamorigHips: [0, 1.35, 0],
            mixamorigSpine: [0.46, 0.4, 0.16],
            mixamorigSpine1: [0.4, 0.28, 0],
            mixamorigLeftArm: [0.24, -1.34, -0.38],
            mixamorigRightArm: [0.24, 1.34, 0.38],
            mixamorigLeftUpLeg: [-0.58, 0, 0.1],
            mixamorigLeftLeg: [0.98, 0, 0],
            mixamorigLeftFoot: [-0.4, 0, 0],
          }),
        },
        { time: 1.42, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 16. Technique 6: Yon tomonga uloqtirish (Side Throw / Yonlama, 1.16s)
  const side_throw = buildClipFromFrames(
    'SideThrow',
    1.16,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          time: 0.29,
          hipsPos: [0, 0.83, 0.08],
          bones: mergePose({
            mixamorigHips: [0, 0.68, 0],
            mixamorigSpine: [0.2, 0.24, -0.24],
            mixamorigLeftArm: [0.2, -1.28, -0.22],
            mixamorigRightArm: [0.16, 1.3, -0.3],
            mixamorigLeftUpLeg: [-0.66, 0, 0.18],
            mixamorigLeftLeg: [1.08, 0, 0],
            mixamorigLeftFoot: [-0.42, 0, 0],
            mixamorigRightUpLeg: [-0.56, 0, -0.14],
            mixamorigRightLeg: [0.98, 0, 0],
            mixamorigRightFoot: [-0.42, 0, 0],
          }),
        },
        {
          time: 0.5,
          hipsPos: [0, 0.88, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -0.28, 0],
            mixamorigSpine: [0.28, -0.12, 0.12],
            mixamorigLeftArm: [0.24, -1.34, -0.38],
            mixamorigRightArm: [0.22, 1.34, 0.14],
            mixamorigLeftUpLeg: [-0.46, 0, 0.12],
            mixamorigLeftLeg: [0.78, 0, 0],
            mixamorigLeftFoot: [-0.32, 0, 0],
          }),
        },
        {
          time: 0.74,
          hipsPos: [0, 0.9, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -1.28, 0],
            mixamorigSpine: [0.34, -0.48, 0.36],
            mixamorigSpine1: [0.28, -0.38, 0.24],
            mixamorigLeftArm: [0.24, -1.38, -0.58],
            mixamorigRightArm: [0.24, 1.38, 0.48],
          }),
        },
        { time: 1.16, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 17. Technique 7: Orqaga yiqitish (Backward Takedown / Chest-Drive, 1.08s)
  const backward_takedown = buildClipFromFrames(
    'BackwardTakedown',
    1.08,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          time: 0.26,
          hipsPos: [0, 0.82, 0.08],
          bones: mergePose({
            mixamorigSpine: [0.28, 0, 0],
            mixamorigSpine1: [0.24, 0, 0],
            mixamorigLeftArm: [0.16, -1.32, -0.3],
            mixamorigLeftForeArm: [0, -1.04, 0],
            mixamorigRightArm: [0.16, 1.32, 0.3],
            mixamorigRightForeArm: [0, 1.04, 0],
            mixamorigLeftUpLeg: [-0.72, 0.08, 0.08],
            mixamorigLeftLeg: [1.18, 0, 0],
            mixamorigLeftFoot: [-0.46, 0, 0],
          }),
        },
        {
          time: 0.64,
          hipsPos: [0, 0.86, 0.26],
          bones: mergePose({
            mixamorigSpine: [0.48, 0, 0],
            mixamorigSpine1: [0.4, 0, 0],
            mixamorigLeftArm: [0.18, -1.46, -0.18],
            mixamorigLeftForeArm: [0, -0.4, 0],
            mixamorigRightArm: [0.18, 1.46, 0.18],
            mixamorigRightForeArm: [0, 0.4, 0],
            mixamorigLeftUpLeg: [-0.78, 0, 0.08],
            mixamorigLeftLeg: [1.14, 0, 0],
            mixamorigLeftFoot: [-0.36, 0, 0],
            mixamorigRightUpLeg: [0.48, 0, -0.08],
            mixamorigRightLeg: [0.32, 0, 0],
          }),
        },
        { time: 1.08, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 18. Technique 8: Muvozanatdan chiqarish (Balance Breaking / Kuzushi Snap, 0.70s)
  const balance_break = buildClipFromFrames(
    'BalanceBreak',
    0.7,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.89, 0.04], bones: STANCE_BASE },
        {
          time: 0.2,
          hipsPos: [0, 0.88, 0.08],
          bones: mergePose({
            mixamorigHips: [0, -0.34, 0],
            mixamorigSpine: [0.22, -0.26, 0],
            mixamorigLeftArm: [0.24, -1.3, -0.18],
            mixamorigRightArm: [0.2, 1.28, 0.44],
          }),
        },
        {
          time: 0.44,
          hipsPos: [0, 0.9, -0.04],
          bones: mergePose({
            mixamorigHips: [0, 0.42, 0],
            mixamorigSpine: [0.12, 0.42, -0.16],
            mixamorigLeftArm: [0.08, -1.08, -0.52],
            mixamorigLeftForeArm: [0, -1.2, 0],
            mixamorigRightArm: [0.1, 1.12, 0.54],
            mixamorigRightForeArm: [0, 1.2, 0],
          }),
        },
        { time: 0.7, hipsPos: [0, 0.91, 0.04], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // Legacy 'usul' points to a crisp hip throw
  const usul = hip_throw.clone();
  usul.name = 'Usul';

  // 19. Falling Forward: tucked overhead somersault (+0.32 -> +1.62 -> +3.18 -> +4.65 -> +4.80 == -1.48)
  // High tucked core ensures head & chest travel ABOVE attacker's bent back/shoulder, slamming at t=0.76
  const falling_forward = buildClipFromFrames(
    'FallingForward',
    1.0,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.92, 0],
          bones: mergePose({
            mixamorigHips: [0.32, 0, 0],
            mixamorigSpine: [0.36, 0, 0],
            mixamorigSpine1: [0.26, 0, 0],
            mixamorigHead: [0.26, 0, 0],
            mixamorigLeftArm: [0.22, -1.05, -0.35],
            mixamorigRightArm: [0.22, 1.05, 0.35],
          }),
        },
        {
          // Tight tuck riding up onto & over attacker's back/shoulder (head stays elevated near core)
          time: 0.24,
          hipsPos: [0, 0.98, 0],
          bones: mergePose({
            mixamorigHips: [1.62, 0, 0.12],
            mixamorigSpine: [0.46, 0, 0],
            mixamorigSpine1: [0.32, 0, 0],
            mixamorigHead: [0.42, 0, 0],
            mixamorigLeftArm: [0.22, -0.5, -0.35],
            mixamorigRightArm: [0.22, 0.5, 0.35],
            mixamorigLeftUpLeg: [-1.18, 0, 0.12],
            mixamorigLeftLeg: [1.62, 0, 0],
            mixamorigRightUpLeg: [-1.06, 0, -0.12],
            mixamorigRightLeg: [1.5, 0, 0],
          }),
        },
        {
          // Inverted apex cleanly OVER shoulder/hip (hips high, legs sweeping overhead, head tucked close to chest)
          time: 0.48,
          hipsPos: [0, 1.02, 0],
          bones: mergePose({
            mixamorigHips: [3.18, 0, 0.12],
            mixamorigSpine: [0.5, 0, 0],
            mixamorigSpine1: [0.36, 0, 0],
            mixamorigHead: [0.48, 0, 0],
            mixamorigLeftArm: [0.18, -0.35, -0.52],
            mixamorigRightArm: [0.18, 0.35, 0.52],
            mixamorigLeftUpLeg: [-0.92, 0, 0.12],
            mixamorigLeftLeg: [1.34, 0, 0],
            mixamorigRightUpLeg: [-0.82, 0, -0.12],
            mixamorigRightLeg: [1.22, 0, 0],
          }),
        },
        {
          // Crisp Ukemi breakfall slap onto upper back at u=1.0 (t=0.76)
          time: 0.76,
          hipsPos: [0, 0.28, 0],
          bones: mergePose({
            mixamorigHips: [4.65, 0, 0.08],
            mixamorigSpine: [0.18, 0, 0],
            mixamorigHead: [0.38, 0, 0],
            mixamorigLeftArm: [0.06, -0.26, -1.12],
            mixamorigLeftForeArm: [0, -0.2, 0],
            mixamorigRightArm: [0.06, 0.26, 1.12],
            mixamorigRightForeArm: [0, 0.2, 0],
            mixamorigLeftUpLeg: [-0.34, 0, 0.12],
            mixamorigLeftLeg: [0.42, 0, 0],
            mixamorigRightUpLeg: [-0.26, 0, -0.12],
            mixamorigRightLeg: [0.34, 0, 0],
          }),
        },
        {
          time: 1.0,
          hipsPos: [0, 0.2, 0],
          bones: mergePose({
            ...GROUNDED_BASE,
            mixamorigHips: [Math.PI * 2 - 1.48, 0, 0.08],
          }),
        },
      ],
      { snapFeet: false },
    ),
  );

  // 20. Falling Backward (legs swept UP cleanly in air, slamming at t=0.74)
  const falling_backward = buildClipFromFrames(
    'FallingBackward',
    1.0,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.92, 0],
          bones: mergePose({
            mixamorigSpine: [-0.28, 0, 0],
            mixamorigHead: [0.24, 0, 0],
            mixamorigLeftArm: [0.2, -0.78, -0.52],
            mixamorigRightArm: [0.2, 0.78, 0.52],
            mixamorigRightUpLeg: [-0.46, 0, -0.08],
            mixamorigLeftUpLeg: [-0.56, 0, 0.08],
            mixamorigLeftLeg: [0.74, 0, 0],
            mixamorigLeftFoot: [-0.24, 0, 0],
          }),
        },
        {
          // Mid-air leg-kick upward as legs are swept out from underneath
          time: 0.32,
          hipsPos: [0, 0.76, 0],
          bones: mergePose({
            mixamorigHips: [-1.14, 0, -0.1],
            mixamorigSpine: [0.22, 0, 0],
            mixamorigHead: [0.46, 0, 0],
            mixamorigLeftArm: [0.14, -0.36, -0.78],
            mixamorigRightArm: [0.14, 0.36, 0.78],
            mixamorigLeftUpLeg: [-1.02, 0, 0.14],
            mixamorigLeftLeg: [0.34, 0, 0],
            mixamorigRightUpLeg: [-0.88, 0, -0.14],
            mixamorigRightLeg: [0.28, 0, 0],
          }),
        },
        {
          // Crisp mat ukemi slam
          time: 0.74,
          hipsPos: [0, 0.22, 0],
          bones: mergePose({
            mixamorigHips: [-1.48, 0, 0.08],
            mixamorigSpine: [0.14, 0, 0],
            mixamorigHead: [0.36, 0, 0],
            mixamorigLeftArm: [0.05, -0.25, -1.14],
            mixamorigRightArm: [0.05, 0.25, 1.14],
            mixamorigLeftUpLeg: [-0.26, 0, 0.1],
            mixamorigLeftLeg: [0.32, 0, 0],
            mixamorigRightUpLeg: [-0.22, 0, -0.1],
            mixamorigRightLeg: [0.26, 0, 0],
          }),
        },
        {
          time: 1.0,
          hipsPos: [0, 0.2, 0],
          bones: GROUNDED_BASE,
        },
      ],
      { snapFeet: false },
    ),
  );

  const thrown = falling_backward.clone();
  thrown.name = 'Thrown';

  // 21. Grounded (breathing chest rise, wince head turn & knee gather preparing for stand-up)
  const grounded = buildClipFromFrames(
    'Grounded',
    1.0,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.2, 0], bones: GROUNDED_BASE },
        {
          time: 0.45,
          hipsPos: [0, 0.21, 0],
          bones: mergePose({
            ...GROUNDED_BASE,
            mixamorigSpine: [0.14, 0.05, 0],
            mixamorigHead: [0.32, -0.14, 0],
            mixamorigRightArm: [0.14, 0.48, 0.72],
            mixamorigRightForeArm: [0, 0.72, 0],
            mixamorigLeftUpLeg: [-0.34, 0, 0.1],
            mixamorigLeftLeg: [0.58, 0, 0],
          }),
        },
        {
          time: 0.8,
          hipsPos: [0, 0.22, 0],
          bones: mergePose({
            ...GROUNDED_BASE,
            mixamorigHips: [-1.42, 0.08, 0.1],
            mixamorigSpine: [0.18, 0.08, 0],
            mixamorigHead: [0.36, -0.1, 0],
            mixamorigLeftUpLeg: [-0.46, 0, 0.1],
            mixamorigLeftLeg: [0.76, 0, 0],
            mixamorigRightUpLeg: [-0.24, 0, -0.1],
            mixamorigRightLeg: [0.42, 0, 0],
          }),
        },
        { time: 1.0, hipsPos: [0, 0.2, 0], bones: GROUNDED_BASE },
      ],
      { snapFeet: false },
    ),
  );

  // 22. Knockdown (tucked realistic hit-to-mat slump)
  const knockdown = buildClipFromFrames(
    'Knockdown',
    0.65,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.22,
          hipsPos: [0, 0.72, -0.02],
          bones: mergePose({
            mixamorigHips: [-0.62, -0.1, 0.04],
            mixamorigSpine: [0.15, 0, 0],
            mixamorigHead: [0.26, 0, 0],
            mixamorigLeftArm: [0.12, -0.45, -0.75],
            mixamorigRightArm: [0.12, 0.45, 0.75],
            mixamorigLeftUpLeg: [-0.72, 0, 0.1],
            mixamorigLeftLeg: [1.05, 0, 0],
            mixamorigRightUpLeg: [-0.58, 0, -0.1],
            mixamorigRightLeg: [0.92, 0, 0],
          }),
        },
        {
          time: 0.44,
          hipsPos: [0, 0.34, 0],
          bones: mergePose({
            mixamorigHips: [-1.22, 0, 0.08],
            mixamorigSpine: [0.12, 0, 0],
            mixamorigHead: [0.3, 0, 0],
            mixamorigLeftArm: [0.08, -0.32, -0.95],
            mixamorigRightArm: [0.08, 0.32, 0.95],
            mixamorigLeftUpLeg: [-0.42, 0, 0.1],
            mixamorigLeftLeg: [0.58, 0, 0],
            mixamorigRightUpLeg: [-0.34, 0, -0.1],
            mixamorigRightLeg: [0.48, 0, 0],
          }),
        },
        {
          time: 0.65,
          hipsPos: [0, 0.2, 0],
          bones: GROUNDED_BASE,
        },
      ],
      { snapFeet: false },
    ),
  );

  // 23. Getting Up (Qayta turish — 6-stage martial-arts technical stand-up: roll -> elbow brace -> palm & foot plant -> tripod -> crouch push -> stance)
  const getting_up = buildClipFromFrames(
    'GettingUp',
    1.05,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.2, 0], bones: GROUNDED_BASE },
        {
          // 1. Tuck chin, roll onto right hip & plant right forearm brace
          time: 0.18,
          hipsPos: [0, 0.41, 0.02],
          bones: mergePose({
            mixamorigHips: [-1.02, 0.24, 0.22],
            mixamorigSpine: [0.34, -0.16, 0],
            mixamorigHead: [0.38, -0.12, 0],
            mixamorigRightArm: [0.14, 0.72, 0.56],
            mixamorigRightForeArm: [0, 0.92, 0],
            mixamorigLeftArm: [0.18, -0.68, -0.46],
            mixamorigLeftForeArm: [0, -0.78, 0],
            mixamorigLeftUpLeg: [-0.74, 0.08, 0.12],
            mixamorigLeftLeg: [1.3, 0, 0],
            mixamorigRightUpLeg: [-0.54, -0.08, -0.1],
            mixamorigRightLeg: [1.05, 0, 0],
          }),
        },
        {
          // 2. Sit upright onto braced palm, draw left foot cleanly flat on mat
          time: 0.38,
          hipsPos: [0, 0.54, 0.02],
          bones: mergePose({
            mixamorigHips: [-0.62, 0.36, 0.18],
            mixamorigSpine: [0.44, -0.2, 0],
            mixamorigSpine1: [0.22, -0.12, 0],
            mixamorigRightArm: [0.12, 0.96, 0.62],
            mixamorigRightForeArm: [0, 0.22, 0],
            mixamorigLeftArm: [0.24, -1.04, -0.45],
            mixamorigLeftForeArm: [0, -1.15, 0],
            mixamorigLeftUpLeg: [-1.18, 0.08, 0.12],
            mixamorigLeftLeg: [1.85, 0, 0],
            mixamorigLeftFoot: [-0.48, 0, 0],
            mixamorigRightUpLeg: [-0.82, -0.06, -0.12],
            mixamorigRightLeg: [1.58, 0, 0],
            mixamorigRightFoot: [-0.42, 0, 0],
          }),
        },
        {
          // 3. Tactical tripod hip-lift pushing off braced palm & front foot
          time: 0.58,
          hipsPos: [0, 0.68, 0.04],
          bones: mergePose({
            mixamorigHips: [-0.34, 0.2, 0.08],
            mixamorigSpine: [0.42, -0.12, 0],
            mixamorigSpine1: [0.24, -0.06, 0],
            mixamorigRightArm: [0.16, 1.02, 0.48],
            mixamorigRightForeArm: [0, 0.52, 0],
            mixamorigLeftArm: [0.28, -1.02, -0.42],
            mixamorigLeftForeArm: [0, -1.24, 0],
            mixamorigLeftUpLeg: [-1.06, 0.1, 0.1],
            mixamorigLeftLeg: [1.72, 0, 0],
            mixamorigLeftFoot: [-0.48, 0, 0],
            mixamorigRightUpLeg: [-0.64, -0.08, -0.1],
            mixamorigRightLeg: [1.26, 0, 0],
            mixamorigRightFoot: [-0.44, 0, 0],
          }),
        },
        {
          // 4. Rise into deep crouching guard on both planted feet
          time: 0.8,
          hipsPos: [0, 0.82, 0.05],
          bones: mergePose({
            mixamorigHips: [-0.1, -0.06, 0],
            mixamorigSpine: [0.3, 0.04, 0],
            mixamorigSpine1: [0.2, 0.04, 0],
            mixamorigLeftArm: [0.3, -0.94, -0.38],
            mixamorigLeftForeArm: [0, -1.32, 0.24],
            mixamorigRightArm: [0.32, 0.98, 0.38],
            mixamorigRightForeArm: [0, 1.36, -0.24],
            mixamorigLeftUpLeg: [-0.74, 0.12, 0.08],
            mixamorigLeftLeg: [1.26, 0, 0],
            mixamorigLeftFoot: [-0.46, 0, 0],
            mixamorigRightUpLeg: [-0.34, -0.12, -0.08],
            mixamorigRightLeg: [0.76, 0, 0],
            mixamorigRightFoot: [-0.42, 0, 0],
          }),
        },
        { time: 1.05, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true, skipIndices: [0, 1] },
    ),
  );

  // 24. Victory (G'alaba)
  const victory = buildClipFromFrames(
    'Victory',
    1.5,
    groundKeyframes(
      [
        {
          time: 0,
          hipsPos: [0, 0.95, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.05, 0, 0],
              mixamorigHead: [-0.1, 0.04, 0],
              mixamorigLeftShoulder: [0, -0.04, 0.24],
              mixamorigLeftArm: [0.16, -0.22, 0.72],
              mixamorigLeftForeArm: [0, -0.45, 0],
              mixamorigLeftHand: [0, 0, 0],
              mixamorigRightShoulder: [0, 0.04, -0.24],
              mixamorigRightArm: [0.16, 0.22, -0.72],
              mixamorigRightForeArm: [0, 0.45, 0],
              mixamorigRightHand: [0, 0, 0],
              mixamorigLeftUpLeg: [-0.08, 0.1, 0.08],
              mixamorigLeftLeg: [0.15, 0, 0],
              mixamorigRightUpLeg: [-0.08, -0.1, -0.08],
              mixamorigRightLeg: [0.15, 0, 0],
            },
            HERO_BASE,
          ),
        },
        {
          time: 0.75,
          hipsPos: [0, 0.96, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.08, 0, 0],
              mixamorigHead: [-0.14, 0.04, 0],
              mixamorigLeftShoulder: [0, -0.04, 0.3],
              mixamorigLeftArm: [0.16, -0.18, 0.85],
              mixamorigLeftForeArm: [0, -0.35, 0],
              mixamorigLeftHand: [0, 0, 0],
              mixamorigRightShoulder: [0, 0.04, -0.3],
              mixamorigRightArm: [0.16, 0.18, -0.85],
              mixamorigRightForeArm: [0, 0.35, 0],
              mixamorigRightHand: [0, 0, 0],
              mixamorigLeftUpLeg: [-0.08, 0.1, 0.08],
              mixamorigLeftLeg: [0.15, 0, 0],
              mixamorigRightUpLeg: [-0.08, -0.1, -0.08],
              mixamorigRightLeg: [0.15, 0, 0],
            },
            HERO_BASE,
          ),
        },
        {
          time: 1.5,
          hipsPos: [0, 0.95, 0],
          bones: mergePose(
            {
              mixamorigSpine: [-0.05, 0, 0],
              mixamorigHead: [-0.1, 0.04, 0],
              mixamorigLeftShoulder: [0, -0.04, 0.24],
              mixamorigLeftArm: [0.16, -0.22, 0.72],
              mixamorigLeftForeArm: [0, -0.45, 0],
              mixamorigLeftHand: [0, 0, 0],
              mixamorigRightShoulder: [0, 0.04, -0.24],
              mixamorigRightArm: [0.16, 0.22, -0.72],
              mixamorigRightForeArm: [0, 0.45, 0],
              mixamorigRightHand: [0, 0, 0],
              mixamorigLeftUpLeg: [-0.08, 0.1, 0.08],
              mixamorigLeftLeg: [0.15, 0, 0],
              mixamorigRightUpLeg: [-0.08, -0.1, -0.08],
              mixamorigRightLeg: [0.15, 0, 0],
            },
            HERO_BASE,
          ),
        },
      ],
      { snapFeet: true },
    ),
  );

  // 25. Dodge (Qochish — crisp low slip & push-off step back to stance)
  const qochish = buildClipFromFrames(
    'Dodge',
    0.36,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.12,
          hipsPos: [0, 0.83, -0.05],
          bones: mergePose({
            mixamorigHips: [0, -0.36, 0],
            mixamorigSpine: [0.36, 0.14, -0.14],
            mixamorigSpine1: [0.22, 0.12, 0],
            mixamorigLeftArm: [0.24, -1.04, -0.44],
            mixamorigRightArm: [0.24, 1.04, 0.44],
            mixamorigLeftUpLeg: [-0.72, 0.12, 0.12],
            mixamorigLeftLeg: [1.18, 0, 0],
            mixamorigLeftFoot: [-0.46, 0, 0],
          }),
        },
        {
          time: 0.24,
          hipsPos: [0, 0.87, -0.08],
          bones: mergePose({
            mixamorigHips: [0, -0.24, 0],
            mixamorigSpine: [0.26, 0.08, 0],
            mixamorigLeftUpLeg: [-0.52, 0.12, 0.1],
            mixamorigLeftLeg: [0.88, 0, 0],
            mixamorigLeftFoot: [-0.36, 0, 0],
          }),
        },
        { time: 0.36, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 26. Hit reaction (sharp torso whip & balanced step-back recovery)
  const hit = buildClipFromFrames(
    'Hit',
    0.34,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
        {
          time: 0.1,
          hipsPos: [0, 0.89, -0.09],
          bones: mergePose({
            mixamorigHips: [0, -0.14, 0],
            mixamorigSpine: [-0.26, 0.14, 0],
            mixamorigSpine1: [-0.24, 0.12, 0],
            mixamorigHead: [-0.34, 0.16, 0],
            mixamorigLeftArm: [0.12, -0.52, -0.72],
            mixamorigRightArm: [0.12, 0.52, 0.72],
            mixamorigRightUpLeg: [0.34, -0.14, -0.06],
            mixamorigRightLeg: [0.54, 0, 0],
            mixamorigRightFoot: [-0.5, 0, 0],
          }),
        },
        {
          time: 0.22,
          hipsPos: [0, 0.9, -0.04],
          bones: mergePose({
            mixamorigSpine: [-0.08, 0.06, 0],
            mixamorigHead: [-0.14, 0.06, 0],
          }),
        },
        { time: 0.34, hipsPos: [0, 0.92, 0], bones: STANCE_BASE },
      ],
      { snapFeet: true },
    ),
  );

  // 27. Defeat (kneeling exhausted slump seated on mat cleanly with zero underground shins)
  const defeatPose = mergePose({
    mixamorigHips: [0.06, -0.1, 0],
    mixamorigSpine: [0.46, 0, 0],
    mixamorigSpine1: [0.24, 0, 0],
    mixamorigHead: [0.44, 0, 0],
    mixamorigLeftArm: [0.12, -0.35, -0.88],
    mixamorigLeftForeArm: [0, -0.55, 0],
    mixamorigRightArm: [0.12, 0.35, 0.88],
    mixamorigRightForeArm: [0, 0.55, 0],
    mixamorigLeftUpLeg: [-1.18, 0.14, 0.1],
    mixamorigLeftLeg: [1.62, 0, 0],
    mixamorigLeftFoot: [-0.5, 0, 0],
    mixamorigRightUpLeg: [-1.12, -0.14, -0.1],
    mixamorigRightLeg: [1.56, 0, 0],
    mixamorigRightFoot: [-0.5, 0, 0],
  });
  const defeat = buildClipFromFrames(
    'Defeat',
    1.0,
    groundKeyframes(
      [
        { time: 0, hipsPos: [0, 0.72, 0], bones: defeatPose },
        { time: 1.0, hipsPos: [0, 0.72, 0], bones: defeatPose },
      ],
      { snapFeet: true },
    ),
  );

  return {
    hero,
    idle,
    move,
    run,
    zarba,
    ushlash,
    grappling,
    left_hand_grip,
    right_hand_grip,
    tepish,
    usul,
    hip_throw,
    shoulder_throw,
    leg_trip,
    foot_sweep,
    lifting_throw,
    side_throw,
    backward_takedown,
    balance_break,
    thrown,
    falling_forward,
    falling_backward,
    grounded,
    qochish,
    hit,
    knockdown,
    getting_up,
    victory,
    defeat,
  };
}
