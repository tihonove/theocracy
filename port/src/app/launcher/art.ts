// Этап 102: рисунки лаунчера — свои, кодом (ничего из файлов игры): «солнечный камень» (концентрические кольца, лучи,
// ступенчатый меандр, знаки дней), силуэт ступенчатой пирамиды, каменная фактура (feTurbulence). Чистые строки SVG —
// числа здесь только геометрия рисунка, не правила игры.

const f = (n: number) => Math.round(n * 100) / 100; // число: два знака после запятой в координатах
const polar = (r: number, a: number): [number, number] => [f(r * Math.cos(a)), f(r * Math.sin(a))];
const TAU = Math.PI * 2;

/** Ступенчатый меандр (греческий ключ ацтеков, xicalcoliuhqui) по кольцу: n звеньев между радиусами r0 и r1. */
function fretRing(n: number, r0: number, r1: number): string {
  const pts: string[] = [];
  const rm = (r0 + r1) / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, s = TAU / n;
    // ступенька: низ → вверх → вправо → вверх (до r1) → вправо → вниз до середины → вправо → вниз
    const seq: [number, number][] = [[r0, a], [rm, a], [rm, a + s * 0.25], [r1, a + s * 0.25], [r1, a + s * 0.6], [rm, a + s * 0.6], [rm, a + s * 0.75], [r0, a + s * 0.75]];
    for (const [r, b] of seq) pts.push(polar(r, b).join(','));
  }
  return `<polygon points="${pts.join(' ')}" />`;
}

/** Знаки дней: n ячеек-квадратов с точками по кольцу. */
function glyphRing(n: number, r: number, size: number): string {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360;
    const k = i % 3; // число: три вида знака — ступенька, спираль-завиток, крест
    const u = size / 10;
    const d = k === 0 ? `<path d="M${f(-3 * u)} ${f(3 * u)}h${f(2 * u)}v${f(-2 * u)}h${f(2 * u)}v${f(-2 * u)}h${f(2 * u)}" class="mark" />`
      : k === 1 ? `<path d="M${f(-3 * u)} ${f(2 * u)}h${f(6 * u)}v${f(-5 * u)}h${f(-4 * u)}v${f(3 * u)}h${f(2 * u)}" class="mark" />`
      : `<path d="M0 ${f(-3 * u)}v${f(6 * u)}M${f(-3 * u)} 0h${f(6 * u)}" class="mark" /><circle r="${f(u)}" />`;
    out.push(`<g transform="rotate(${f(deg)}) translate(${r} 0) rotate(90)"><rect x="${f(-size / 2)}" y="${f(-size / 2)}" width="${size}" height="${size}" rx="${f(size * 0.12)}" class="cell" />` +
      `${d}</g>`);
  }
  return out.join('');
}

/** Лучи: n больших треугольников (наконечники) между радиусами. */
function rays(n: number, r0: number, r1: number, half: number, phase = 0): string {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + phase;
    const p = [polar(r1, a), polar(r0, a - half), polar(r0 + (r1 - r0) * 0.18, a), polar(r0, a + half)];
    out.push(`<polygon points="${p.map(x => x.join(',')).join(' ')}" />`);
  }
  return out.join('');
}

/** Солнечный камень (viewBox −500…500). Внешнее кольцо и внутреннее вращаются в разные стороны (CSS: .sun-outer, .sun-inner). */
export function sunStoneSvg(): string {
  const ticks: string[] = [];
  for (let i = 0; i < 80; i++) { // число: зубцы внешнего обода
    const a = (i / 80) * TAU;
    const [x0, y0] = polar(470, a), [x1, y1] = polar(i % 2 ? 452 : 440, a);
    ticks.push(`M${x0} ${y0}L${x1} ${y1}`);
  }
  // центр — «олин» (движение): четыре лепестка-квадрата вокруг круга
  const ollin = [0, 1, 2, 3].map(k => `<rect x="34" y="34" width="62" height="62" rx="6" transform="rotate(${k * 90 + 45}) translate(-12 -12)" />`).join('');
  return `<svg class="sun" viewBox="-500 -500 1000 1000" aria-hidden="true" focusable="false">
<defs>
  <radialGradient id="sunGlow" r="0.5"><stop offset="0" stop-color="#f3c867" stop-opacity=".30"/><stop offset=".55" stop-color="#c8862e" stop-opacity=".10"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <linearGradient id="sunGold" x1="0" y1="-1" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#f7dc8f"/><stop offset=".5" stop-color="#e8b04a"/><stop offset="1" stop-color="#9c6a22"/></linearGradient>
</defs>
<circle r="500" fill="url(#sunGlow)" />
<g class="sun-outer">
  <circle r="476" class="ring" /><path d="${ticks.join('')}" class="ticks" />
  <circle r="430" class="ring thin" />
  <g class="fret">${fretRing(40, 392, 424)}</g>
  <circle r="386" class="ring thin" />
  <g class="glyphs">${glyphRing(20, 352, 40)}</g>
  <circle r="318" class="ring" />
</g>
<g class="sun-inner">
  <g class="rays big">${rays(8, 214, 312, 0.2)}</g>
  <g class="rays small">${rays(8, 220, 282, 0.1, Math.PI / 8)}</g>
  <circle r="212" class="ring" /><circle r="200" class="ring thin" />
  <g class="glyphs inner">${glyphRing(16, 172, 26)}</g>
  <circle r="146" class="ring" />
</g>
<g class="sun-core">${ollin}<circle r="46" class="ring" /><circle r="22" class="dot" /></g>
</svg>`;
}

/** Силуэт ступенчатой пирамиды с храмом и лестницей (viewBox 0 0 1200 420). */
export function pyramidSvg(): string {
  const steps = 6, W = 1200, H = 420, top = 120, base = 1000, tier = (H - top) / steps; // число: ярусы и размеры силуэта
  const pts: string[] = [];
  const half = (i: number) => base / 2 - (i * (base / 2 - 150)) / steps; // число: полуширина верхнего яруса 150
  let y = H;
  pts.push(`${W / 2 - half(0)},${H}`);
  for (let i = 0; i < steps; i++) {
    const x = W / 2 - half(i), xn = W / 2 - half(i + 1);
    pts.push(`${x},${f(y - tier * 0.86)}`, `${xn},${f(y - tier * 0.86)}`); // число: скос яруса
    y -= tier;
    pts.push(`${xn},${f(y)}`);
  }
  const right = pts.map(p => { const [x, yy] = p.split(',').map(Number); return `${W - x},${yy}`; }).reverse();
  const shape = [...pts, ...right].join(' ');
  const temple = `<path d="M${W / 2 - 110} ${top} v-70 h220 v70 Z M${W / 2 - 130} ${top - 70} h260 l-20 -24 h-220 Z" />` +
    `<rect x="${W / 2 - 34}" y="${top - 52}" width="68" height="52" class="door" />`;
  const stair = `<path d="M${W / 2 - 70} ${H} L${W / 2 - 46} ${top} H${W / 2 + 46} L${W / 2 + 70} ${H} Z" class="stair" />`;
  return `<svg class="pyramid" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
<polygon points="${shape}" />${temple}${stair}</svg>`;
}

/** Каменная фактура: шум feTurbulence, тёплый, почти прозрачный — фон data: URI (CSS). */
export function stoneNoiseUri(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .42  0 0 0 0 .3  0 0 0 .55 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Мелкий значок-ступенька для заголовков панелей (viewBox 0 0 24 24). */
export const STEP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 20h20v-3h-3v-3h-3v-3h-3V8h-2v3H8v3H5v3H2z"/></svg>';
