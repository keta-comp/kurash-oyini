import * as THREE from 'three';

function finalizeColorTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draw authentic Karakalpak geometric diamond embroidery strip along a horizontal band.
 */
export function drawEmbroideryBand(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  y: number,
  width: number,
  height: number,
  trimHex: string,
): void {
  ctx.fillStyle = '#1f1612';
  ctx.fillRect(xStart, y, width, height);

  // Outer gold piping
  ctx.fillStyle = trimHex;
  ctx.fillRect(xStart, y, width, 3);
  ctx.fillRect(xStart, y + height - 3, width, 3);

  const step = height;
  for (let x = xStart + step * 0.5; x < xStart + width; x += step) {
    const cy = y + height * 0.5;
    const r = height * 0.36;

    // Terracotta / crimson outer diamond
    ctx.beginPath();
    ctx.moveTo(x, cy - r);
    ctx.lineTo(x + r, cy);
    ctx.lineTo(x, cy + r);
    ctx.lineTo(x - r, cy);
    ctx.closePath();
    ctx.fillStyle = '#c24124';
    ctx.fill();
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner ivory/gold diamond core
    ctx.beginPath();
    ctx.moveTo(x, cy - r * 0.45);
    ctx.lineTo(x + r * 0.45, cy);
    ctx.lineTo(x, cy + r * 0.45);
    ctx.lineTo(x - r * 0.45, cy);
    ctx.closePath();
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
  }
}

/**
 * Traditional Kurash Wrestling Mat (Gilam) with royal blue surface, crimson outer warning ring,
 * wide golden-yellow combat ring, central blue combat arena with gold ring outline & subtle seams.
 */
export function createWrestlingMatTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Deep championship royal-blue outer apron mat
  const baseGrad = ctx.createRadialGradient(cx, cy, 90, cx, cy, size * 0.72);
  baseGrad.addColorStop(0, '#1f58b2');
  baseGrad.addColorStop(0.58, '#174288');
  baseGrad.addColorStop(1, '#0e2959');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle Uzbek corner geometric ornamental frames on outer blue mat corners
  ctx.save();
  ctx.strokeStyle = 'rgba(234, 179, 73, 0.34)';
  ctx.lineWidth = 3;
  for (const [ox, oy, sx, sy] of [
    [64, 64, 1, 1],
    [size - 64, 64, -1, 1],
    [64, size - 64, 1, -1],
    [size - 64, size - 64, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(ox, oy + sy * 88);
    ctx.lineTo(ox, oy);
    ctx.lineTo(ox + sx * 88, oy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox + sx * 14, oy + sy * 56);
    ctx.lineTo(ox + sx * 14, oy + sy * 14);
    ctx.lineTo(ox + sx * 56, oy + sy * 14);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp outer white championship square boundary
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(42, 42, size - 84, size - 84);

  // Yellow-gold passivity & warning outer combat ring
  const yellowGrad = ctx.createRadialGradient(cx, cy, 310, cx, cy, 444);
  yellowGrad.addColorStop(0, '#eab336');
  yellowGrad.addColorStop(0.7, '#d99824');
  yellowGrad.addColorStop(1, '#c58219');
  ctx.beginPath();
  ctx.arc(cx, cy, 442, 0, Math.PI * 2);
  ctx.fillStyle = yellowGrad;
  ctx.fill();

  // Crisp white outer boundary ring separating royal blue apron & yellow zone
  ctx.beginPath();
  ctx.arc(cx, cy, 442, 0, Math.PI * 2);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Crimson accent hairline inside yellow ring
  ctx.beginPath();
  ctx.arc(cx, cy, 376, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(159, 29, 36, 0.72)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Inner royal-blue main Kurash fighting circle
  const innerBlue = ctx.createRadialGradient(cx, cy, 16, cx, cy, 336);
  innerBlue.addColorStop(0, '#2563c4');
  innerBlue.addColorStop(0.68, '#1a4996');
  innerBlue.addColorStop(1, '#143875');
  ctx.beginPath();
  ctx.arc(cx, cy, 336, 0, Math.PI * 2);
  ctx.fillStyle = innerBlue;
  ctx.fill();

  // Crisp white inner circle boundary line
  ctx.beginPath();
  ctx.arc(cx, cy, 336, 0, Math.PI * 2);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Crisp yellow inner tactical circle
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Center championship gold + white dual ring
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.strokeStyle = '#eab349';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Wrestler starting zone lines (left & right crisp white / yellow marks)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx - 164, cy - 34, 8, 68);
  ctx.fillStyle = '#eab349';
  ctx.fillRect(cx + 156, cy - 34, 8, 68);

  // Subtle Uzbek 8-pointed Girih star & Samarkand rosette medallion inside center circle
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 232, 168, 0.34)';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(-52, -52, 104, 104);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-52, -52, 104, 104);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(52, -18, 82, 0);
    ctx.quadraticCurveTo(52, 18, 20, 0);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(234, 179, 73, 0.48)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Subtle padded tatami/vinyl tile seam grid
  ctx.strokeStyle = 'rgba(6, 12, 28, 0.14)';
  ctx.lineWidth = 2;
  const tile = 128;
  for (let i = tile; i < size; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Outer perimeter gold edge line
  ctx.strokeStyle = 'rgba(234, 179, 73, 0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, size - 32, size - 32);

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Roughness & bump map pair for realistic cushioned vinyl Kurash mat (catches soft stadium reflections).
 */
export function createWrestlingMatSurfaceMaps(
  anisotropy = 4,
): { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Semi-matte vinyl baseline (~0.52 roughness) with subtle worn center sheen
  const rg = rCtx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.55);
  rg.addColorStop(0, '#787878'); // slightly smoother center under overhead spotlight
  rg.addColorStop(1, '#a8a8a8');
  rCtx.fillStyle = rg;
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine vinyl pebble grain
  for (let i = 0; i < 4000; i++) {
    const x = (i * 613) % size;
    const y = (i * 389) % size;
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(155,155,155,0.28)' : 'rgba(105,105,105,0.28)';
    bCtx.fillRect(x, y, 2, 2);
    rCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    rCtx.fillRect(x, y, 3, 3);
  }

  // Tile seam grooves
  bCtx.strokeStyle = '#3c3c3c';
  bCtx.lineWidth = 2;
  for (let i = 64; i < size; i += 64) {
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, size);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, i);
    bCtx.lineTo(size, i);
    bCtx.stroke();
  }

  return {
    roughnessMap: finalizeDataTexture(roughCanvas, anisotropy),
    bumpMap: finalizeDataTexture(bumpCanvas, anisotropy),
  };
}

/**
 * Carved dark walnut/obsidian balustrade fence texture with golden Karakalpak scrollwork ornament.
 */
export function createBalustradeMaps(
  anisotropy = 4,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 1024;
  const h = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const ctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Deep royal navy-ebony wood panel
  ctx.fillStyle = '#141c2e';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, w, h);

  // Top & bottom molded gold rails
  const railGrad = ctx.createLinearGradient(0, 0, 0, 28);
  railGrad.addColorStop(0, '#f8d46c');
  railGrad.addColorStop(0.5, '#c88c24');
  railGrad.addColorStop(1, '#7a5210');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, h - 22, w, 22);

  bCtx.fillStyle = '#d4d4d4';
  bCtx.fillRect(0, 0, w, 24);
  bCtx.fillRect(0, h - 22, w, 22);

  // Recessed dark border band
  ctx.fillStyle = '#0d1322';
  ctx.fillRect(0, 28, w, h - 54);

  // Repeating Karakalpak carved "múyiz" (ram's horn) scrollwork & diamond lattice in burnished gold
  const drawScrollMotif = (targetCtx: CanvasRenderingContext2D, stroke: string, lw: number) => {
    targetCtx.strokeStyle = stroke;
    targetCtx.lineWidth = lw;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    const segW = 128;
    for (let x0 = 0; x0 < w; x0 += segW) {
      const cx = x0 + segW * 0.5;
      const cy = h * 0.52;

      // Central diamond frame
      targetCtx.beginPath();
      targetCtx.moveTo(cx, cy - 58);
      targetCtx.lineTo(cx + 48, cy);
      targetCtx.lineTo(cx, cy + 58);
      targetCtx.lineTo(cx - 48, cy);
      targetCtx.closePath();
      targetCtx.stroke();

      // Inner diamond
      targetCtx.beginPath();
      targetCtx.moveTo(cx, cy - 30);
      targetCtx.lineTo(cx + 24, cy);
      targetCtx.lineTo(cx, cy + 30);
      targetCtx.lineTo(cx - 24, cy);
      targetCtx.closePath();
      targetCtx.stroke();

      // Flanking horn spirals (Karakalpak Qoshqar Múyiz motif)
      for (const s of [-1, 1]) {
        targetCtx.beginPath();
        targetCtx.moveTo(cx + s * 32, cy - 36);
        targetCtx.bezierCurveTo(cx + s * 58, cy - 72, cx + s * 66, cy - 18, cx + s * 46, cy - 18);
        targetCtx.moveTo(cx + s * 32, cy + 36);
        targetCtx.bezierCurveTo(cx + s * 58, cy + 72, cx + s * 66, cy + 18, cx + s * 46, cy + 18);
        targetCtx.stroke();
      }
    }
  };

  drawScrollMotif(ctx, '#d99e32', 7);
  drawScrollMotif(ctx, '#fbe192', 2.4);
  drawScrollMotif(bCtx, '#ececec', 7);

  const map = finalizeColorTexture(diffCanvas, anisotropy);
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(4, 1);

  const bumpMap = finalizeDataTexture(bumpCanvas, anisotropy);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 1);

  return { map, bumpMap };
}

/**
 * Traditional white Karakalpak yurt (Qara Úy) felt texture with vertical ribbing & kerege lattice bump.
 */
export function createYurtFeltMaps(
  anisotropy = 4,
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

  // Warm natural sheep-wool felt white/ivory
  ctx.fillStyle = '#e8dfd2';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle vertical felt panel seams & shadow folds
  const panels = 16;
  const pw = size / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, 'rgba(70, 52, 38, 0.16)');
    g.addColorStop(0.15, 'rgba(255, 250, 240, 0.12)');
    g.addColorStop(0.85, 'rgba(255, 250, 240, 0.06)');
    g.addColorStop(1, 'rgba(70, 52, 38, 0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, size);

    // Structural uwıq / seam ridge in bump
    bCtx.fillStyle = '#b8b8b8';
    bCtx.fillRect(x, 0, 4, size);
  }

  // Subtle underlying diamond kerege lattice impression
  ctx.strokeStyle = 'rgba(110, 88, 66, 0.09)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = 'rgba(180, 180, 180, 0.35)';
  bCtx.lineWidth = 3;
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size, size);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i, size);
    bCtx.lineTo(i + size, 0);
    bCtx.stroke();
  }

  // Red & gold traditional basqur trim strip near top edge
  drawEmbroideryBand(ctx, 0, 18, size, 42, '#eab349');

  const map = finalizeColorTexture(diffCanvas, anisotropy);
  map.wrapS = THREE.RepeatWrapping;
  const bumpMap = finalizeDataTexture(bumpCanvas, anisotropy);
  bumpMap.wrapS = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Carved wooden double-door (Esik) texture for the Karakalpak Yurt.
 */
export function createYurtDoorTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5b341a';
  ctx.fillRect(0, 0, size, size);

  // Outer carved frame
  ctx.strokeStyle = '#331a0b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  // Gold brass trim line
  ctx.strokeStyle = '#d49a34';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Center double-door seam
  ctx.fillStyle = '#241106';
  ctx.fillRect(size / 2 - 3, 18, 6, size - 36);

  // Recessed leaf panels + ring handles
  for (const side of [-1, 1]) {
    const px = side === -1 ? 30 : size / 2 + 14;
    const pw = size / 2 - 44;
    ctx.fillStyle = '#472712';
    ctx.fillRect(px, 34, pw, 86);
    ctx.fillRect(px, 134, pw, 88);
    ctx.strokeStyle = '#c48a28';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, 34, pw, 86);
    ctx.strokeRect(px, 134, pw, 88);

    // Brass ring handle
    const hx = side === -1 ? size / 2 - 14 : size / 2 + 14;
    ctx.beginPath();
    ctx.arc(hx, 132, 7, 0, Math.PI * 2);
    ctx.strokeStyle = '#f5cb5c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Overhead illuminated stadium crest banner ("MILLIY KURASH") hanging behind the mat.
 */
export function createArenaCrestBannerTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep royal arena navy with radial spotlight glow behind title
  const bg = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.5, w * 0.55);
  bg.addColorStop(0, '#182b52');
  bg.addColorStop(0.65, '#0d172e');
  bg.addColorStop(1, '#070c1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Ornate gold double-line shield border
  ctx.strokeStyle = '#d49a34';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(255, 226, 148, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Stylized gold emblem crown / wrestling arch above text
  ctx.save();
  ctx.translate(w / 2, 108);
  const crownGrad = ctx.createLinearGradient(0, -52, 0, 20);
  crownGrad.addColorStop(0, '#fff3c4');
  crownGrad.addColorStop(0.55, '#eab349');
  crownGrad.addColorStop(1, '#9a6012');
  ctx.fillStyle = crownGrad;

  // Center jewel crest & symmetrical horns
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(18, -18);
  ctx.lineTo(54, -38);
  ctx.lineTo(42, 4);
  ctx.lineTo(-42, 4);
  ctx.lineTo(-54, -38);
  ctx.lineTo(-18, -18);
  ctx.closePath();
  ctx.fill();

  // Laurel wings flanking crest
  ctx.strokeStyle = '#eab349';
  ctx.lineWidth = 4;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 54, 4);
    ctx.quadraticCurveTo(s * 120, -4, s * 165, -24);
    ctx.stroke();
  }
  ctx.restore();

  // Main Gold Title: "MILLIY KURASH"
  const textGrad = ctx.createLinearGradient(0, 148, 0, 245);
  textGrad.addColorStop(0, '#fff5cc');
  textGrad.addColorStop(0.45, '#f2bd4e');
  textGrad.addColorStop(1, '#a86914');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 80px Georgia, "Times New Roman", serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = textGrad;
  ctx.fillText('MILLIY KURASH', w / 2, 204);

  ctx.shadowBlur = 0;
  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = 'rgba(248, 221, 152, 0.88)';
  ctx.fillText('O‘ZBEKISTON KURASH CHEMPIONATI', w / 2, 278);

  // Ornamental gold divider line
  const divGrad = ctx.createLinearGradient(180, 0, w - 180, 0);
  divGrad.addColorStop(0, 'rgba(234, 179, 73, 0)');
  divGrad.addColorStop(0.5, 'rgba(234, 179, 73, 0.9)');
  divGrad.addColorStop(1, 'rgba(234, 179, 73, 0)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(180, 248, w - 360, 3);

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Heavy quilted Kurash Chapan fabric texture with Karakalpak diamond border embroidery.
 */
export function createChapanTexture(
  baseHex: string,
  trimHex: string,
  anisotropy = 4,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.5;
  for (let i = -size; i < size * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.16)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.05)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  drawEmbroideryBand(ctx, 0, size - 52, size, 38, trimHex);

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Ornate upper-back diamond Karakalpak embroidery medallion.
 */
export function createChapanBackTexture(
  baseHex: string,
  trimHex: string,
  anisotropy = 4,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1.5;
  for (let i = -size; i < size * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  const cx = size * 0.5;
  const cy = size * 0.36;
  ctx.save();
  ctx.translate(cx, cy);
  for (let layer = 3; layer >= 1; layer--) {
    const r = layer * 36;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r * 1.25);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fillStyle = layer === 3 ? '#c24124' : layer === 2 ? '#1e3a8a' : trimHex;
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();

  drawEmbroideryBand(ctx, 0, size - 52, size, 38, trimHex);
  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Sculpted anatomical skin texture with subtle pectoral, clavicle, and abdominal shading.
 */
export function createSkinMuscleTexture(skinHex: string, anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  const centerLine = ctx.createLinearGradient(size * 0.42, 0, size * 0.58, 0);
  centerLine.addColorStop(0, 'rgba(90, 42, 22, 0)');
  centerLine.addColorStop(0.5, 'rgba(90, 42, 22, 0.22)');
  centerLine.addColorStop(1, 'rgba(90, 42, 22, 0)');
  ctx.fillStyle = centerLine;
  ctx.fillRect(0, size * 0.18, size, size * 0.65);

  ctx.strokeStyle = 'rgba(85, 38, 18, 0.26)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.18, size * 0.36);
  ctx.quadraticCurveTo(size * 0.33, size * 0.41, size * 0.47, size * 0.36);
  ctx.moveTo(size * 0.82, size * 0.36);
  ctx.quadraticCurveTo(size * 0.67, size * 0.41, size * 0.53, size * 0.36);
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(85, 38, 18, 0.17)';
  for (let row = 0; row < 3; row++) {
    const y = size * (0.48 + row * 0.085);
    ctx.beginPath();
    ctx.moveTo(size * 0.37, y);
    ctx.quadraticCurveTo(size * 0.44, y + 8, size * 0.49, y);
    ctx.moveTo(size * 0.63, y);
    ctx.quadraticCurveTo(size * 0.56, y + 8, size * 0.51, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Off-white heavy cotton shalbar trousers texture with subtle fold shading.
 */
export function createTrouserTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ece9df';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 28) {
    const g = ctx.createLinearGradient(x, 0, x + 28, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.06)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0.05)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 28, size);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, size - 14, size, 14);

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Karakalpakstan / Uzbekistan inspired flag banner texture.
 */
export function createFlagTexture(variant: 'kaa' | 'uzb', anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'kaa') {
    ctx.fillStyle = '#0072ce';
    ctx.fillRect(0, 0, w, 78);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 78, w, 6);
    ctx.fillStyle = '#d82b2b';
    ctx.fillRect(0, 84, w, 5);
    ctx.fillStyle = '#d4a024';
    ctx.fillRect(0, 89, w, 78);
    ctx.fillStyle = '#d82b2b';
    ctx.fillRect(0, 167, w, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 172, w, 6);
    ctx.fillStyle = '#1b8a44';
    ctx.fillRect(0, 178, w, 78);
  } else {
    ctx.fillStyle = '#0099b5';
    ctx.fillRect(0, 0, w, 80);
    ctx.fillStyle = '#ce1126';
    ctx.fillRect(0, 80, w, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 88, w, 80);
    ctx.fillStyle = '#ce1126';
    ctx.fillRect(0, 168, w, 8);
    ctx.fillStyle = '#1eb53a';
    ctx.fillRect(0, 176, w, 80);
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(62, 40, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = variant === 'kaa' ? '#0072ce' : '#0099b5';
  ctx.beginPath();
  ctx.arc(68, 40, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(96 + i * 16, 30 + (i % 2) * 14, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle fabric fold shading across the flag
  for (let x = 0; x < w; x += 64) {
    const fg = ctx.createLinearGradient(x, 0, x + 64, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0.08)');
    fg.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    fg.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = fg;
    ctx.fillRect(x, 0, 64, h);
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Terracotta carved brick & Samarkand turquoise majolica tile texture for Registon Pishtaq arch.
 */
export function createBrickArchTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b48a5e';
  ctx.fillRect(0, 0, size, size);

  const rows = 18;
  const cols = 9;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = 158 + ((r * 17 + c * 31) % 34);
      ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.77)}, ${Math.floor(shade * 0.54)})`;
      ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  // Twin Samarkand cobalt & turquoise majolica tile bands with golden girih stars
  for (const bandY of [36, 224, 412]) {
    ctx.fillStyle = '#0f3d5e';
    ctx.fillRect(0, bandY, size, 42);
    ctx.fillStyle = '#0891b2';
    ctx.fillRect(0, bandY + 5, size, 32);
    ctx.strokeStyle = '#f5cb5c';
    ctx.lineWidth = 2.4;
    for (let x = 20; x < size; x += 40) {
      ctx.strokeRect(x - 10, bandY + 11, 20, 20);
      ctx.save();
      ctx.translate(x, bandY + 21);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Generates an atmospheric gradient sky dome texture with layered sunlit clouds & optional twilight stars.
 */
export function createSkyDomeTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
  anisotropy = 4,
  options?: { stars?: boolean; warmSun?: boolean },
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, topHex);
  g.addColorStop(0.38, midHex);
  g.addColorStop(0.68, horizonHex);
  g.addColorStop(1, horizonHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (options?.stars) {
    for (let i = 0; i < 160; i++) {
      const sx = ((i * 337 + 19) % w);
      const sy = ((i * 193 + 11) % (h * 0.42));
      const alpha = 0.25 + ((i * 29) % 7) * 0.08;
      const radius = i % 5 === 0 ? 1.5 : 0.9;
      ctx.fillStyle = `rgba(255, 245, 224, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (options?.warmSun) {
    const sunG = ctx.createRadialGradient(w * 0.44, h * 0.56, 10, w * 0.44, h * 0.56, 260);
    sunG.addColorStop(0, 'rgba(255, 224, 150, 0.48)');
    sunG.addColorStop(0.35, 'rgba(255, 165, 80, 0.22)');
    sunG.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h);
  }

  // Soft multi-layered volumetric cloud banks
  for (let i = 0; i < 34; i++) {
    const cx = (i * 157 + 40) % w;
    const cy = 96 + ((i * 67) % 150);
    const rx = 85 + (i % 5) * 32;
    const ry = 22 + (i % 3) * 10;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    const warmEdge = options?.warmSun ? '255, 226, 182' : '248, 250, 255';
    cg.addColorStop(0, `rgba(${warmEdge}, 0.16)`);
    cg.addColorStop(0.55, `rgba(${warmEdge}, 0.07)`);
    cg.addColorStop(1, `rgba(${warmEdge}, 0)`);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Polished dark terrazzo & inlaid marble concourse floor for Sport Saroyi.
 */
export function createStadiumFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1527';
  ctx.fillRect(0, 0, size, size);

  const tile = 64;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const v = ((x * 13 + y * 29) % 11) - 5;
      ctx.fillStyle = `rgb(${15 + v}, ${24 + v}, ${43 + v})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      // Subtle marble grain diagonal streak
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + tile - 8);
      ctx.quadraticCurveTo(x + tile * 0.5, y + tile * 0.4, x + tile - 6, y + 10);
      ctx.stroke();
    }
  }

  // Subtle brass grout hairlines
  ctx.strokeStyle = 'rgba(212, 154, 52, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

/**
 * Upper arena gallery & VIP skybox windows texture for Sport Saroyi.
 */
export function createStadiumFacadeTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, '#070d1c');
  wallGrad.addColorStop(0.55, '#0f1b33');
  wallGrad.addColorStop(1, '#091121');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Vertical acoustic pilasters
  const cols = 16;
  const cw = w / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    ctx.fillStyle = '#172544';
    ctx.fillRect(x, 0, 12, h);
    ctx.fillStyle = 'rgba(234, 179, 73, 0.35)';
    ctx.fillRect(x + 12, 0, 2, h);

    // Glowing VIP Skybox windows in upper gallery row
    const wx = x + 16;
    const ww = cw - 20;
    const wy = 195;
    const wh = 105;
    const winGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    winGrad.addColorStop(0, '#1e3a5f');
    winGrad.addColorStop(0.5, '#f59e0b');
    winGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = i % 3 === 0 ? 'rgba(30, 58, 95, 0.6)' : winGrad;
    ctx.globalAlpha = i % 3 === 0 ? 0.85 : 0.42;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(212, 154, 52, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, wy, ww, wh);

    // Subtle Uzbek pointed ogee arch trim inside upper acoustic niche
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx + 6, 168);
    ctx.lineTo(wx + 6, 86);
    ctx.quadraticCurveTo(wx + ww * 0.5, 42, wx + ww - 6, 86);
    ctx.lineTo(wx + ww - 6, 168);
    ctx.stroke();
  }

  // Illuminated digital perimeter banner ribbon along bottom edge
  ctx.fillStyle = '#09152b';
  ctx.fillRect(0, 344, w, 58);
  ctx.fillStyle = '#eab349';
  ctx.fillRect(0, 344, w, 3);
  ctx.fillRect(0, 399, w, 3);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillStyle = '#fde68a';
  for (let i = 0; i < 4; i++) {
    ctx.fillText('MILLIY KURASH · O‘ZBEKISTON', (i + 0.5) * (w / 4), 373);
  }

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/**
 * Stadium domed ceiling panel grid texture with subtle radial skylight spokes.
 */
export function createStadiumRoofTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#142547');
  g.addColorStop(0.45, '#0b1428');
  g.addColorStop(1, '#070c18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 3;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(234, 179, 73, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 48; y < h; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Bright skylight oculus glow near zenith
  const topGlow = ctx.createLinearGradient(0, 0, 0, 120);
  topGlow.addColorStop(0, 'rgba(186, 230, 253, 0.35)');
  topGlow.addColorStop(1, 'rgba(186, 230, 253, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, w, 120);

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/**
 * Textured dusk steppe ground with dry meadow tufts & warm compacted earth.
 */
export function createSteppeGroundTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c4331';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = (i * 547) % size;
    const y = (i * 313) % size;
    const r = 2 + (i % 5);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(122, 92, 62, 0.28)'
        : i % 4 === 1
          ? 'rgba(66, 74, 42, 0.26)'
          : i % 4 === 2
            ? 'rgba(54, 36, 24, 0.24)'
            : 'rgba(156, 114, 72, 0.16)';
    ctx.fillRect(x, y, r, r);
  }

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

/**
 * Traditional Uzbek crimson, ivory & gold Suzani embroidered tapestry banner texture.
 */
export function createSuzaniBannerTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6f1620';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#eab349';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  for (const cy of [120, 256, 392]) {
    ctx.save();
    ctx.translate(w / 2, cy);
    for (let k = 0; k < 12; k++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = k % 2 === 0 ? '#eab349' : '#0ea5e9';
      ctx.beginPath();
      ctx.ellipse(0, -34, 8, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/**
 * Carved Samarkand sandstone & turquoise star-inlay courtyard paving texture.
 */
export function createSamarkandCourtyardTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b9966f';
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = 166 + ((x * 11 + y * 23) % 24);
      ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.81)}, ${Math.floor(shade * 0.6)})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = 'rgba(72, 48, 28, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, step - 4, step - 4);

      if ((x / step + y / step) % 2 === 0) {
        ctx.fillStyle = 'rgba(8, 145, 178, 0.42)';
        ctx.beginPath();
        ctx.moveTo(x + step / 2, y + 18);
        ctx.lineTo(x + step - 18, y + step / 2);
        ctx.lineTo(x + step / 2, y + step - 18);
        ctx.lineTo(x + 18, y + step / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

/**
 * Two-tier Registon Samarkand Madrasa courtyard arcade facade (pointed hujra arches + turquoise koshin spandrels).
 */
export function createRegistonArcadeTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#bc9063';
  ctx.fillRect(0, 0, w, h);

  // Subtle brick horizontal courses
  ctx.fillStyle = 'rgba(110, 74, 42, 0.16)';
  for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 2);

  // Decorative turquoise mosaic frieze along top & middle
  for (const fy of [16, 232]) {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, fy, w, 28);
    ctx.fillStyle = '#0891b2';
    ctx.fillRect(0, fy + 4, w, 20);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    for (let x = 16; x < w; x += 32) {
      ctx.strokeRect(x - 6, fy + 8, 12, 12);
    }
  }

  // Two tiers of pointed Samarkand iwan niches
  const bays = 6;
  const bw = w / bays;
  for (let b = 0; b < bays; b++) {
    const bx = b * bw;
    for (const [tierY, tierH] of [
      [62, 152],
      [278, 214],
    ]) {
      const margin = 18;
      const ax = bx + margin;
      const aw = bw - margin * 2;
      // Turquoise tiled spandrel frame
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(ax - 6, tierY - 6, aw + 12, tierH + 6);
      ctx.strokeStyle = '#f5cb5c';
      ctx.lineWidth = 2;
      ctx.strokeRect(ax - 6, tierY - 6, aw + 12, tierH + 6);

      // Deep shaded pointed archway alcove
      ctx.beginPath();
      ctx.moveTo(ax, tierY + tierH);
      ctx.lineTo(ax, tierY + 52);
      ctx.quadraticCurveTo(ax + aw * 0.5, tierY - 8, ax + aw, tierY + 52);
      ctx.lineTo(ax + aw, tierY + tierH);
      ctx.closePath();
      const alcoveGrad = ctx.createLinearGradient(0, tierY, 0, tierY + tierH);
      alcoveGrad.addColorStop(0, '#1e1612');
      alcoveGrad.addColorStop(1, '#3b281d');
      ctx.fillStyle = alcoveGrad;
      ctx.fill();

      // Carved wooden hujra door inside arch
      ctx.fillStyle = '#4f2c15';
      ctx.fillRect(ax + aw * 0.3, tierY + tierH * 0.48, aw * 0.4, tierH * 0.52);
      ctx.strokeStyle = '#c48a28';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ax + aw * 0.3, tierY + tierH * 0.48, aw * 0.4, tierH * 0.52);
    }
  }

  const tex = finalizeColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/**
 * Spectator trousers & shoes fabric texture (slacks/denim + dark leather footwear band).
 */
export function createSpectatorTrouserTexture(anisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle woven trouser crease shading
  ctx.fillStyle = 'rgba(15,23,42,0.08)';
  for (let x = 0; x < 128; x += 32) ctx.fillRect(x, 0, 3, 128);
  // Dark shoe cuff near foot bottom (v ~ 0.85..1.0)
  ctx.fillStyle = '#141416';
  ctx.fillRect(0, 106, 128, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 104, 128, 3);
  return finalizeColorTexture(c, anisotropy);
}

/**
 * Soft radial contact shadow placed under fighters & props.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
