import type {CameraAspect, CameraConfig, PolygonPreset} from '../types/recorder';

export const POLYGON_PRESETS: PolygonPreset[] = [
  {id: 'triangle', label: 'Triángulo', sides: 3, rotation: -90, inset: 100, cornerSmooth: 8},
  {id: 'diamond', label: 'Rombo', sides: 4, rotation: 0, inset: 100, cornerSmooth: 6},
  {id: 'pentagon', label: 'Pentágono', sides: 5, rotation: -90, inset: 100, cornerSmooth: 6},
  {id: 'hexagon', label: 'Hexágono', sides: 6, rotation: 0, inset: 100, cornerSmooth: 6},
  {id: 'octagon', label: 'Octágono', sides: 8, rotation: 22.5, inset: 100, cornerSmooth: 4},
  {id: 'star5', label: 'Estrella 5', sides: 5, rotation: -90, inset: 48, cornerSmooth: 6},
  {id: 'star8', label: 'Sello 8', sides: 8, rotation: 0, inset: 72, cornerSmooth: 10},
  {id: 'shield', label: 'Cruz suave', sides: 4, rotation: 45, inset: 66, cornerSmooth: 22},
];

export function getAspectNumericRatio(aspect: CameraAspect, maskShape: CameraConfig['maskShape']): number {
  if (maskShape === 'circle' || maskShape === 'polygon') {
    return 1;
  }
  switch (aspect) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
    default:
      return 1;
  }
}

interface Point2D {
  x: number;
  y: number;
}

export function getPolygonVertices(
  x: number,
  y: number,
  w: number,
  h: number,
  sides: number,
  rotationDeg: number,
  insetPercent: number
): Point2D[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const clampedSides = Math.max(3, Math.min(12, Math.round(sides)));
  const isStar = insetPercent < 99.5;
  const insetRatio = Math.max(0.25, Math.min(1, insetPercent / 100));
  const rotRad = (rotationDeg * Math.PI) / 180;

  const points: Point2D[] = [];
  if (isStar) {
    const total = clampedSides * 2;
    for (let i = 0; i < total; i++) {
      const angle = rotRad + (i * Math.PI * 2) / total;
      const rScale = i % 2 === 0 ? 1 : insetRatio;
      points.push({
        x: cx + Math.cos(angle) * rx * rScale,
        y: cy + Math.sin(angle) * ry * rScale,
      });
    }
  } else {
    for (let i = 0; i < clampedSides; i++) {
      const angle = rotRad + (i * Math.PI * 2) / clampedSides;
      points.push({
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    }
  }
  return points;
}

/**
 * Generates an SVG path string inside [x, y, w, h] matching the exact Canvas 2D mask geometry.
 */
export function buildSvgMaskPath(
  x: number,
  y: number,
  w: number,
  h: number,
  config: Pick<
    CameraConfig,
    'maskShape' | 'cornerRadius' | 'polygonSides' | 'polygonRotation' | 'polygonInset' | 'polygonCornerSmooth'
  >
): string {
  if (w <= 0 || h <= 0) return '';

  if (config.maskShape === 'circle') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) / 2;
    return [
      `M ${cx - r} ${cy}`,
      `A ${r} ${r} 0 1 0 ${cx + r} ${cy}`,
      `A ${r} ${r} 0 1 0 ${cx - r} ${cy}`,
      'Z',
    ].join(' ');
  }

  if (config.maskShape === 'rounded') {
    const r = (Math.min(w, h) / 2) * (Math.max(0, Math.min(50, config.cornerRadius)) / 50);
    if (r <= 0.5) {
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    return [
      `M ${x + r} ${y}`,
      `L ${x + w - r} ${y}`,
      `Q ${x + w} ${y} ${x + w} ${y + r}`,
      `L ${x + w} ${y + h - r}`,
      `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
      `L ${x + r} ${y + h}`,
      `Q ${x} ${y + h} ${x} ${y + h - r}`,
      `L ${x} ${y + r}`,
      `Q ${x} ${y} ${x + r} ${y}`,
      'Z',
    ].join(' ');
  }

  // Polygon with optional vertex corner smoothing
  const pts = getPolygonVertices(
    x,
    y,
    w,
    h,
    config.polygonSides,
    config.polygonRotation,
    config.polygonInset
  );
  const smoothRatio = Math.max(0, Math.min(0.45, config.polygonCornerSmooth / 100));

  if (smoothRatio <= 0.005) {
    return (
      pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  }

  const commands: string[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const cut = Math.min(len1, len2) * smoothRatio;

    const startX = curr.x + (v1x / len1) * cut;
    const startY = curr.y + (v1y / len1) * cut;
    const endX = curr.x + (v2x / len2) * cut;
    const endY = curr.y + (v2y / len2) * cut;

    if (i === 0) {
      commands.push(`M ${startX.toFixed(2)} ${startY.toFixed(2)}`);
    } else {
      commands.push(`L ${startX.toFixed(2)} ${startY.toFixed(2)}`);
    }
    commands.push(
      `Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`
    );
  }
  commands.push('Z');
  return commands.join(' ');
}

/**
 * Traces the exact same camera mask geometry directly onto a Canvas 2D context.
 */
export function traceCanvasMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  config: Pick<
    CameraConfig,
    'maskShape' | 'cornerRadius' | 'polygonSides' | 'polygonRotation' | 'polygonInset' | 'polygonCornerSmooth'
  >
): void {
  ctx.beginPath();

  if (config.maskShape === 'circle') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) / 2;
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (config.maskShape === 'rounded') {
    const r = (Math.min(w, h) / 2) * (Math.max(0, Math.min(50, config.cornerRadius)) / 50);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    }
    ctx.closePath();
    return;
  }

  const pts = getPolygonVertices(
    x,
    y,
    w,
    h,
    config.polygonSides,
    config.polygonRotation,
    config.polygonInset
  );
  const smoothRatio = Math.max(0, Math.min(0.45, config.polygonCornerSmooth / 100));

  if (smoothRatio <= 0.005) {
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    return;
  }

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const cut = Math.min(len1, len2) * smoothRatio;

    const startX = curr.x + (v1x / len1) * cut;
    const startY = curr.y + (v1y / len1) * cut;
    const endX = curr.x + (v2x / len2) * cut;
    const endY = curr.y + (v2y / len2) * cut;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}
