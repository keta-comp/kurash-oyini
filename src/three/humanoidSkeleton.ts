import * as THREE from 'three';
import { FighterConfig } from '../types/game';
import { drawEmbroideryBand } from './textures';

export interface HumanoidBones {
  root: THREE.Bone;
  hips: THREE.Bone;
  spine: THREE.Bone;
  spine1: THREE.Bone;
  spine2: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  leftShoulder: THREE.Bone;
  leftArm: THREE.Bone;
  leftForeArm: THREE.Bone;
  leftHand: THREE.Bone;
  rightShoulder: THREE.Bone;
  rightArm: THREE.Bone;
  rightForeArm: THREE.Bone;
  rightHand: THREE.Bone;
  leftUpLeg: THREE.Bone;
  leftLeg: THREE.Bone;
  leftFoot: THREE.Bone;
  leftToeBase: THREE.Bone;
  rightUpLeg: THREE.Bone;
  rightLeg: THREE.Bone;
  rightFoot: THREE.Bone;
  rightToeBase: THREE.Bone;
  allBones: THREE.Bone[];
  boneIndexMap: Record<string, number>;
}

/**
 * Builds a Mixamo-compatible 22-bone humanoid skeleton in anatomical T-pose.
 * +X = Character's Left, -X = Character's Right, +Y = Up, +Z = Forward.
 */
export function createHumanoidSkeleton(): HumanoidBones {
  const b = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    if (parent) parent.add(bone);
    return bone;
  };

  const root = b('Root', 0, 0, 0);
  const hips = b('mixamorigHips', 0, 0.96, 0, root);

  const spine = b('mixamorigSpine', 0, 0.11, 0, hips);
  const spine1 = b('mixamorigSpine1', 0, 0.14, 0, spine);
  const spine2 = b('mixamorigSpine2', 0, 0.16, 0, spine1);
  const neck = b('mixamorigNeck', 0, 0.17, 0, spine2);
  const head = b('mixamorigHead', 0, 0.1, 0.01, neck);

  // Arms in T-pose along +-X (aligned at y=1.46 anatomical shoulder joint center)
  const leftShoulder = b('mixamorigLeftShoulder', 0.07, 0.09, 0, spine2);
  const leftArm = b('mixamorigLeftArm', 0.13, 0, 0, leftShoulder);
  const leftForeArm = b('mixamorigLeftForeArm', 0.28, 0, 0, leftArm);
  const leftHand = b('mixamorigLeftHand', 0.25, 0, 0, leftForeArm);

  const rightShoulder = b('mixamorigRightShoulder', -0.07, 0.09, 0, spine2);
  const rightArm = b('mixamorigRightArm', -0.13, 0, 0, rightShoulder);
  const rightForeArm = b('mixamorigRightForeArm', -0.28, 0, 0, rightArm);
  const rightHand = b('mixamorigRightHand', -0.25, 0, 0, rightForeArm);

  // Legs down -Y
  const leftUpLeg = b('mixamorigLeftUpLeg', 0.115, -0.04, 0, hips);
  const leftLeg = b('mixamorigLeftLeg', 0, -0.44, 0, leftUpLeg);
  const leftFoot = b('mixamorigLeftFoot', 0, -0.42, 0, leftLeg);
  const leftToeBase = b('mixamorigLeftToeBase', 0, -0.055, 0.115, leftFoot);

  const rightUpLeg = b('mixamorigRightUpLeg', -0.115, -0.04, 0, hips);
  const rightLeg = b('mixamorigRightLeg', 0, -0.44, 0, rightUpLeg);
  const rightFoot = b('mixamorigRightFoot', 0, -0.42, 0, rightLeg);
  const rightToeBase = b('mixamorigRightToeBase', 0, -0.055, 0.115, rightFoot);

  const allBones = [
    hips,
    spine,
    spine1,
    spine2,
    neck,
    head,
    leftShoulder,
    leftArm,
    leftForeArm,
    leftHand,
    rightShoulder,
    rightArm,
    rightForeArm,
    rightHand,
    leftUpLeg,
    leftLeg,
    leftFoot,
    leftToeBase,
    rightUpLeg,
    rightLeg,
    rightFoot,
    rightToeBase,
  ];

  const boneIndexMap: Record<string, number> = {};
  allBones.forEach((bone, idx) => {
    boneIndexMap[bone.name] = idx;
  });

  root.updateMatrixWorld(true);

  return {
    root,
    hips,
    spine,
    spine1,
    spine2,
    neck,
    head,
    leftShoulder,
    leftArm,
    leftForeArm,
    leftHand,
    rightShoulder,
    rightArm,
    rightForeArm,
    rightHand,
    leftUpLeg,
    leftLeg,
    leftFoot,
    leftToeBase,
    rightUpLeg,
    rightLeg,
    rightFoot,
    rightToeBase,
    allBones,
    boneIndexMap,
  };
}

interface LoftRing {
  center: [number, number, number];
  rx: number;
  rz: number;
  modulate?: (theta: number, yLocal: number) => { dx: number; dy: number; dz: number; dr: number };
  weights: Array<[string, number]>;
}

interface LoftPart {
  rings: LoftRing[];
  radialSegments: number;
  capStart?: boolean;
  capEnd?: boolean;
  flipWinding?: boolean;
  thetaStart?: number;
  thetaLength?: number;
  uvRect?: { u0: number; u1: number; v0: number; v1: number };
}

/**
 * Lofts continuous organic anatomical parts into a single unified Skinned BufferGeometry.
 */
function buildSkinnedGeometryFromParts(
  parts: LoftPart[],
  boneIndexMap: Record<string, number>,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  for (const part of parts) {
    const segs = part.radialSegments;
    const rings = part.rings;
    const baseVertex = positions.length / 3;
    const thetaStart = part.thetaStart ?? 0;
    const thetaLength = part.thetaLength ?? Math.PI * 2;
    const uvRect = part.uvRect ?? { u0: 0, u1: 1, v0: 0, v1: 1 };
    const flip = Boolean(part.flipWinding);

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const vRaw = r / Math.max(1, rings.length - 1);
      const vCoord = uvRect.v0 + vRaw * (uvRect.v1 - uvRect.v0);

      const bIdx = [0, 0, 0, 0];
      const bW = [0, 0, 0, 0];
      let wSum = 0;
      for (let k = 0; k < Math.min(4, ring.weights.length); k++) {
        bIdx[k] = boneIndexMap[ring.weights[k][0]] ?? 0;
        bW[k] = ring.weights[k][1];
        wSum += bW[k];
      }
      if (wSum > 0) {
        for (let k = 0; k < 4; k++) bW[k] /= wSum;
      } else {
        bW[0] = 1;
      }

      for (let s = 0; s <= segs; s++) {
        const uRaw = s / segs;
        const uCoord = uvRect.u0 + uRaw * (uvRect.u1 - uvRect.u0);
        const theta = thetaStart + uRaw * thetaLength;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let rx = ring.rx;
        let rz = ring.rz;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (ring.modulate) {
          const m = ring.modulate(theta, ring.center[1]);
          rx *= m.dr;
          rz *= m.dr;
          dx = m.dx;
          dy = m.dy;
          dz = m.dz;
        }

        positions.push(
          ring.center[0] + cosT * rx + dx,
          ring.center[1] + dy,
          ring.center[2] + sinT * rz + dz,
        );
        uvs.push(uCoord, vCoord);
        skinIndices.push(bIdx[0], bIdx[1], bIdx[2], bIdx[3]);
        skinWeights.push(bW[0], bW[1], bW[2], bW[3]);
      }
    }

    const rowStride = segs + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = baseVertex + r * rowStride + s;
        const b = baseVertex + (r + 1) * rowStride + s;
        const c = baseVertex + (r + 1) * rowStride + (s + 1);
        const d = baseVertex + r * rowStride + (s + 1);
        if (flip) {
          indices.push(a, d, b);
          indices.push(b, d, c);
        } else {
          indices.push(a, b, d);
          indices.push(b, c, d);
        }
      }
    }

    if (part.capStart && rings.length > 0) {
      const centerIdx = positions.length / 3;
      const first = rings[0];
      positions.push(first.center[0], first.center[1], first.center[2]);
      uvs.push((uvRect.u0 + uvRect.u1) * 0.5, uvRect.v0);
      const bIdx = [boneIndexMap[first.weights[0][0]] ?? 0, 0, 0, 0];
      skinIndices.push(...bIdx);
      skinWeights.push(1, 0, 0, 0);
      for (let s = 0; s < segs; s++) {
        if (flip) {
          indices.push(centerIdx, baseVertex + s + 1, baseVertex + s);
        } else {
          indices.push(centerIdx, baseVertex + s, baseVertex + s + 1);
        }
      }
    }

    if (part.capEnd && rings.length > 0) {
      const centerIdx = positions.length / 3;
      const last = rings[rings.length - 1];
      const lastRow = baseVertex + (rings.length - 1) * rowStride;
      positions.push(last.center[0], last.center[1], last.center[2]);
      uvs.push((uvRect.u0 + uvRect.u1) * 0.5, uvRect.v1);
      const bIdx = [boneIndexMap[last.weights[0][0]] ?? 0, 0, 0, 0];
      skinIndices.push(...bIdx);
      skinWeights.push(1, 0, 0, 0);
      for (let s = 0; s < segs; s++) {
        if (flip) {
          indices.push(centerIdx, lastRow + s, lastRow + s + 1);
        } else {
          indices.push(centerIdx, lastRow + s + 1, lastRow + s);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.computeVertexNormals();
  return geo;
}

const LIMB_UV_RECT = { u0: 0.04, u1: 0.96, v0: 0.04, v1: 0.96 };

/**
 * Helper to build an athletic horizontal T-pose arm loft from deltoid through
 * defined elbow/forearm/wrist joints to sculpted palm and 5 relaxed curved fingers.
 */
function createArmParts(side: 1 | -1): LoftPart[] {
  const s = side;
  const prefix = side === 1 ? 'mixamorigLeft' : 'mixamorigRight';
  const shoulderBone = `${prefix}Shoulder`;
  const armBone = `${prefix}Arm`;
  const foreBone = `${prefix}ForeArm`;
  const handBone = `${prefix}Hand`;

  const makeHorizontalRing = (
    x: number,
    y: number,
    z: number,
    ry: number,
    rz: number,
    weights: Array<[string, number]>,
    muscleMod?: (theta: number) => { dr: number; dy: number; dz: number },
  ): LoftRing => ({
    center: [x, y, z],
    rx: 0.001,
    rz: 0.001,
    weights,
    modulate: (theta) => {
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const mm = muscleMod ? muscleMod(theta) : { dr: 1, dy: 0, dz: 0 };
      const sign = s === 1 ? -1 : 1;
      return {
        dr: 0,
        dx: 0,
        dy: sign * ct * ry * mm.dr + mm.dy,
        dz: st * rz * mm.dr + mm.dz,
      };
    },
  });

  const armRings: LoftRing[] = [
    // Inner shoulder/upper-arm core tucked well inside sleeve
    makeHorizontalRing(s * 0.16, 1.45, 0, 0.045, 0.045, [[shoulderBone, 0.55], [armBone, 0.45]]),
    makeHorizontalRing(s * 0.24, 1.454, 0, 0.049, 0.049, [[armBone, 0.9], [shoulderBone, 0.1]]),
    makeHorizontalRing(s * 0.36, 1.456, 0.002, 0.048, 0.048, [[armBone, 1]]),
    makeHorizontalRing(s * 0.45, 1.458, 0.002, 0.047, 0.047, [[armBone, 0.72], [foreBone, 0.28]]),
    // Elbow transition cleanly inside sleeve cuff
    makeHorizontalRing(s * 0.5, 1.458, -0.003, 0.052, 0.052, [[armBone, 0.35], [foreBone, 0.65]]),
    // Muscular brachioradialis & flexor forearm belly emerging smoothly from cuff
    makeHorizontalRing(s * 0.568, 1.458, 0.005, 0.059, 0.058, [[foreBone, 1]], (t) => ({
      dr: 1 + Math.max(0, Math.sin(t)) * 0.13,
      dy: Math.cos(t) * s * -0.0025,
      dz: 0,
    })),
    // Mid-distal athletic forearm taper
    makeHorizontalRing(s * 0.645, 1.458, 0.005, 0.044, 0.047, [[foreBone, 0.92], [handBone, 0.08]]),
    // Sleek sculpted wrist joint
    makeHorizontalRing(s * 0.718, 1.458, 0.004, 0.029, 0.038, [[foreBone, 0.25], [handBone, 0.75]]),
    // Palm heel + thenar thumb muscle curve
    makeHorizontalRing(s * 0.756, 1.456, 0.007, 0.027, 0.047, [[handBone, 1]], (t) => ({
      dr: 1 + (Math.sin(t) > 0.4 && Math.cos(t) * s > 0 ? 0.14 : 0),
      dy: 0,
      dz: 0,
    })),
    // Mid-palm arch (slightly cupped toward body)
    makeHorizontalRing(s * 0.792, 1.453, 0.008, 0.023, 0.049, [[handBone, 1]]),
    // Knuckle ridge (MCP joints)
    makeHorizontalRing(s * 0.822, 1.449, 0.009, 0.019, 0.045, [[handBone, 1]]),
  ];

  // 5 Sculpted Anatomical Fingers with natural relaxed martial-arts curvature
  const fingerParts: LoftPart[] = [];
  const fingerSpecs = [
    { zOff: 0.042, yOff: -0.014, xStart: 0.758, len: 0.055, rad: 0.0126, angleZ: 0.54, curl: 0.020 }, // Thumb
    { zOff: 0.032, yOff: -0.004, xStart: 0.818, len: 0.070, rad: 0.0096, angleZ: 0.03, curl: 0.031 }, // Index
    { zOff: 0.011, yOff: -0.003, xStart: 0.821, len: 0.077, rad: 0.0100, angleZ: 0.0, curl: 0.034 }, // Middle
    { zOff: -0.011, yOff: -0.004, xStart: 0.819, len: 0.072, rad: 0.0092, angleZ: -0.03, curl: 0.036 }, // Ring
    { zOff: -0.031, yOff: -0.006, xStart: 0.814, len: 0.057, rad: 0.0081, angleZ: -0.07, curl: 0.036 }, // Pinky
  ];

  for (const f of fingerSpecs) {
    const fRings: LoftRing[] = [];
    const steps = 4;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const fx = s * (f.xStart + t * f.len);
      const fy = 1.453 + f.yOff - t * t * f.curl;
      const fz = f.zOff + t * f.len * f.angleZ;
      const jointBump = Math.abs(t - 0.42) < 0.08 || Math.abs(t - 0.74) < 0.08 ? 1.07 : 1.0;
      const r = f.rad * (1 - t * 0.34) * jointBump;
      fRings.push(makeHorizontalRing(fx, fy, fz, r * 0.9, r, [[handBone, 1]]));
    }
    fingerParts.push({ rings: fRings, radialSegments: 10, capStart: true, capEnd: true, uvRect: LIMB_UV_RECT });
  }

  return [
    { rings: armRings, radialSegments: 22, capStart: true, capEnd: true, uvRect: LIMB_UV_RECT },
    ...fingerParts,
  ];
}

/**
 * Builds continuous lower leg (bottom-to-top from ankle up into trouser cuff with outward normals)
 * plus a grounded arched bare foot and 5 sculpted 3D toes resting flat on y=0.
 */
function createLowerLegAndFootParts(side: 1 | -1): LoftPart[] {
  const s = side;
  const prefix = side === 1 ? 'mixamorigLeft' : 'mixamorigRight';
  const upLegBone = `${prefix}UpLeg`;
  const legBone = `${prefix}Leg`;
  const footBone = `${prefix}Foot`;
  const toeBone = `${prefix}ToeBase`;
  const cx = s * 0.115;

  // Ordered strictly bottom-to-top (+Y) so triangle normals point OUTWARD!
  // Smooth ankle malleoli + Achilles tendon curving seamlessly into heel & dorsal talus
  const legRings: LoftRing[] = [
    {
      center: [cx, 0.022, -0.014],
      rx: 0.039,
      rz: 0.048,
      weights: [[footBone, 1]],
    },
    {
      center: [cx, 0.056, -0.008],
      rx: 0.041,
      rz: 0.047,
      weights: [[footBone, 0.88], [legBone, 0.12]],
    },
    // Medial & lateral ankle malleoli (inner bone slightly higher than outer)
    {
      center: [cx, 0.095, -0.005],
      rx: 0.042,
      rz: 0.045,
      weights: [[legBone, 0.48], [footBone, 0.52]],
      modulate: (t) => {
        const innerSide = Math.max(0, -s * Math.cos(t));
        const outerSide = Math.max(0, s * Math.cos(t));
        return {
          dr: 1 + innerSide * 0.08 + outerSide * 0.05,
          dx: 0,
          dy: innerSide * 0.006 - outerSide * 0.004,
          dz: 0,
        };
      },
    },
    // Lower shin & Achilles tendon taper
    { center: [cx, 0.195, -0.004], rx: 0.051, rz: 0.055, weights: [[legBone, 1]] },
    // Muscular gastrocnemius calf belly
    {
      center: [cx, 0.34, -0.008],
      rx: 0.074,
      rz: 0.08,
      weights: [[legBone, 1]],
      modulate: (t) => ({
        dr: 1 + Math.max(0, -Math.sin(t)) * 0.24,
        dx: 0,
        dy: 0,
        dz: 0,
      }),
    },
    // Patella / Knee contour emerging out of trouser cuff
    {
      center: [cx, 0.455, 0.008],
      rx: 0.064,
      rz: 0.068,
      weights: [[legBone, 0.9], [upLegBone, 0.1]],
      modulate: (t) => ({ dr: 1 + Math.max(0, Math.sin(t)) * 0.12, dx: 0, dy: 0, dz: 0 }),
    },
    // Seamless overlap inside trouser cuff
    { center: [cx, 0.53, 0], rx: 0.07, rz: 0.072, weights: [[upLegBone, 0.45], [legBone, 0.55]] },
  ];

  // Anatomically Arched Bare Foot lofted back-to-front (+Z) with medial arch, smooth ankle-instep slope & flat sole
  // s = +1 (Left leg at +X): medial (inner) is -X, lateral (outer) is +X
  // s = -1 (Right leg at -X): medial (inner) is +X, lateral (outer) is -X
  const makeFootRing = (
    z: number,
    ySole: number,
    topH: number,
    halfW: number,
    medialShift: number,
    archLift: number,
    weights: Array<[string, number]>,
  ): LoftRing => {
    const ry = topH * 0.5;
    return {
      center: [cx + s * medialShift, ySole + ry, z],
      rx: halfW,
      rz: 0.0001,
      weights,
      modulate: (theta) => {
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        // Medial side (inner, -s*ct > 0) has natural instep arch lift; sole stays flattened on mat
        const isMedial = Math.max(0, -s * ct);
        const isLateral = Math.max(0, s * ct);
        const yBottom = -Math.pow(Math.max(0, -st), 0.55) * ry + isMedial * archLift * Math.max(0, -st);
        const yTop = st * ry * (1 + isMedial * 0.14 - isLateral * 0.12);
        const yOff = st < 0 ? yBottom : yTop;
        // Slight asymmetric lateral taper on outer midfoot
        const xOff = s * isLateral * (-0.002) - s * isMedial * 0.0015;
        return { dr: 1, dx: xOff, dy: yOff, dz: 0 };
      },
    };
  };

  const footPart: LoftPart = {
    radialSegments: 22,
    capStart: true,
    capEnd: true,
    flipWinding: true,
    uvRect: LIMB_UV_RECT,
    rings: [
      makeFootRing(-0.058, 0.016, 0.036, 0.032, 0.0, 0.0, [[footBone, 1]]), // Rounded back heel pad
      makeFootRing(-0.030, 0.003, 0.056, 0.039, 0.0, 0.0, [[footBone, 1]]), // Calcaneus heel base
      makeFootRing(0.002, 0.005, 0.070, 0.041, 0.001, 0.002, [[footBone, 0.95], [toeBone, 0.05]]), // Talus / Ankle-instep bridge
      makeFootRing(0.038, 0.009, 0.058, 0.042, 0.002, 0.007, [[footBone, 0.85], [toeBone, 0.15]]), // High arched instep
      makeFootRing(0.078, 0.008, 0.046, 0.046, 0.002, 0.005, [[footBone, 0.58], [toeBone, 0.42]]), // Mid-foot arch
      makeFootRing(0.116, 0.003, 0.034, 0.051, 0.002, 0.0, [[footBone, 0.22], [toeBone, 0.78]]), // Metatarsal ball of foot
      makeFootRing(0.145, 0.003, 0.025, 0.048, 0.003, 0.0, [[toeBone, 1]]), // Forefoot base tapering into toes
    ],
  };

  // 5 Anatomically Sculpted 3D Toes — Big Toe (i=0) ALWAYS MEDIAL (closest to x=0), Little Toe (i=4) ALWAYS LATERAL!
  const toeParts: LoftPart[] = [];
  const toeLengths = [0.050, 0.047, 0.041, 0.035, 0.028];
  const toeRadii = [0.0145, 0.0102, 0.0094, 0.0086, 0.0076];
  const toeStartZ = [0.139, 0.142, 0.139, 0.134, 0.127];

  for (let i = 0; i < 5; i++) {
    const innerToOuter = i / 4; // 0 = hallux (medial), 1 = pinky toe (lateral)
    // +s ensures medial (i=0) sits at cx - s*0.031 (closer to 0) and lateral (i=4) sits at cx + s*0.035 (outer)
    const tx = cx + s * (-0.031 + innerToOuter * 0.066);
    const len = toeLengths[i];
    const rad = toeRadii[i];
    const startZ = toeStartZ[i];

    const toeRings: LoftRing[] = [0, 0.35, 0.72, 1].map((t) => {
      const r = rad * (1 - t * 0.26);
      const yCenter = 0.003 + r * 0.82;
      // Subtle downward natural toe-pad curve at tip
      const zCurve = startZ + t * len;
      return {
        center: [tx + s * (innerToOuter * 0.002 * t), yCenter, zCurve],
        rx: r,
        rz: 0.0001,
        weights: [[toeBone, 1]],
        modulate: (theta) => {
          const st = Math.sin(theta);
          // Slightly flatter bottom pad resting on mat
          const yOff = st < 0 ? st * r * 0.68 : st * r * 0.88;
          return {
            dr: 1,
            dx: 0,
            dy: yOff,
            dz: 0,
          };
        },
      };
    });
    toeParts.push({
      rings: toeRings,
      radialSegments: 10,
      capStart: true,
      capEnd: true,
      flipWinding: true,
      uvRect: LIMB_UV_RECT,
    });
  }

  return [
    { rings: legRings, radialSegments: 22, capStart: true, capEnd: true, uvRect: LIMB_UV_RECT },
    footPart,
    ...toeParts,
  ];
}

/**
 * Generates crisp dedicated 1024x1024 high-resolution head & face diffuse, bump, and roughness maps.
 * Calibrated directly to the 29-ring neckAndHeadRings (N = 28) so eyelids, brows, nostrils,
 * philtrum, lips, cheekbones, and jawline read sharply from every camera distance.
 */
function createHeadSkinMaps(
  skinHex: string,
  hairHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#b4b4b4'; // natural matte human skin (~0.70 roughness)
  rCtx.fillRect(0, 0, 512, 512);

  // Subtle organic skin pore texture on bump only (keeps diffuse super clean & crisp)
  for (let i = 0; i < 2400; i++) {
    let h = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    const px = (h >>> 0) % 512;
    h = Math.imul(h ^ 0xc2b2ae35, 0x27d4eb2f);
    const py = (h >>> 0) % 512;
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(142,142,142,0.12)' : 'rgba(116,116,116,0.12)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Exact UV alignment for 29-ring neckAndHeadRings (index 0..28):
  // u = 0.25 (+Z face front) -> uFront = 256
  // canvasY(ringIndex) = (1 - ringIndex / 28) * size
  const uFront = size * 0.25;
  const ringY = (idx: number) => (1 - idx / 28) * size;

  // Neck sternocleidomastoid tendons & throat shadow (rings 0..4.5)
  const neckGrad = ctx.createLinearGradient(uFront - 110, 0, uFront + 110, 0);
  neckGrad.addColorStop(0, 'rgba(65, 28, 15, 0.20)');
  neckGrad.addColorStop(0.28, 'rgba(0, 0, 0, 0)');
  neckGrad.addColorStop(0.5, 'rgba(65, 28, 15, 0.22)');
  neckGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
  neckGrad.addColorStop(1, 'rgba(65, 28, 15, 0.20)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(uFront - 118, ringY(4.8), 236, ringY(0) - ringY(4.8));

  // Submental jaw shadow directly under chin (rings 3.8..6.2)
  const jawShadow = ctx.createRadialGradient(uFront, ringY(5.0), 14, uFront, ringY(5.0), 118);
  jawShadow.addColorStop(0, 'rgba(48, 18, 9, 0.42)');
  jawShadow.addColorStop(0.65, 'rgba(48, 18, 9, 0.16)');
  jawShadow.addColorStop(1, 'rgba(48, 18, 9, 0)');
  ctx.fillStyle = jawShadow;
  ctx.fillRect(uFront - 128, ringY(6.8), 256, 156);

  // Subtle masculine jaw & chin stubble tailored to fighter's hair color (rings 5.6..10.2)
  const stubbleCol = new THREE.Color(hairHex);
  const sR = Math.round(stubbleCol.r * 255);
  const sG = Math.round(stubbleCol.g * 255);
  const sB = Math.round(stubbleCol.b * 255);
  const stubble = ctx.createRadialGradient(uFront, ringY(7.8), 16, uFront, ringY(7.8), 112);
  stubble.addColorStop(0, `rgba(${sR}, ${sG}, ${sB}, 0.16)`);
  stubble.addColorStop(0.68, `rgba(${sR}, ${sG}, ${sB}, 0.08)`);
  stubble.addColorStop(1, `rgba(${sR}, ${sG}, ${sB}, 0)`);
  ctx.fillStyle = stubble;
  ctx.fillRect(uFront - 120, ringY(11.4), 240, ringY(5.0) - ringY(11.4));

  // Soft warm forehead/temple contour + warm cheekbone subsurface flush
  const browHighlight = ctx.createRadialGradient(uFront, ringY(20.8), 8, uFront, ringY(20.8), 86);
  browHighlight.addColorStop(0, 'rgba(255, 232, 212, 0.16)');
  browHighlight.addColorStop(1, 'rgba(255, 232, 212, 0)');
  ctx.fillStyle = browHighlight;
  ctx.fillRect(uFront - 90, ringY(23.5), 180, 96);

  for (const side of [-1, 1]) {
    const cx = uFront + side * 84;
    const cy = ringY(12.6);
    const cheek = ctx.createRadialGradient(cx, cy, 6, cx, cy, 50);
    cheek.addColorStop(0, 'rgba(202, 88, 64, 0.20)');
    cheek.addColorStop(1, 'rgba(202, 88, 64, 0)');
    ctx.fillStyle = cheek;
    ctx.fillRect(cx - 54, cy - 54, 108, 108);

    // Subtle sculpted cheek hollow underneath zygomatic bone
    const hollow = ctx.createRadialGradient(uFront + side * 94, ringY(10.6), 4, uFront + side * 94, ringY(10.6), 40);
    hollow.addColorStop(0, 'rgba(62, 24, 12, 0.18)');
    hollow.addColorStop(1, 'rgba(62, 24, 12, 0)');
    ctx.fillStyle = hollow;
    ctx.fillRect(uFront + side * 94 - 42, ringY(10.6) - 42, 84, 84);
  }

  // Crisp Eye Sockets, Eyelid Creases, Lashes & Tear Ducts (ring 16.0 = y=1.737, x = ±0.031 -> ±62 px)
  const eyeY = ringY(16.0);
  for (const side of [-1, 1]) {
    const ex = uFront + side * 62;
    // Soft upper orbital shadow only (keeps eye bright and crisp, zero dark smudge)
    const sock = ctx.createRadialGradient(ex, eyeY - 12, 4, ex, eyeY - 6, 34);
    sock.addColorStop(0, 'rgba(48, 20, 12, 0.34)');
    sock.addColorStop(0.65, 'rgba(48, 20, 12, 0.12)');
    sock.addColorStop(1, 'rgba(48, 20, 12, 0)');
    ctx.fillStyle = sock;
    ctx.fillRect(ex - 36, eyeY - 36, 72, 48);

    // Inner medial canthus (tear duct warm pink corner)
    ctx.fillStyle = 'rgba(186, 94, 84, 0.72)';
    ctx.beginPath();
    ctx.arc(ex - side * 19, eyeY + 1, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp upper eyelid fold crease
    ctx.strokeStyle = 'rgba(44, 18, 10, 0.62)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 20, eyeY - 10);
    ctx.quadraticCurveTo(ex, eyeY - 19, ex + side * 22, eyeY - 8);
    ctx.stroke();

    // Sharp dark upper lash line framing the top of eyeball cleanly
    ctx.strokeStyle = 'rgba(14, 8, 6, 0.92)';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(ex - side * 19, eyeY - 2);
    ctx.quadraticCurveTo(ex, eyeY - 11, ex + side * 20, eyeY - 2);
    ctx.stroke();

    // Defined crisp lower lash rim & natural under-eye line
    ctx.strokeStyle = 'rgba(42, 20, 12, 0.56)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ex - side * 16, eyeY + 8);
    ctx.quadraticCurveTo(ex, eyeY + 12, ex + side * 17, eyeY + 7);
    ctx.stroke();

    // Individual razor-sharp painted eyebrow strokes along brow line (ring 19.3)
    const browY = ringY(19.3);
    ctx.strokeStyle = `rgba(${sR}, ${sG}, ${sB}, 0.84)`;
    ctx.lineWidth = 2.4;
    for (let k = -9; k <= 9; k++) {
      const t = (k + 9) / 18;
      const bx = ex - side * 25 + side * t * 50;
      const arch = Math.sin(t * Math.PI) * -5;
      const by = browY + arch + (t > 0.65 ? (t - 0.65) * 8 : 0);
      ctx.beginPath();
      ctx.moveTo(bx, by + 4);
      ctx.lineTo(bx + side * 3.5, by - 4);
      ctx.stroke();
    }
  }

  // Crisp Nose Bridge Highlight, Tip Specular & Defined Nostrils (rings 11.8..18.5)
  const noseGrad = ctx.createLinearGradient(uFront - 12, 0, uFront + 12, 0);
  noseGrad.addColorStop(0, 'rgba(65, 28, 14, 0.16)');
  noseGrad.addColorStop(0.5, 'rgba(255, 236, 218, 0.28)');
  noseGrad.addColorStop(1, 'rgba(65, 28, 14, 0.16)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(uFront - 11, ringY(18.5), 22, ringY(12.2) - ringY(18.5));

  // Crisp nostrils & nasal alar wing contours
  ctx.fillStyle = 'rgba(36, 12, 7, 0.78)';
  ctx.beginPath();
  ctx.ellipse(uFront - 14, ringY(12.0), 6.5, 4.2, -0.25, 0, Math.PI * 2);
  ctx.ellipse(uFront + 14, ringY(12.0), 6.5, 4.2, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(58, 24, 12, 0.36)';
  ctx.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(uFront + side * 20, ringY(12.2), 11, side === 1 ? -0.9 : Math.PI - 0.9, side === 1 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();

    // Subtle nasolabial fold lines
    ctx.strokeStyle = 'rgba(64, 26, 12, 0.24)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(uFront + side * 24, ringY(11.8));
    ctx.quadraticCurveTo(uFront + side * 41, ringY(10.3), uFront + side * 37, ringY(8.5));
    ctx.stroke();
  }

  // Philtrum vertical groove between nose and upper lip
  ctx.fillStyle = 'rgba(58, 24, 12, 0.18)';
  ctx.fillRect(uFront - 5, ringY(11.6), 10, ringY(10.0) - ringY(11.6));

  // Crisp Sculpted Male Lips aligned to rings 8..10.5 (parting crease at ring 9.2)
  const lipMidY = ringY(9.2);
  // Slightly deeper muted upper lip with sharp Cupid's bow
  ctx.fillStyle = 'rgba(136, 66, 56, 0.78)';
  ctx.beginPath();
  ctx.moveTo(uFront - 34, lipMidY);
  ctx.quadraticCurveTo(uFront - 13, lipMidY - 12, uFront - 5, lipMidY - 9);
  ctx.lineTo(uFront, lipMidY - 5);
  ctx.lineTo(uFront + 5, lipMidY - 9);
  ctx.quadraticCurveTo(uFront + 13, lipMidY - 12, uFront + 34, lipMidY);
  ctx.closePath();
  ctx.fill();

  // Warm fuller lower lip
  ctx.fillStyle = 'rgba(156, 82, 70, 0.74)';
  ctx.beginPath();
  ctx.moveTo(uFront - 31, lipMidY + 1);
  ctx.quadraticCurveTo(uFront, lipMidY + 18, uFront + 31, lipMidY + 1);
  ctx.closePath();
  ctx.fill();

  // Soft lower lip highlight
  ctx.fillStyle = 'rgba(255, 224, 210, 0.24)';
  ctx.beginPath();
  ctx.ellipse(uFront, lipMidY + 8, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Razor-sharp lip parting crease
  ctx.strokeStyle = 'rgba(42, 14, 10, 0.88)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(uFront - 33, lipMidY);
  ctx.quadraticCurveTo(uFront, lipMidY + 2.5, uFront + 33, lipMidY);
  ctx.stroke();

  // Mentolabial shadow under lower lip (ring 7.6)
  ctx.strokeStyle = 'rgba(54, 22, 10, 0.30)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(uFront - 18, ringY(7.6));
  ctx.quadraticCurveTo(uFront, ringY(7.3), uFront + 18, ringY(7.6));
  ctx.stroke();

  // Roughness differentiation: T-zone nose/forehead & lips slightly smoother than matte cheeks
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(104, 106, 48, 96);
  rCtx.fillStyle = '#848484';
  rCtx.fillRect(110, Math.round((1 - 9.8 / 28) * 512), 36, 18);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates smooth spotless athletic skin diffuse + roughness + subtle micro-bump maps
 * dedicated to ears, forearms, hands, shins, and feet (zero noisy speckles).
 */
function createLimbSkinMaps(
  skinHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  rCtx.fillStyle = '#b0b0b0';
  rCtx.fillRect(0, 0, 256, 256);

  // Smooth anatomical muscle wrap shading
  const limbGrad = ctx.createLinearGradient(0, 0, size, 0);
  limbGrad.addColorStop(0, 'rgba(65, 24, 10, 0.10)');
  limbGrad.addColorStop(0.28, 'rgba(255, 228, 204, 0.07)');
  limbGrad.addColorStop(0.55, 'rgba(65, 24, 10, 0.08)');
  limbGrad.addColorStop(0.8, 'rgba(255, 228, 204, 0.06)');
  limbGrad.addColorStop(1, 'rgba(65, 24, 10, 0.10)');
  ctx.fillStyle = limbGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm distal hand/foot & joint tone
  const jointGrad = ctx.createLinearGradient(0, 0, 0, size);
  jointGrad.addColorStop(0, 'rgba(72, 28, 12, 0.14)');
  jointGrad.addColorStop(0.18, 'rgba(255, 224, 198, 0.04)');
  jointGrad.addColorStop(0.85, 'rgba(65, 26, 12, 0.04)');
  jointGrad.addColorStop(1, 'rgba(65, 26, 12, 0.08)');
  ctx.fillStyle = jointGrad;
  ctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates high-clarity 512px iris + dark limbal ring + pupil + dual cornea catchlight texture.
 */
function createEyeIrisTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#140c08';
  ctx.fillRect(0, 0, size, size);

  // Rich chestnut-amber radial iris gradient + crisp dark limbal outer ring
  const irisGrad = ctx.createRadialGradient(c, c, 54, c, c, 242);
  irisGrad.addColorStop(0, '#7c4c2a');
  irisGrad.addColorStop(0.32, '#62391e');
  irisGrad.addColorStop(0.68, '#3f2212');
  irisGrad.addColorStop(0.88, '#1a0e08');
  irisGrad.addColorStop(1, '#0e0805');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(c, c, 246, 0, Math.PI * 2);
  ctx.fill();

  // Crisp iris radial stroma fibers
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(218, 158, 96, 0.34)' : 'rgba(148, 92, 52, 0.24)';
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 86, c + Math.sin(a) * 86);
    ctx.lineTo(c + Math.cos(a) * 210, c + Math.sin(a) * 210);
    ctx.stroke();
  }

  // Deep sharp black pupil
  ctx.fillStyle = '#050507';
  ctx.beginPath();
  ctx.arc(c, c, 84, 0, Math.PI * 2);
  ctx.fill();

  // Crisp primary & secondary corneal catchlights
  ctx.fillStyle = 'rgba(255, 252, 245, 0.9)';
  ctx.beginPath();
  ctx.arc(c - 44, c - 48, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 252, 245, 0.45)';
  ctx.beginPath();
  ctx.arc(c + 34, c + 42, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates fibrous combed hair diffuse & strand-bump maps for realistic short male hair.
 */
function createHairStrandMaps(
  hairHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = hairHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 3) {
    const bright = (x * 17) % 5 === 0;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 1.5, size);

    bCtx.fillStyle = bright ? '#b4b4b4' : '#585858';
    bCtx.fillRect(x, 0, 2, size);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

/**
 * Generates a polar-UV skinned iris dome mesh facing +Z bound to mixamorigHead.
 */
function buildIrisDomeGeometry(headBoneIndex: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  const segs = 18;
  for (const side of [-1, 1]) {
    const cx = side * 0.031;
    const cy = 1.737;
    const cz = 0.0948;
    const r = 0.0066;
    const centerIdx = positions.length / 3;

    // Center cornea vertex
    positions.push(cx, cy, cz + 0.0014);
    uvs.push(0.5, 0.5);
    skinIndices.push(headBoneIndex, 0, 0, 0);
    skinWeights.push(1, 0, 0, 0);

    const ringStart = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions.push(cx + ca * r, cy + sa * r, cz - 0.0005);
      uvs.push(0.5 + ca * 0.48, 0.5 + sa * 0.48);
      skinIndices.push(headBoneIndex, 0, 0, 0);
      skinWeights.push(1, 0, 0, 0);
    }

    for (let i = 0; i < segs; i++) {
      indices.push(centerIdx, ringStart + i, ringStart + i + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates heavy quilted martial-arts Chapan cloth diffuse, bump, and roughness maps
 * with visible fabric weave, tailored folds, and double-needle seam stitching.
 */
function createKurashJacketMaps(
  chapanHex: string,
  trimHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = chapanHex;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#dedede'; // matte quilted martial-arts cotton
  rCtx.fillRect(0, 0, 512, 512);

  // Sashiko / traditional quilted Kurash cotton diamond weave (crisper multi-layer weave + bump)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.8;
  bCtx.strokeStyle = 'rgba(240, 240, 240, 0.54)';
  bCtx.lineWidth = 1.6;

  for (let i = -size; i < size * 2; i += 20) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }
  for (let i = -512; i < 1024; i += 10) {
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + 512, 512);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i, 512);
    bCtx.lineTo(i + 512, 0);
    bCtx.stroke();
  }

  // Fine horizontal cotton grain + subtle quilted roughness variation
  for (let y = 0; y < 512; y += 3) {
    bCtx.fillStyle = y % 6 === 0 ? 'rgba(55,55,55,0.24)' : 'rgba(205,205,205,0.14)';
    bCtx.fillRect(0, y, 512, 1);
  }
  rCtx.strokeStyle = '#bcbcbc';
  rCtx.lineWidth = 1.5;
  for (let i = -512; i < 1024; i += 20) {
    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i + 512, 512);
    rCtx.stroke();
  }

  // Realistic vertical & waist-cinch cloth drape shading + diagonal tension folds from belt
  for (let x = 0; x < size; x += 86) {
    const g = ctx.createLinearGradient(x, 0, x + 86, 0);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.16)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.06)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 86, size);
  }

  // Waist compression shadow & crease lines around belt height
  const waistFold = ctx.createLinearGradient(0, size * 0.54, 0, size * 0.74);
  waistFold.addColorStop(0, 'rgba(0, 0, 0, 0)');
  waistFold.addColorStop(0.45, 'rgba(0, 0, 0, 0.28)');
  waistFold.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  waistFold.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = waistFold;
  ctx.fillRect(0, size * 0.54, size, size * 0.2);

  // Subtle gold double stitching above hem & shoulder yoke line
  ctx.strokeStyle = trimHex;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.14);
  ctx.lineTo(size, size * 0.14);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Karakalpak geometric embroidered border along bottom skirt hem (u=0..size, bottom edge)
  drawEmbroideryBand(ctx, 0, size - 62, size, 48, trimHex);

  // Tailored small chest emblem crest on left upper chest (u ≈ 0.145, canvasY ≈ 0.275 * size)
  const badgeX = Math.round(size * 0.145);
  const badgeY = Math.round(size * 0.275);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(badgeX - 2, badgeY - 2, 40, 26);
  ctx.fillStyle = '#0099b5';
  ctx.fillRect(badgeX, badgeY, 36, 7);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(badgeX, badgeY + 7, 36, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(badgeX, badgeY + 9, 36, 5);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(badgeX, badgeY + 14, 36, 2);
  ctx.fillStyle = '#1eb53a';
  ctx.fillRect(badgeX, badgeY + 16, 36, 6);
  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(badgeX - 1, badgeY - 1, 38, 24);

  // Bump crease reinforcement at hem & waist
  bCtx.fillStyle = 'rgba(40,40,40,0.4)';
  bCtx.fillRect(0, 495, 512, 4);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = anisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates ornate Karakalpak diamond embroidery running vertically along crossover jacket lapels & collar.
 */
function createLapelEmbroideryMaps(
  chapanHex: string,
  trimHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = chapanHex;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, w, h);

  // Subtle folded lapel seam shading on outer cloth borders
  const borderGrad = ctx.createLinearGradient(0, 0, w, 0);
  borderGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  borderGrad.addColorStop(0.24, 'rgba(255,255,255,0.06)');
  borderGrad.addColorStop(0.76, 'rgba(255,255,255,0.06)');
  borderGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = borderGrad;
  ctx.fillRect(0, 0, w, h);

  // Tailored sleek Karakalpak embroidered diamond ribbon centered cleanly along the lapel
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI / 2);
  drawEmbroideryBand(ctx, -h / 2, -w * 0.25, h, w * 0.50, trimHex);
  ctx.restore();

  // Tactile embroidery thread bump
  bCtx.fillStyle = '#b8b8b8';
  for (let y = 16; y < h; y += 32) {
    bCtx.beginPath();
    bCtx.arc(w / 2, y, 14, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

/**
 * Generates white cotton Kurash trouser (shalbar) diffuse + bump maps with cloth folds & stitching.
 */
function createTrouserClothMaps(
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Natural heavyweight off-white cotton canvas
  ctx.fillStyle = '#ece8df';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Vertical & diagonal fabric drape folds
  for (let x = 0; x < size; x += 64) {
    const g = ctx.createLinearGradient(x, 0, x + 64, 0);
    g.addColorStop(0, 'rgba(20, 20, 20, 0.08)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
    g.addColorStop(1, 'rgba(20, 20, 20, 0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 64, size);
  }

  // Fine cotton twill weave in bump
  for (let y = 0; y < size; y += 2) {
    bCtx.fillStyle = y % 4 === 0 ? 'rgba(100,100,100,0.22)' : 'rgba(165,165,165,0.18)';
    bCtx.fillRect(0, y, size, 1);
  }

  // Knee creases & stitched bottom cuff hem
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.09)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.quadraticCurveTo(size * 0.5, size * 0.49, size, size * 0.45);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(120, 115, 105, 0.4)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size - 26);
  ctx.lineTo(size, size - 26);
  ctx.moveTo(0, size - 14);
  ctx.lineTo(size, size - 14);
  ctx.stroke();
  ctx.setLineDash([]);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

/**
 * Generates woven red belt diffuse + bump maps with longitudinal martial-arts belt stitching rows.
 */
function createBeltClothMaps(
  beltHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = beltHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal martial-arts belt quilting stitch rows
  for (let y = 18; y < size; y += 36) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  // Subtle woven grain
  for (let x = 0; x < size; x += 3) {
    bCtx.fillStyle = x % 6 === 0 ? 'rgba(200,200,200,0.2)' : 'rgba(90,90,90,0.2)';
    bCtx.fillRect(x, 0, 1, size);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

export interface SkinnedWrestlerBundle {
  group: THREE.Group;
  bones: HumanoidBones;
  skeleton: THREE.Skeleton;
  skinnedMeshes: THREE.SkinnedMesh[];
  materials: THREE.MeshStandardMaterial[];
  setColors: (chapanHex: string, trimHex: string, beltHex: string, anisotropy: number) => void;
  setHitFlash: (amount: number) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

/**
 * Constructs a high-detail anatomical SkinnedMesh Kurash Wrestler
 * (Mortal Kombat: Armageddon inspired fighting game character with full chest-covering
 * traditional jacket, white trousers, red belt, sculpted face, hair, 5-finger hands & bare feet).
 */
export function buildAnatomicalSkinnedWrestler(
  fighter: FighterConfig,
  overrideColors: { chapan: string; trim: string; belt: string } | null,
  anisotropy = 4,
): SkinnedWrestlerBundle {
  const chapanHex = overrideColors?.chapan ?? fighter.chapanColor;
  const trimHex = overrideColors?.trim ?? fighter.trimColor;
  const beltHex = overrideColors?.belt ?? fighter.beltColor;

  const group = new THREE.Group();
  group.name = `Palwan_${fighter.name}`;
  group.scale.setScalar(fighter.scale);

  const bones = createHumanoidSkeleton();
  group.add(bones.root);
  const skeleton = new THREE.Skeleton(bones.allBones);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.MeshStandardMaterial[] = [];
  const texs: THREE.Texture[] = [];

  const headSkinMaps = createHeadSkinMaps(fighter.skinTone, fighter.hairColor, anisotropy);
  const limbSkinMaps = createLimbSkinMaps(fighter.skinTone, anisotropy);
  const hairMaps = createHairStrandMaps(fighter.hairColor, anisotropy);
  const irisTex = createEyeIrisTexture(anisotropy);
  let jacketMaps = createKurashJacketMaps(chapanHex, trimHex, anisotropy);
  let lapelMaps = createLapelEmbroideryMaps(chapanHex, trimHex, anisotropy);
  const trouserMaps = createTrouserClothMaps(anisotropy);
  let beltMaps = createBeltClothMaps(beltHex, anisotropy);
  texs.push(
    headSkinMaps.map,
    headSkinMaps.bumpMap,
    headSkinMaps.roughnessMap,
    limbSkinMaps.map,
    limbSkinMaps.bumpMap,
    limbSkinMaps.roughnessMap,
    hairMaps.map,
    hairMaps.bumpMap,
    irisTex,
    jacketMaps.map,
    jacketMaps.bumpMap,
    jacketMaps.roughnessMap,
    lapelMaps.map,
    lapelMaps.bumpMap,
    trouserMaps.map,
    trouserMaps.bumpMap,
    beltMaps.map,
    beltMaps.bumpMap,
  );

  // Realistic PBR cloth & skin materials with physical sheen for crisp fabric light response
  const headSkinMat = new THREE.MeshPhysicalMaterial({
    map: headSkinMaps.map,
    bumpMap: headSkinMaps.bumpMap,
    bumpScale: 0.0042,
    roughnessMap: headSkinMaps.roughnessMap,
    roughness: 0.62,
    metalness: 0.01,
    sheen: 0.22,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#ffbfa3'),
    clearcoat: 0.04,
    clearcoatRoughness: 0.72,
    envMapIntensity: 0.44,
  });
  const limbSkinMat = new THREE.MeshPhysicalMaterial({
    map: limbSkinMaps.map,
    bumpMap: limbSkinMaps.bumpMap,
    bumpScale: 0.0032,
    roughnessMap: limbSkinMaps.roughnessMap,
    roughness: 0.64,
    metalness: 0.01,
    sheen: 0.2,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#ffbfa3'),
    envMapIntensity: 0.46,
  });
  const chapanMat = new THREE.MeshPhysicalMaterial({
    map: jacketMaps.map,
    bumpMap: jacketMaps.bumpMap,
    bumpScale: 0.02,
    roughnessMap: jacketMaps.roughnessMap,
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.72,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color('#c8ddff'),
    envMapIntensity: 0.58,
    side: THREE.DoubleSide,
  });
  const lapelMat = new THREE.MeshPhysicalMaterial({
    map: lapelMaps.map,
    bumpMap: lapelMaps.bumpMap,
    bumpScale: 0.02,
    roughness: 0.74,
    metalness: 0.1,
    sheen: 0.85,
    sheenRoughness: 0.52,
    sheenColor: new THREE.Color('#ffe7a8'),
    envMapIntensity: 0.68,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const trouserMat = new THREE.MeshPhysicalMaterial({
    map: trouserMaps.map,
    bumpMap: trouserMaps.bumpMap,
    bumpScale: 0.014,
    roughness: 0.88,
    metalness: 0.01,
    sheen: 0.62,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#ffffff'),
    envMapIntensity: 0.52,
    side: THREE.DoubleSide,
  });
  const beltMat = new THREE.MeshPhysicalMaterial({
    map: beltMaps.map,
    bumpMap: beltMaps.bumpMap,
    bumpScale: 0.016,
    roughness: 0.74,
    metalness: 0.02,
    sheen: 0.82,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color('#ff9d8f'),
    envMapIntensity: 0.58,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairMaps.map,
    bumpMap: hairMaps.bumpMap,
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.44,
    sheenColor: new THREE.Color('#5a4e46'),
    envMapIntensity: 0.48,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f8f6f2'),
    roughness: 0.14,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    map: irisTex,
    roughness: 0.06,
    metalness: 0.04,
    envMapIntensity: 1.7,
  });

  mats.push(
    headSkinMat,
    limbSkinMat,
    chapanMat,
    lapelMat,
    trouserMat,
    beltMat,
    hairMat,
    scleraMat,
    irisMat,
  );

  // Smooth Gaussian facial sculpting field (crisp orbital aperture, sculpted cheekbones, nose, lips & jaw)
  const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => {
    const dx = (x - cx) / sx;
    const dy = (y - cy) / sy;
    return Math.exp(-(dx * dx + dy * dy));
  };
  const sculptFace = (rx: number) => (theta: number, y: number) => {
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const x = ct * rx;
    let dx = 0;
    let dz = 0;

    if (st > 0.05) {
      // Recessed orbital eye sockets (centered at ±0.031, y=1.737)
      const eyeSocket =
        gauss(x, y, -0.031, 1.737, 0.0155, 0.0085) +
        gauss(x, y, 0.031, 1.737, 0.0155, 0.0085);
      dz -= 0.0132 * eyeSocket;

      // Crisp upper & lower eyelid folds framing sclera + iris cleanly without obstructing cornea
      const upperLid =
        gauss(x, y, -0.031, 1.745, 0.0145, 0.0038) +
        gauss(x, y, 0.031, 1.745, 0.0145, 0.0038);
      const lowerLid =
        gauss(x, y, -0.031, 1.7285, 0.0135, 0.0034) +
        gauss(x, y, 0.031, 1.7285, 0.0135, 0.0034);
      dz += 0.0094 * upperLid + 0.0068 * lowerLid;

      // Defined supraorbital brow ridge
      const brow =
        gauss(x, y, -0.028, 1.757, 0.021, 0.0075) +
        gauss(x, y, 0.028, 1.757, 0.021, 0.0075);
      dz += 0.0102 * brow;

      // Sculpted 3D Nose: bridge, defined rounded tip, nostrils
      const noseBridge = gauss(x, y, 0, 1.731, 0.0088, 0.02);
      const noseTip = gauss(x, y, 0, 1.714, 0.0102, 0.0092);
      const nostrils =
        gauss(x, y, -0.012, 1.711, 0.0068, 0.0056) +
        gauss(x, y, 0.012, 1.711, 0.0068, 0.0056);
      dz += 0.015 * noseBridge + 0.0198 * noseTip + 0.0084 * nostrils;

      // Zygomatic cheekbones
      const cheekL = gauss(x, y, -0.045, 1.715, 0.021, 0.015);
      const cheekR = gauss(x, y, 0.045, 1.715, 0.021, 0.015);
      dz += 0.0088 * (cheekL + cheekR);
      dx += 0.0042 * (cheekR - cheekL);

      // Upper & lower lips + parting crease + chin cleft
      const upperLip = gauss(x, y, 0, 1.691, 0.019, 0.0056);
      const lipCrease = gauss(x, y, 0, 1.681, 0.021, 0.0032);
      const lowerLip = gauss(x, y, 0, 1.671, 0.0175, 0.0056);
      const mentolabial = gauss(x, y, 0, 1.657, 0.0175, 0.0058);
      dz += 0.0088 * upperLip - 0.0048 * lipCrease + 0.0078 * lowerLip - 0.0042 * mentolabial;

      // Strong masculine chin
      dz += 0.0122 * gauss(x, y, 0, 1.64, 0.021, 0.012);
    }

    // Defined gonial jaw angles on sides
    const jawL = gauss(x, y, -0.068, 1.648, 0.016, 0.018);
    const jawR = gauss(x, y, 0.068, 1.648, 0.016, 0.018);
    dx += 0.0058 * (jawR - jawL);

    // Subtle neck sternocleidomastoid tendons (y = 1.51..1.58)
    if (y > 1.5 && y < 1.6 && st > 0.2 && Math.abs(ct) > 0.35) {
      dz += 0.0042 * Math.sin(((y - 1.5) / 0.1) * Math.PI);
    }

    return { dr: 1, dx, dy: 0, dz: dz * Math.max(0.2, st) };
  };

  // 1A. DEDICATED 29-RING × 64-SEG SCULPTED HEAD & NECK (High-resolution 1024px dedicated face UV!)
  const headSpecs: Array<{
    y: number;
    z: number;
    rx: number;
    rz: number;
    weights: Array<[string, number]>;
    sculpt?: boolean;
  }> = [
    { y: 1.4, z: 0.005, rx: 0.145, rz: 0.105, weights: [['mixamorigSpine2', 0.8], ['mixamorigNeck', 0.2]] },
    { y: 1.47, z: 0.003, rx: 0.114, rz: 0.09, weights: [['mixamorigSpine2', 0.4], ['mixamorigNeck', 0.6]] },
    { y: 1.525, z: 0.0, rx: 0.074, rz: 0.072, weights: [['mixamorigNeck', 0.85], ['mixamorigSpine2', 0.15]], sculpt: true },
    { y: 1.565, z: 0.002, rx: 0.067, rz: 0.069, weights: [['mixamorigNeck', 0.65], ['mixamorigHead', 0.35]], sculpt: true },
    { y: 1.598, z: 0.006, rx: 0.064, rz: 0.071, weights: [['mixamorigHead', 0.72], ['mixamorigNeck', 0.28]] },
    { y: 1.622, z: 0.015, rx: 0.068, rz: 0.08, weights: [['mixamorigHead', 0.92], ['mixamorigNeck', 0.08]] },
    { y: 1.64, z: 0.019, rx: 0.072, rz: 0.085, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.656, z: 0.018, rx: 0.075, rz: 0.088, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.671, z: 0.017, rx: 0.077, rz: 0.09, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.681, z: 0.016, rx: 0.079, rz: 0.092, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.692, z: 0.015, rx: 0.08, rz: 0.093, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.704, z: 0.014, rx: 0.081, rz: 0.094, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.714, z: 0.013, rx: 0.082, rz: 0.095, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.723, z: 0.0115, rx: 0.082, rz: 0.095, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.729, z: 0.0108, rx: 0.082, rz: 0.095, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.733, z: 0.0104, rx: 0.082, rz: 0.095, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.737, z: 0.01, rx: 0.082, rz: 0.095, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.741, z: 0.01, rx: 0.0823, rz: 0.0953, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.745, z: 0.01, rx: 0.0826, rz: 0.0956, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.752, z: 0.0095, rx: 0.0832, rz: 0.0965, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.758, z: 0.009, rx: 0.084, rz: 0.098, weights: [['mixamorigHead', 1]], sculpt: true },
    { y: 1.772, z: 0.007, rx: 0.083, rz: 0.098, weights: [['mixamorigHead', 1]] },
    { y: 1.788, z: 0.004, rx: 0.081, rz: 0.096, weights: [['mixamorigHead', 1]] },
    { y: 1.805, z: 0.0, rx: 0.078, rz: 0.093, weights: [['mixamorigHead', 1]] },
    { y: 1.822, z: -0.004, rx: 0.071, rz: 0.086, weights: [['mixamorigHead', 1]] },
    { y: 1.838, z: -0.006, rx: 0.06, rz: 0.074, weights: [['mixamorigHead', 1]] },
    { y: 1.85, z: -0.008, rx: 0.044, rz: 0.056, weights: [['mixamorigHead', 1]] },
    { y: 1.858, z: -0.009, rx: 0.022, rz: 0.028, weights: [['mixamorigHead', 1]] },
    { y: 1.863, z: -0.009, rx: 0.008, rz: 0.01, weights: [['mixamorigHead', 1]] },
  ];

  const neckAndHeadRings: LoftRing[] = headSpecs.map((spec) => ({
    center: [0, spec.y, spec.z],
    rx: spec.rx,
    rz: spec.rz,
    weights: spec.weights,
    modulate: spec.sculpt ? sculptFace(spec.rx) : undefined,
  }));

  const headGeo = buildSkinnedGeometryFromParts(
    [{ rings: neckAndHeadRings, radialSegments: 64, capStart: true, capEnd: true }],
    bones.boneIndexMap,
  );
  geos.push(headGeo);
  const headSkinned = new THREE.SkinnedMesh(headGeo, headSkinMat);
  headSkinned.castShadow = true;
  headSkinned.receiveShadow = true;
  headSkinned.bind(skeleton);
  group.add(headSkinned);

  // 1B. EARS + ATHLETIC ARMS + RELAXED HANDS + CALVES + GROUNDED ARCHED BARE FEET
  const earParts: LoftPart[] = [-1, 1].map((side) => ({
    radialSegments: 12,
    capStart: true,
    capEnd: true,
    uvRect: LIMB_UV_RECT,
    rings: [
      { center: [side * 0.081, 1.696, -0.005], rx: 0.009, rz: 0.015, weights: [['mixamorigHead', 1]] },
      { center: [side * 0.088, 1.716, -0.008], rx: 0.012, rz: 0.021, weights: [['mixamorigHead', 1]] },
      { center: [side * 0.09, 1.737, -0.009], rx: 0.011, rz: 0.02, weights: [['mixamorigHead', 1]] },
      { center: [side * 0.082, 1.751, -0.006], rx: 0.008, rz: 0.014, weights: [['mixamorigHead', 1]] },
    ],
  }));

  // Natural anatomical chest sternum V-opening visible cleanly between the crossed jacket lapels
  const chestVPart: LoftPart = {
    radialSegments: 14,
    capStart: true,
    capEnd: true,
    uvRect: LIMB_UV_RECT,
    rings: [
      { center: [0, 1.335, 0.172], rx: 0.016, rz: 0.012, weights: [['mixamorigSpine2', 0.8], ['mixamorigSpine1', 0.2]] },
      { center: [0, 1.405, 0.158], rx: 0.044, rz: 0.016, weights: [['mixamorigSpine2', 0.9], ['mixamorigNeck', 0.1]] },
      { center: [0, 1.472, 0.118], rx: 0.068, rz: 0.022, weights: [['mixamorigNeck', 0.55], ['mixamorigSpine2', 0.45]] },
      { center: [0, 1.522, 0.068], rx: 0.056, rz: 0.024, weights: [['mixamorigNeck', 0.8], ['mixamorigSpine2', 0.2]] },
    ],
  };

  const limbGeo = buildSkinnedGeometryFromParts(
    [
      ...earParts,
      chestVPart,
      ...createArmParts(1),
      ...createArmParts(-1),
      ...createLowerLegAndFootParts(1),
      ...createLowerLegAndFootParts(-1),
    ],
    bones.boneIndexMap,
  );
  geos.push(limbGeo);
  const limbSkinned = new THREE.SkinnedMesh(limbGeo, limbSkinMat);
  limbSkinned.castShadow = true;
  limbSkinned.receiveShadow = true;
  limbSkinned.bind(skeleton);
  group.add(limbSkinned);

  // 2. VISIBLE ANATOMICAL EYEBALLS (Sclera + Polar-Textured Iris & Pupil + Real 3D Eyebrows)
  const makeEyeScleraPart = (side: -1 | 1): LoftPart => {
    const ex = side * 0.031;
    const ey = 1.737;
    const ez = 0.0836;
    const r = 0.0118;
    return {
      radialSegments: 18,
      capStart: true,
      capEnd: true,
      rings: [
        { center: [ex, ey - 0.0095, ez], rx: r * 0.52, rz: r * 0.52, weights: [['mixamorigHead', 1]] },
        { center: [ex, ey - 0.0055, ez], rx: r * 0.86, rz: r * 0.86, weights: [['mixamorigHead', 1]] },
        { center: [ex, ey, ez], rx: r, rz: r, weights: [['mixamorigHead', 1]] },
        { center: [ex, ey + 0.0055, ez], rx: r * 0.86, rz: r * 0.86, weights: [['mixamorigHead', 1]] },
        { center: [ex, ey + 0.0095, ez], rx: r * 0.52, rz: r * 0.52, weights: [['mixamorigHead', 1]] },
      ],
    };
  };
  const scleraGeo = buildSkinnedGeometryFromParts(
    [makeEyeScleraPart(-1), makeEyeScleraPart(1)],
    bones.boneIndexMap,
  );
  geos.push(scleraGeo);
  const scleraSkinned = new THREE.SkinnedMesh(scleraGeo, scleraMat);
  scleraSkinned.bind(skeleton);
  group.add(scleraSkinned);

  const irisGeo = buildIrisDomeGeometry(bones.boneIndexMap['mixamorigHead']);
  geos.push(irisGeo);
  const irisSkinned = new THREE.SkinnedMesh(irisGeo, irisMat);
  irisSkinned.bind(skeleton);
  group.add(irisSkinned);

  // Sculpted 3D Natural Eyebrows (with real Y-Z tube thickness, sitting flush along brow ridge)
  const makeBrowPart = (side: -1 | 1): LoftPart => {
    const pts = [
      { x: side * 0.013, y: 1.753, z: 0.109, r: 0.0034 },
      { x: side * 0.028, y: 1.757, z: 0.1095, r: 0.0041 },
      { x: side * 0.044, y: 1.756, z: 0.0995, r: 0.0035 },
      { x: side * 0.056, y: 1.750, z: 0.085, r: 0.0024 },
    ];
    return {
      radialSegments: 10,
      capStart: true,
      capEnd: true,
      rings: pts.map((p) => ({
        center: [p.x, p.y, p.z],
        rx: 0.001,
        rz: p.r,
        weights: [['mixamorigHead', 1]],
        modulate: (theta) => ({
          dr: 1,
          dx: 0,
          dy: Math.cos(theta) * p.r * 0.8,
          dz: 0,
        }),
      })),
    };
  };

  // 3. LAYERED NATURAL SHORT ATHLETIC HAIRSTYLE (Snug nape/temples, textured front locks, zero gap)
  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const hairMainRings: LoftRing[] = [
    // Tapered hairline & nape base tucked snugly into scalp (zero floating gap)
    {
      center: [0, 1.718, 0.012],
      rx: 0.0805,
      rz: 0.094,
      weights: [['mixamorigHead', 1]],
      modulate: (t) => {
        const frontMask = smoothstep(-0.15, 0.5, Math.sin(t));
        const templeSweep = smoothstep(0.65, 0.94, Math.abs(Math.cos(t))) * (1 - frontMask);
        const lift = frontMask * 0.074 + templeSweep * 0.006;
        return { dr: 1.0 - frontMask * 0.04, dx: 0, dy: lift, dz: -frontMask * 0.004 };
      },
    },
    // Mid-sideburn / ear arch & layered forehead hair locks
    {
      center: [0, 1.76, 0.009],
      rx: 0.088,
      rz: 0.102,
      weights: [['mixamorigHead', 1]],
      modulate: (t) => {
        const frontMask = smoothstep(0.05, 0.65, Math.sin(t));
        const wave = Math.sin(t * 9 + 0.8) * 0.0045 * frontMask;
        return {
          dr: 1.015 - frontMask * 0.025,
          dx: 0,
          dy: frontMask * 0.036 + wave,
          dz: frontMask * 0.003,
        };
      },
    },
    // Upper forehead hairline & natural side part
    {
      center: [0, 1.798, 0.003],
      rx: 0.086,
      rz: 0.101,
      weights: [['mixamorigHead', 1]],
      modulate: (t) => {
        const frontMask = smoothstep(0.2, 0.85, Math.sin(t));
        const naturalLocks = Math.sin(t * 7 - 0.5) * 0.0045 * frontMask;
        return {
          dr: 1.02 + frontMask * 0.015 + Math.cos(t * 11) * 0.008,
          dx: 0,
          dy: -frontMask * 0.003 + naturalLocks,
          dz: 0,
        };
      },
    },
    // Full upper parietal hair volume
    {
      center: [0, 1.826, -0.004],
      rx: 0.079,
      rz: 0.095,
      weights: [['mixamorigHead', 1]],
      modulate: (t) => ({
        dr: 1.03 + Math.sin(t * 8) * 0.014,
        dx: 0,
        dy: Math.cos(t * 5) * 0.003,
        dz: 0,
      }),
    },
    // Upper crown taper
    { center: [0, 1.849, -0.007], rx: 0.062, rz: 0.076, weights: [['mixamorigHead', 1]] },
    // Crown peak
    { center: [0, 1.866, -0.009], rx: 0.035, rz: 0.044, weights: [['mixamorigHead', 1]] },
  ];

  const hairGeo = buildSkinnedGeometryFromParts(
    [
      { rings: hairMainRings, radialSegments: 48, capStart: false, capEnd: true },
      makeBrowPart(-1),
      makeBrowPart(1),
    ],
    bones.boneIndexMap,
  );
  geos.push(hairGeo);
  const hairSkinned = new THREE.SkinnedMesh(hairGeo, hairMat);
  hairSkinned.castShadow = true;
  hairSkinned.bind(skeleton);
  group.add(hairSkinned);

  // 4. PROPERLY FITTED FULL-COVERAGE TRADITIONAL KURASH JACKET (Chapan / Yaktak)
  // Tailored broad shoulders, sculpted chest, tight belt cinch, and cleanly flared skirt covering trousers!
  const jacketTorsoRings: LoftRing[] = [
    // Skirt hem (mid-thigh, cleanly enclosing upper trousers with natural drape pleats)
    {
      center: [0, 0.692, 0],
      rx: 0.278,
      rz: 0.236,
      weights: [['mixamorigHips', 0.88], ['mixamorigSpine', 0.12]],
      modulate: (t) => ({
        dr: 1 + Math.sin(t * 6) * 0.022,
        dx: 0,
        dy: 0,
        dz: 0,
      }),
    },
    // Lower skirt
    {
      center: [0, 0.778, 0.003],
      rx: 0.258,
      rz: 0.218,
      weights: [['mixamorigHips', 0.78], ['mixamorigSpine', 0.22]],
      modulate: (t) => ({
        dr: 1 + Math.sin(t * 7 + 0.5) * 0.020,
        dx: 0,
        dy: 0,
        dz: 0,
      }),
    },
    // Mid-hip drape
    {
      center: [0, 0.86, 0.005],
      rx: 0.234,
      rz: 0.198,
      weights: [['mixamorigHips', 0.65], ['mixamorigSpine', 0.35]],
      modulate: (t) => ({
        dr: 1 + Math.sin(t * 6 + 1.1) * 0.017,
        dx: 0,
        dy: 0,
        dz: 0,
      }),
    },
    // Below-belt gather fold
    {
      center: [0, 0.922, 0.006],
      rx: 0.200,
      rz: 0.158,
      weights: [['mixamorigHips', 0.52], ['mixamorigSpine', 0.48]],
      modulate: (t) => ({ dr: 1 + Math.cos(t * 8) * 0.018, dx: 0, dy: 0, dz: 0 }),
    },
    // Tightly cinched waist directly under red belt!
    {
      center: [0, 0.958, 0.006],
      rx: 0.184,
      rz: 0.145,
      weights: [['mixamorigSpine', 0.60], ['mixamorigHips', 0.40]],
    },
    // Above-belt cloth gather fold
    {
      center: [0, 1.008, 0.008],
      rx: 0.208,
      rz: 0.158,
      weights: [['mixamorigSpine', 0.85], ['mixamorigHips', 0.15]],
      modulate: (t) => ({ dr: 1 + Math.sin(t * 8) * 0.020, dx: 0, dy: 0, dz: 0 }),
    },
    // Mid-torso / ribcage (athletic V-taper)
    {
      center: [0, 1.15, 0.012],
      rx: 0.218,
      rz: 0.162,
      weights: [['mixamorigSpine1', 0.85], ['mixamorigSpine', 0.15]],
      modulate: (t) => ({
        dr: 1 + (Math.sin(t) > 0.3 ? Math.sin(t * 5) * 0.016 : 0),
        dx: 0,
        dy: 0,
        dz: 0,
      }),
    },
    // Full pectoral chest (smooth athletic roundness, zero corner facets)
    {
      center: [0, 1.29, 0.016],
      rx: 0.242,
      rz: 0.174,
      weights: [['mixamorigSpine2', 0.55], ['mixamorigSpine1', 0.45]],
      modulate: (t) => {
        const st = Math.sin(t);
        const pecFullness = st > 0.15 ? Math.pow(st, 1.35) * 0.048 : 0;
        const backLats = st < -0.5 ? -0.015 : 0;
        return { dr: 1 + pecFullness + backLats, dx: 0, dy: 0, dz: 0 };
      },
    },
    // Upper chest & broad athletic shoulders
    {
      center: [0, 1.405, 0.01],
      rx: 0.248,
      rz: 0.166,
      weights: [['mixamorigSpine2', 0.9], ['mixamorigNeck', 0.1]],
      modulate: (t) => {
        const st = Math.sin(t);
        return {
          dr: 1 + (st > 0.2 ? Math.pow(st, 1.4) * 0.036 : 0),
          dx: 0,
          dy: 0,
          dz: 0,
        };
      },
    },
    // Tailored collar base hugging trapezius & clavicles
    {
      center: [0, 1.495, 0.002],
      rx: 0.168,
      rz: 0.122,
      weights: [['mixamorigSpine2', 0.65], ['mixamorigNeck', 0.35]],
    },
    // Fitted martial-arts V-collar rim around lower neck
    {
      center: [0, 1.522, 0.002],
      rx: 0.094,
      rz: 0.088,
      weights: [['mixamorigNeck', 0.7], ['mixamorigSpine2', 0.3]],
      modulate: (t) => ({
        dr: 1,
        dx: 0,
        dy: Math.sin(t) > 0.35 ? -0.026 * ((Math.sin(t) - 0.35) / 0.65) : 0,
        dz: 0,
      }),
    },
  ];

  // Continuous 3/4 Chapan Sleeves with smooth athletic deltoid & rolled cuff hem
  const createSleevePart = (side: 1 | -1): LoftPart => {
    const s = side;
    const prefix = side === 1 ? 'mixamorigLeft' : 'mixamorigRight';
    const shoulderBone = `${prefix}Shoulder`;
    const armBone = `${prefix}Arm`;
    const foreBone = `${prefix}ForeArm`;

    const ring = (
      x: number,
      y: number,
      ry: number,
      rz: number,
      weights: Array<[string, number]>,
      foldAmp = 0.018,
    ): LoftRing => ({
      center: [x, y, 0],
      rx: 0.001,
      rz: 0.001,
      weights,
      modulate: (t) => ({
        dr: 0,
        dx: 0,
        dy: (s === 1 ? -1 : 1) * Math.cos(t) * ry * (1 + Math.sin(t * 5) * foldAmp),
        dz: Math.sin(t) * rz * (1 + Math.sin(t * 5) * foldAmp),
      }),
    });

    return {
      radialSegments: 22,
      capStart: false,
      capEnd: false,
      rings: [
        ring(s * 0.145, 1.448, 0.095, 0.097, [[shoulderBone, 0.55], [armBone, 0.45]], 0.01),
        ring(s * 0.235, 1.454, 0.098, 0.098, [[armBone, 0.9], [shoulderBone, 0.1]], 0.016),
        ring(s * 0.36, 1.458, 0.088, 0.089, [[armBone, 0.85], [foreBone, 0.15]], 0.022),
        ring(s * 0.48, 1.458, 0.084, 0.086, [[armBone, 0.42], [foreBone, 0.58]], 0.026),
        ring(s * 0.562, 1.458, 0.085, 0.087, [[foreBone, 1]], 0.012),
        ring(s * 0.542, 1.458, 0.056, 0.057, [[foreBone, 1]], 0),
      ],
    };
  };

  const chapanGeo = buildSkinnedGeometryFromParts(
    [
      { rings: jacketTorsoRings, radialSegments: 36, capStart: false, capEnd: false },
      createSleevePart(1),
      createSleevePart(-1),
    ],
    bones.boneIndexMap,
  );
  geos.push(chapanGeo);
  const chapanSkinned = new THREE.SkinnedMesh(chapanGeo, chapanMat);
  chapanSkinned.castShadow = true;
  chapanSkinned.receiveShadow = true;
  chapanSkinned.bind(skeleton);
  group.add(chapanSkinned);

  // Sculpted Raised Collar & Crossover Front Lapel Bands tucking cleanly UNDER the red belt!
  const makeLapelBand = (
    xTop: number,
    xUpperChest: number,
    xMid: number,
    xLowChest: number,
    xBot: number,
    zOff: number,
    halfW: number,
  ): LoftPart => ({
    radialSegments: 12,
    capStart: true,
    capEnd: true,
    rings: [
      // Tucked smoothly behind/under the red belt front wrap (belt front sits at z ~ 0.166)
      { center: [xBot, 0.946, 0.136 + zOff * 0.35], rx: halfW * 0.92, rz: 0.010, weights: [['mixamorigSpine', 0.6], ['mixamorigHips', 0.4]] },
      { center: [xLowChest, 1.06, 0.158 + zOff * 0.85], rx: halfW * 0.98, rz: 0.012, weights: [['mixamorigSpine', 0.72], ['mixamorigSpine1', 0.28]] },
      { center: [xMid, 1.22, 0.180 + zOff], rx: halfW * 1.04, rz: 0.013, weights: [['mixamorigSpine1', 0.82], ['mixamorigSpine2', 0.18]] },
      { center: [xUpperChest, 1.38, 0.175 + zOff], rx: halfW * 1.02, rz: 0.013, weights: [['mixamorigSpine2', 0.88], ['mixamorigSpine1', 0.12]] },
      { center: [xTop * 0.68, 1.506, 0.095 + zOff * 0.4], rx: halfW * 0.88, rz: 0.013, weights: [['mixamorigNeck', 0.6], ['mixamorigSpine2', 0.4]] },
    ],
  });

  // Back-of-neck stand-up collar roll
  const backCollarPart: LoftPart = {
    radialSegments: 14,
    capStart: true,
    capEnd: true,
    rings: [
      { center: [-0.076, 1.528, 0.052], rx: 0.016, rz: 0.016, weights: [['mixamorigNeck', 0.7], ['mixamorigSpine2', 0.3]], modulate: (t) => ({ dr: 1, dx: 0, dy: Math.cos(t) * 0.014, dz: 0 }) },
      { center: [-0.083, 1.545, -0.02], rx: 0.016, rz: 0.018, weights: [['mixamorigNeck', 0.7], ['mixamorigSpine2', 0.3]], modulate: (t) => ({ dr: 1, dx: 0, dy: Math.cos(t) * 0.015, dz: 0 }) },
      { center: [0, 1.552, -0.086], rx: 0.018, rz: 0.016, weights: [['mixamorigNeck', 0.75], ['mixamorigSpine2', 0.25]], modulate: (t) => ({ dr: 1, dx: 0, dy: Math.cos(t) * 0.015, dz: 0 }) },
      { center: [0.083, 1.545, -0.02], rx: 0.016, rz: 0.018, weights: [['mixamorigNeck', 0.7], ['mixamorigSpine2', 0.3]], modulate: (t) => ({ dr: 1, dx: 0, dy: Math.cos(t) * 0.015, dz: 0 }) },
      { center: [0.076, 1.528, 0.052], rx: 0.016, rz: 0.016, weights: [['mixamorigNeck', 0.7], ['mixamorigSpine2', 0.3]], modulate: (t) => ({ dr: 1, dx: 0, dy: Math.cos(t) * 0.014, dz: 0 }) },
    ],
  };

  const lapelGeo = buildSkinnedGeometryFromParts(
    [
      // Left-over-right crossover front lapels hugging chest & tucking cleanly behind belt
      makeLapelBand(-0.084, -0.070, -0.020, 0.018, 0.036, 0.018, 0.026),
      makeLapelBand(0.084, 0.072, 0.024, -0.014, -0.032, 0.010, 0.024),
      backCollarPart,
    ],
    bones.boneIndexMap,
  );
  geos.push(lapelGeo);
  const lapelSkinned = new THREE.SkinnedMesh(lapelGeo, lapelMat);
  lapelSkinned.castShadow = true;
  lapelSkinned.receiveShadow = true;
  lapelSkinned.bind(skeleton);
  group.add(lapelSkinned);

  // 5. WHITE TRADITIONAL WRESTLING TROUSERS (Shalbar — ordered bottom-to-top, tapered sharply INSIDE chapan skirt so ZERO hip clipping occurs!)
  const makeTrouserLeg = (side: 1 | -1): LoftPart => {
    const cx = side * 0.115;
    const prefix = side === 1 ? 'mixamorigLeft' : 'mixamorigRight';
    const upLeg = `${prefix}UpLeg`;
    const leg = `${prefix}Leg`;
    return {
      radialSegments: 22,
      capStart: false,
      capEnd: true,
      rings: [
        { center: [cx, 0.365, 0], rx: 0.064, rz: 0.066, weights: [[leg, 1]] },
        { center: [cx, 0.345, 0], rx: 0.088, rz: 0.090, weights: [[leg, 1]] },
        { center: [cx, 0.43, 0], rx: 0.095, rz: 0.096, weights: [[leg, 0.82], [upLeg, 0.18]] },
        {
          center: [cx, 0.56, 0],
          rx: 0.104,
          rz: 0.105,
          weights: [[upLeg, 0.80], [leg, 0.20]],
          modulate: (t) => ({ dr: 1 + Math.cos(t * 6) * 0.020, dx: 0, dy: 0, dz: 0 }),
        },
        {
          center: [side * 0.106, 0.672, 0],
          rx: 0.096,
          rz: 0.096,
          weights: [[upLeg, 0.88], ['mixamorigHips', 0.12]],
          modulate: (t) => ({ dr: 1 + Math.sin(t * 5) * 0.014, dx: 0, dy: 0, dz: 0 }),
        },
        // Taper cleanly inward inside chapan skirt hem (y=0.69..0.795) -> zero clipping in deep hip throws!
        { center: [side * 0.078, 0.735, 0], rx: 0.068, rz: 0.070, weights: [[upLeg, 0.45], ['mixamorigHips', 0.55]] },
        { center: [side * 0.056, 0.795, 0], rx: 0.054, rz: 0.058, weights: [['mixamorigHips', 0.90], [upLeg, 0.10]] },
      ],
    };
  };

  const trouserGeo = buildSkinnedGeometryFromParts(
    [makeTrouserLeg(1), makeTrouserLeg(-1)],
    bones.boneIndexMap,
  );
  geos.push(trouserGeo);
  const trouserSkinned = new THREE.SkinnedMesh(trouserGeo, trouserMat);
  trouserSkinned.castShadow = true;
  trouserSkinned.receiveShadow = true;
  trouserSkinned.bind(skeleton);
  group.add(trouserSkinned);

  // 6. CUSHIONED RED WRESTLING BELT (Belbog‘ — snug pillowed wrap + sculpted knot + natural hanging ribbon ends)
  const beltRings: LoftRing[] = [
    {
      center: [0, 0.926, 0.006],
      rx: 0.194,
      rz: 0.152,
      weights: [['mixamorigSpine', 0.52], ['mixamorigHips', 0.48]],
      modulate: (t) => ({ dr: 1 + (Math.sin(t) > 0.84 ? 0.05 : 0), dx: 0, dy: 0, dz: 0 }),
    },
    {
      center: [0, 0.943, 0.006],
      rx: 0.200,
      rz: 0.159,
      weights: [['mixamorigSpine', 0.58], ['mixamorigHips', 0.42]],
      modulate: (t) => ({ dr: 1 + (Math.sin(t) > 0.84 ? 0.08 : 0), dx: 0, dy: 0, dz: 0 }),
    },
    {
      center: [0, 0.960, 0.006],
      rx: 0.197,
      rz: 0.156,
      weights: [['mixamorigSpine', 0.62], ['mixamorigHips', 0.38]],
      modulate: (t) => ({ dr: 1 + (Math.sin(t) > 0.84 ? 0.09 : 0), dx: 0, dy: 0, dz: 0 }),
    },
    {
      center: [0, 0.977, 0.006],
      rx: 0.200,
      rz: 0.159,
      weights: [['mixamorigSpine', 0.65], ['mixamorigHips', 0.35]],
      modulate: (t) => ({ dr: 1 + (Math.sin(t) > 0.84 ? 0.08 : 0), dx: 0, dy: 0, dz: 0 }),
    },
    {
      center: [0, 0.992, 0.006],
      rx: 0.194,
      rz: 0.152,
      weights: [['mixamorigSpine', 0.68], ['mixamorigHips', 0.32]],
      modulate: (t) => ({ dr: 1 + (Math.sin(t) > 0.84 ? 0.05 : 0), dx: 0, dy: 0, dz: 0 }),
    },
  ];

  const knotPart: LoftPart = {
    radialSegments: 16,
    capStart: true,
    capEnd: true,
    rings: [
      { center: [0.004, 0.934, 0.168], rx: 0.026, rz: 0.015, weights: [['mixamorigSpine', 0.58], ['mixamorigHips', 0.42]] },
      { center: [0.004, 0.948, 0.178], rx: 0.036, rz: 0.022, weights: [['mixamorigSpine', 0.6], ['mixamorigHips', 0.4]] },
      { center: [0.004, 0.962, 0.181], rx: 0.038, rz: 0.024, weights: [['mixamorigSpine', 0.6], ['mixamorigHips', 0.4]] },
      { center: [0.004, 0.976, 0.178], rx: 0.035, rz: 0.021, weights: [['mixamorigSpine', 0.62], ['mixamorigHips', 0.38]] },
      { center: [0.004, 0.988, 0.168], rx: 0.025, rz: 0.015, weights: [['mixamorigSpine', 0.64], ['mixamorigHips', 0.36]] },
    ],
  };

  // Sculpted diagonal tied belt tails draping smoothly along the outside of the skirt curve
  const makeShortTuckedEnd = (xStart: number, xEnd: number): LoftPart => ({
    radialSegments: 12,
    capStart: true,
    capEnd: true,
    rings: [
      { center: [xStart, 0.946, 0.174], rx: 0.021, rz: 0.010, weights: [['mixamorigSpine', 0.52], ['mixamorigHips', 0.48]] },
      { center: [xStart + (xEnd - xStart) * 0.33, 0.905, 0.187], rx: 0.024, rz: 0.0085, weights: [['mixamorigHips', 0.78], ['mixamorigSpine', 0.22]] },
      { center: [xStart + (xEnd - xStart) * 0.68, 0.864, 0.200], rx: 0.027, rz: 0.008, weights: [['mixamorigHips', 0.92], ['mixamorigSpine', 0.08]] },
      { center: [xEnd, 0.822, 0.211], rx: 0.026, rz: 0.007, weights: [['mixamorigHips', 1]] },
    ],
  });

  const beltGeo = buildSkinnedGeometryFromParts(
    [
      { rings: beltRings, radialSegments: 32, capStart: true, capEnd: true },
      knotPart,
      makeShortTuckedEnd(-0.015, -0.056),
      makeShortTuckedEnd(0.023, 0.064),
    ],
    bones.boneIndexMap,
  );
  geos.push(beltGeo);
  const beltSkinned = new THREE.SkinnedMesh(beltGeo, beltMat);
  beltSkinned.castShadow = true;
  beltSkinned.receiveShadow = true;
  beltSkinned.bind(skeleton);
  group.add(beltSkinned);

  const skinnedMeshes = [
    headSkinned,
    limbSkinned,
    scleraSkinned,
    irisSkinned,
    hairSkinned,
    chapanSkinned,
    lapelSkinned,
    trouserSkinned,
    beltSkinned,
  ];

  return {
    group,
    bones,
    skeleton,
    skinnedMeshes,
    materials: mats,
    setColors: (newChapan, newTrim, newBelt, aniso) => {
      const nextJacket = createKurashJacketMaps(newChapan, newTrim, aniso);
      chapanMat.map = nextJacket.map;
      chapanMat.bumpMap = nextJacket.bumpMap;
      chapanMat.roughnessMap = nextJacket.roughnessMap;
      chapanMat.needsUpdate = true;

      const nextLapel = createLapelEmbroideryMaps(newChapan, newTrim, aniso);
      lapelMat.map = nextLapel.map;
      lapelMat.bumpMap = nextLapel.bumpMap;
      lapelMat.needsUpdate = true;

      jacketMaps.map.dispose();
      jacketMaps.bumpMap.dispose();
      jacketMaps.roughnessMap.dispose();
      lapelMaps.map.dispose();
      lapelMaps.bumpMap.dispose();
      jacketMaps = nextJacket;
      lapelMaps = nextLapel;
      texs.push(
        nextJacket.map,
        nextJacket.bumpMap,
        nextJacket.roughnessMap,
        nextLapel.map,
        nextLapel.bumpMap,
      );

      const nextBelt = createBeltClothMaps(newBelt, aniso);
      beltMat.map = nextBelt.map;
      beltMat.bumpMap = nextBelt.bumpMap;
      beltMat.needsUpdate = true;
      beltMaps.map.dispose();
      beltMaps.bumpMap.dispose();
      beltMaps = nextBelt;
      texs.push(nextBelt.map, nextBelt.bumpMap);
    },
    setHitFlash: (amount) => {
      const c = Math.max(0, Math.min(1, amount));
      headSkinMat.emissive.setRGB(c * 0.8, c * 0.25, c * 0.1);
      limbSkinMat.emissive.setRGB(c * 0.8, c * 0.25, c * 0.1);
      chapanMat.emissive.setRGB(c * 0.8, c * 0.25, c * 0.1);
    },
    setWireframe: (enabled) => {
      for (const m of mats) {
        m.wireframe = enabled;
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
      skeleton.dispose();
    },
  };
}
