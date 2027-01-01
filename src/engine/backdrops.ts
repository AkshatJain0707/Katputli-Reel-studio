import type { BackdropId, BackdropPatternId, CustomBackdropConfig } from '../types.ts';
import { mulberry32 } from './math.ts';

export const BACKGROUND_THEME_PRESETS: Array<{
  id: string;
  label: string;
  config: CustomBackdropConfig;
}> = [
  {
    id: 'royal_haveli',
    label: 'Royal Haveli',
    config: {
      enabled: true,
      skyTop: '#1D2B4F',
      skyMid: '#B65D3B',
      skyBottom: '#E89B4D',
      floorColor: '#5B2B17',
      accentColor: '#F4C578',
      curtainColor: '#7D1924',
      showCurtains: true,
      showToran: true,
      showFairyLights: false,
      showSpotlight: true,
      showMotes: true,
      pattern: 'jaali_arches',
      glowIntensity: 0.72,
      customImageDim: 0.25,
    },
  },
  {
    id: 'pink_city_night',
    label: 'Pink City Night',
    config: {
      enabled: true,
      skyTop: '#140F2D',
      skyMid: '#6E2447',
      skyBottom: '#C94B63',
      floorColor: '#2B1325',
      accentColor: '#FFD166',
      curtainColor: '#5E1131',
      showCurtains: false,
      showToran: true,
      showFairyLights: true,
      showSpotlight: true,
      showMotes: true,
      pattern: 'jharokha',
      glowIntensity: 0.75,
      customImageDim: 0.25,
    },
  },
  {
    id: 'mela_carnival',
    label: 'Mela Carnival',
    config: {
      enabled: true,
      skyTop: '#3C0E23',
      skyMid: '#A6283B',
      skyBottom: '#E85D04',
      floorColor: '#3B1822',
      accentColor: '#FFE066',
      curtainColor: '#9B112B',
      showCurtains: true,
      showToran: true,
      showFairyLights: true,
      showSpotlight: true,
      showMotes: true,
      pattern: 'mela_stripes',
      glowIntensity: 0.85,
      customImageDim: 0.25,
    },
  },
  {
    id: 'monsoon_peacock',
    label: 'Peacock Court',
    config: {
      enabled: true,
      skyTop: '#0B253A',
      skyMid: '#115E6E',
      skyBottom: '#1F9E89',
      floorColor: '#0D2B36',
      accentColor: '#FDE047',
      curtainColor: '#0F4C5C',
      showCurtains: true,
      showToran: false,
      showFairyLights: true,
      showSpotlight: true,
      showMotes: true,
      pattern: 'polka_mandala',
      glowIntensity: 0.65,
      customImageDim: 0.25,
    },
  },
  {
    id: 'sunset_rooftop',
    label: 'Sunset Terrace',
    config: {
      enabled: true,
      skyTop: '#2E1A47',
      skyMid: '#D1495B',
      skyBottom: '#F79D65',
      floorColor: '#3D2228',
      accentColor: '#FFE8A3',
      curtainColor: '#721E36',
      showCurtains: false,
      showToran: false,
      showFairyLights: true,
      showSpotlight: true,
      showMotes: true,
      pattern: 'starfield',
      glowIntensity: 0.68,
      customImageDim: 0.25,
    },
  },
  {
    id: 'comedy_club',
    label: 'Comedy Club',
    config: {
      enabled: true,
      skyTop: '#160B24',
      skyMid: '#2D1445',
      skyBottom: '#5E1742',
      floorColor: '#1B1026',
      accentColor: '#FF5D8F',
      curtainColor: '#4A0E2E',
      showCurtains: true,
      showToran: false,
      showFairyLights: false,
      showSpotlight: true,
      showMotes: true,
      pattern: 'brick_courtyard',
      glowIntensity: 0.88,
      customImageDim: 0.25,
    },
  },
  {
    id: 'village_chaupal',
    label: 'Desi Chaupal',
    config: {
      enabled: true,
      skyTop: '#1B3A4B',
      skyMid: '#7F4F24',
      skyBottom: '#C08552',
      floorColor: '#432818',
      accentColor: '#F4A21B',
      curtainColor: '#6F1D1B',
      showCurtains: false,
      showToran: true,
      showFairyLights: true,
      showSpotlight: true,
      showMotes: true,
      pattern: 'jaali_arches',
      glowIntensity: 0.62,
      customImageDim: 0.25,
    },
  },
  {
    id: 'roast_arena',
    label: 'Roast Showdown',
    config: {
      enabled: true,
      skyTop: '#1A0710',
      skyMid: '#6E1423',
      skyBottom: '#B23A48',
      floorColor: '#1F0C13',
      accentColor: '#FACC15',
      curtainColor: '#590D22',
      showCurtains: true,
      showToran: false,
      showFairyLights: false,
      showSpotlight: true,
      showMotes: true,
      pattern: 'speed_rays',
      glowIntensity: 0.92,
      customImageDim: 0.25,
    },
  },
];

export const BACKDROP_PATTERN_OPTIONS: Array<{ id: BackdropPatternId; label: string }> = [
  { id: 'jaali_arches', label: 'Jaali Arches' },
  { id: 'jharokha', label: 'Jharokha Windows' },
  { id: 'mela_stripes', label: 'Mela Stripes' },
  { id: 'polka_mandala', label: 'Royal Mandala' },
  { id: 'starfield', label: 'Starry Moon' },
  { id: 'brick_courtyard', label: 'Brick Wall' },
  { id: 'chalk_grid', label: 'Chalk Grid' },
  { id: 'speed_rays', label: 'Comic Rays' },
  { id: 'none', label: 'Clean Gradient' },
];

function drawScallopedArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  width: number,
  height: number,
  fill: string,
  stroke?: string,
) {
  const hw = width / 2;
  const archBaseY = topY + height * 0.36;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - hw, topY + height);
  ctx.lineTo(cx - hw, archBaseY);

  // Left scallop curve up to apex
  const lobes = 5;
  for (let i = 0; i < lobes; i++) {
    const t0 = i / lobes;
    const t1 = (i + 1) / lobes;
    const x0 = cx - hw + hw * t0;
    const x1 = cx - hw + hw * t1;
    const y0 = archBaseY - Math.pow(t0, 0.72) * (archBaseY - topY);
    const y1 = archBaseY - Math.pow(t1, 0.72) * (archBaseY - topY);
    const mx = (x0 + x1) / 2 - 14;
    const my = (y0 + y1) / 2 - 22;
    ctx.quadraticCurveTo(mx, my, x1, y1);
  }
  // Right scallop curve down from apex
  for (let i = 0; i < lobes; i++) {
    const t0 = i / lobes;
    const t1 = (i + 1) / lobes;
    const x0 = cx + hw * t0;
    const x1 = cx + hw * t1;
    const y0 = topY + Math.pow(t0, 1.38) * (archBaseY - topY);
    const y1 = topY + Math.pow(t1, 1.38) * (archBaseY - topY);
    const mx = (x0 + x1) / 2 + 14;
    const my = (y0 + y1) / 2 - 22;
    ctx.quadraticCurveTo(mx, my, x1, y1);
  }

  ctx.lineTo(cx + hw, topY + height);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMarigoldToran(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  t: number,
  parallaxX: number,
) {
  ctx.save();
  const segments = 4;
  const segW = w / segments;
  for (let s = -1; s <= segments; s++) {
    const x0 = s * segW + parallaxX * 0.25;
    const x1 = x0 + segW;
    const sway = Math.sin(t * 2.1 + s * 1.4) * 6;
    const midY = y + 48 + sway;

    ctx.strokeStyle = '#3C6E47';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo((x0 + x1) / 2, midY, x1, y);
    ctx.stroke();

    const beads = 8;
    for (let i = 1; i < beads; i++) {
      const u = i / beads;
      const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * ((x0 + x1) / 2) + u * u * x1;
      const by = (1 - u) * (1 - u) * y + 2 * (1 - u) * u * midY + u * u * y;

      // Mango leaf behind flower
      if (i % 2 === 1) {
        ctx.fillStyle = '#2E6F40';
        ctx.beginPath();
        ctx.moveTo(bx - 11, by);
        ctx.quadraticCurveTo(bx, by + 34, bx + 11, by);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = i % 2 === 0 ? '#F4A21B' : '#E55A1C';
      ctx.beginPath();
      ctx.arc(bx, by + 6, i % 2 === 0 ? 13 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(bx - 2, by + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFloatingMotes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  seed: number,
  color: string,
  count = 28,
) {
  const rnd = mulberry32(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const bx = rnd() * w;
    const by = rnd() * h;
    const r = 2 + rnd() * 5.5;
    const speed = 14 + rnd() * 26;
    const phase = rnd() * Math.PI * 2;
    const px = (bx + Math.sin(t * 0.7 + phase) * 32 + w) % w;
    const py = (by - t * speed + h * 10) % h;
    const alpha = 0.16 + 0.28 * (Math.sin(t * 1.9 + phase) * 0.5 + 0.5);
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFairyLightString(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  t: number,
  accent: string,
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20, 16, 18, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.quadraticCurveTo(w / 2, y + 86, w, y - 4);
  ctx.stroke();
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const bx = u * w;
    const by = (1 - u) * (1 - u) * y + 2 * (1 - u) * u * (y + 86) + u * u * (y - 4);
    const pulse = 0.72 + 0.28 * Math.sin(t * 3.4 + i * 0.9);
    const glow = ctx.createRadialGradient(bx, by + 12, 2, bx, by + 12, 48 * pulse);
    glow.addColorStop(0, accent);
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by + 12, 48 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFF9DF';
    ctx.beginPath();
    ctx.arc(bx, by + 12, 8.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDesignerCurtains(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  curtainColor: string,
  accentColor: string,
) {
  const drawSide = (side: -1 | 1) => {
    const baseX = side === -1 ? 0 : w;
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const cw = 52;
      const offset = side * (i * 34);
      const sway = Math.sin(t * 1.45 + i) * 6;
      ctx.fillStyle = curtainColor;
      ctx.beginPath();
      ctx.moveTo(baseX + offset, 0);
      ctx.lineTo(baseX + offset + side * cw, 0);
      ctx.quadraticCurveTo(baseX + offset + side * cw + sway, h * 0.48, baseX + offset + side * cw * 0.82, h * 0.76);
      ctx.lineTo(baseX + offset, h * 0.76);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.fill();
    }
    ctx.restore();
  };
  drawSide(-1);
  drawSide(1);

  // Scalloped valance drape at top
  ctx.save();
  ctx.fillStyle = curtainColor;
  ctx.fillRect(0, 0, w, 170);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 180) {
    ctx.moveTo(x, 170);
    ctx.quadraticCurveTo(x + 90, 224, x + 180, 170);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawCustomBackdrop(
  ctx: CanvasRenderingContext2D,
  cfg: CustomBackdropConfig,
  w: number,
  h: number,
  t: number,
  camOffsetX: number,
  seed: number,
  customImg?: HTMLImageElement | null,
) {
  const px = -camOffsetX * 0.22;

  // Base gradient wall
  const bg = ctx.createLinearGradient(0, 0, 0, h * 0.76);
  bg.addColorStop(0, cfg.skyTop || '#1D2B4F');
  bg.addColorStop(0.54, cfg.skyMid || '#B65D3B');
  bg.addColorStop(1, cfg.skyBottom || '#E89B4D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Optional uploaded background image drawn full-bleed cover-fit behind stage accents
  if (customImg && customImg.complete && customImg.naturalWidth > 0) {
    const imgRatio = customImg.naturalWidth / customImg.naturalHeight;
    const stageRatio = w / h;
    let dw = w;
    let dh = h;
    let dx = 0;
    let dy = 0;
    if (imgRatio > stageRatio) {
      dh = h;
      dw = h * imgRatio;
      dx = (w - dw) / 2;
    } else {
      dw = w;
      dh = w / imgRatio;
      dy = (h - dh) / 2;
    }
    ctx.drawImage(customImg, dx + px * 0.2, dy, dw, dh);
    const dim = Math.max(0, Math.min(0.85, cfg.customImageDim ?? 0.25));
    if (dim > 0) {
      ctx.fillStyle = `rgba(12, 8, 12, ${dim})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    // Architectural / festive backdrop pattern
    if (cfg.pattern === 'jaali_arches') {
      drawScallopedArch(ctx, w * 0.5 + px, h * 0.22, 680, 820, 'rgba(0,0,0,0.28)', cfg.accentColor);
      drawScallopedArch(ctx, w * 0.5 + px, h * 0.3, 500, 700, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, h * 0.14, 96, h * 0.6);
      ctx.fillRect(w - 96, h * 0.14, 96, h * 0.6);
    } else if (cfg.pattern === 'jharokha') {
      drawScallopedArch(ctx, w * 0.2 + px * 0.7, h * 0.32, 230, 420, 'rgba(0,0,0,0.26)', cfg.accentColor);
      drawScallopedArch(ctx, w * 0.8 + px * 0.7, h * 0.32, 230, 420, 'rgba(0,0,0,0.26)', cfg.accentColor);
      drawScallopedArch(ctx, w * 0.5 + px * 0.9, h * 0.26, 360, 500, 'rgba(0,0,0,0.2)', cfg.accentColor);
    } else if (cfg.pattern === 'mela_stripes') {
      const stripeW = 90;
      for (let i = -2; i < Math.ceil(w / stripeW) + 3; i++) {
        const sx = i * stripeW + px * 0.4;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + stripeW, 0);
        ctx.lineTo(sx + stripeW - 14, 320);
        ctx.quadraticCurveTo(sx + stripeW / 2 - 14, 355, sx - 14, 320);
        ctx.closePath();
        ctx.fill();
      }
      drawScallopedArch(ctx, w * 0.5 + px * 0.6, h * 0.29, 540, 680, 'rgba(0,0,0,0.18)', cfg.accentColor);
    } else if (cfg.pattern === 'polka_mandala') {
      ctx.save();
      ctx.translate(w / 2 + px * 0.3, h * 0.44);
      ctx.rotate(t * 0.1);
      ctx.strokeStyle = cfg.accentColor;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 4;
      for (let r = 130; r <= 420; r += 90) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 260, Math.sin(a) * 260, 44, 18, a, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (cfg.pattern === 'starfield') {
      const rnd = mulberry32(seed + 41);
      for (let i = 0; i < 72; i++) {
        const sx = rnd() * w;
        const sy = rnd() * h * 0.58;
        const sr = 1.5 + rnd() * 3.8;
        const tw = 0.35 + 0.65 * (Math.sin(t * (1.8 + rnd() * 2) + i) * 0.5 + 0.5);
        ctx.fillStyle = `rgba(255, 247, 214, ${tw.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      const mx = w * 0.5 + px * 0.35;
      const my = 450;
      ctx.fillStyle = cfg.accentColor;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(mx, my, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (cfg.pattern === 'brick_courtyard') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 3;
      const bh = 58;
      const bw = 128;
      for (let row = 0; row < 24; row++) {
        const y = row * bh;
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col < 10; col++) {
          ctx.strokeRect(col * bw + off + px * 0.3, y, bw, bh);
        }
      }
      ctx.restore();
    } else if (cfg.pattern === 'chalk_grid') {
      ctx.save();
      ctx.strokeStyle = cfg.accentColor;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 2;
      for (let x = ((px * 0.4) % 72); x < w; x += 72) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h * 0.72);
        ctx.stroke();
      }
      for (let y = 0; y < h * 0.72; y += 72) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (cfg.pattern === 'speed_rays') {
      ctx.save();
      ctx.translate(w / 2, h * 0.45);
      ctx.rotate(t * 0.16);
      for (let i = 0; i < 18; i++) {
        ctx.rotate(Math.PI / 9);
        ctx.fillStyle = i % 2 === 0 ? cfg.accentColor : '#FFFFFF';
        ctx.globalAlpha = i % 2 === 0 ? 0.16 : 0.06;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-92, -1350);
        ctx.lineTo(92, -1350);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Center warm glow / spotlight
  if (cfg.showSpotlight && cfg.glowIntensity > 0.02) {
    const spot = ctx.createRadialGradient(w * 0.5 + px * 0.25, h * 0.42, 40, w * 0.5 + px * 0.25, h * 0.42, 620);
    spot.addColorStop(0, cfg.accentColor);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.42 * cfg.glowIntensity;
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Stage floor with perspective tile lines
  const floor = ctx.createLinearGradient(0, h * 0.68, 0, h);
  floor.addColorStop(0, cfg.floorColor || '#4A2817');
  floor.addColorStop(1, '#140C0D');
  ctx.fillStyle = floor;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);
  ctx.strokeStyle = cfg.accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.lineTo(w, h * 0.68);
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = cfg.accentColor;
  ctx.globalAlpha = 0.15;
  ctx.lineWidth = 2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * 95 + px * 0.5, h * 0.68);
    ctx.lineTo(w / 2 + i * 260 + px, h);
    ctx.stroke();
  }
  ctx.restore();

  if (cfg.showCurtains) {
    drawDesignerCurtains(ctx, w, h, t, cfg.curtainColor || '#7D1924', cfg.accentColor || '#E09F3E');
  }
  if (cfg.showFairyLights) {
    drawFairyLightString(ctx, w, 245, t, cfg.accentColor || '#FFE08A');
  }
  if (cfg.showToran) {
    drawMarigoldToran(ctx, w, cfg.showCurtains ? 175 : 210, t, px);
  }
  if (cfg.showMotes) {
    drawFloatingMotes(ctx, w, h, t, seed + 17, cfg.accentColor || '#FFE39F', 28);
  }
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  backdrop: BackdropId,
  w: number,
  h: number,
  t: number,
  camOffsetX: number,
  seed: number,
  customBackdrop?: CustomBackdropConfig,
  customImg?: HTMLImageElement | null,
) {
  if (customBackdrop?.enabled) {
    drawCustomBackdrop(ctx, customBackdrop, w, h, t, camOffsetX, seed, customImg);
    return;
  }
  const px = -camOffsetX * 0.22;

  if (backdrop === 'haveli') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1D2B4F');
    sky.addColorStop(0.45, '#B65D3B');
    sky.addColorStop(0.75, '#E89B4D');
    sky.addColorStop(1, '#4A2116');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm sun glow
    const sun = ctx.createRadialGradient(w * 0.5 + px * 0.4, h * 0.34, 20, w * 0.5 + px * 0.4, h * 0.34, 480);
    sun.addColorStop(0, 'rgba(255, 226, 150, 0.85)');
    sun.addColorStop(0.4, 'rgba(244, 158, 76, 0.32)');
    sun.addColorStop(1, 'rgba(244, 158, 76, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Haveli sandstone rear courtyard
    ctx.fillStyle = '#C97B4B';
    ctx.fillRect(0, h * 0.42, w, h * 0.35);
    drawScallopedArch(ctx, w * 0.5 + px, h * 0.22, 660, 820, '#8A3E24', '#F4C578');
    drawScallopedArch(ctx, w * 0.5 + px, h * 0.29, 520, 720, '#3D1D1A');

    // Side pillars
    ctx.fillStyle = '#9D4F2E';
    ctx.fillRect(0, h * 0.14, 120, h * 0.72);
    ctx.fillRect(w - 120, h * 0.14, 120, h * 0.72);
    ctx.fillStyle = '#E5B267';
    ctx.fillRect(114, h * 0.14, 8, h * 0.72);
    ctx.fillRect(w - 122, h * 0.14, 8, h * 0.72);

    // Courtyard floor
    const floor = ctx.createLinearGradient(0, h * 0.68, 0, h);
    floor.addColorStop(0, '#6F341D');
    floor.addColorStop(1, '#2D140C');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Subtle geometric sandstone tiles
    ctx.strokeStyle = 'rgba(244,197,120,0.16)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 95 + px * 0.5, h * 0.68);
      ctx.lineTo(w / 2 + i * 260 + px, h);
      ctx.stroke();
    }
    drawMarigoldToran(ctx, w, 175, t, px);
    drawFloatingMotes(ctx, w, h, t, seed + 1, '#FFE39F', 26);
    return;
  }

  if (backdrop === 'bazaar') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4E1A2D');
    bg.addColorStop(0.5, '#A2353E');
    bg.addColorStop(1, '#2B0E17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Striped Jaipur market awning
    const stripeW = 90;
    const awningH = 310;
    for (let i = -2; i < Math.ceil(w / stripeW) + 3; i++) {
      const sx = i * stripeW + px * 0.4;
      ctx.fillStyle = i % 2 === 0 ? '#E63946' : '#FDF0D5';
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + stripeW, 0);
      ctx.lineTo(sx + stripeW - 14, awningH);
      ctx.quadraticCurveTo(sx + stripeW / 2 - 14, awningH + 34, sx - 14, awningH);
      ctx.closePath();
      ctx.fill();
    }

    // Distant pink city domes
    ctx.fillStyle = '#D96B6B';
    ctx.fillRect(0, h * 0.44, w, h * 0.28);
    drawScallopedArch(ctx, w * 0.22 + px * 0.7, h * 0.34, 240, 380, '#B54853', '#F9C784');
    drawScallopedArch(ctx, w * 0.78 + px * 0.7, h * 0.34, 240, 380, '#B54853', '#F9C784');
    drawScallopedArch(ctx, w * 0.5 + px * 0.9, h * 0.3, 310, 440, '#8E2D38', '#FFD166');

    // Hanging lanterns
    const lanternXs = [150, 360, 720, 930];
    lanternXs.forEach((lx, i) => {
      const sway = Math.sin(t * 2.4 + i) * 10;
      const x = lx + px * 0.5 + sway;
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx + px * 0.5, 290);
      ctx.lineTo(x, 420 + (i % 2) * 35);
      ctx.stroke();

      const ly = 445 + (i % 2) * 35;
      const glow = ctx.createRadialGradient(x, ly, 4, x, ly, 75);
      glow.addColorStop(0, 'rgba(255,214,102,0.85)');
      glow.addColorStop(1, 'rgba(255,159,28,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, ly, 75, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = i % 2 === 0 ? '#FF9F1C' : '#F72585';
      ctx.fillRect(x - 16, ly - 24, 32, 48);
      ctx.strokeStyle = '#FFE08A';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 16, ly - 24, 32, 48);
    });

    // Cobblestone bazaar ground
    ctx.fillStyle = '#3B1822';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    drawMarigoldToran(ctx, w, 285, t, px);
    drawFloatingMotes(ctx, w, h, t, seed + 2, '#FFD166', 24);
    return;
  }

  if (backdrop === 'classroom') {
    // Warm cream & dark green chalkboard classroom
    ctx.fillStyle = '#1E2D24';
    ctx.fillRect(0, 0, w, h);

    // Subtle wall tone above and below chalkboard
    ctx.fillStyle = '#2B2118';
    ctx.fillRect(0, 0, w, 260);
    ctx.fillRect(0, h * 0.66, w, h * 0.34);

    // Wooden chalkboard frame
    ctx.fillStyle = '#1F4B38';
    ctx.fillRect(54, 240, w - 108, h * 0.41);
    ctx.strokeStyle = '#9B6B3B';
    ctx.lineWidth = 22;
    ctx.strokeRect(54, 240, w - 108, h * 0.41);

    // Subtle chalk grid & playful doodles
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 241, 235, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.font = '600 32px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(255, 246, 214, 0.22)';
    const notes = ['a² + b² = c²', 'F = m × a', 'GST = 18%', 'E = mc²', 'π = 3.14159', 'ROI = ?'];
    notes.forEach((n, idx) => {
      const nx = 110 + ((idx % 2) * 520) + Math.sin(idx * 2) * 30 + px * 0.3;
      const ny = 360 + Math.floor(idx / 2) * 200;
      ctx.fillText(n, nx, ny);
    });
    // Chalk circle diagram
    ctx.beginPath();
    ctx.arc(w * 0.5 + px * 0.3, 690, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 140 + px * 0.3, 690);
    ctx.lineTo(w * 0.5 + 140 + px * 0.3, 690);
    ctx.stroke();
    ctx.restore();

    // Wooden teacher desk ledge
    ctx.fillStyle = '#5E3A1E';
    ctx.fillRect(0, h * 0.65, w, 34);
    drawFloatingMotes(ctx, w, h, t, seed + 3, '#FFF8E6', 18);
    return;
  }

  if (backdrop === 'chai_tapri') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1B2030');
    bg.addColorStop(0.55, '#59331E');
    bg.addColorStop(1, '#24140B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Corrugated tin shed roof
    ctx.fillStyle = '#333C4A';
    ctx.fillRect(0, 0, w, 240);
    ctx.fillStyle = '#475569';
    for (let x = 0; x < w; x += 48) {
      ctx.fillRect(x, 0, 22, 240);
    }

    // Fairy bulb string lights
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.quadraticCurveTo(w / 2, 340, w, 255);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const bx = u * w;
      const by = (1 - u) * (1 - u) * 260 + 2 * (1 - u) * u * 340 + u * u * 255;
      const pulse = 0.7 + 0.3 * Math.sin(t * 3 + i * 0.9);
      const glow = ctx.createRadialGradient(bx, by + 12, 2, bx, by + 12, 54 * pulse);
      glow.addColorStop(0, 'rgba(255, 224, 130, 0.9)');
      glow.addColorStop(1, 'rgba(255, 165, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bx, by + 12, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF3C4';
      ctx.beginPath();
      ctx.arc(bx, by + 12, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm brick wall
    ctx.fillStyle = '#6E3B23';
    ctx.fillRect(0, 340, w, h * 0.36);

    // Rising kettle steam ribbons
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const sx = w * 0.5 + (i - 1.5) * 42 + px * 0.4;
      ctx.strokeStyle = 'rgba(255, 245, 225, 0.22)';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, h * 0.68);
      ctx.bezierCurveTo(
        sx + Math.sin(t * 2 + i) * 38,
        h * 0.56,
        sx - Math.cos(t * 1.8 + i) * 44,
        h * 0.44,
        sx + Math.sin(t * 1.5 + i * 2) * 32,
        h * 0.32,
      );
      ctx.stroke();
    }
    ctx.restore();

    // Tapri counter
    ctx.fillStyle = '#3B2314';
    ctx.fillRect(0, h * 0.67, w, h * 0.33);
    ctx.fillStyle = '#A46434';
    ctx.fillRect(0, h * 0.67, w, 24);
    drawMarigoldToran(ctx, w, 225, t, px);
    drawFloatingMotes(ctx, w, h, t, seed + 4, '#FFD166', 22);
    return;
  }

  if (backdrop === 'desert_night') {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#0D1024');
    sky.addColorStop(0.55, '#1F2250');
    sky.addColorStop(1, '#5B3A63');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    const rnd = mulberry32(seed + 99);
    for (let i = 0; i < 65; i++) {
      const sx = rnd() * w;
      const sy = rnd() * h * 0.55;
      const sr = 1.5 + rnd() * 3.5;
      const tw = 0.35 + 0.65 * (Math.sin(t * (1.8 + rnd() * 2.5) + i) * 0.5 + 0.5);
      ctx.fillStyle = `rgba(255, 247, 214, ${tw})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Full golden Thar moon
    const mx = w * 0.5 + px * 0.35;
    const my = 460;
    const mGlow = ctx.createRadialGradient(mx, my, 40, mx, my, 360);
    mGlow.addColorStop(0, 'rgba(255, 232, 163, 0.95)');
    mGlow.addColorStop(0.38, 'rgba(244, 180, 90, 0.25)');
    mGlow.addColorStop(1, 'rgba(244, 180, 90, 0)');
    ctx.fillStyle = mGlow;
    ctx.beginPath();
    ctx.arc(mx, my, 360, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE8A3';
    ctx.beginPath();
    ctx.arc(mx, my, 128, 0, Math.PI * 2);
    ctx.fill();

    // Rolling sand dunes
    ctx.fillStyle = '#3C2748';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.28 + px * 0.5, h * 0.52, w * 0.62 + px * 0.5, h * 0.63);
    ctx.quadraticCurveTo(w * 0.85 + px * 0.5, h * 0.68, w, h * 0.58);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#25192F';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.35 + px, h * 0.64, w * 0.7 + px, h * 0.73);
    ctx.quadraticCurveTo(w * 0.9 + px, h * 0.76, w, h * 0.69);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    drawFloatingMotes(ctx, w, h, t, seed + 5, '#FFE8A3', 24);
    return;
  }

  if (backdrop === 'science_lab') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0C1E2E');
    bg.addColorStop(0.58, '#14364E');
    bg.addColorStop(1, '#0A1722');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Hex / blueprint grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 2;
    const step = 72;
    for (let x = ((px * 0.4) % step); x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.72);
      ctx.stroke();
    }
    for (let y = 0; y < h * 0.72; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Glowing atomic orbital rings
    ctx.save();
    ctx.translate(w / 2 + px * 0.3, 620);
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3 + t * 0.28 * (i % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = i === 1 ? 'rgba(250, 204, 21, 0.32)' : 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 290, 96, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ea = t * 1.9 + i * 2.1;
      ctx.fillStyle = i === 1 ? '#FACC15' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(Math.cos(ea) * 290, Math.sin(ea) * 96, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Lab bench
    ctx.fillStyle = '#0F2536';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.fillStyle = '#38BDF8';
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, h * 0.68, w, 6);
    ctx.globalAlpha = 1;

    drawFloatingMotes(ctx, w, h, t, seed + 6, '#7DD3FC', 30);
    return;
  }

  if (backdrop === 'news_studio') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1A0A12');
    bg.addColorStop(0.5, '#5E1120');
    bg.addColorStop(1, '#14080E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Dynamic radial broadcast rays
    ctx.save();
    ctx.translate(w / 2, h * 0.45);
    ctx.rotate(t * 0.14);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(250, 204, 21, 0.06)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-90, -1300);
      ctx.lineTo(90, -1300);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp studio banner bar
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 198, w, 78);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, 276, w, 10);
    ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText('TAZA KHABAR  ·  SPECIAL REPORT', w / 2, 252);
    ctx.textAlign = 'left';

    // Glossy news floor
    ctx.fillStyle = '#1E1118';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    drawFloatingMotes(ctx, w, h, t, seed + 7, '#FACC15', 18);
    return;
  }

  // Default: classic 'puppet_stage' Katputli velvet curtain theatre
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1B0E14');
  bg.addColorStop(0.55, '#4A1822');
  bg.addColorStop(1, '#1A0B0F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric theatre backdrop star
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.44, 60, w * 0.5, h * 0.44, 620);
  spot.addColorStop(0, 'rgba(244, 185, 80, 0.32)');
  spot.addColorStop(0.6, 'rgba(180, 62, 52, 0.14)');
  spot.addColorStop(1, 'rgba(20, 8, 12, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Side crimson velvet curtains
  const drawCurtainSide = (side: -1 | 1) => {
    const baseX = side === -1 ? 0 : w;
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const cw = 52;
      const offset = side * (i * 36);
      const sway = Math.sin(t * 1.4 + i) * 6;
      const grad = ctx.createLinearGradient(baseX + offset, 0, baseX + offset + side * cw, 0);
      grad.addColorStop(0, '#59121B');
      grad.addColorStop(0.5, '#9E2430');
      grad.addColorStop(1, '#480D15');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(baseX + offset, 0);
      ctx.lineTo(baseX + offset + side * cw, 0);
      ctx.quadraticCurveTo(baseX + offset + side * cw + sway, h * 0.5, baseX + offset + side * cw * 0.85, h * 0.78);
      ctx.lineTo(baseX + offset, h * 0.78);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawCurtainSide(-1);
  drawCurtainSide(1);

  // Gold valance drape at top
  ctx.fillStyle = '#7D1924';
  ctx.fillRect(0, 0, w, 190);
  ctx.strokeStyle = '#E09F3E';
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 180) {
    ctx.moveTo(x, 190);
    ctx.quadraticCurveTo(x + 90, 250, x + 180, 190);
  }
  ctx.fillStyle = '#7D1924';
  ctx.fill();
  ctx.stroke();

  // Wooden theatre stage floor
  const floor = ctx.createLinearGradient(0, h * 0.69, 0, h);
  floor.addColorStop(0, '#6B3E26');
  floor.addColorStop(0.12, '#4A2817');
  floor.addColorStop(1, '#1E0F08');
  ctx.fillStyle = floor;
  ctx.fillRect(0, h * 0.69, w, h * 0.31);
  ctx.strokeStyle = '#E09F3E';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.69);
  ctx.lineTo(w, h * 0.69);
  ctx.stroke();

  drawMarigoldToran(ctx, w, 185, t, px);
  drawFloatingMotes(ctx, w, h, t, seed + 8, '#FFE29A', 30);
}
