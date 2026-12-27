export type MotionThemeId =
  | 'futuristic-city'
  | 'skyline'
  | 'aurora'
  | 'cosmos'
  | 'ocean'
  | 'sunrise'
  | 'cyber';

export interface MotionSceneSpec {
  title: string;
  subtitle: string;
  prompt?: string;
  palette: string[];
  theme: MotionThemeId;
  particleCount: number;
  speed: number;
  captions: Array<{ at: number; text: string }>;
  cameraZoom: boolean;
  durationSec: number;
  aspectRatio: '16:9' | '9:16' | '1:1';
  mood?: 'epic' | 'chill' | 'cyber' | 'uplifting' | 'cinematic';
  showText?: boolean;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Ensures city/Singapore/futuristic prompts always render a rich architectural scene
 * rather than abstract rings.
 */
export function resolveMotionTheme(
  prompt: string,
  requested?: string,
): MotionThemeId {
  const p = (prompt || '').toLowerCase();
  if (/singapore|marina|merlion|city|skyline|tokyo|cyberpunk|futuristic|neon\s+city|tower|downtown|metropolis|urban|night\s+city|building|street/.test(p)) {
    return 'futuristic-city';
  }
  if (/space|galaxy|cosmos|planet|star|nebula|mars|moon|sci-?fi|orbit|rocket|astronaut/.test(p)) {
    return 'cosmos';
  }
  if (/ocean|sea|beach|underwater|wave|island|coral|water|rain\s+forest|river/.test(p)) {
    return 'ocean';
  }
  if (/sunset|sunrise|golden|dawn|dusk|warm|desert|india|taj/.test(p)) {
    return 'sunrise';
  }
  if (/aurora|mountain|forest|nature|northern|snow|valley|lake|garden|tree/.test(p)) {
    return 'aurora';
  }
  if (requested === 'cyber' || requested === 'skyline') return 'futuristic-city';
  if (requested === 'cosmos' || requested === 'ocean' || requested === 'aurora' || requested === 'sunrise') {
    return requested;
  }
  return 'futuristic-city';
}

function drawSkyAndStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  c0: string,
  c1: string,
  c2: string,
  c3: string,
  c4: string,
  timeSec: number,
  horizonY: number,
  showStars = true,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, c0);
  sky.addColorStop(0.55, c1);
  sky.addColorStop(1, c2);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 4);

  // Atmospheric nebular blooms
  const bloom1 = ctx.createRadialGradient(
    w * (0.28 + 0.08 * Math.sin(timeSec * 0.25)),
    horizonY * 0.42,
    8,
    w * 0.28,
    horizonY * 0.42,
    w * 0.48,
  );
  bloom1.addColorStop(0, `${c3}55`);
  bloom1.addColorStop(0.5, `${c2}22`);
  bloom1.addColorStop(1, 'transparent');
  ctx.fillStyle = bloom1;
  ctx.fillRect(0, 0, w, horizonY);

  const bloom2 = ctx.createRadialGradient(
    w * (0.76 + 0.06 * Math.cos(timeSec * 0.2)),
    horizonY * 0.56,
    8,
    w * 0.76,
    horizonY * 0.56,
    w * 0.42,
  );
  bloom2.addColorStop(0, `${c4}4a`);
  bloom2.addColorStop(1, 'transparent');
  ctx.fillStyle = bloom2;
  ctx.fillRect(0, 0, w, horizonY);

  // Horizon haze glow
  const hGlow = ctx.createLinearGradient(0, horizonY - h * 0.16, 0, horizonY + 2);
  hGlow.addColorStop(0, 'transparent');
  hGlow.addColorStop(1, `${c3}44`);
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, horizonY - h * 0.16, w, h * 0.16 + 2);

  if (showStars) {
    for (let i = 0; i < 85; i++) {
      const sx = hashSeed(i * 3.1) * w;
      const sy = hashSeed(i * 7.7) * (horizonY * 0.85);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * (1.2 + (i % 5) * 0.4) + i));
      const r = 0.7 + hashSeed(i * 11.3) * 1.5;
      ctx.globalAlpha = twinkle * 0.85;
      ctx.fillStyle = i % 6 === 0 ? c3 : i % 9 === 0 ? c4 : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawFuturisticSingaporeCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: string[],
  timeSec: number,
  progress: number,
  speed: number,
  particleCount: number,
  isSunrise = false,
) {
  const [c0 = '#030612', c1 = '#081b3b', c2 = '#173873', c3 = '#38bdf8', c4 = '#f43f5e'] = palette;
  const horizonY = h * 0.69;
  const pan = Math.sin(progress * Math.PI * 2) * (w * 0.025);

  drawSkyAndStars(
    ctx,
    w,
    h,
    c0,
    c1,
    isSunrise ? '#5a2d5e' : '#0a1d42',
    isSunrise ? '#fb923c' : c3,
    isSunrise ? '#f43f5e' : c4,
    timeSec,
    horizonY,
    !isSunrise,
  );

  // Subtle sci-fi moon or sunset sun
  const orbX = w * 0.78 - pan * 0.3;
  const orbY = isSunrise ? horizonY - h * 0.08 : h * 0.2;
  const orbR = Math.min(w, h) * (isSunrise ? 0.14 : 0.065);
  const orbHalo = ctx.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, orbR * 3.4);
  orbHalo.addColorStop(0, isSunrise ? '#fde68acc' : `${c3}66`);
  orbHalo.addColorStop(0.35, isSunrise ? '#f9731644' : `${c2}28`);
  orbHalo.addColorStop(1, 'transparent');
  ctx.fillStyle = orbHalo;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * 3.4, 0, Math.PI * 2);
  ctx.fill();

  const orbCore = ctx.createLinearGradient(orbX, orbY - orbR, orbX, orbY + orbR);
  orbCore.addColorStop(0, isSunrise ? '#fef3c7' : '#e0f2fe');
  orbCore.addColorStop(1, isSunrise ? '#f97316' : c3);
  ctx.fillStyle = orbCore;
  ctx.globalAlpha = isSunrise ? 0.92 : 0.85;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Sweeping Marina Bay Light Show beams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamOrigins = [w * 0.22, w * 0.44, w * 0.56, w * 0.74];
  beamOrigins.forEach((bx, idx) => {
    const angle = -Math.PI / 2 + Math.sin(timeSec * (0.45 + idx * 0.11) + idx * 1.4) * 0.52;
    const len = Math.max(w, h) * 0.85;
    const spread = 0.065;
    const beamGrad = ctx.createLinearGradient(bx, horizonY, bx + Math.cos(angle) * len, horizonY + Math.sin(angle) * len);
    const col = idx % 2 === 0 ? c3 : c4;
    beamGrad.addColorStop(0, `${col}38`);
    beamGrad.addColorStop(0.55, `${col}12`);
    beamGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(bx, horizonY - 4);
    ctx.lineTo(bx + Math.cos(angle - spread) * len, horizonY + Math.sin(angle - spread) * len);
    ctx.lineTo(bx + Math.cos(angle + spread) * len, horizonY + Math.sin(angle + spread) * len);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();

  // Layer 1: Distant hazy megastructures (shared gradient for smooth mobile FPS)
  ctx.save();
  ctx.translate(pan * 0.35, 0);
  const farGrad = ctx.createLinearGradient(0, horizonY - h * 0.46, 0, horizonY);
  farGrad.addColorStop(0, '#122952');
  farGrad.addColorStop(1, '#071124');
  const farCount = 28;
  const farStep = (w * 1.12) / farCount;
  for (let i = -2; i < farCount; i++) {
    const bw = farStep * (0.58 + hashSeed(i * 4.3) * 0.52);
    const bh = h * (0.14 + hashSeed(i * 9.1) * 0.32);
    const x = i * farStep;
    const y = horizonY - bh;
    ctx.fillStyle = farGrad;
    ctx.fillRect(x, y, bw, bh);

    // Tall spire antenna
    if (hashSeed(i * 15.7) > 0.55) {
      ctx.fillStyle = '#1e3a6d';
      ctx.fillRect(x + bw * 0.48, y - h * 0.05, 1.8, h * 0.05);
      const blink = Math.sin(timeSec * 3.5 + i) > 0.2;
      if (blink) {
        ctx.fillStyle = c4;
        ctx.beginPath();
        ctx.arc(x + bw * 0.48 + 0.9, y - h * 0.05, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Layer 2: Mid-city glowing skyscrapers + vertical neon edge strips
  ctx.save();
  ctx.translate(pan * 0.7, 0);
  const drawTower = (x: number, tw: number, th: number, accent: string, seed: number) => {
    const y = horizonY - th;
    const tg = ctx.createLinearGradient(x, y, x + tw, horizonY);
    tg.addColorStop(0, '#0b1830');
    tg.addColorStop(0.5, '#071022');
    tg.addColorStop(1, '#040a16');
    ctx.fillStyle = tg;
    ctx.fillRect(x, y, tw, th);

    // Neon rim accent
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x, y, 2, th);
    ctx.fillRect(x, y, tw, 2);
    ctx.globalAlpha = 1;

    // Lit window matrix
    const cols = Math.max(2, Math.floor((tw - 10) / 8));
    const rows = Math.max(4, Math.floor((th - 16) / 10));
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const s = hashSeed(seed + r * 31 + col * 17);
        if (s > 0.38) {
          const warm = s > 0.82;
          const pulse = 0.65 + 0.35 * Math.sin(timeSec * 0.9 + s * 10);
          ctx.globalAlpha = pulse * (warm ? 0.8 : 0.6);
          ctx.fillStyle = warm ? '#fde68a' : s > 0.6 ? accent : '#93c5fd';
          ctx.fillRect(x + 6 + col * 8, y + 10 + r * 10, 4.5, 4);
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  // Left financial district towers
  drawTower(w * 0.02, w * 0.055, h * 0.28, c3, 1);
  drawTower(w * 0.08, w * 0.048, h * 0.39, '#60a5fa', 2);
  drawTower(w * 0.135, w * 0.06, h * 0.24, c4, 3);
  drawTower(w * 0.20, w * 0.05, h * 0.33, c3, 4);

  // Singapore Flyer (rotating neon ferris wheel on right-left midground)
  const fx = w * 0.86;
  const fy = horizonY - h * 0.19;
  const fr = Math.min(w, h) * 0.145;
  ctx.strokeStyle = `${c3}cc`;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(fx, fy, fr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `${c4}88`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(fx, fy, fr * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  // Legs
  ctx.strokeStyle = '#1e3a6d';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(fx - fr * 0.42, horizonY);
  ctx.lineTo(fx, fy);
  ctx.lineTo(fx + fr * 0.42, horizonY);
  ctx.stroke();
  // Rotating spokes & lit cabins
  for (let s = 0; s < 16; s++) {
    const ang = (s / 16) * Math.PI * 2 + timeSec * 0.16;
    const cx = fx + Math.cos(ang) * fr;
    const cy = fy + Math.sin(ang) * fr;
    ctx.strokeStyle = `${c3}33`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = s % 2 === 0 ? '#fef3c7' : c3;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right district towers
  drawTower(w * 0.72, w * 0.055, h * 0.34, c3, 12);
  drawTower(w * 0.91, w * 0.065, h * 0.36, c4, 15);
  ctx.restore();

  // Layer 3: Iconic Marina Bay Sands 3-tower curved silhouette + SkyPark infinity deck
  ctx.save();
  ctx.translate(pan, 0);
  const mbsCenter = w * 0.5;
  const mbsTop = horizonY - h * 0.35;
  const mbsH = h * 0.35;
  const towerGap = w * 0.088;
  const tW = Math.max(18, w * 0.044);

  [-1, 0, 1].forEach((offset, idx) => {
    const cx = mbsCenter + offset * towerGap;
    ctx.save();
    // Slanted twin-wing silhouette characteristic of MBS
    ctx.beginPath();
    ctx.moveTo(cx - tW * 0.52, mbsTop);
    ctx.lineTo(cx + tW * 0.52, mbsTop);
    ctx.lineTo(cx + tW * 0.72, horizonY);
    ctx.lineTo(cx - tW * 0.85, horizonY);
    ctx.closePath();
    const mg = ctx.createLinearGradient(cx - tW, mbsTop, cx + tW, horizonY);
    mg.addColorStop(0, '#13284f');
    mg.addColorStop(0.55, '#0a162d');
    mg.addColorStop(1, '#040914');
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = `${c3}66`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing horizontal floor bands
    for (let fy2 = mbsTop + 14; fy2 < horizonY - 8; fy2 += 9) {
      const ratio = (fy2 - mbsTop) / mbsH;
      const lx = cx - tW * (0.4 + ratio * 0.25);
      const rw = tW * (0.8 + ratio * 0.45);
      const bright = hashSeed(idx * 91 + fy2) > 0.28;
      if (bright) {
        ctx.fillStyle = hashSeed(idx * 17 + fy2) > 0.75 ? '#fde68a' : c3;
        ctx.globalAlpha = 0.5 + 0.35 * Math.sin(timeSec * 0.7 + fy2 * 0.1);
        ctx.fillRect(lx, fy2, rw, 2.2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  });

  // Curved SkyPark boat deck connecting all 3 towers
  const deckW = w * 0.31;
  const deckH = Math.max(10, h * 0.028);
  const deckGrad = ctx.createLinearGradient(mbsCenter - deckW / 2, mbsTop - deckH, mbsCenter + deckW / 2, mbsTop);
  deckGrad.addColorStop(0, c4);
  deckGrad.addColorStop(0.5, '#f8fafc');
  deckGrad.addColorStop(1, c3);
  ctx.fillStyle = '#0f1f3d';
  ctx.beginPath();
  ctx.moveTo(mbsCenter - deckW * 0.52, mbsTop - deckH * 0.6);
  ctx.quadraticCurveTo(mbsCenter, mbsTop - deckH * 1.4, mbsCenter + deckW * 0.55, mbsTop - deckH * 0.9);
  ctx.lineTo(mbsCenter + deckW * 0.46, mbsTop + 4);
  ctx.lineTo(mbsCenter - deckW * 0.46, mbsTop + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = deckGrad;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Infinity pool glowing cyan line along SkyPark rim
  ctx.fillStyle = `${c3}ee`;
  ctx.fillRect(mbsCenter - deckW * 0.34, mbsTop - deckH * 0.48, deckW * 0.68, 2.5);

  // ArtScience Museum lotus silhouette to the left of MBS
  const lx = mbsCenter - w * 0.21;
  const ly = horizonY;
  ctx.fillStyle = '#e2e8f0';
  [-0.95, -0.5, -0.1, 0.32, 0.78].forEach((tilt, i) => {
    ctx.save();
    ctx.translate(lx, ly - 4);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-14, -h * (0.065 + (i % 2) * 0.025), 0, -h * (0.095 + (i % 2) * 0.025));
    ctx.quadraticCurveTo(14, -h * (0.065 + (i % 2) * 0.025), 6, 0);
    ctx.closePath();
    const pg = ctx.createLinearGradient(0, 0, 0, -h * 0.1);
    pg.addColorStop(0, '#1e3a6d');
    pg.addColorStop(0.7, '#cbd5e1');
    pg.addColorStop(1, '#ffffff');
    ctx.fillStyle = pg;
    ctx.globalAlpha = 0.86;
    ctx.fill();
    ctx.restore();
  });
  ctx.globalAlpha = 1;

  // Supertree Grove silhouettes flanking the bay (cleanly clear of the 3 MBS towers)
  const trees = [
    { x: w * 0.255, s: 0.72 },
    { x: w * 0.305, s: 0.94 },
    { x: w * 0.705, s: 0.88 },
  ];
  trees.forEach((tr, ti) => {
    const th = h * 0.2 * tr.s;
    const ty = horizonY - th;
    const crownW = 24 * tr.s;
    const waistW = 4.5 * tr.s;
    const baseW = 9.5 * tr.s;
    const glowCol = ti % 2 === 0 ? c4 : '#e879f9';

    // Flared concave trumpet silhouette
    ctx.fillStyle = '#09162e';
    ctx.beginPath();
    ctx.moveTo(tr.x - baseW, horizonY);
    ctx.quadraticCurveTo(tr.x - waistW, horizonY - th * 0.55, tr.x - crownW, ty);
    ctx.quadraticCurveTo(tr.x, ty + 7 * tr.s, tr.x + crownW, ty);
    ctx.quadraticCurveTo(tr.x + waistW, horizonY - th * 0.55, tr.x + baseW, horizonY);
    ctx.closePath();
    ctx.fill();

    // Vertical neon lattice ribs
    ctx.strokeStyle = glowCol;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tr.x, horizonY);
    ctx.lineTo(tr.x, ty + 4 * tr.s);
    ctx.stroke();

    // Illuminated canopy rim
    ctx.globalAlpha = 0.72 + 0.2 * Math.sin(timeSec * 1.8 + tr.x);
    ctx.strokeStyle = ti % 2 === 0 ? c4 : c3;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tr.x - crownW, ty);
    ctx.quadraticCurveTo(tr.x, ty + 8 * tr.s, tr.x + crownW, ty);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });

  // Futuristic Flying Vehicles / Spinner Light Trails
  for (let v = 0; v < 9; v++) {
    const dir = v % 2 === 0 ? 1 : -1;
    const laneY = h * (0.24 + hashSeed(v * 23) * 0.34);
    const vSpeed = (75 + (v % 4) * 42) * speed;
    const rawX = (hashSeed(v * 7) * w + timeSec * vSpeed * dir + w * 10) % (w + 180) - 90;
    const trailLen = 36 + (v % 3) * 28;
    const col = v % 3 === 0 ? c4 : c3;
    const tg = ctx.createLinearGradient(rawX, laneY, rawX - trailLen * dir, laneY);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.25, col);
    tg.addColorStop(1, 'transparent');
    ctx.strokeStyle = tg;
    ctx.lineWidth = v % 2 === 0 ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.moveTo(rawX, laneY);
    ctx.lineTo(rawX - trailLen * dir, laneY);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(rawX, laneY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Layer 4: Elevated Holo Bridge & Light-Rail train
  const bridgeY = horizonY - 8;
  ctx.fillStyle = '#071226';
  ctx.fillRect(0, bridgeY, w, 10);
  ctx.fillStyle = `${c3}66`;
  ctx.fillRect(0, bridgeY, w, 1.5);
  const trainX = ((timeSec * 150 * speed) % (w + 260)) - 130;
  const trainGrad = ctx.createLinearGradient(trainX - 80, bridgeY, trainX + 40, bridgeY);
  trainGrad.addColorStop(0, 'transparent');
  trainGrad.addColorStop(0.65, c3);
  trainGrad.addColorStop(1, '#ffffff');
  ctx.fillStyle = trainGrad;
  ctx.fillRect(trainX - 80, bridgeY - 2, 120, 4);

  // Layer 5: Shimmering Marina Bay Water & Mirror Reflections
  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  waterGrad.addColorStop(0, isSunrise ? '#3b1c45' : '#091d42');
  waterGrad.addColorStop(0.45, '#040d21');
  waterGrad.addColorStop(1, '#02050e');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Mirror light streaks from MBS, district towers, and Flyer
  const reflColumns = [
    { x: w * 0.08, col: '#60a5fa', spread: 24 },
    { x: w * 0.20, col: c3, spread: 22 },
    { x: w * 0.41, col: c3, spread: 34 },
    { x: w * 0.50, col: '#fde68a', spread: 40 },
    { x: w * 0.59, col: c4, spread: 36 },
    { x: w * 0.72, col: c3, spread: 24 },
    { x: w * 0.86, col: c4, spread: 32 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let ry = horizonY + 4; ry < h - 4; ry += 8) {
    const depth = (ry - horizonY) / (h - horizonY);
    const wave = Math.sin(ry * 0.16 + timeSec * 2.8) * (4 + depth * 14);
    reflColumns.forEach((rc) => {
      const rw = rc.spread * (0.45 + depth * 1.1) * (0.7 + 0.3 * Math.sin(ry * 0.3 - timeSec * 3.1 + rc.x));
      ctx.fillStyle = rc.col;
      ctx.globalAlpha = (1 - depth * 0.72) * 0.32;
      ctx.fillRect(rc.x + pan * 0.6 + wave - rw / 2, ry, rw, 3.8);
    });
  }
  ctx.restore();

  // Horizontal crisp waterline glow
  ctx.fillStyle = `${c3}aa`;
  ctx.fillRect(0, horizonY - 1, w, 2);

  // Atmospheric glowing mist particles / rain sparks
  for (let i = 0; i < Math.min(90, particleCount); i++) {
    const px = (hashSeed(i * 13.7) * w + Math.sin(timeSec * 0.6 + i) * 20 + w) % w;
    const py = (hashSeed(i * 5.9) * h - timeSec * (18 + (i % 6) * 8) * speed + h * 10) % h;
    const rad = 0.9 + (i % 3) * 0.9;
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(timeSec * 2.2 + i);
    ctx.fillStyle = i % 4 === 0 ? c4 : i % 2 === 0 ? c3 : '#e0f2fe';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCosmosScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: string[],
  timeSec: number,
  speed: number,
) {
  const [c0 = '#02040a', c1 = '#0a1230', c2 = '#2e1065', c3 = '#38bdf8', c4 = '#f43f5e'] = palette;
  drawSkyAndStars(ctx, w, h, c0, c1, c2, c3, c4, timeSec, h, true);

  // Warp star streaks
  for (let i = 0; i < 65; i++) {
    const ang = hashSeed(i * 4.1) * Math.PI * 2;
    const dist = ((hashSeed(i * 8.3) * 600 + timeSec * 120 * speed) % (Math.max(w, h) * 0.72)) + 24;
    const x1 = w / 2 + Math.cos(ang) * dist;
    const y1 = h / 2 + Math.sin(ang) * dist;
    const len = 6 + dist * 0.045;
    ctx.strokeStyle = i % 3 === 0 ? c3 : '#e2e8f0';
    ctx.globalAlpha = Math.min(0.85, dist / 240);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(ang) * len, y1 - Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Ringed planet hero
  const px = w * 0.56;
  const py = h * 0.48;
  const pr = Math.min(w, h) * 0.17;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.26);
  ctx.strokeStyle = `${c3}66`;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.ellipse(0, 0, pr * 2.1, pr * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const pGrad = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
  pGrad.addColorStop(0, '#e0f2fe');
  pGrad.addColorStop(0.35, c3);
  pGrad.addColorStop(0.75, c2);
  pGrad.addColorStop(1, '#020617');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.26);
  ctx.strokeStyle = `${c4}99`;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(0, 0, pr * 2.1, pr * 0.42, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawAuroraScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: string[],
  timeSec: number,
) {
  const [c0 = '#020813', c1 = '#062038', c2 = '#0f3c52', c3 = '#34d399', c4 = '#38bdf8'] = palette;
  const horizonY = h * 0.7;
  drawSkyAndStars(ctx, w, h, c0, c1, c2, c3, c4, timeSec, horizonY, true);

  // Flowing aurora curtains
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let band = 0; band < 4; band++) {
    ctx.beginPath();
    const baseY = h * (0.24 + band * 0.08);
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= w; x += 18) {
      const y = baseY + Math.sin(x * 0.008 + timeSec * (0.8 + band * 0.18) + band * 1.6) * (h * 0.065);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, baseY + h * 0.24);
    ctx.lineTo(0, baseY + h * 0.24);
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, baseY - 20, 0, baseY + h * 0.24);
    const col = band % 2 === 0 ? c3 : c4;
    ag.addColorStop(0, 'transparent');
    ag.addColorStop(0.3, `${col}55`);
    ag.addColorStop(1, 'transparent');
    ctx.fillStyle = ag;
    ctx.fill();
  }
  ctx.restore();

  // Layered mountain ridges
  const layers = [
    { base: h * 0.62, amp: h * 0.14, col: '#0b1e33', freq: 0.0045 },
    { base: h * 0.69, amp: h * 0.11, col: '#061322', freq: 0.0068 },
    { base: h * 0.77, amp: h * 0.08, col: '#030912', freq: 0.0095 },
  ];
  layers.forEach((l, li) => {
    ctx.fillStyle = l.col;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) {
      const ridge =
        Math.abs(Math.sin(x * l.freq + li * 2.1)) * l.amp +
        Math.sin(x * l.freq * 2.7 + li) * (l.amp * 0.25);
      ctx.lineTo(x, l.base - ridge);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  });

  // Lake reflection glow
  const lg = ctx.createLinearGradient(0, horizonY + 12, 0, h);
  lg.addColorStop(0, `${c3}30`);
  lg.addColorStop(1, '#02060e');
  ctx.fillStyle = lg;
  ctx.fillRect(0, horizonY + 12, w, h - horizonY);
}

function drawOceanScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: string[],
  timeSec: number,
) {
  const [c0 = '#031226', c1 = '#0b325c', c2 = '#0e7490', c3 = '#38bdf8', c4 = '#fb923c'] = palette;
  const horizonY = h * 0.48;
  drawSkyAndStars(ctx, w, h, c0, c1, c2, c3, c4, timeSec, horizonY, false);

  // Sun / moon glow path
  const sx = w * 0.52;
  const sy = horizonY - h * 0.06;
  const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, w * 0.26);
  sg.addColorStop(0, '#fef3c7ee');
  sg.addColorStop(0.25, `${c4}66`);
  sg.addColorStop(1, 'transparent');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, w * 0.26, 0, Math.PI * 2);
  ctx.fill();

  // Animated rolling ocean waves
  for (let r = 0; r < 8; r++) {
    const t = r / 7;
    const baseY = horizonY + t * (h - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) {
      const y = baseY + Math.sin(x * (0.008 + t * 0.006) + timeSec * (1.2 + t * 1.1) + r) * (6 + t * 18);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, baseY - 20, 0, h);
    wg.addColorStop(0, r % 2 === 0 ? `${c3}aa` : `${c2}cc`);
    wg.addColorStop(1, '#020b1a');
    ctx.fillStyle = wg;
    ctx.fill();
  }
}

export function drawMotionFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: MotionSceneSpec,
  progress: number,
  timeSec: number,
) {
  const effectiveTheme = resolveMotionTheme(scene.prompt || scene.title, scene.theme);
  const palette = scene.palette?.length >= 4
    ? scene.palette
    : ['#030612', '#091d42', '#173873', '#38bdf8', '#f43f5e'];
  const c3 = palette[3] || '#38bdf8';

  ctx.save();
  // Smooth cinematic Ken Burns zoom
  const zoom = scene.cameraZoom ? 1 + 0.055 * Math.sin(progress * Math.PI) : 1;
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);

  if (effectiveTheme === 'cosmos') {
    drawCosmosScene(ctx, w, h, palette, timeSec, scene.speed || 1);
  } else if (effectiveTheme === 'aurora') {
    drawAuroraScene(ctx, w, h, palette, timeSec);
  } else if (effectiveTheme === 'ocean') {
    drawOceanScene(ctx, w, h, palette, timeSec);
  } else if (effectiveTheme === 'sunrise') {
    drawFuturisticSingaporeCity(ctx, w, h, palette, timeSec, progress, scene.speed || 1, scene.particleCount || 70, true);
  } else {
    drawFuturisticSingaporeCity(ctx, w, h, palette, timeSec, progress, scene.speed || 1, scene.particleCount || 70, false);
  }
  ctx.restore();

  // Subtle cinematic vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(2, 5, 14, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  if (scene.showText === false) return;

  // Cinematic typography anchored clearly in upper sky (never overlapping the skyline landmarks)
  const titleAlpha = Math.min(1, progress * 4.5);
  ctx.save();
  ctx.globalAlpha = titleAlpha;
  ctx.textAlign = 'center';
  const titleY = h * 0.16;
  const subY = titleY + Math.max(22, Math.round(h * 0.056));
  const titleSize = Math.max(22, Math.round(w * 0.048));
  ctx.font = `800 ${titleSize}px "Space Grotesk", "Noto Sans Devanagari", system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillText(scene.title, w / 2, titleY + 3, w * 0.9);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(scene.title, w / 2, titleY, w * 0.9);

  ctx.fillStyle = '#e2e8f0';
  const subSize = Math.max(12, Math.round(w * 0.02));
  ctx.font = `500 ${subSize}px "Noto Sans Devanagari", system-ui, sans-serif`;
  ctx.fillText(scene.subtitle, w / 2, subY, w * 0.86);

  // Bottom timed caption bar
  const activeCaption = [...(scene.captions || [])].reverse().find((cap) => progress >= cap.at);
  if (activeCaption?.text) {
    const capY = h * 0.88;
    const capSize = Math.max(11, Math.round(w * 0.0185));
    ctx.font = `600 ${capSize}px "Noto Sans Devanagari", system-ui, sans-serif`;
    const tw = Math.min(w * 0.86, ctx.measureText(activeCaption.text).width + 38);
    ctx.fillStyle = 'rgba(3, 7, 18, 0.72)';
    ctx.strokeStyle = `${c3}aa`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(w / 2 - tw / 2, capY - capSize * 1.15, tw, capSize * 2.15, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(activeCaption.text, w / 2, capY + capSize * 0.28, tw - 24);
  }

  // Watermark
  ctx.textAlign = 'right';
  ctx.font = `600 ${Math.max(10, Math.round(w * 0.012))}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(203, 213, 225, 0.62)';
  ctx.fillText('Singapore AI · ApexNova Games', w - 16, h - 12);
  ctx.restore();
}
