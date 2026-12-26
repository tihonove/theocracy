// Этап 102: камень и рамки лаунчера и страницы игры — свои рисунки, кодом, по мотивам окон игры (out/design.md, «Образец»):
//   frameSvg — резная рамка окна (лист 240×200 для border-image, FRAME_SHEET), stoneSvg — плита, wallSvg — тёмная порода.
// Главный экран (жрец и знак) — не здесь: это обложка cover.webp (замечание 69, launcher.css).
// Чистые строки SVG; числа здесь — только геометрия и цвета рисунка, не правила игры.

const f = (n: number) => Math.round(n * 100) / 100; // число: два знака после запятой в координатах

/** SVG → значение CSS url(…). */
export const svgUri = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")`;
const doc = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// ---------------------------------------------------------------- камень

/** Плита: шум с боковым светом — зернистый серо-зелёный камень окон игры. Бесшовная плитка. */
export function stoneSvg(): string {
  return doc(256, 256, `<filter id="s" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".055" numOctaves="5" seed="7" stitchTiles="stitch" result="n"/>
<feDiffuseLighting in="n" surfaceScale="1.5" diffuseConstant="1" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="62"/></feDiffuseLighting>
<feColorMatrix in="l" values=".66 0 0 0 .02  0 .64 0 0 .008  0 0 .55 0 -.02  0 0 0 0 1"/></filter>
<rect width="256" height="256" filter="url(#s)"/>`);
}

/** Тёмная порода — стена позади окон (экраны Load и Save). */
export function wallSvg(): string {
  return doc(400, 400, `<filter id="w" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".018 .03" numOctaves="6" seed="21" stitchTiles="stitch" result="n"/>
<feDiffuseLighting in="n" surfaceScale="7" diffuseConstant="1" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="48"/></feDiffuseLighting>
<feColorMatrix in="l" values=".3 0 0 0 -.07  0 .24 0 0 -.06  0 0 .18 0 -.045  0 0 0 0 1"/></filter>
<rect width="400" height="400" filter="url(#w)"/>`);
}

// ---------------------------------------------------------------- резная рамка

/** Лист рамки: размер и срезы border-image (верх/низ, бока). Родной лист (native.ts frameSheet) собирается в этих же размерах. */
export const FRAME_SHEET = { w: 240, h: 200, x: 80, y: 60 } as const;

/** Рельеф одной линией: тень вправо-вниз, свет влево-вверх, сам камень. */
function carve(d: string, w: number): string {
  return `<path d="${d}" stroke="#0f0d08" stroke-width="${f(w + 1.6)}" transform="translate(1 1.2)"/><path d="${d}" stroke="#6f6a50" stroke-width="${w}"/>` +
    `<path d="${d}" stroke="#d9d3a8" stroke-width="${f(w * 0.36)}" transform="translate(-.7 -.8)"/>`;
}
/** Звено резьбы длиной 40 и высотой 16: завиток и ступенька (xicalcoliuhqui). */
const SCROLL = 'M1 14C7 15 14 13 16 8C17 3 10 1 8 5C7 8 10 10 12 8';
const FRET = 'M20 14.5H38M21 11V3H35V10H27V6.6H30.5';
const band = (n: number) => Array.from({ length: n }, (_, i) => `<g transform="translate(${i * 40} 0)">${carve(SCROLL, 3)}${carve(FRET, 2.6)}</g>`).join('');

/** Рамка окна: скошенные углы, светлая кромка, тёмная канавка, резьба, в углах — свёрнутый змей и ступени. */
export function frameSvg(): string {
  const { w: W, h: H, x: SX, y: SY } = FRAME_SHEET;
  const oct = (d: number, c: number) => `M${d + c} ${d}H${W - d - c}L${W - d} ${d + c}V${H - d - c}L${W - d - c} ${H - d}H${d + c}L${d} ${H - d - c}V${d + c}Z`;
  const corner = `<path d="M7 60V30L29 7H80V23H42L34 31H31V38L23 46V60Z" fill="#26231a"/>` +
    `<path d="M10 52C10 42 14 40 21 40C13 34 14 23 23 17C32 11 44 15 44 23C44 30 34 32 31 26" fill="none" stroke="#0f0d08" stroke-width="7.6" transform="translate(1 1.4)"/>` +
    `<path d="M10 52C10 42 14 40 21 40C13 34 14 23 23 17C32 11 44 15 44 23C44 30 34 32 31 26" fill="none" stroke="#79735a" stroke-width="6"/>` +
    `<path d="M9 51C9 41 13 39 20 39C12 33 13 22 22 16C31 10 43 14 43 22" fill="none" stroke="#dcd6ac" stroke-width="1.8"/>` +
    `<circle cx="27.5" cy="21.5" r="2.6" fill="#0f0d08"/><circle cx="26.9" cy="20.8" r="1.1" fill="#dcd6ac"/>` +
    `<g fill="none">${carve('M50 20V11H58V17H66V11H77', 2.8)}</g>`;
  return doc(W, H, `<path fill-rule="evenodd" fill="#8d8669" d="${oct(1, 24)}${oct(27, 13)}"/>
<path d="${oct(1.2, 24)}" fill="none" stroke="#14120c" stroke-width="2.4"/><path d="${oct(3.4, 23.4)}" fill="none" stroke="#d1cfa2" stroke-width="2"/>
<path fill-rule="evenodd" fill="#26231a" d="${oct(6, 22.5)}${oct(23.5, 14)}"/>
<path d="${oct(24.5, 13.6)}" fill="none" stroke="#c4bd92" stroke-width="1.6"/><path d="${oct(26.6, 13)}" fill="none" stroke="#4d4838" stroke-width="1.4"/>
<g fill="none"><g transform="translate(${SX} 7)">${band(2)}</g><g transform="translate(${W - 7} ${SY}) rotate(90)">${band(2)}</g>
<g transform="translate(${W - SX} ${H - 7}) rotate(180)">${band(2)}</g><g transform="translate(7 ${H - SY}) rotate(-90)">${band(2)}</g></g>
<g>${corner}</g><g transform="translate(${W} 0) scale(-1 1)">${corner}</g><g transform="translate(0 ${H}) scale(1 -1)">${corner}</g><g transform="translate(${W} ${H}) scale(-1 -1)">${corner}</g>`);
}
