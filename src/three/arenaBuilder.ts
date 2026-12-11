import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ArenaId } from '../types/game';
import {
  createArenaCrestBannerTexture,
  createBalustradeMaps,
  createBrickArchTexture,
  createContactShadowTexture,
  createFlagTexture,
  createRegistonArcadeTexture,
  createSamarkandCourtyardTexture,
  createSkyDomeTexture,
  createSpectatorTrouserTexture,
  createStadiumFacadeTexture,
  createStadiumFloorTexture,
  createStadiumRoofTexture,
  createSteppeGroundTexture,
  createSuzaniBannerTexture,
  createWrestlingMatSurfaceMaps,
  createWrestlingMatTexture,
  createYurtDoorTexture,
  createYurtFeltMaps,
} from './textures';

export interface ArenaSceneHandle {
  group: THREE.Group;
  update: (time: number) => void;
  dispose: () => void;
}

export const MAT_RADIUS = 5.6;

export function buildArenaEnvironment(
  arenaId: ArenaId,
  scene: THREE.Scene,
  anisotropy: number,
  isSoftwareGl: boolean,
  isMobile = false,
): ArenaSceneHandle {
  const shadowSize = isSoftwareGl ? 512 : isMobile ? 1024 : 2048;
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared Wrestling Mat Platform (cushioned vinyl Kurash Gilam at y=0)
  const matTex = createWrestlingMatTexture(anisotropy);
  const matSurfMaps = createWrestlingMatSurfaceMaps(anisotropy);
  texs.push(matTex, matSurfMaps.roughnessMap, matSurfMaps.bumpMap);

  const matSurfaceGeo = track(new THREE.BoxGeometry(12.4, 0.22, 12.4));
  const matSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: matTex,
      roughnessMap: matSurfMaps.roughnessMap,
      bumpMap: matSurfMaps.bumpMap,
      bumpScale: 0.008,
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 0.85,
    }),
  );
  const matSurface = new THREE.Mesh(matSurfaceGeo, matSurfaceMat);
  matSurface.position.y = -0.11;
  matSurface.receiveShadow = true;
  group.add(matSurface);

  // Raised padded apron + metallic gold perimeter trim
  const rimGeo = track(new THREE.BoxGeometry(12.85, 0.16, 12.85));
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#172033',
      roughness: 0.42,
      metalness: 0.48,
    }),
  );
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.17;
  rim.receiveShadow = true;
  group.add(rim);

  const goldTrimGeo = track(new THREE.BoxGeometry(12.56, 0.04, 12.56));
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d49a34',
      roughness: 0.28,
      metalness: 0.82,
    }),
  );
  const goldTrim = new THREE.Mesh(goldTrimGeo, goldTrimMat);
  goldTrim.position.y = -0.095;
  group.add(goldTrim);

  // Shared contact shadow texture
  const contactTex = createContactShadowTexture();
  texs.push(contactTex);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );

  // Animated handles
  const flags: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];
  const torchFlames: THREE.Mesh[] = [];
  const crowdGroups: Array<{
    armL: THREE.InstancedMesh;
    armR: THREE.InstancedMesh;
    handL: THREE.InstancedMesh;
    handR: THREE.InstancedMesh;
    head: THREE.InstancedMesh;
    beard: THREE.InstancedMesh | null;
    hairMeshes: THREE.InstancedMesh[];
    phase: number;
  }> = [];
  const activeCrowdUpdates: Array<(time: number) => void> = [];
  const dummy = new THREE.Object3D();

  const addSkyDome = (
    topHex: string,
    midHex: string,
    horizonHex: string,
    options?: { stars?: boolean; warmSun?: boolean },
  ) => {
    const skyTex = createSkyDomeTexture(topHex, midHex, horizonHex, anisotropy, options);
    texs.push(skyTex);
    const skyGeo = track(new THREE.SphereGeometry(72, 32, 18));
    const skyMat = trackMat(
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    const sky = new THREE.Mesh(skyGeo, skyMat);
    group.add(sky);
  };

  const addFlagBanner = (x: number, y: number, z: number, variant: 'kaa' | 'uzb', scale = 1) => {
    const fTex = createFlagTexture(variant, anisotropy);
    texs.push(fTex);
    const poleGeo = track(new THREE.CylinderGeometry(0.055, 0.075, 6.8 * scale, 10));
    const poleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.86, roughness: 0.22 }),
    );
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(x, y + 3.4 * scale, z);
    group.add(pole);

    // Finial gold sphere cap
    const capGeo = track(new THREE.SphereGeometry(0.11 * scale, 10, 10));
    const cap = new THREE.Mesh(capGeo, poleMat);
    cap.position.set(x, y + 6.84 * scale, z);
    group.add(cap);

    const flagGeo = track(new THREE.PlaneGeometry(3.5 * scale, 1.75 * scale, 14, 4));
    const flagMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: fTex,
        side: THREE.DoubleSide,
        roughness: 0.68,
        metalness: 0.04,
      }),
    );
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(x + 1.76 * scale, y + 5.75 * scale, z);
    flag.userData.baseX = flag.position.x;
    group.add(flag);
    flags.push(flag);
  };

  /**
   * Builds a richly sculpted traditional Karakalpak Yurt (Qara Úy) with curved dome,
   * wooden shańıraq crown ring, kerege/felt bump textures, crimson basqur bands & carved door.
   */
  const addDetailedYurt = (x: number, y: number, z: number, scale = 1, rotY = 0) => {
    const yurtFeltMaps = createYurtFeltMaps(anisotropy);
    const yurtDoorTex = createYurtDoorTexture(anisotropy);
    texs.push(yurtFeltMaps.map, yurtFeltMaps.bumpMap, yurtDoorTex);

    const yurtGroup = new THREE.Group();
    yurtGroup.position.set(x, y, z);
    yurtGroup.rotation.y = rotY;
    yurtGroup.scale.setScalar(scale);

    const feltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: yurtFeltMaps.map,
        bumpMap: yurtFeltMaps.bumpMap,
        bumpScale: 0.025,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    const darkWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4c2b16',
        roughness: 0.68,
        metalness: 0.12,
      }),
    );
    const bandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9e1c24',
        roughness: 0.72,
        metalness: 0.08,
      }),
    );
    const goldBandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d49a34',
        roughness: 0.35,
        metalness: 0.78,
      }),
    );

    // Contact shadow under yurt base
    const shadowGeo = track(new THREE.PlaneGeometry(8.6, 8.6));
    const shadow = new THREE.Mesh(shadowGeo, contactMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    yurtGroup.add(shadow);

    // Stone plinth foundation
    const plinthGeo = track(new THREE.CylinderGeometry(3.48, 3.62, 0.18, 32));
    const plinthMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b332d', roughness: 0.9, metalness: 0.05 }),
    );
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = 0.09;
    yurtGroup.add(plinth);

    // Lower cylindrical lattice wall (kerege)
    const wallGeo = track(new THREE.CylinderGeometry(3.4, 3.44, 1.95, 32, 1, true));
    const wall = new THREE.Mesh(wallGeo, feltMat);
    wall.position.y = 1.12;
    wall.castShadow = !isSoftwareGl;
    wall.receiveShadow = true;
    yurtGroup.add(wall);

    // Authentic curved domed roof profile (LatheGeometry along uwıq curve)
    const domePts: THREE.Vector2[] = [
      new THREE.Vector2(3.46, 2.08),
      new THREE.Vector2(3.38, 2.38),
      new THREE.Vector2(3.05, 2.86),
      new THREE.Vector2(2.45, 3.34),
      new THREE.Vector2(1.72, 3.74),
      new THREE.Vector2(0.92, 4.02),
      new THREE.Vector2(0.76, 4.08),
    ];
    const domeGeo = track(new THREE.LatheGeometry(domePts, 32));
    const dome = new THREE.Mesh(domeGeo, feltMat);
    dome.castShadow = !isSoftwareGl;
    yurtGroup.add(dome);

    // Traditional crimson Basqur tension bands + gold trim rings
    const waistBandGeo = track(new THREE.CylinderGeometry(3.46, 3.46, 0.24, 32, 1, true));
    const waistBand = new THREE.Mesh(waistBandGeo, bandMat);
    waistBand.position.y = 1.98;
    yurtGroup.add(waistBand);

    const upperBandGeo = track(new THREE.CylinderGeometry(3.47, 3.47, 0.06, 32, 1, true));
    const upperBand = new THREE.Mesh(upperBandGeo, goldBandMat);
    upperBand.position.y = 2.12;
    yurtGroup.add(upperBand);

    const lowerRimGeo = track(new THREE.CylinderGeometry(3.48, 3.48, 0.06, 32, 1, true));
    const lowerRim = new THREE.Mesh(lowerRimGeo, goldBandMat);
    lowerRim.position.y = 1.84;
    yurtGroup.add(lowerRim);

    // Ribbed roof seams (16 slender wooden uwıq external rib strips for crisp dome definition)
    const ribGeo = track(new THREE.BoxGeometry(0.045, 2.25, 0.045));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, bandMat);
      rib.position.set(Math.sin(a) * 2.18, 3.12, Math.cos(a) * 2.18);
      rib.rotation.y = a;
      rib.rotation.x = -0.82;
      yurtGroup.add(rib);
    }

    // Wooden Shańıraq skylight crown at apex
    const shaniraqRingGeo = track(new THREE.TorusGeometry(0.78, 0.08, 10, 24));
    const shaniraqRing = new THREE.Mesh(shaniraqRingGeo, darkWoodMat);
    shaniraqRing.rotation.x = Math.PI / 2;
    shaniraqRing.position.y = 4.12;
    yurtGroup.add(shaniraqRing);

    const shaniraqCapGeo = track(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 20));
    const shaniraqGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2b190d',
        emissive: '#f59e0b',
        emissiveIntensity: 0.25,
        roughness: 0.6,
      }),
    );
    const shaniraqCap = new THREE.Mesh(shaniraqCapGeo, shaniraqGlowMat);
    shaniraqCap.position.y = 4.1;
    yurtGroup.add(shaniraqCap);

    const strutGeo = track(new THREE.BoxGeometry(1.48, 0.06, 0.06));
    for (let k = 0; k < 4; k++) {
      const strut = new THREE.Mesh(strutGeo, darkWoodMat);
      strut.position.y = 4.15;
      strut.rotation.y = (k * Math.PI) / 4;
      yurtGroup.add(strut);
    }

    // Carved Wooden Double Door Portal (Esik) + Threshold Steps
    const portalFrameGeo = track(new THREE.BoxGeometry(1.52, 1.98, 0.42));
    const portalFrame = new THREE.Mesh(portalFrameGeo, darkWoodMat);
    portalFrame.position.set(0, 1.06, 3.36);
    yurtGroup.add(portalFrame);

    const doorPanelGeo = track(new THREE.PlaneGeometry(1.22, 1.74));
    const doorPanelMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: yurtDoorTex,
        roughness: 0.62,
        metalness: 0.14,
      }),
    );
    const doorPanel = new THREE.Mesh(doorPanelGeo, doorPanelMat);
    doorPanel.position.set(0, 1.04, 3.58);
    yurtGroup.add(doorPanel);

    const doorLintelGeo = track(new THREE.BoxGeometry(1.72, 0.16, 0.56));
    const doorLintel = new THREE.Mesh(doorLintelGeo, goldBandMat);
    doorLintel.position.set(0, 2.08, 3.38);
    yurtGroup.add(doorLintel);

    const stepGeo = track(new THREE.BoxGeometry(1.7, 0.14, 0.55));
    const step = new THREE.Mesh(stepGeo, plinthMat);
    step.position.set(0, 0.07, 3.65);
    yurtGroup.add(step);

    group.add(yurtGroup);
  };

  const createSpectatorFaceTexture = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    // Neutral bright skin-tintable canvas base
    ctx.fillStyle = '#f6f1ec';
    ctx.fillRect(0, 0, s, s);

    // Subtle temple, cheekbone & jaw ambient shading
    const jawShade = ctx.createLinearGradient(0, 170, 0, s);
    jawShade.addColorStop(0, 'rgba(0,0,0,0)');
    jawShade.addColorStop(1, 'rgba(65,36,22,0.28)');
    ctx.fillStyle = jawShade;
    ctx.fillRect(0, 170, s, s - 170);

    const sideGrad = ctx.createLinearGradient(0, 0, s, 0);
    sideGrad.addColorStop(0, 'rgba(65,36,22,0.22)');
    sideGrad.addColorStop(0.26, 'rgba(0,0,0,0)');
    sideGrad.addColorStop(0.74, 'rgba(0,0,0,0)');
    sideGrad.addColorStop(1, 'rgba(65,36,22,0.22)');
    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, s, s);

    // Natural warm cheek blush
    for (const cx of [92, 164]) {
      const blush = ctx.createRadialGradient(cx, 146, 2, cx, 146, 24);
      blush.addColorStop(0, 'rgba(185, 92, 74, 0.16)');
      blush.addColorStop(1, 'rgba(185, 92, 74, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(cx - 24, 122, 48, 48);
    }

    // Natural eyebrows
    ctx.strokeStyle = 'rgba(26,18,14,0.88)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(88, 102);
    ctx.quadraticCurveTo(104, 96, 118, 103);
    ctx.moveTo(168, 102);
    ctx.quadraticCurveTo(152, 96, 138, 103);
    ctx.stroke();

    // Eyes with upper eyelid shadow, sclera, dark iris & subtle catchlight
    for (const ex of [104, 152]) {
      ctx.fillStyle = 'rgba(72, 42, 26, 0.28)';
      ctx.beginPath();
      ctx.ellipse(ex, 114, 11, 6.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(ex, 118, 8.5, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#231712';
      ctx.beginPath();
      ctx.arc(ex, 118, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 1.4, 116.8, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Upper lash line
      ctx.strokeStyle = 'rgba(20,14,12,0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(ex, 117.6, 8.8, 4.4, 0, Math.PI + 0.2, Math.PI * 2 - 0.2);
      ctx.stroke();
    }

    // Nose bridge highlight & nostrils shadow
    ctx.fillStyle = 'rgba(255,250,245,0.24)';
    ctx.fillRect(125, 116, 6, 26);
    ctx.fillStyle = 'rgba(85,48,30,0.26)';
    ctx.beginPath();
    ctx.ellipse(128, 146, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(55,28,16,0.45)';
    ctx.beginPath();
    ctx.arc(123, 147, 1.9, 0, Math.PI * 2);
    ctx.arc(133, 147, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Natural upper & lower lips
    ctx.fillStyle = 'rgba(136, 68, 58, 0.56)';
    ctx.beginPath();
    ctx.moveTo(114, 171);
    ctx.quadraticCurveTo(128, 166, 142, 171);
    ctx.quadraticCurveTo(128, 179, 114, 171);
    ctx.fill();
    ctx.strokeStyle = 'rgba(84, 38, 30, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(114, 171);
    ctx.quadraticCurveTo(128, 173, 142, 171);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, anisotropy);
    tex.needsUpdate = true;
    texs.push(tex);
    return tex;
  };

  const createModernClothingTexture = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(0, 0, s, s);
    // Natural woven cloth texture & subtle fold shading
    for (let y = 0; y < s; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(15,23,42,0.05)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, y, s, 4);
    }
    // Inner crew/collar shirt opening (u=0.5 -> x=128)
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(104, 34);
    ctx.lineTo(128, 94);
    ctx.lineTo(152, 34);
    ctx.closePath();
    ctx.fill();
    // Jacket lapels & collar shadow
    ctx.strokeStyle = 'rgba(15,23,42,0.34)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(100, 34);
    ctx.lineTo(128, 102);
    ctx.lineTo(156, 34);
    ctx.stroke();
    // Center zipper/button placket & breast pocket trim
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(126, 102, 4, 144);
    ctx.fillRect(84, 122, 24, 5);
    ctx.fillRect(148, 122, 24, 5);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, anisotropy);
    tex.needsUpdate = true;
    texs.push(tex);
    return tex;
  };

  const createTraditionalClothingTexture = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 14) {
      ctx.fillStyle = (x / 14) % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,16,12,0.09)';
      ctx.fillRect(x, 0, 7, s);
    }
    // Traditional white ko'ylak collar
    ctx.fillStyle = '#faf8f5';
    ctx.beginPath();
    ctx.moveTo(106, 32);
    ctx.lineTo(128, 98);
    ctx.lineTo(150, 32);
    ctx.closePath();
    ctx.fill();
    // Gold Uzbek jiyak lapel trim & sash belbog'
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(102, 32);
    ctx.lineTo(128, 106);
    ctx.lineTo(154, 32);
    ctx.stroke();
    ctx.fillStyle = '#c8922f';
    ctx.fillRect(124, 106, 8, 142);
    ctx.fillStyle = 'rgba(130,32,32,0.58)';
    ctx.fillRect(0, 184, s, 24);
    ctx.fillStyle = '#e5b858';
    ctx.fillRect(0, 184, s, 4);
    ctx.fillRect(0, 204, s, 4);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, anisotropy);
    tex.needsUpdate = true;
    texs.push(tex);
    return tex;
  };

  const createDoppiCapTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#141b29';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 104, 128, 8);
    ctx.fillStyle = '#f8fafc';
    for (let k = 0; k < 4; k++) {
      const cx = 16 + k * 32;
      ctx.beginPath();
      ctx.ellipse(cx, 66, 7, 15, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141b29';
      ctx.beginPath();
      ctx.arc(cx, 71, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    texs.push(tex);
    return tex;
  };

  /**
   * Builds realistic, anatomically proportioned 3D human spectators:
   * sculpted heads with ears & nose bridge, 256px expressive faces, optional beards,
   * varied hair/do'ppi/ro'mol headwear, two-part bent sleeves + separate skin-tone hands,
   * separated trouser legs & leather shoes, and lively staggered cheering/clapping/talking.
   */
  const addArticulatedCrowd = (
    positions: Array<{ x: number; y: number; z: number; rotY: number; scale: number; seated?: boolean }>,
  ) => {
    const count = positions.length;
    if (count === 0) return;

    const mergeNonIndexed = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
      const converted = parts.map((p) => {
        const g = p.index ? p.toNonIndexed() : p;
        if (!g.getAttribute('uv')) {
          const vCount = g.getAttribute('position').count;
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
        }
        return g;
      });
      const merged = mergeGeometries(converted, false);
      parts.forEach((p) => p.dispose());
      converted.forEach((g) => g.dispose());
      return track(merged ?? new THREE.BufferGeometry());
    };

    // Sculpted upper torso + shoulders + collar + neck (18 radial segments)
    const torsoPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.146, 0.02),
      new THREE.Vector2(0.16, 0.14),
      new THREE.Vector2(0.192, 0.30),
      new THREE.Vector2(0.206, 0.39),
      new THREE.Vector2(0.132, 0.44),
      new THREE.Vector2(0.064, 0.47),
      new THREE.Vector2(0.058, 0.54),
      new THREE.Vector2(0.0, 0.545),
    ];
    const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 18));
    torsoGeo.rotateY(Math.PI);

    // Sculpted human head + ears + nose bridge
    const headPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.052, 0.015),
      new THREE.Vector2(0.077, 0.055),
      new THREE.Vector2(0.088, 0.115),
      new THREE.Vector2(0.084, 0.175),
      new THREE.Vector2(0.054, 0.215),
      new THREE.Vector2(0.0, 0.228),
    ];
    const headBase = new THREE.LatheGeometry(headPts, 18);
    headBase.rotateY(Math.PI);
    const earL = new THREE.SphereGeometry(0.022, 8, 6);
    earL.scale(0.55, 1.15, 0.72);
    earL.translate(0.088, 0.116, -0.008);
    const earR = new THREE.SphereGeometry(0.022, 8, 6);
    earR.scale(0.55, 1.15, 0.72);
    earR.translate(-0.088, 0.116, -0.008);
    const nose = new THREE.BoxGeometry(0.022, 0.042, 0.026);
    nose.rotateX(-0.22);
    nose.translate(0, 0.11, 0.084);
    const headGeo = mergeNonIndexed([headBase, earL, earR, nose]);

    // Trimmed chin & jaw beard wrap for male spectators
    const beardPts = [
      new THREE.Vector2(0.055, 0.012),
      new THREE.Vector2(0.081, 0.055),
      new THREE.Vector2(0.086, 0.095),
      new THREE.Vector2(0.078, 0.112),
    ];
    const beardGeo = track(new THREE.LatheGeometry(beardPts, 14, -Math.PI * 0.45, Math.PI * 0.9));

    // Variant 0: Short athletic crop hair
    const hairShortPts = [
      new THREE.Vector2(0.084, 0.105),
      new THREE.Vector2(0.092, 0.142),
      new THREE.Vector2(0.089, 0.186),
      new THREE.Vector2(0.056, 0.224),
      new THREE.Vector2(0.0, 0.235),
    ];
    const hairShortGeo = track(new THREE.LatheGeometry(hairShortPts, 18));
    hairShortGeo.rotateY(Math.PI);

    // Variant 1: Fuller layered / swept hair
    const hairFullPts = [
      new THREE.Vector2(0.091, 0.045),
      new THREE.Vector2(0.10, 0.11),
      new THREE.Vector2(0.098, 0.175),
      new THREE.Vector2(0.069, 0.228),
      new THREE.Vector2(0.0, 0.244),
    ];
    const hairFullGeo = track(new THREE.LatheGeometry(hairFullPts, 18));
    hairFullGeo.rotateY(Math.PI);

    // Variant 2: Traditional square-crowned Uzbek Do'ppi
    const doppiPts = [
      new THREE.Vector2(0.087, 0.135),
      new THREE.Vector2(0.094, 0.155),
      new THREE.Vector2(0.090, 0.215),
      new THREE.Vector2(0.062, 0.236),
      new THREE.Vector2(0.0, 0.242),
    ];
    const doppiGeo = track(new THREE.LatheGeometry(doppiPts, 4));
    doppiGeo.rotateY(Math.PI / 4);

    // Variant 3: Traditional Ro'mol headscarf / draped wrap
    const scarfPts = [
      new THREE.Vector2(0.12, -0.02),
      new THREE.Vector2(0.11, 0.06),
      new THREE.Vector2(0.097, 0.14),
      new THREE.Vector2(0.089, 0.205),
      new THREE.Vector2(0.046, 0.238),
      new THREE.Vector2(0.0, 0.245),
    ];
    const scarfGeo = track(new THREE.LatheGeometry(scarfPts, 16));
    scarfGeo.rotateY(Math.PI);

    // Sculpted two-segment bent arm sleeve (upper arm + elbow + forearm bent toward +Z)
    const shoulderCap = new THREE.SphereGeometry(0.048, 10, 8);
    const upperArm = new THREE.CylinderGeometry(0.046, 0.041, 0.24, 10);
    upperArm.translate(0, -0.12, 0);
    const elbowJoint = new THREE.SphereGeometry(0.041, 8, 6);
    elbowJoint.translate(0, -0.24, 0.01);
    const forearm = new THREE.CylinderGeometry(0.039, 0.031, 0.22, 10);
    forearm.rotateX(Math.PI * 0.44);
    forearm.translate(0, -0.255, 0.12);
    const armGeo = mergeNonIndexed([shoulderCap, upperArm, elbowJoint, forearm]);

    // Separate skin-toned human hand placed at sleeve cuff
    const handGeo = track(new THREE.SphereGeometry(0.033, 8, 6));
    handGeo.scale(0.82, 0.72, 1.35);

    // Sculpted seated trouser legs (left+right thighs, knees, shins — replaces old boxy brick!)
    const thighL = new THREE.CylinderGeometry(0.066, 0.056, 0.34, 10);
    thighL.rotateX(Math.PI * 0.48);
    thighL.translate(0.092, 0.21, 0.16);
    const thighR = new THREE.CylinderGeometry(0.066, 0.056, 0.34, 10);
    thighR.rotateX(Math.PI * 0.48);
    thighR.translate(-0.092, 0.21, 0.16);
    const shinL = new THREE.CylinderGeometry(0.055, 0.043, 0.36, 10);
    shinL.translate(0.092, 0.03, 0.31);
    const shinR = new THREE.CylinderGeometry(0.055, 0.043, 0.36, 10);
    shinR.translate(-0.092, 0.03, 0.31);
    const legsSeatedGeo = mergeNonIndexed([thighL, thighR, shinL, shinR]);

    // Separated standing trouser legs (left + right)
    const legStandL = new THREE.CylinderGeometry(0.07, 0.048, 0.48, 10);
    legStandL.translate(0.09, 0.24, 0);
    const legStandR = new THREE.CylinderGeometry(0.07, 0.048, 0.48, 10);
    legStandR.translate(-0.09, 0.24, 0);
    const legsStandGeo = mergeNonIndexed([legStandL, legStandR]);

    // Grounded dark leather / sneaker shoes pair
    const shoeL = new THREE.BoxGeometry(0.086, 0.055, 0.165);
    shoeL.translate(0.092, 0.028, 0.035);
    const shoeR = new THREE.BoxGeometry(0.086, 0.055, 0.165);
    shoeR.translate(-0.092, 0.028, 0.035);
    const shoesPairGeo = mergeNonIndexed([shoeL, shoeR]);

    const faceTex = createSpectatorFaceTexture();
    const modernTex = createModernClothingTexture();
    const tradTex = createTraditionalClothingTexture();
    const doppiTex = createDoppiCapTexture();
    const trouserTex = createSpectatorTrouserTexture(anisotropy);

    const modernTorsoMat = trackMat(new THREE.MeshStandardMaterial({ map: modernTex, roughness: 0.78, metalness: 0.04 }));
    const tradTorsoMat = trackMat(new THREE.MeshStandardMaterial({ map: tradTex, roughness: 0.8, metalness: 0.06 }));
    const headMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.02 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.04 }));
    const doppiMat = trackMat(new THREE.MeshStandardMaterial({ map: doppiTex, roughness: 0.76, metalness: 0.05 }));
    const scarfMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.04 }));
    const armMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.04 }));
    const handMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.64, metalness: 0.02 }));
    const legsMat = trackMat(new THREE.MeshStandardMaterial({ map: trouserTex, roughness: 0.86, metalness: 0.02 }));
    const shoesMat = trackMat(new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.55, metalness: 0.12 }));

    const modernClothesPalette = [
      '#1e293b', '#1e3a5f', '#334155', '#475569', '#0f4c5c',
      '#7f1d1d', '#14532d', '#cbd5e1', '#3b2a24', '#312e81',
    ];
    const tradClothesPalette = [
      '#172554', '#065f46', '#7c2d12', '#581c87', '#831843',
      '#1e3a8a', '#3f6212', '#92400e', '#1f2937',
    ];
    const pantsPalette = ['#0f172a', '#1e293b', '#27272a', '#1c1917', '#334155', '#172554'];
    const skinPalette = ['#dfb390', '#d6a47e', '#c9936d', '#c08862', '#e5be9e', '#b67d58', '#d29c76'];
    const hairPalette = ['#151210', '#241c17', '#362a23', '#4b3b30', '#6b645f', '#0f172a'];
    const scarfPalette = ['#f1f5f9', '#cbd5e1', '#0f766e', '#7c2d12', '#1e3a8a', '#be123c', '#d97706'];
    const c = new THREE.Color();

    const hashOf = (idx: number, x: number, z: number) => {
      const n = Math.sin(idx * 12.9898 + x * 78.233 + z * 37.719) * 43758.5453;
      return Math.abs(n - Math.floor(n));
    };

    const bucketCount = 4;
    type CrowdItem = {
      p: (typeof positions)[number];
      gIdx: number;
      h1: number;
      h2: number;
      h3: number;
      isTrad: boolean;
      hasBeard: boolean;
      headStyle: 0 | 1 | 2 | 3;
      role: 'clap' | 'cheer' | 'talk' | 'watch';
    };
    const buckets: CrowdItem[][] = [[], [], [], []];

    positions.forEach((p, idx) => {
      const h1 = hashOf(idx + 1, p.x, p.z);
      const h2 = hashOf(idx + 17, p.z, p.x);
      const h3 = hashOf(idx + 53, p.x + p.z, p.x - p.z);
      const isTrad = h1 < 0.42;
      const headStyle: 0 | 1 | 2 | 3 =
        h2 < 0.34 ? 0 : h2 < 0.62 ? 1 : h2 < 0.85 ? 2 : 3;
      const hasBeard = headStyle !== 3 && h3 < 0.42;
      const role: CrowdItem['role'] =
        h3 < 0.27 ? 'clap' : h3 < 0.43 ? 'cheer' : h3 < 0.67 ? 'talk' : 'watch';
      const bIdx = idx % bucketCount;
      buckets[bIdx].push({ p, gIdx: idx, h1, h2, h3, isTrad, hasBeard, headStyle, role });
    });

    const scratchObj = new THREE.Object3D();
    const handLocal = new THREE.Vector3(0, -0.25, 0.25);
    const handWorld = new THREE.Vector3();

    buckets.forEach((bucket, bIdx) => {
      if (bucket.length === 0) return;

      const modernList = bucket.filter((it) => !it.isTrad);
      const tradList = bucket.filter((it) => it.isTrad);
      const shortHairList = bucket.filter((it) => it.headStyle === 0);
      const fullHairList = bucket.filter((it) => it.headStyle === 1);
      const doppiList = bucket.filter((it) => it.headStyle === 2);
      const scarfList = bucket.filter((it) => it.headStyle === 3);
      const beardList = bucket.filter((it) => it.hasBeard);

      const bCount = bucket.length;
      const headMesh = new THREE.InstancedMesh(headGeo, headMat, bCount);
      const armLMesh = new THREE.InstancedMesh(armGeo, armMat, bCount);
      const armRMesh = new THREE.InstancedMesh(armGeo, armMat, bCount);
      const handLMesh = new THREE.InstancedMesh(handGeo, handMat, bCount);
      const handRMesh = new THREE.InstancedMesh(handGeo, handMat, bCount);
      const shoesMesh = new THREE.InstancedMesh(shoesPairGeo, shoesMat, bCount);

      const seatedList = bucket.filter((it) => it.p.seated);
      const standList = bucket.filter((it) => !it.p.seated);
      if (seatedList.length > 0) {
        const legsSeatedMesh = new THREE.InstancedMesh(legsSeatedGeo, legsMat, seatedList.length);
        seatedList.forEach((it, idx) => {
          const { p, gIdx } = it;
          const sc = p.scale;
          dummy.position.set(p.x, p.y + 0.04 * sc, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(sc * (0.95 + it.h2 * 0.1), sc, sc);
          dummy.updateMatrix();
          legsSeatedMesh.setMatrixAt(idx, dummy.matrix);
          c.set(pantsPalette[gIdx % pantsPalette.length]);
          legsSeatedMesh.setColorAt(idx, c);
        });
        legsSeatedMesh.computeBoundingSphere();
        group.add(legsSeatedMesh);
      }
      if (standList.length > 0) {
        const legsStandMesh = new THREE.InstancedMesh(legsStandGeo, legsMat, standList.length);
        standList.forEach((it, idx) => {
          const { p, gIdx } = it;
          const sc = p.scale;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          legsStandMesh.setMatrixAt(idx, dummy.matrix);
          c.set(pantsPalette[gIdx % pantsPalette.length]);
          legsStandMesh.setColorAt(idx, c);
        });
        legsStandMesh.computeBoundingSphere();
        group.add(legsStandMesh);
      }

      bucket.forEach((it, idx) => {
        const { p } = it;
        const sc = p.scale;
        const fSin = Math.sin(p.rotY);
        const fCos = Math.cos(p.rotY);
        const shoeFwd = p.seated ? 0.31 * sc : 0;
        const shoeY = p.seated ? p.y - 0.14 * sc : p.y;
        dummy.position.set(p.x + fSin * shoeFwd, shoeY, p.z + fCos * shoeFwd);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        shoesMesh.setMatrixAt(idx, dummy.matrix);
      });
      shoesMesh.computeBoundingSphere();
      group.add(shoesMesh);

      const buildTorsoMesh = (list: CrowdItem[], mat: THREE.MeshStandardMaterial, palette: string[]) => {
        if (list.length === 0) return;
        const mesh = new THREE.InstancedMesh(torsoGeo, mat, list.length);
        list.forEach((it, idx) => {
          const { p, gIdx } = it;
          const sc = p.scale;
          const hipLift = p.seated ? 0.24 * sc : 0.45 * sc;
          const leanFwd = it.role === 'watch' ? 0.10 : p.seated ? 0.04 + it.h3 * 0.05 : 0.02;
          const shoulderScale = 0.88 + it.h2 * 0.24;
          const chestDepth = 0.68 + it.h1 * 0.14;
          dummy.position.set(p.x, p.y + hipLift, p.z);
          dummy.rotation.set(leanFwd, p.rotY + (it.role === 'talk' ? ((gIdx % 2 === 0 ? 1 : -1) * 0.12) : 0), 0);
          dummy.scale.set(1.04 * shoulderScale * sc, sc, chestDepth * sc);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          c.set(palette[Math.floor(it.h3 * palette.length) % palette.length]);
          mesh.setColorAt(idx, c);
        });
        mesh.computeBoundingSphere();
        group.add(mesh);
      };
      buildTorsoMesh(modernList, modernTorsoMat, modernClothesPalette);
      buildTorsoMesh(tradList, tradTorsoMat, tradClothesPalette);

      const hairShortMesh = shortHairList.length > 0 ? new THREE.InstancedMesh(hairShortGeo, hairMat, shortHairList.length) : null;
      const hairFullMesh = fullHairList.length > 0 ? new THREE.InstancedMesh(hairFullGeo, hairMat, fullHairList.length) : null;
      const doppiMesh = doppiList.length > 0 ? new THREE.InstancedMesh(doppiGeo, doppiMat, doppiList.length) : null;
      const scarfMesh = scarfList.length > 0 ? new THREE.InstancedMesh(scarfGeo, scarfMat, scarfList.length) : null;
      const beardMesh = beardList.length > 0 ? new THREE.InstancedMesh(beardGeo, hairMat, beardList.length) : null;

      const shortIdxMap = new Map<number, number>();
      const fullIdxMap = new Map<number, number>();
      const doppiIdxMap = new Map<number, number>();
      const scarfIdxMap = new Map<number, number>();
      const beardIdxMap = new Map<number, number>();
      shortHairList.forEach((it, idx) => shortIdxMap.set(it.gIdx, idx));
      fullHairList.forEach((it, idx) => fullIdxMap.set(it.gIdx, idx));
      doppiList.forEach((it, idx) => doppiIdxMap.set(it.gIdx, idx));
      scarfList.forEach((it, idx) => scarfIdxMap.set(it.gIdx, idx));
      beardList.forEach((it, idx) => beardIdxMap.set(it.gIdx, idx));

      const animatedItems: Array<{
        i: number;
        it: CrowdItem;
        headY: number;
        headYaw: number;
        headPitch: number;
        shoulderY: number;
        shoulderScale: number;
        fSin: number;
        fCos: number;
        rightX: number;
        rightZ: number;
        subMesh: THREE.InstancedMesh | null;
        subIdx: number;
        beardIdx: number;
        subRotX: number;
        subScaleX: number;
        subScaleZ: number;
        subYOffset: number;
      }> = [];

      for (let i = 0; i < bCount; i++) {
        const it = bucket[i];
        const { p, gIdx } = it;
        const sc = p.scale;
        const hipLift = p.seated ? 0.24 * sc : 0.45 * sc;
        const shoulderScale = 0.88 + it.h2 * 0.24;
        const fSin = Math.sin(p.rotY);
        const fCos = Math.cos(p.rotY);
        const rightX = fCos;
        const rightZ = -fSin;

        const headY = p.y + hipLift + 0.50 * sc;
        const talkDir = it.role === 'talk' ? (gIdx % 2 === 0 ? 0.28 : -0.28) : 0;
        const headYaw = p.rotY + talkDir + (it.h1 - 0.5) * 0.16;
        const headPitch = it.role === 'watch' ? 0.08 : (it.h2 - 0.5) * 0.08;
        const skinHex = skinPalette[Math.floor(it.h2 * skinPalette.length) % skinPalette.length];
        const hairHex = hairPalette[Math.floor(it.h3 * hairPalette.length) % hairPalette.length];

        dummy.position.set(p.x, headY, p.z);
        dummy.rotation.set(headPitch, headYaw, 0);
        dummy.scale.set(0.92 * sc, sc, 1.04 * sc);
        dummy.updateMatrix();
        headMesh.setMatrixAt(i, dummy.matrix);
        c.set(skinHex);
        headMesh.setColorAt(i, c);

        const beardIdx = it.hasBeard ? (beardIdxMap.get(gIdx) ?? -1) : -1;
        if (beardMesh && beardIdx >= 0) {
          beardMesh.setMatrixAt(beardIdx, dummy.matrix);
          c.set(hairHex);
          beardMesh.setColorAt(beardIdx, c);
        }

        let subMesh: THREE.InstancedMesh | null = null;
        let subIdx = -1;
        let subRotX = -0.12;
        let subScaleX = 0.96;
        let subScaleZ = 1.07;
        let subYOffset = 0.004;

        if (it.headStyle === 0 && hairShortMesh) {
          subMesh = hairShortMesh;
          subIdx = shortIdxMap.get(gIdx)!;
          c.set(hairHex);
        } else if (it.headStyle === 1 && hairFullMesh) {
          subMesh = hairFullMesh;
          subIdx = fullIdxMap.get(gIdx)!;
          subScaleX = 0.99;
          subScaleZ = 1.09;
          c.set(hairHex);
        } else if (it.headStyle === 2 && doppiMesh) {
          subMesh = doppiMesh;
          subIdx = doppiIdxMap.get(gIdx)!;
          subRotX = -0.05;
          subScaleX = 1.0;
          subScaleZ = 1.08;
          subYOffset = 0.015;
          c.set('#ffffff');
        } else if (scarfMesh) {
          subMesh = scarfMesh;
          subIdx = scarfIdxMap.get(gIdx)!;
          subRotX = -0.06;
          subScaleX = 1.02;
          subScaleZ = 1.10;
          c.set(scarfPalette[Math.floor(it.h3 * scarfPalette.length) % scarfPalette.length]);
        }

        if (subMesh && subIdx >= 0) {
          dummy.position.set(
            p.x - fSin * 0.012 * sc,
            headY + subYOffset * sc,
            p.z - fCos * 0.012 * sc,
          );
          dummy.rotation.set(headPitch + subRotX, headYaw, 0);
          dummy.scale.set(subScaleX * sc, sc, subScaleZ * sc);
          dummy.updateMatrix();
          subMesh.setMatrixAt(subIdx, dummy.matrix);
          subMesh.setColorAt(subIdx, c);
        }

        const palette = it.isTrad ? tradClothesPalette : modernClothesPalette;
        const jacketColor = palette[Math.floor(it.h3 * palette.length) % palette.length];
        const shoulderY = p.y + hipLift + 0.39 * sc;

        for (const side of [-1, 1] as const) {
          const armMesh = side === 1 ? armLMesh : armRMesh;
          const handMesh = side === 1 ? handLMesh : handRMesh;
          const isCheer = it.role === 'cheer';
          const isClap = it.role === 'clap';
          const shoulderOffset = 0.195 * shoulderScale;
          dummy.position.set(
            p.x + rightX * side * shoulderOffset * sc,
            shoulderY,
            p.z + rightZ * side * shoulderOffset * sc,
          );
          dummy.rotation.set(
            isCheer ? -1.42 : isClap ? -0.45 : 0.06,
            p.rotY + side * (isClap ? -0.42 : isCheer ? 0.12 : -0.18),
            side * (isCheer ? 0.18 : isClap ? -0.14 : 0.1),
          );
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          armMesh.setMatrixAt(i, dummy.matrix);
          c.set(jacketColor);
          armMesh.setColorAt(i, c);

          handWorld.copy(handLocal).applyMatrix4(dummy.matrix);
          scratchObj.position.copy(handWorld);
          scratchObj.rotation.copy(dummy.rotation);
          scratchObj.scale.set(sc, sc, sc);
          scratchObj.updateMatrix();
          handMesh.setMatrixAt(i, scratchObj.matrix);
          c.set(skinHex);
          handMesh.setColorAt(i, c);
        }

        if ((it.role === 'clap' || it.role === 'cheer' || it.role === 'talk') && i % (isMobile ? 3 : 2) === 0) {
          animatedItems.push({
            i,
            it,
            headY,
            headYaw,
            headPitch,
            shoulderY,
            shoulderScale,
            fSin,
            fCos,
            rightX,
            rightZ,
            subMesh,
            subIdx,
            beardIdx,
            subRotX,
            subScaleX,
            subScaleZ,
            subYOffset,
          });
        }
      }

      const hairMeshes: THREE.InstancedMesh[] = [];
      for (const hm of [hairShortMesh, hairFullMesh, doppiMesh, scarfMesh]) {
        if (hm) {
          hm.computeBoundingSphere();
          group.add(hm);
          hairMeshes.push(hm);
        }
      }
      if (beardMesh) {
        beardMesh.computeBoundingSphere();
        group.add(beardMesh);
      }
      headMesh.computeBoundingSphere();
      armLMesh.computeBoundingSphere();
      armRMesh.computeBoundingSphere();
      handLMesh.computeBoundingSphere();
      handRMesh.computeBoundingSphere();
      group.add(headMesh, armLMesh, armRMesh, handLMesh, handRMesh);

      crowdGroups.push({
        armL: armLMesh,
        armR: armRMesh,
        handL: handLMesh,
        handR: handRMesh,
        head: headMesh,
        beard: beardMesh,
        hairMeshes,
        phase: bIdx * 1.7,
      });

      if (animatedItems.length > 0) {
        activeCrowdUpdates.push((time: number) => {
          let headDirty = false;
          let beardDirty = false;
          let armsDirty = false;
          let hairDirty = false;
          for (let k = 0; k < animatedItems.length; k++) {
            const a = animatedItems[k];
            const { p } = a.it;
            const sc = p.scale;
            const ph = time + a.it.h1 * 6.28;

            if (a.it.role === 'talk') {
              const talkYaw = a.headYaw + Math.sin(ph * 2.1) * 0.14;
              const talkPitch = a.headPitch + Math.sin(ph * 4.3) * 0.06;
              scratchObj.position.set(p.x, a.headY, p.z);
              scratchObj.rotation.set(talkPitch, talkYaw, 0);
              scratchObj.scale.set(0.92 * sc, sc, 1.04 * sc);
              scratchObj.updateMatrix();
              headMesh.setMatrixAt(a.i, scratchObj.matrix);
              headDirty = true;

              if (beardMesh && a.beardIdx >= 0) {
                beardMesh.setMatrixAt(a.beardIdx, scratchObj.matrix);
                beardDirty = true;
              }

              if (a.subMesh && a.subIdx >= 0) {
                scratchObj.position.set(
                  p.x - a.fSin * 0.012 * sc,
                  a.headY + a.subYOffset * sc,
                  p.z - a.fCos * 0.012 * sc,
                );
                scratchObj.rotation.set(talkPitch + a.subRotX, talkYaw, 0);
                scratchObj.scale.set(a.subScaleX * sc, sc, a.subScaleZ * sc);
                scratchObj.updateMatrix();
                a.subMesh.setMatrixAt(a.subIdx, scratchObj.matrix);
                hairDirty = true;
              }
            } else if (a.it.role === 'clap') {
              const clapWave = Math.abs(Math.sin(ph * 5.2));
              const yawIn = -0.35 - clapWave * 0.22;
              for (const side of [-1, 1] as const) {
                const armMesh = side === 1 ? armLMesh : armRMesh;
                const handMesh = side === 1 ? handLMesh : handRMesh;
                const shoulderOffset = 0.19 * a.shoulderScale;
                dummy.position.set(
                  p.x + a.rightX * side * shoulderOffset * sc,
                  a.shoulderY + clapWave * 0.02 * sc,
                  p.z + a.rightZ * side * shoulderOffset * sc,
                );
                dummy.rotation.set(-0.46, p.rotY + side * yawIn, side * (-0.14 + clapWave * 0.08));
                dummy.scale.set(sc, sc, sc);
                dummy.updateMatrix();
                armMesh.setMatrixAt(a.i, dummy.matrix);

                handWorld.copy(handLocal).applyMatrix4(dummy.matrix);
                scratchObj.position.copy(handWorld);
                scratchObj.rotation.copy(dummy.rotation);
                scratchObj.scale.set(sc, sc, sc);
                scratchObj.updateMatrix();
                handMesh.setMatrixAt(a.i, scratchObj.matrix);
              }
              armsDirty = true;
            } else if (a.it.role === 'cheer') {
              const pump = Math.sin(ph * 4.4) * 0.24;
              for (const side of [-1, 1] as const) {
                const armMesh = side === 1 ? armLMesh : armRMesh;
                const handMesh = side === 1 ? handLMesh : handRMesh;
                const shoulderOffset = 0.195 * a.shoulderScale;
                dummy.position.set(
                  p.x + a.rightX * side * shoulderOffset * sc,
                  a.shoulderY + Math.max(0, pump * side) * 0.04 * sc,
                  p.z + a.rightZ * side * shoulderOffset * sc,
                );
                dummy.rotation.set(-1.42 + pump * side * 0.45, p.rotY + side * 0.12, side * 0.2);
                dummy.scale.set(sc, sc, sc);
                dummy.updateMatrix();
                armMesh.setMatrixAt(a.i, dummy.matrix);

                handWorld.copy(handLocal).applyMatrix4(dummy.matrix);
                scratchObj.position.copy(handWorld);
                scratchObj.rotation.copy(dummy.rotation);
                scratchObj.scale.set(sc, sc, sc);
                scratchObj.updateMatrix();
                handMesh.setMatrixAt(a.i, scratchObj.matrix);
              }
              armsDirty = true;
            }
          }
          if (headDirty) headMesh.instanceMatrix.needsUpdate = true;
          if (beardDirty && beardMesh) beardMesh.instanceMatrix.needsUpdate = true;
          if (armsDirty) {
            armLMesh.instanceMatrix.needsUpdate = true;
            armRMesh.instanceMatrix.needsUpdate = true;
            handLMesh.instanceMatrix.needsUpdate = true;
            handRMesh.instanceMatrix.needsUpdate = true;
          }
          if (hairDirty) {
            for (const hm of hairMeshes) hm.instanceMatrix.needsUpdate = true;
          }
        });
      }
    });
  };

  /**
   * Builds ornate black-and-gold twin lantern stadium pillars matching championship arena aesthetic.
   */
  const addOrnateLanternPillar = (x: number, y: number, z: number, withLight: boolean) => {
    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#111622', roughness: 0.35, metalness: 0.65 }),
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d49a34', roughness: 0.24, metalness: 0.85 }),
    );
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffb84d',
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
    );

    const postGroup = new THREE.Group();
    postGroup.position.set(x, y, z);

    const baseGeo = track(new THREE.CylinderGeometry(0.22, 0.3, 0.36, 8));
    const base = new THREE.Mesh(baseGeo, obsidianMat);
    base.position.y = 0.18;

    const collarGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 8));
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.42;

    const shaftGeo = track(new THREE.CylinderGeometry(0.08, 0.14, 2.35, 8));
    const shaft = new THREE.Mesh(shaftGeo, obsidianMat);
    shaft.position.y = 1.6;

    const crossbarGeo = track(new THREE.BoxGeometry(0.68, 0.08, 0.08));
    const crossbar = new THREE.Mesh(crossbarGeo, brassMat);
    crossbar.position.y = 2.75;

    const lampGeo = track(new THREE.CylinderGeometry(0.11, 0.09, 0.26, 8));
    const lampL = new THREE.Mesh(lampGeo, bulbMat);
    lampL.position.set(-0.28, 2.92, 0);
    const lampR = new THREE.Mesh(lampGeo, bulbMat);
    lampR.position.set(0.28, 2.92, 0);

    const capGeo = track(new THREE.ConeGeometry(0.14, 0.1, 8));
    const capL = new THREE.Mesh(capGeo, brassMat);
    capL.position.set(-0.28, 3.09, 0);
    const capR = new THREE.Mesh(capGeo, brassMat);
    capR.position.set(0.28, 3.09, 0);

    postGroup.add(base, collar, shaft, crossbar, lampL, lampR, capL, capR);
    group.add(postGroup);

    if (withLight) {
      const pt = new THREE.PointLight('#ffbe66', 4.5, 13, 1.7);
      pt.position.set(x, y + 2.9, z);
      group.add(pt);
      torchLights.push(pt);
    }
  };

  if (arenaId === 'sport_zali') {
    scene.background = new THREE.Color('#091124');
    scene.fog = new THREE.FogExp2('#091124', 0.0115);

    // Polished terrazzo & brass-inlaid arena concourse floor
    const floorTex = createStadiumFloorTexture(anisotropy);
    texs.push(floorTex);
    const floorGeo = track(new THREE.CircleGeometry(46, 56));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.30,
        metalness: 0.28,
        envMapIntensity: 1.05,
      }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.24;
    floor.receiveShadow = true;
    group.add(floor);

    // Royal carpeted stadium concourse + inlaid gold championship perimeter ring
    const floorRingGeo = track(new THREE.RingGeometry(6.8, 7.15, 56));
    const floorRingMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d49a34', roughness: 0.28, metalness: 0.82 }),
    );
    const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.232;
    group.add(floorRing);

    const carpetGeo = track(new THREE.RingGeometry(7.15, 9.35, 56));
    const carpetMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#142342', roughness: 0.72, metalness: 0.14 }),
    );
    const carpet = new THREE.Mesh(carpetGeo, carpetMat);
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.y = -0.235;
    carpet.receiveShadow = true;
    group.add(carpet);

    // Ornate corner plinth accents framing the wrestling mat
    const cornerGeo = track(new THREE.BoxGeometry(0.46, 0.24, 0.46));
    for (const [cx, cz] of [
      [-6.35, -6.35],
      [6.35, -6.35],
      [-6.35, 6.35],
      [6.35, 6.35],
    ]) {
      const corner = new THREE.Mesh(cornerGeo, floorRingMat);
      corner.position.set(cx, -0.13, cz);
      group.add(corner);
    }

    // Traditional Carved Balustrade Fence around mat perimeter (radius ~9.4m)
    const balMaps = createBalustradeMaps(anisotropy);
    texs.push(balMaps.map, balMaps.bumpMap);
    const balGeo = track(
      new THREE.CylinderGeometry(9.4, 9.4, 1.05, 42, 1, true, Math.PI * 0.62, Math.PI * 1.76),
    );
    const balMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: balMaps.map,
        bumpMap: balMaps.bumpMap,
        bumpScale: 0.025,
        roughness: 0.45,
        metalness: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    const balustrade = new THREE.Mesh(balGeo, balMat);
    balustrade.position.y = 0.28;
    group.add(balustrade);

    // Gold-capped balustrade pillars along the perimeter curve
    const postGeo = track(new THREE.BoxGeometry(0.24, 1.22, 0.24));
    const postCapGeo = track(new THREE.BoxGeometry(0.3, 0.08, 0.3));
    const postMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1b263d', roughness: 0.4, metalness: 0.45 }),
    );
    const postGoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d49a34', roughness: 0.26, metalness: 0.85 }),
    );
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * 0.62 + (i / 14) * Math.PI * 1.76;
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(Math.sin(a) * 9.4, 0.36, Math.cos(a) * 9.4);
      p.rotation.y = a;
      const cap = new THREE.Mesh(postCapGeo, postGoldMat);
      cap.position.set(Math.sin(a) * 9.4, 1.0, Math.cos(a) * 9.4);
      cap.rotation.y = a;
      group.add(p, cap);
    }

    // Tiered annular spectator stands rising behind balustrade (LatheGeometry prevents center-pie caps!)
    const tierGoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#b78328', roughness: 0.4, metalness: 0.72 }),
    );
    for (let tier = 0; tier < 4; tier++) {
      const rInner = 10.6 + tier * 2.15;
      const rOuter = rInner + 2.1;
      const stepPts = [
        new THREE.Vector2(rInner, 0),
        new THREE.Vector2(rInner, 1.15),
        new THREE.Vector2(rOuter, 1.15),
        new THREE.Vector2(rOuter, 0),
      ];
      const standGeo = track(
        new THREE.LatheGeometry(stepPts, 42, Math.PI * 0.62, Math.PI * 1.76),
      );
      const standMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: tier % 2 === 0 ? '#141d31' : '#1b2640',
          roughness: 0.86,
          metalness: 0.12,
          side: THREE.DoubleSide,
        }),
      );
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = -0.24 + tier * 1.12;
      stand.receiveShadow = true;
      group.add(stand);

      const rimStepGeo = track(
        new THREE.CylinderGeometry(
          rInner - 0.02,
          rInner - 0.02,
          0.07,
          42,
          1,
          true,
          Math.PI * 0.62,
          Math.PI * 1.76,
        ),
      );
      const rimStep = new THREE.Mesh(rimStepGeo, tierGoldMat);
      rimStep.position.y = -0.24 + tier * 1.12 + 1.12;
      group.add(rimStep);
    }

    // Fuller, Lively Stadium Seats + Diverse Seated Human Crowd across 4 Tiers
    const seatPositions: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    const crowdPositions: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      scale: number;
      seated: boolean;
    }> = [];
    const seatSpacing = isMobile ? 1.02 : 0.84;
    const arcStart = Math.PI * 0.65;
    const arcSpan = Math.PI * 1.70;
    for (let tier = 0; tier < 4; tier++) {
      const baseRad = 11.45 + tier * 2.15;
      const tierCount = Math.floor((arcSpan * baseRad) / seatSpacing);
      for (let j = 0; j < tierCount; j++) {
        // Natural stadium radial walkway aisles every 11 seats
        if (j % 11 === 5) continue;
        const angle = arcStart + (j / Math.max(1, tierCount - 1)) * arcSpan + tier * 0.015;
        const px = Math.sin(angle) * baseRad;
        const pz = Math.cos(angle) * baseRad;
        if (tier < 2 && px > 2.1 && px < 8.5 && pz < -7.8) continue;
        const py = 0.91 + tier * 1.12;
        const rotY = Math.atan2(-px, -pz);
        seatPositions.push({ x: px, y: py, z: pz, rotY });

        // ~90% seat occupancy so realistic empty stadium seats peek through naturally
        const occHash = Math.abs(Math.sin((tier + 1) * 19.3 + j * 43.7) * 913.1);
        if (occHash - Math.floor(occHash) > 0.9) continue;
        const jitterR = ((j % 3) - 1) * 0.08;
        crowdPositions.push({
          x: Math.sin(angle) * (baseRad + jitterR),
          y: py,
          z: Math.cos(angle) * (baseRad + jitterR),
          rotY,
          scale: 0.9 + ((j + tier) % 5) * 0.038,
          seated: true,
        });
      }
    }
    if (seatPositions.length > 0) {
      const seatBackGeo = track(new THREE.BoxGeometry(0.46, 0.44, 0.11));
      const seatPanGeo = track(new THREE.BoxGeometry(0.44, 0.08, 0.36));
      const seatMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.65, metalness: 0.16 }),
      );
      const seatBacks = new THREE.InstancedMesh(seatBackGeo, seatMat, seatPositions.length);
      const seatPans = new THREE.InstancedMesh(seatPanGeo, seatMat, seatPositions.length);
      seatPositions.forEach((s, idx) => {
        const fSin = Math.sin(s.rotY);
        const fCos = Math.cos(s.rotY);
        dummy.position.set(s.x - fSin * 0.17, s.y + 0.32, s.z - fCos * 0.17);
        dummy.rotation.set(-0.08, s.rotY, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        seatBacks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(s.x + fSin * 0.02, s.y + 0.16, s.z + fCos * 0.02);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.updateMatrix();
        seatPans.setMatrixAt(idx, dummy.matrix);
      });
      seatBacks.computeBoundingSphere();
      seatPans.computeBoundingSphere();
      group.add(seatBacks, seatPans);
    }
    addArticulatedCrowd(crowdPositions);

    // Traditional White Yurt showcased cleanly behind the back-right perimeter fence
    addDetailedYurt(5.2, -0.22, -13.2, 0.88, -0.26);

    // Suspended "MILLIY KURASH" Illuminated Crest Banner hanging from upper back truss
    const bannerTex = createArenaCrestBannerTexture(anisotropy);
    texs.push(bannerTex);
    const bannerGeo = track(new THREE.PlaneGeometry(8.4, 3.15));
    const bannerMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bannerTex,
        emissiveMap: bannerTex,
        emissive: '#ffffff',
        emissiveIntensity: 0.72,
        roughness: 0.45,
        metalness: 0.15,
      }),
    );
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(-0.2, 6.2, -13.6);
    group.add(banner);

    // Grand Sports Palace Upper Gallery Wall (VIP skyboxes + digital LED frieze) & Domed Ceiling
    const facadeTex = createStadiumFacadeTexture(anisotropy);
    const roofTex = createStadiumRoofTexture(anisotropy);
    texs.push(facadeTex, roofTex);

    const outerWallGeo = track(
      new THREE.CylinderGeometry(23.5, 23.5, 13.6, 48, 1, true),
    );
    const outerWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: facadeTex,
        emissiveMap: facadeTex,
        emissive: '#ffd584',
        emissiveIntensity: 0.28,
        roughness: 0.72,
        metalness: 0.16,
        side: THREE.BackSide,
      }),
    );
    const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
    outerWall.position.y = 6.2;
    group.add(outerWall);

    // Ribbed curved stadium cupola roof dome + glowing skylight oculus
    const cupolaPts = [
      new THREE.Vector2(23.6, 12.6),
      new THREE.Vector2(21.0, 14.8),
      new THREE.Vector2(15.5, 16.8),
      new THREE.Vector2(8.8, 17.8),
      new THREE.Vector2(4.2, 18.2),
    ];
    const cupolaGeo = track(new THREE.LatheGeometry(cupolaPts, 48));
    const cupolaMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: roofTex,
        emissiveMap: roofTex,
        emissive: '#93c5fd',
        emissiveIntensity: 0.22,
        roughness: 0.65,
        metalness: 0.25,
        side: THREE.BackSide,
      }),
    );
    const cupola = new THREE.Mesh(cupolaGeo, cupolaMat);
    group.add(cupola);

    const oculusGeo = track(new THREE.CircleGeometry(4.3, 32));
    const oculusMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#bae6fd', side: THREE.DoubleSide }),
    );
    const oculus = new THREE.Mesh(oculusGeo, oculusMat);
    oculus.rotation.x = Math.PI / 2;
    oculus.position.y = 18.18;
    group.add(oculus);

    // Illuminated upper stadium fascia LED trim ring
    const fasciaGeo = track(
      new THREE.CylinderGeometry(19.6, 19.6, 0.34, 42, 1, true, Math.PI * 0.62, Math.PI * 1.76),
    );
    const fasciaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e3a8a',
        emissive: '#d49a34',
        emissiveIntensity: 0.32,
        roughness: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
    fascia.position.y = 4.65;
    group.add(fascia);

    // Ornate Uzbek Stadium Structural Columns & Illuminated Turquoise Medallions along upper gallery
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#273549', metalness: 0.85, roughness: 0.28 }),
    );
    const medMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e7490',
        emissive: '#0891b2',
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.5,
      }),
    );
    const colGeo = track(new THREE.CylinderGeometry(0.28, 0.34, 12.2, 10));
    const medGeo = track(new THREE.OctahedronGeometry(0.42, 0));
    const roofRibGeo = track(new THREE.BoxGeometry(0.24, 0.28, 12.6));
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 0.64 + (i / 9) * Math.PI * 1.72;
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(Math.sin(a) * 19.3, 5.4, Math.cos(a) * 19.3);
      group.add(col);
      const med = new THREE.Mesh(medGeo, medMat);
      med.position.set(Math.sin(a) * 19.0, 7.6, Math.cos(a) * 19.0);
      med.rotation.y = a;
      med.scale.set(1, 1.35, 0.3);
      group.add(med);

      // Radial stadium roof girder connecting outer column to overhead light truss
      const girder = new THREE.Mesh(roofRibGeo, steelMat);
      girder.position.set(Math.sin(a) * 15.0, 10.2, Math.cos(a) * 15.0);
      girder.rotation.y = a;
      girder.rotation.x = 0.22;
      group.add(girder);
    }

    // Overhead championship lighting truss ring + golden lower crown trim + emissive spotlight bank
    const trussGeo = track(new THREE.TorusGeometry(10.8, 0.22, 8, 42));
    const truss = new THREE.Mesh(trussGeo, steelMat);
    truss.rotation.x = Math.PI / 2;
    truss.position.y = 8.8;
    group.add(truss);

    const trussGoldGeo = track(new THREE.TorusGeometry(10.65, 0.06, 8, 42));
    const trussGold = new THREE.Mesh(trussGoldGeo, postGoldMat);
    trussGold.rotation.x = Math.PI / 2;
    trussGold.position.y = 8.56;
    group.add(trussGold);

    const lampHousingGeo = track(new THREE.BoxGeometry(0.46, 0.28, 0.26));
    const lampLensMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fff2c2' }));
    const lampCount = 24;
    const lamps = new THREE.InstancedMesh(lampHousingGeo, lampLensMat, lampCount);
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * 10.8, 8.65, Math.cos(a) * 10.8);
      dummy.rotation.set(0.55, a + Math.PI, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
    }
    lamps.computeBoundingSphere();
    group.add(lamps);

    if (!isSoftwareGl) {
      const beamGeo = track(new THREE.ConeGeometry(3.4, 9.4, 16, 1, true));
      const beamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#ffe8ad',
          transparent: true,
          opacity: 0.024,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      for (const [bx, bz, rx, rz] of [
        [-6.4, -6.2, 0.36, -0.34],
        [6.4, -6.2, 0.36, 0.34],
        [0, -8.2, 0.42, 0],
      ]) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(bx, 4.4, bz);
        beam.rotation.set(rx, 0, rz);
        group.add(beam);
      }
    }

    // Ornate Twin-Lantern Perimeter Pillars
    addOrnateLanternPillar(-4.8, -0.22, -8.2, true);
    addOrnateLanternPillar(3.2, -0.22, -8.2, !isSoftwareGl);
    addOrnateLanternPillar(-7.6, -0.22, -3.5, false);
    addOrnateLanternPillar(7.6, -0.22, -3.5, false);

    // Tall waving Uzbekistan championship stadium flags
    addFlagBanner(-7.4, -0.22, -10.8, 'uzb', 1.18);
    addFlagBanner(1.6, -0.22, -11.4, 'uzb', 1.05);

    // Realistic Championship Arena Three-Point Lighting with Crisp Shadow Frustum
    const hemi = new THREE.HemisphereLight('#9ec5ff', '#162036', 0.86);
    group.add(hemi);

    const key = new THREE.DirectionalLight('#fff2d6', 2.38);
    key.position.set(5.2, 11.2, 7.6);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(shadowSize, shadowSize);
      key.shadow.camera.left = -7.2;
      key.shadow.camera.right = 7.2;
      key.shadow.camera.top = 7.2;
      key.shadow.camera.bottom = -7.2;
      key.shadow.bias = -0.00035;
      key.shadow.normalBias = 0.018;
    }
    group.add(key);

    const rimBack = new THREE.DirectionalLight('#60a5fa', 1.32);
    rimBack.position.set(-6.5, 6.2, -8.5);
    group.add(rimBack);

    const frontFill = new THREE.DirectionalLight('#ffe4c4', 0.82);
    frontFill.position.set(-3.4, 2.7, 9.2);
    group.add(frontFill);
  } else if (arenaId === 'aqsham_maydani') {
    // Twilight Golden-Hour Steppe & Detailed Traditional Yurt (Oqshom Maydoni)
    scene.background = new THREE.Color('#6b3834');
    scene.fog = new THREE.FogExp2('#6b3834', 0.0095);
    addSkyDome('#160f2b', '#8d363e', '#ec9349', { stars: true, warmSun: true });

    const steppeTex = createSteppeGroundTexture(anisotropy);
    texs.push(steppeTex);
    const earthGeo = track(new THREE.CircleGeometry(76, 56));
    const earthMat = trackMat(
      new THREE.MeshStandardMaterial({ map: steppeTex, roughness: 0.92, metalness: 0.02 }),
    );
    const earth = new THREE.Mesh(earthGeo, earthMat);
    earth.rotation.x = -Math.PI / 2;
    earth.position.y = -0.24;
    earth.receiveShadow = true;
    group.add(earth);

    // Carved stone plaza ring + crimson & brass steppe border framing the wrestling mat
    const plazaGeo = track(new THREE.CylinderGeometry(8.9, 9.2, 0.12, 48));
    const plazaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#473629', roughness: 0.84, metalness: 0.08 }),
    );
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = -0.23;
    plaza.receiveShadow = true;
    group.add(plaza);

    const steppeRimGeo = track(new THREE.RingGeometry(6.9, 7.22, 48));
    const steppeRimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#c4892a', roughness: 0.34, metalness: 0.76 }),
    );
    const steppeRim = new THREE.Mesh(steppeRimGeo, steppeRimMat);
    steppeRim.rotation.x = -Math.PI / 2;
    steppeRim.position.y = -0.165;
    group.add(steppeRim);

    const steppeCarpetGeo = track(new THREE.RingGeometry(7.22, 8.65, 48));
    const steppeCarpetMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#781f26', roughness: 0.84, metalness: 0.06 }),
    );
    const steppeCarpet = new THREE.Mesh(steppeCarpetGeo, steppeCarpetMat);
    steppeCarpet.rotation.x = -Math.PI / 2;
    steppeCarpet.position.y = -0.167;
    group.add(steppeCarpet);

    // Glowing sunset horizon sun disc + atmospheric halo
    const sunGeo = track(new THREE.CircleGeometry(7.2, 32));
    const sunMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffad42', fog: false }));
    const sun = new THREE.Mesh(sunGeo, sunMat);
    sun.position.set(-6.5, 9.2, -48);
    group.add(sun);

    const sunHaloGeo = track(new THREE.CircleGeometry(14.5, 32));
    const sunHaloMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#ffb85c', transparent: true, opacity: 0.25, fog: false }),
    );
    const sunHalo = new THREE.Mesh(sunHaloGeo, sunHaloMat);
    sunHalo.position.set(-6.5, 9.2, -48.5);
    group.add(sunHalo);

    // Dual-layer rolling steppe mountain ridges (near foothills + far atmospheric peaks)
    const ridgeGeo = track(new THREE.ConeGeometry(13.5, 9.8, 12));
    const nearRidgeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b242a', roughness: 0.96, metalness: 0.01 }),
    );
    const farRidgeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#58343d', roughness: 0.96, metalness: 0.01 }),
    );
    const nearRidges = new THREE.InstancedMesh(ridgeGeo, nearRidgeMat, 18);
    const farRidges = new THREE.InstancedMesh(ridgeGeo, farRidgeMat, 18);
    for (let i = 0; i < 18; i++) {
      const a = Math.PI * 0.45 + (i / 17) * Math.PI * 2.1;
      const rNear = 36 + (i % 3) * 5;
      dummy.position.set(Math.sin(a) * rNear, 2.5, Math.cos(a) * rNear);
      dummy.scale.set(1.7 + (i % 3) * 0.4, 0.55 + (i % 3) * 0.25, 1.3);
      dummy.rotation.y = i * 0.55;
      dummy.updateMatrix();
      nearRidges.setMatrixAt(i, dummy.matrix);

      const rFar = 52 + (i % 4) * 5;
      dummy.position.set(Math.sin(a + 0.12) * rFar, 4.4, Math.cos(a + 0.12) * rFar);
      dummy.scale.set(2.2 + (i % 3) * 0.5, 0.9 + (i % 4) * 0.35, 1.5);
      dummy.rotation.y = i * 0.9;
      dummy.updateMatrix();
      farRidges.setMatrixAt(i, dummy.matrix);
    }
    nearRidges.computeBoundingSphere();
    farRidges.computeBoundingSphere();
    group.add(farRidges, nearRidges);

    // High-detail Yurt centerpiece with warm glowing interior lantern + Suzani tapestry stands
    addDetailedYurt(0, -0.24, -13.6, 1.05, 0);
    const yurtGlow = new THREE.PointLight('#ffaa44', 5.8, 13, 1.8);
    yurtGlow.position.set(0, 1.35, -9.8);
    group.add(yurtGlow);
    torchLights.push(yurtGlow);

    const suzaniTex = createSuzaniBannerTexture(anisotropy);
    texs.push(suzaniTex);
    const suzaniPoleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4c2b16', roughness: 0.7, metalness: 0.15 }),
    );
    const suzaniMat = trackMat(
      new THREE.MeshStandardMaterial({ map: suzaniTex, side: THREE.DoubleSide, roughness: 0.78 }),
    );
    const suzaniPostGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 8));
    const suzaniCrossGeo = track(new THREE.BoxGeometry(1.5, 0.08, 0.08));
    const suzaniClothGeo = track(new THREE.PlaneGeometry(1.3, 2.75));
    for (const [sx, sz, sRot] of [
      [-5.8, -11.4, 0.34],
      [5.8, -11.4, -0.34],
      [-9.2, -7.8, 0.62],
      [9.2, -7.8, -0.62],
    ]) {
      const sg = new THREE.Group();
      sg.position.set(sx, -0.24, sz);
      sg.rotation.y = sRot;
      const pL = new THREE.Mesh(suzaniPostGeo, suzaniPoleMat);
      pL.position.set(-0.7, 1.9, 0);
      const pR = new THREE.Mesh(suzaniPostGeo, suzaniPoleMat);
      pR.position.set(0.7, 1.9, 0);
      const bar = new THREE.Mesh(suzaniCrossGeo, suzaniPoleMat);
      bar.position.set(0, 3.65, 0);
      const cloth = new THREE.Mesh(suzaniClothGeo, suzaniMat);
      cloth.position.set(0, 2.22, 0);
      sg.add(pL, pR, bar, cloth);
      group.add(sg);
    }

    // Stringed festive warm amber steppe lanterns curving behind the yurt
    const lanternMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#ffdf8e' }),
    );
    const lanternCapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b1c12', metalness: 0.7, roughness: 0.35 }),
    );
    const lanternGeo = track(new THREE.SphereGeometry(0.16, 10, 8));
    const cordPoints = [
      new THREE.Vector3(-9.2, 3.4, -7.8),
      new THREE.Vector3(-5.8, 3.0, -11.4),
      new THREE.Vector3(0, 4.4, -10.0),
      new THREE.Vector3(5.8, 3.0, -11.4),
      new THREE.Vector3(9.2, 3.4, -7.8),
    ];
    const cordCurve = new THREE.CatmullRomCurve3(cordPoints);
    const cordGeo = track(new THREE.TubeGeometry(cordCurve, 32, 0.02, 5, false));
    group.add(new THREE.Mesh(cordGeo, lanternCapMat));
    for (let l = 1; l <= 13; l++) {
      const pt = cordCurve.getPoint(l / 14);
      const lm = new THREE.Mesh(lanternGeo, lanternMat);
      lm.position.set(pt.x, pt.y - 0.16, pt.z);
      lm.scale.set(0.85, 1.2, 0.85);
      group.add(lm);
    }

    // Flanking carved balustrade fence segments around steppe plaza
    const balMaps = createBalustradeMaps(anisotropy);
    texs.push(balMaps.map, balMaps.bumpMap);
    const balGeo = track(
      new THREE.CylinderGeometry(9.2, 9.2, 0.9, 28, 1, true, Math.PI * 0.72, Math.PI * 1.56),
    );
    const balMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: balMaps.map,
        bumpMap: balMaps.bumpMap,
        bumpScale: 0.02,
        roughness: 0.55,
        metalness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    const fence = new THREE.Mesh(balGeo, balMat);
    fence.position.y = 0.2;
    group.add(fence);

    // Realistic standing spectators watching from outside the fence
    const steppeCrowd: Array<{ x: number; y: number; z: number; rotY: number; scale: number; seated: boolean }> = [];
    for (let i = 0; i < 48; i++) {
      const angle = Math.PI * 0.74 + (i / 47) * Math.PI * 1.52;
      if (Math.abs(Math.sin(angle)) < 0.26 && Math.cos(angle) < 0) continue;
      const rad = 10.6 + (i % 2) * 1.15;
      const px = Math.sin(angle) * rad;
      const pz = Math.cos(angle) * rad;
      steppeCrowd.push({
        x: px,
        y: -0.22,
        z: pz,
        rotY: Math.atan2(-px, -pz),
        scale: 0.96 + (i % 3) * 0.04,
        seated: false,
      });
    }
    addArticulatedCrowd(steppeCrowd);

    // Twin flaming torch braziers flanking the mat
    const brazierPositions = [
      [-6.8, -6.2],
      [6.8, -6.2],
      [-7.2, 4.2],
      [7.2, 4.2],
    ];
    const postGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 8));
    const bowlGeo = track(new THREE.CylinderGeometry(0.38, 0.16, 0.28, 10));
    const flameGeo = track(new THREE.ConeGeometry(0.24, 0.62, 8));
    const emberGeo = track(new THREE.SphereGeometry(0.22, 8, 8));
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2b2625', metalness: 0.82, roughness: 0.35 }),
    );
    const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ff8a1f' }));
    const emberMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fde047' }));

    brazierPositions.forEach(([bx, bz], idx) => {
      const post = new THREE.Mesh(postGeo, ironMat);
      post.position.set(bx, 0.56, bz);
      const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8)), steppeRimMat);
      collar.position.set(bx, 1.25, bz);
      const bowl = new THREE.Mesh(bowlGeo, ironMat);
      bowl.position.set(bx, 1.45, bz);
      const ember = new THREE.Mesh(emberGeo, emberMat);
      ember.position.set(bx, 1.58, bz);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(bx, 1.88, bz);
      flame.userData.baseY = 1.88;
      torchFlames.push(flame);
      const baseGlow = new THREE.Mesh(
        track(new THREE.RingGeometry(0.28, 0.72, 16)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.26, side: THREE.DoubleSide })),
      );
      baseGlow.rotation.x = -Math.PI / 2;
      baseGlow.position.set(bx, -0.21, bz);
      group.add(post, collar, bowl, ember, flame, baseGlow);

      if (idx < 2) {
        const pt = new THREE.PointLight('#ff8f32', 6, 16, 1.6);
        pt.position.set(bx, 2.1, bz);
        group.add(pt);
        torchLights.push(pt);
      }
    });

    // Multi-part steppe acacia/tamarisk trees & shrubs along outer perimeter
    const steppeTrunkGeo = track(new THREE.CylinderGeometry(0.09, 0.16, 1.8, 7));
    const steppeTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a3222', roughness: 0.9 }));
    const canopyGeo = track(new THREE.IcosahedronGeometry(0.95, 1));
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.02 }));
    const treeCount = 22;
    const treeTrunks = new THREE.InstancedMesh(steppeTrunkGeo, steppeTrunkMat, treeCount);
    const treeCrowns = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount * 2);
    const leafCol = new THREE.Color();
    const leafPalette = ['#4b5e36', '#3f522d', '#5c6b3b', '#6d6b38'];
    for (let i = 0; i < treeCount; i++) {
      const a = Math.PI * 0.45 + (i / (treeCount - 1)) * Math.PI * 2.1;
      const r = 15.5 + (i % 4) * 3.8;
      const tx = Math.sin(a) * r;
      const tz = Math.cos(a) * r;
      const sc = 0.85 + (i % 3) * 0.22;
      dummy.position.set(tx, 0.65 * sc - 0.24, tz);
      dummy.rotation.set((i % 2 === 0 ? 0.08 : -0.06), i * 1.1, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      treeTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 1.75 * sc - 0.24, tz);
      dummy.scale.set(1.35 * sc, 0.62 * sc, 1.25 * sc);
      dummy.updateMatrix();
      treeCrowns.setMatrixAt(i * 2, dummy.matrix);
      leafCol.set(leafPalette[i % leafPalette.length]);
      treeCrowns.setColorAt(i * 2, leafCol);

      dummy.position.set(tx + 0.35 * sc, 2.05 * sc - 0.24, tz - 0.25 * sc);
      dummy.scale.set(0.95 * sc, 0.52 * sc, 0.92 * sc);
      dummy.updateMatrix();
      treeCrowns.setMatrixAt(i * 2 + 1, dummy.matrix);
      leafCol.set(leafPalette[(i + 1) % leafPalette.length]);
      treeCrowns.setColorAt(i * 2 + 1, leafCol);
    }
    treeTrunks.computeBoundingSphere();
    treeCrowns.computeBoundingSphere();
    group.add(treeTrunks, treeCrowns);

    addFlagBanner(-6.0, -0.24, -10.2, 'uzb', 1.02);
    addFlagBanner(3.5, -0.24, -10.2, 'uzb', 1.02);

    // Three-point sunset & twilight lighting
    const hemi = new THREE.HemisphereLight('#fbbf24', '#3b241d', 1.02);
    group.add(hemi);

    const sunKey = new THREE.DirectionalLight('#ffba6b', 2.38);
    sunKey.position.set(-7, 10, 7.5);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(shadowSize, shadowSize);
      sunKey.shadow.camera.left = -7.5;
      sunKey.shadow.camera.right = 7.5;
      sunKey.shadow.camera.top = 7.5;
      sunKey.shadow.camera.bottom = -7.5;
      sunKey.shadow.bias = -0.0004;
      sunKey.shadow.normalBias = 0.02;
    }
    group.add(sunKey);

    const rimTwilight = new THREE.DirectionalLight('#f97316', 1.2);
    rimTwilight.position.set(6, 5.5, -9);
    group.add(rimTwilight);

    const fillWarm = new THREE.DirectionalLight('#fde68a', 0.76);
    fillWarm.position.set(4, 2.5, 9);
    group.add(fillWarm);
  } else {
    // Registon Maydoni — Monumental Samarkand Courtyard Square, Pishtaq, Arcades & Minarets
    scene.background = new THREE.Color('#74a3cb');
    scene.fog = new THREE.FogExp2('#c8aa86', 0.0082);
    addSkyDome('#183e70', '#4f86b8', '#e9caa0', { warmSun: true });

    const courtyardTileTex = createSamarkandCourtyardTexture(anisotropy);
    texs.push(courtyardTileTex);
    const sandGeo = track(new THREE.CircleGeometry(82, 56));
    const sandMat = trackMat(
      new THREE.MeshStandardMaterial({ map: courtyardTileTex, roughness: 0.78, metalness: 0.06 }),
    );
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.y = -0.24;
    sand.receiveShadow = true;
    group.add(sand);

    // Carved Samarkand stone courtyard plaza ring + turquoise & gold architectural inlay
    const courtyardGeo = track(new THREE.CylinderGeometry(9.6, 9.9, 0.14, 48));
    const courtyardMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#9c7d5d', roughness: 0.72, metalness: 0.08 }),
    );
    const courtyard = new THREE.Mesh(courtyardGeo, courtyardMat);
    courtyard.position.y = -0.22;
    courtyard.receiveShadow = true;
    group.add(courtyard);

    const regRimGeo = track(new THREE.RingGeometry(6.95, 7.28, 48));
    const regRimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0e7490', roughness: 0.30, metalness: 0.38 }),
    );
    const regRim = new THREE.Mesh(regRimGeo, regRimMat);
    regRim.rotation.x = -Math.PI / 2;
    regRim.position.y = -0.145;
    group.add(regRim);

    const regGoldRim = new THREE.Mesh(
      track(new THREE.RingGeometry(7.28, 7.42, 48)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#eab349', roughness: 0.24, metalness: 0.85 })),
    );
    regGoldRim.rotation.x = -Math.PI / 2;
    regGoldRim.position.y = -0.144;
    group.add(regGoldRim);

    // Monumental Samarkand Registon Pishtaq Arch (brick + turquoise majolica tilework)
    const archTex = createBrickArchTexture(anisotropy);
    const arcadeTex = createRegistonArcadeTexture(anisotropy);
    texs.push(archTex, arcadeTex);
    const archMat = trackMat(
      new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.66, metalness: 0.08 }),
    );
    const arcadeMat = trackMat(
      new THREE.MeshStandardMaterial({ map: arcadeTex, roughness: 0.7, metalness: 0.08 }),
    );
    const turquoiseDomeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0891b2',
        roughness: 0.22,
        metalness: 0.38,
        envMapIntensity: 1.35,
      }),
    );
    const spireGoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#eab349', roughness: 0.22, metalness: 0.88 }),
    );

    const archGroup = new THREE.Group();
    archGroup.position.set(0, -0.24, -13.6);

    const pillarGeo = track(new THREE.BoxGeometry(2.8, 9.2, 2.4));
    const pillarL = new THREE.Mesh(pillarGeo, archMat);
    pillarL.position.set(-3.8, 4.6, 0);
    pillarL.castShadow = !isSoftwareGl;
    const pillarR = new THREE.Mesh(pillarGeo, archMat);
    pillarR.position.set(3.8, 4.6, 0);
    pillarR.castShadow = !isSoftwareGl;

    const lintelGeo = track(new THREE.BoxGeometry(11.4, 2.8, 2.5));
    const lintel = new THREE.Mesh(lintelGeo, archMat);
    lintel.position.set(0, 8.2, 0);
    lintel.castShadow = !isSoftwareGl;

    const pishtaqFrame = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.22, 2.65)), spireGoldMat);
    pishtaqFrame.position.set(0, 9.65, 0);
    const vaultGeo = track(new THREE.TorusGeometry(2.6, 0.72, 10, 24, Math.PI));
    const vault = new THREE.Mesh(vaultGeo, archMat);
    vault.position.set(0, 4.8, 0);
    const vaultGoldTrim = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.09, 8, 24, Math.PI)), spireGoldMat);
    vaultGoldTrim.position.set(0, 4.8, 0.55);

    const drumGeo = track(new THREE.CylinderGeometry(1.75, 1.85, 2.2, 20));
    const drumCollarGeo = track(new THREE.CylinderGeometry(1.86, 1.86, 0.16, 20));
    const domePts = [
      new THREE.Vector2(1.88, 0),
      new THREE.Vector2(2.05, 0.55),
      new THREE.Vector2(1.92, 1.2),
      new THREE.Vector2(1.42, 1.95),
      new THREE.Vector2(0.75, 2.48),
      new THREE.Vector2(0.18, 2.85),
      new THREE.Vector2(0.0, 2.95),
    ];
    const domeGeo = track(new THREE.LatheGeometry(domePts, 24));
    const domeRibGeo = track(new THREE.TorusGeometry(1.86, 0.04, 6, 18, Math.PI * 0.52));
    const spireGeo = track(new THREE.ConeGeometry(0.12, 0.9, 8));

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 5.8, 2.2)), archMat);
      wing.position.set(side * 7.2, 2.9, -0.4);
      const drum = new THREE.Mesh(drumGeo, archMat);
      drum.position.set(side * 7.2, 6.8, -0.4);
      const drumCollar = new THREE.Mesh(drumCollarGeo, spireGoldMat);
      drumCollar.position.set(side * 7.2, 7.82, -0.4);
      const dome = new THREE.Mesh(domeGeo, turquoiseDomeMat);
      dome.position.set(side * 7.2, 7.85, -0.4);
      const spire = new THREE.Mesh(spireGeo, spireGoldMat);
      spire.position.set(side * 7.2, 11.1, -0.4);
      archGroup.add(wing, drum, drumCollar, dome, spire);

      for (let r = 0; r < 6; r++) {
        const rib = new THREE.Mesh(domeRibGeo, spireGoldMat);
        rib.position.set(side * 7.2, 8.3, -0.4);
        rib.rotation.y = (r / 6) * Math.PI * 2;
        rib.scale.set(1.06, 1.38, 1.06);
        archGroup.add(rib);
      }
    }

    const minaretGeo = track(new THREE.CylinderGeometry(0.58, 0.88, 12.2, 16));
    const minBandGeo = track(new THREE.CylinderGeometry(0.74, 0.76, 0.22, 16));
    const lanternCapGeo = track(new THREE.SphereGeometry(0.62, 14, 12));
    for (const side of [-1, 1]) {
      const min = new THREE.Mesh(minaretGeo, archMat);
      min.position.set(side * 10.6, 6.1, 0.4);
      const bandMid = new THREE.Mesh(minBandGeo, spireGoldMat);
      bandMid.position.set(side * 10.6, 6.2, 0.4);
      const bandTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.66, 0.68, 0.22, 16)), spireGoldMat);
      bandTop.position.set(side * 10.6, 11.4, 0.4);
      const cap = new THREE.Mesh(lanternCapGeo, turquoiseDomeMat);
      cap.position.set(side * 10.6, 12.3, 0.4);
      const mSpire = new THREE.Mesh(spireGeo, spireGoldMat);
      mSpire.position.set(side * 10.6, 13.1, 0.4);
      archGroup.add(min, bandMid, bandTop, cap, mSpire);
    }

    // Flanking Two-Story Madrasa Courtyard Arcade Wings enclosing the Registon Square
    const arcadeWingGeo = track(new THREE.BoxGeometry(15.5, 6.2, 1.6));
    const arcadeRoofGeo = track(new THREE.BoxGeometry(15.8, 0.26, 1.8));
    for (const side of [-1, 1]) {
      const wingGrp = new THREE.Group();
      wingGrp.position.set(side * 15.8, 3.1, 6.4);
      wingGrp.rotation.y = side * -1.16;
      const wall = new THREE.Mesh(arcadeWingGeo, arcadeMat);
      const cornice = new THREE.Mesh(arcadeRoofGeo, spireGoldMat);
      cornice.position.y = 3.22;
      wingGrp.add(wall, cornice);
      archGroup.add(wingGrp);
    }

    archGroup.add(pillarL, pillarR, lintel, pishtaqFrame, vault, vaultGoldTrim);
    group.add(archGroup);

    // Ornate Twin Courtyard Reflecting Pools (Hovuz) & Stone Planters
    const poolCurbGeo = track(new THREE.CylinderGeometry(1.65, 1.78, 0.34, 8));
    const poolWaterGeo = track(new THREE.CylinderGeometry(1.42, 1.42, 0.36, 8));
    const poolWaterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.08,
        metalness: 0.45,
        envMapIntensity: 1.5,
      }),
    );
    for (const [px, pz] of [
      [-9.8, -8.8],
      [9.8, -8.8],
    ]) {
      const curb = new THREE.Mesh(poolCurbGeo, courtyardMat);
      curb.position.set(px, -0.07, pz);
      const water = new THREE.Mesh(poolWaterGeo, poolWaterMat);
      water.position.set(px, -0.05, pz);
      group.add(curb, water);
    }

    // Multi-tiered sculpted Samarkand Cypress Trees in carved stone planters
    const planterGeo = track(new THREE.CylinderGeometry(0.85, 0.92, 0.38, 10));
    const trunkGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 1.15, 8));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4c3220', roughness: 0.9 }));
    const cyprTier1Geo = track(new THREE.ConeGeometry(0.85, 2.0, 12));
    const cyprTier2Geo = track(new THREE.ConeGeometry(0.66, 1.9, 12));
    const cyprTier3Geo = track(new THREE.ConeGeometry(0.45, 1.75, 12));
    const cyprMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b4332', roughness: 0.84 }));
    const cyprTopMat = trackMat(new THREE.MeshStandardMaterial({ color: '#265943', roughness: 0.84 }));
    for (const [cx, cz] of [
      [-10.2, -4.4],
      [10.2, -4.4],
      [-10.8, 2.2],
      [10.8, 2.2],
    ]) {
      const planter = new THREE.Mesh(planterGeo, courtyardMat);
      planter.position.set(cx, -0.05, cz);
      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.set(cx, 0.52, cz);
      const f1 = new THREE.Mesh(cyprTier1Geo, cyprMat);
      f1.position.set(cx, 1.85, cz);
      const f2 = new THREE.Mesh(cyprTier2Geo, cyprMat);
      f2.position.set(cx, 2.95, cz);
      const f3 = new THREE.Mesh(cyprTier3Geo, cyprTopMat);
      f3.position.set(cx, 3.95, cz);
      group.add(planter, tr, f1, f2, f3);
    }

    addOrnateLanternPillar(-5.4, -0.24, -7.8, false);
    addOrnateLanternPillar(5.4, -0.24, -7.8, false);

    // Standing realistic spectators along the courtyard
    const valleyCrowd: Array<{ x: number; y: number; z: number; rotY: number; scale: number; seated: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const side = i < 21 ? -1 : 1;
      const idx = i % 21;
      const px = side * (8.4 + (idx % 3) * 1.15);
      const pz = -6.8 + Math.floor(idx / 3) * 2.15;
      valleyCrowd.push({
        x: px,
        y: -0.22,
        z: pz,
        rotY: Math.atan2(-px, -pz),
        scale: 0.94 + (i % 3) * 0.05,
        seated: false,
      });
    }
    addArticulatedCrowd(valleyCrowd);

    // Distant hazy Zarafshan mountain range silhouettes
    const mtnGeo = track(new THREE.ConeGeometry(12.5, 13.5, 10));
    const mtnMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#94785f', roughness: 0.95, metalness: 0.02 }),
    );
    const mtns = new THREE.InstancedMesh(mtnGeo, mtnMat, 16);
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * 0.55 + (i / 15) * Math.PI * 1.9;
      const r = 46 + (i % 3) * 8;
      dummy.position.set(Math.sin(a) * r, 4.6, Math.cos(a) * r);
      dummy.scale.set(1.5 + (i % 3) * 0.4, 0.8 + (i % 4) * 0.35, 1.2);
      dummy.rotation.y = i * 0.7;
      dummy.updateMatrix();
      mtns.setMatrixAt(i, dummy.matrix);
    }
    mtns.computeBoundingSphere();
    group.add(mtns);

    addFlagBanner(-7.2, -0.24, -9.8, 'uzb', 1.05);
    addFlagBanner(4.2, -0.24, -9.8, 'uzb', 1.05);

    // Three-point golden sunlight + warm courtyard bounce
    const hemi = new THREE.HemisphereLight('#fde68a', '#7c5333', 1.12);
    group.add(hemi);

    const sunKey = new THREE.DirectionalLight('#fff2cc', 2.45);
    sunKey.position.set(8, 14, 9);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(shadowSize, shadowSize);
      sunKey.shadow.camera.left = -7.5;
      sunKey.shadow.camera.right = 7.5;
      sunKey.shadow.camera.top = 7.5;
      sunKey.shadow.camera.bottom = -7.5;
      sunKey.shadow.bias = -0.0004;
      sunKey.shadow.normalBias = 0.02;
    }
    group.add(sunKey);

    const skyRim = new THREE.DirectionalLight('#bae6fd', 1.12);
    skyRim.position.set(-7, 7, -8);
    group.add(skyRim);

    const sandBounce = new THREE.DirectionalLight('#fcd34d', 0.72);
    sandBounce.position.set(-3, 2.2, 8);
    group.add(sandBounce);
  }

  return {
    group,
    update: (time: number) => {
      for (const flag of flags) {
        flag.rotation.y = Math.sin(time * 2.5 + flag.position.x) * 0.14;
      }
      for (let i = 0; i < torchLights.length; i++) {
        torchLights[i].intensity = 4.8 + Math.sin(time * 10 + i * 2.1) * 0.9;
      }
      for (let i = 0; i < torchFlames.length; i++) {
        const fl = torchFlames[i];
        const flicker = Math.sin(time * 13 + i * 1.9);
        fl.scale.set(1 + flicker * 0.12, 1 + Math.cos(time * 16 + i) * 0.18, 1 - flicker * 0.1);
        fl.position.y = (fl.userData.baseY as number) + flicker * 0.025;
      }
      for (const cg of crowdGroups) {
        const clap = Math.abs(Math.sin(time * 4.2 + cg.phase)) * 0.02;
        const nod = Math.sin(time * 1.8 + cg.phase) * 0.009;
        cg.head.position.y = nod;
        if (cg.beard) cg.beard.position.y = nod;
        for (const hm of cg.hairMeshes) hm.position.y = nod;
        cg.armL.position.y = clap;
        cg.armR.position.y = clap * 0.85;
        cg.handL.position.y = clap;
        cg.handR.position.y = clap * 0.85;
      }
      for (let i = 0; i < activeCrowdUpdates.length; i++) {
        activeCrowdUpdates[i](time);
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
