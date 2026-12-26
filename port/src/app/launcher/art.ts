// Этап 102: рисунки лаунчера и страницы игры — свои, кодом (ничего из файлов игры), по мотивам её экранов (out/design.md, «Образец»):
//   sceneSvg  — главный экран: красная туманность, знак с глазом-солнцем и лучами, жрец с крыльями из перьев (800×600, знак и
//               фигура — на тех же местах, что на экране входа игры: своя картинка подменяется родной без сдвига раскладки);
//   frameSvg  — резная рамка окна (лист 240×200 для border-image, FRAME_SLICE), stoneSvg — плита, wallSvg — тёмная порода.
// Чистые строки SVG; числа здесь — только геометрия и цвета рисунка, не правила игры.

const f = (n: number) => Math.round(n * 100) / 100; // число: два знака после запятой в координатах
const RAD = Math.PI / 180;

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

// ---------------------------------------------------------------- главный экран

/** Перо от точки (x, y) под углом deg длиной len, полуширина w. */
function feather(x: number, y: number, deg: number, len: number, w: number, fill: string): string {
  const d = `M0 0C${f(len * 0.25)} ${f(-w)} ${f(len * 0.75)} ${f(-w * 1.1)} ${f(len)} 0C${f(len * 0.8)} ${f(w * 0.8)} ${f(len * 0.3)} ${f(w)} 0 0Z`;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})"><path d="${d}" fill="url(#${fill})" stroke="#1c0201" stroke-width=".8"/>` +
    `<path d="M${f(len * 0.05)} 0L${f(len * 0.92)} 0" stroke="#ff8a62" stroke-opacity=".5" stroke-width=".7"/></g>`;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const TORSO = 'M400 214H413C415 224 420 228 430 229C442 228 448 226 456 222C470 216 482 211 492 203C502 194 512 184 526 172L542 178C538 190 520 206 508 218C492 231 470 243 455 254C450 266 451 284 446 302C441 318 436 328 437 342';
/** Половина фигуры (правая от зрителя); левая — отражение с другим светом. */
function half(side: 'l' | 'r'): string {
  const skin = `skin-${side}`, red = `fea-${side}`;
  const wing: string[] = [];
  for (let i = 0; i < 17; i++) { // число: длинные маховые перья крыла — от кисти к телу
    const t = i / 16;
    wing.push(feather(lerp(530, 446, t), lerp(196, 252, t), lerp(56, 89, t ** 0.85), 54 + 60 * Math.sin(Math.PI * (0.2 + 0.6 * t)), 6.4, red));
  }
  for (let i = 0; i < 14; i++) { // число: короткие кроющие
    const t = i / 13;
    wing.push(feather(lerp(522, 442, t), lerp(190, 246, t), lerp(58, 91, t), 34 + 16 * Math.sin(Math.PI * t), 5.6, red));
  }
  const fingers = [-112, -88, -66, -44, -8].map((a, i) => { // число: пальцы — веером, большой — в сторону
    const l = [20, 25, 25, 21, 17][i];
    return `<path d="M${f(537 + 5 * Math.cos(a * RAD))} ${f(170 + 5 * Math.sin(a * RAD))}L${f(537 + l * Math.cos(a * RAD))} ${f(170 + l * Math.sin(a * RAD))}"/>`;
  }).join('');
  const strands: string[] = [];
  for (let i = 0; i < 13; i++) { // число: пряди пояса
    const x = 402 + i * 3.1, len = 66 + 48 * Math.abs(Math.sin(i * 1.9 + 0.7)), sway = 4 + i * 1.7;
    strands.push(`<path d="M${f(x)} 350C${f(x + sway * 0.3)} ${f(350 + len * 0.4)} ${f(x + sway * 1.4)} ${f(350 + len * 0.6)} ${f(x + sway)} ${f(350 + len)}C${f(x + sway - 3)} ${f(350 + len * 0.6)} ${f(x - 3)} ${f(350 + len * 0.4)} ${f(x - 2.5)} 350Z" fill="url(#str)" stroke="#1c0201" stroke-width=".6"/>`);
  }
  const collar = Array.from({ length: 9 }, (_, i) => feather(400 + 4 + i * 3, 226 - i * 0.9, 88 - i * 9, 46 - i * 1.2, 5, red)).join('');
  const crown = Array.from({ length: 9 }, (_, i) => feather(400 + i * 1.6, 196 - (8 - i) * 0.6, -88 + i * 11, 62 - i * 1.7, 5.4, red)).join('');
  return `${wing.join('')}${crown}
<path d="M402 352L437 352C443 385 441 420 433 448C441 470 440 492 428 524L426 540C432 545 440 549 440 553H409L411 520C407 498 408 474 411 452C404 425 402 390 402 352Z" fill="url(#leg-${side})" stroke="#0a0201" stroke-width="1"/>
<path d="M412 452C418 458 428 457 433 449M419 470C424 486 424 500 420 516" fill="none" stroke="#0a0201" stroke-opacity=".55" stroke-width="1.4"/>
<path d="${TORSO}H399V214Z" fill="url(#${skin})"/><path d="${TORSO}" fill="none" stroke="#0a0201" stroke-width="1.2"/>
<path d="M404 262C416 272 434 272 444 258M404 288C412 292 420 290 426 285M404 306C411 309 418 308 423 303M430 324C426 332 418 337 408 339" fill="none" stroke="#1a0805" stroke-opacity=".6" stroke-width="1.6"/>
<path d="M462 224C476 219 488 212 498 202M456 250C470 240 488 230 500 218" fill="none" stroke="#1a0805" stroke-opacity=".45" stroke-width="1.5"/>
<g stroke="#0a0201" stroke-width="7.4" stroke-linecap="round">${fingers}</g><circle cx="535" cy="172" r="9" fill="url(#hand-${side})"/>
<g stroke="url(#hand-${side})" stroke-width="5.4" stroke-linecap="round">${fingers}</g>
<path d="M513 183L526 195M517 179L530 191" stroke="#c98a2e" stroke-width="3"/><path d="M515 181L528 193" stroke="#5a0d05" stroke-width="2.4"/>
${collar}${strands.join('')}`;
}

/** Знак: глаз-солнце, шип, лучи, завитки; чёрные буквы в красном зареве. */
function logo(): string {
  const rays = Array.from({ length: 24 }, (_, i) => { // число: насечки солнечного диска
    const a = i * 15 * RAD;
    return `M${f(400 + 30 * Math.cos(a))} ${f(92 + 30 * Math.sin(a))}L${f(400 + 37 * Math.cos(a))} ${f(92 + 37 * Math.sin(a))}`;
  }).join('');
  return `<g><path d="M150 93.5L250 89H550L650 93.5L550 98H250Z" fill="url(#ray)"/>
<path fill-rule="evenodd" d="M400 44C462 44 512 64 522 93C512 122 462 142 400 142C338 142 288 122 278 93C288 64 338 44 400 44ZM400 56C350 56 306 70 294 93C306 116 350 131 400 131C450 131 494 116 506 93C494 70 450 56 400 56Z" fill="url(#eye)" stroke="#2a0301" stroke-width="1"/>
<path d="M400 18L411 52H389Z" fill="url(#eye)" stroke="#2a0301"/>
<path d="M340 134C352 152 378 148 392 140C380 156 352 160 336 138ZM460 134C448 152 422 148 408 140C420 156 448 160 464 138Z" fill="#7c0d05"/>
<circle cx="400" cy="92" r="42" fill="#3a0402" stroke="#a5160a" stroke-width="2"/><circle cx="400" cy="92" r="25" fill="none" stroke="#a5160a" stroke-width="2"/>
<path d="${rays}M400 76L412 92L400 108L388 92ZM392 92H408" stroke="#b51a0c" stroke-width="2" fill="none"/>
<g font-family="Optima,'Trajan Pro','Palatino Linotype',Palatino,'Book Antiqua','URW Palladio L',P052,Georgia,serif" font-size="56" text-anchor="middle">
<text x="400" y="112" textLength="372" lengthAdjust="spacingAndGlyphs" fill="#e02312" stroke="#e02312" stroke-width="7" filter="url(#blur6)" opacity=".85">THEOCRACY</text>
<text x="400" y="112" textLength="372" lengthAdjust="spacingAndGlyphs" fill="#050101" stroke="#d2210f" stroke-width="1.5" paint-order="stroke">THEOCRACY</text></g></g>`;
}

/** Главный экран целиком, 800×600. */
export function sceneSvg(): string {
  const g = (id: string, a: string, b: string, c: string, x = '0 0 1 0') => {
    const [x1, y1, x2, y2] = x.split(' ');
    return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  };
  // свет — слева сверху: левая половина (отражённая) теплее, правая — в красной тени
  const defs = g('fea-l', '#7c0f05', '#d42a16', '#4a0603') + g('fea-r', '#560903', '#a0180b', '#2c0301') + g('str', '#d3260f', '#a5160a', '#4d0603', '0 0 0 1') +
    g('skin-l', '#5a2a18', '#b87048', '#6e3a22') + g('skin-r', '#5c2c1a', '#7c4028', '#4d120a') + g('leg-l', '#7a4128', '#5c2c1a', '#1c0905', '0 0 0 1') + g('leg-r', '#4c2114', '#36130b', '#120503', '0 0 0 1') +
    '<linearGradient id="hand-l" gradientUnits="userSpaceOnUse" x1="520" y1="185" x2="555" y2="145"><stop offset="0" stop-color="#a8683f"/><stop offset="1" stop-color="#d79a6c"/></linearGradient>' +
    '<linearGradient id="hand-r" gradientUnits="userSpaceOnUse" x1="520" y1="185" x2="555" y2="145"><stop offset="0" stop-color="#8a4a2d"/><stop offset="1" stop-color="#b3704a"/></linearGradient>' +
    g('ray', '#3a0402', '#b51a0c', '#3a0402') + g('eye', '#c42312', '#8c1207', '#4d0603', '0 0 0 1') +
    '<radialGradient id="glow"><stop offset="0" stop-color="#6d0a03" stop-opacity=".95"/><stop offset=".45" stop-color="#3a0402" stop-opacity=".75"/><stop offset="1" stop-color="#020202" stop-opacity="0"/></radialGradient>' +
    '<filter id="blur6" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>' +
    '<filter id="neb" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".006 .011" numOctaves="4" seed="11"/><feColorMatrix values="1.5 0 0 0 -.52  .1 0 0 0 -.03  .06 0 0 0 -.02  0 0 0 0 1"/></filter>' +
    '<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020202" stop-opacity="0"/><stop offset="1" stop-color="#020202" stop-opacity=".7"/></linearGradient><radialGradient id="vig" cx=".5" cy=".48" r=".58"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#888"/><stop offset=".84" stop-color="#000"/></radialGradient><mask id="m"><rect width="800" height="600" fill="url(#vig)"/></mask>';
  const head = `<path d="M400 168C413 168 419 178 419 191C419 206 411 222 400 222C389 222 381 206 381 191C381 178 387 168 400 168Z" fill="url(#skin-l)" stroke="#0a0201"/>
<path d="M400 169C413 169 419 178 419 191C419 206 411 222 400 222Z" fill="#2a0a05" fill-opacity=".5"/>
<path d="M386 190C390 187 394 187 397 190M403 190C406 187 410 187 414 190M400 190L397.5 201H402.5" fill="none" stroke="#1a0805" stroke-width="1.7"/><ellipse cx="400" cy="210" rx="5" ry="3.4" fill="#1a0503"/>
<path d="M377 184V172H384V164H391V156H409V164H416V172H423V184C410 178 390 178 377 184Z" fill="#a5160a" stroke="#1c0201"/><path d="M379 181C391 175 409 175 421 181M392 163H408M388 170H412" stroke="#d9a24a" stroke-width="2" fill="none"/>
<circle cx="376" cy="201" r="7" fill="#c98a2e" stroke="#2a1204"/><circle cx="376" cy="201" r="2.6" fill="#4d0603"/><circle cx="424" cy="201" r="7" fill="#8f5c1c" stroke="#2a1204"/><circle cx="424" cy="201" r="2.6" fill="#4d0603"/>`;
  const steps = Array.from({ length: 7 }, (_, i) => `M${366 + i * 10} 348V344H${369 + i * 10}V340H${373 + i * 10}V348`).join('');
  const belt = `<path d="M362 336C385 342 415 342 438 336L439 352C415 358 385 358 361 352Z" fill="#7c1a0c" stroke="#1c0201"/><path d="${steps}" fill="none" stroke="#d9a24a" stroke-width="1.6"/>` +
    '<path d="M389 354H411L414 446L400 462L386 446Z" fill="url(#str)" stroke="#1c0201"/><path d="M393 366H407M393 372H407M400 382L407 392L400 402L393 392ZM394 412H398V418H402V424H406M394 436H406" fill="none" stroke="#d9a24a" stroke-width="1.6"/>';
  return doc(800, 600, `<defs>${defs}</defs><rect width="800" height="600" fill="#020202"/><g mask="url(#m)"><rect width="800" height="600" filter="url(#neb)"/></g>
<ellipse cx="400" cy="290" rx="300" ry="270" fill="url(#glow)"/>${logo()}
<g>${half('r')}</g><g transform="translate(800 0) scale(-1 1)">${half('l')}</g>${head}${belt}<rect y="330" width="800" height="270" fill="url(#dusk)"/>`);
}

