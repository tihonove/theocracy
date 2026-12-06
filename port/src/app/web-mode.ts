// Этап 52: настройки веб-режима — одно место для чисел, которыми порт отходит от оригинала (корневой CLAUDE.md,
// «Модификации для веба»). Это вид и ввод, не правила игры: симуляция этих чисел не видит.
// Режимы:
//   classic — как оригинал (кадр 800×600, прокрутка провинции раз в кадр провинции ядра — provScrollFrame); по умолчанию у
//             AppSession, лаборатории и всех тестов;
//   web     — /play.html по умолчанию: камера провинции едет каждый кадр браузера (shellCameraFrame, province-input.ts).
// Адрес /play.html: `?classic` — классический, `?web` — веб; без параметра — веб (или VITE_PLAY_MODE сборки/дев-сервера —
// так e2e прежних этапов остаются классическими одной настройкой в playwright-конфигах).
// Этап 53: размер логического кадра — высота 600, ширина W по окну (frame, frameFit; stages/53-wide-screen/out/design.md §1).
import { PROVINCE_FRAME_US } from '../core/index.ts';
import type { RealmFillSpec } from '../view/realm/fill.ts';

export type ModeId = 'classic' | 'web';

/** Что меняет режим. */
export interface ViewMode {
  /** Камера провинции — по кадру браузера (true) или по кадру провинции ядра, как оригинал (false). */
  smoothScroll: boolean;
  /** Этап 53: границы ширины логического кадра (высота — всегда h). Классический — только 800 (кадр оригинала). */
  frame: FrameRange;
}

/** Границы логического кадра: ширина W — чётная, в [minW, maxW]; высота h. */
export interface FrameRange { readonly h: number; readonly minW: number; readonly maxW: number }

/** Кадр оригинала 800×600 (SCREEN_W × SCREEN_H вида; картинки экранов, хит-тесты). */
const CLASSIC_FRAME: FrameRange = { h: 600, minW: 800, maxW: 800 }; // число: cVVC::OpenDisplay 800×600 (view/frame.ts)

export const MODES: Readonly<Record<ModeId, ViewMode>> = {
  classic: { smoothScroll: false, frame: CLASSIC_FRAME },
  // W от 800 (4:3, уже — полосы сверху/снизу) до 1440 (2,4:1 — все мониторы 21:9; шире — полосы по бокам): design.md §1
  web: { smoothScroll: true, frame: { ...CLASSIC_FRAME, maxW: 1440 } }, // число: предел W, design.md §1
};

/** Плавная прокрутка провинции (веб). Скорости — пикс. экрана в секунду при «скорости прокрутки» игры S = REF_SPEED
 *  (settings51, окно Settings): у оригинала установившийся шаг за кадр провинции (12/с) — стрелки 49 по x и 31 по y, край 40
 *  (stages/52-smooth-scroll/out/research.md, замер ✅ 588 / 372 / 480); при другом S — пропорционально S / REF_SPEED. */
export const SCROLL = {
  /** S, при котором даны скорости (settings51 новой партии и эталона ✅). */
  refSpeed: 80, // число: settings51 по умолчанию (FUN_0817b410 без .gamesettings)
  /** Стрелки, установившаяся скорость. */
  arrowsPxPerSec: { x: 588, y: 372 }, // число: 49 · 12 и 31 · 12 — замер оригинала в порте (research.md, п. 2)
  /** Курсор у края экрана — сразу эта скорость. */
  edgePxPerSec: 480, // число: 40 · 12 — то же
  /** Постоянная времени разгона стрелок и затухания (после отпускания / ухода от края / Ctrl+Tab): v → цель как e^(−t/τ).
   *  τ = кадр провинции: путь разгона и путь затухания ≈ v · τ = 49 пикс. (у оригинала 46 — деление скорости на 2 за кадр:
   *  24 + 12 + 6 + 3 + 1); полупериод τ·ln 2 ≈ 58 мс. */
  tauUs: PROVINCE_FRAME_US,
  /** Предел dt одного шага камеры (кадр браузера дольше — камера отстаёт, а не прыгает). */
  maxDtUs: 33334, // число: 1/30 с — два кадра 60 Гц
  /** Скорость меньше — стоп (затухание конечно; камера встаёт, без отскока). */
  stopPxPerSec: 2, // число: пикс./с — меньше пикселя за полсекунды
  /** Остаток скольжения Ctrl+Tab меньше — доехать сразу. */
  stopGlidePx: 0.5, // число: полпикселя
} as const;

/** Масштаб скорости от настройки игры «скорость прокрутки» (settings51). */
export const speedScale = (S: number): number => S / SCROLL.refSpeed;

/** Порог шага камеры за один кадр браузера при прокрутке стрелками и краем (пикс., по оси; e2e критерия 6 этапа 52):
 *  стрелки и край вместе на предельном dt, вверх до целого. Скольжение Ctrl+Tab — не прокрутка, под порог не подпадает. */
export function maxStepPx(S: number): { x: number; y: number } {
  const k = speedScale(S) * SCROLL.maxDtUs / 1e6; // число: мкс в секунде
  return { x: Math.ceil((SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k), y: Math.ceil((SCROLL.arrowsPxPerSec.y + SCROLL.edgePxPerSec) * k) };
}

/** Режим страницы игры по адресу: `?classic` / `?web`; иначе — `fallback` (VITE_PLAY_MODE сборки; нет — веб). */
export function modeOf(search: string, fallback?: string): ModeId {
  const p = new URLSearchParams(search);
  if (p.has('classic')) return 'classic';
  if (p.has('web')) return 'web';
  return fallback === 'classic' ? 'classic' : 'web';
}

/** Этап 53: ширина кадра в границах режима — чётная вниз (сдвиг центра (W − 800)/2 целый), прижатая к [minW, maxW];
 *  не число — minW. */
export function fitWidth(w: number, r: FrameRange): number {
  if (Number.isNaN(w)) return r.minW;
  return Math.min(r.maxW, Math.max(r.minW, Math.floor(w / 2) * 2)); // число: чётность
}

/** Сдвиг картинки 800×600 по центру кадра шириной w (design.md §2: слой center). */
export const centerShift = (w: number): number => (w - CLASSIC_FRAME.minW) / 2; // число: половина — по центру

/** Этап 53: разрезы полос широкой провинции (view/province/panel.ts Strip; design.md §3) — подобраны по картинкам скриптом
 *  этапа (work/53-wide-screen): щель заполняется повтором ровного куска той же картинки, так что шва не видно.
 *  top — fopanel1.raw: разрез внутри рамки даты (за трещиной), повтор камня [442, 462) — его край 461 → 442 ближе соседних
 *    столбцов (разница меньше средней соседней); правая часть (дата, Jewel, sp, кувшины) — к правому краю;
 *  bottom — fopanel3.raw: картинка сама повторяет камень с шагом 155 (столбцы 366…407 = 521…562) — повтор [366, 521) без шва;
 *  line — dd2.raw (линия над нижней полосой): тот же шаг 155, [367, 522). */
export const WIDE_CHROME = {
  top: { cut: 442, from: 442, to: 462 }, // число: столбцы fopanel1.raw (подбор — см. выше)
  bottom: { cut: 366, from: 366, to: 521 }, // число: столбцы fopanel3.raw, период 155
  line: { cut: 367, from: 367, to: 522 }, // число: столбцы dd2.raw, период 155
} as const;

/** Этап 53, кусок 4: захват курсора (Pointer Lock; app/pointer-lock.ts, design.md §7). */
export const LOCK = {
  /** Окно времени (мс) вокруг потери захвата / полного экрана не нашей просьбой: был настоящий keydown Escape в пределах
   *  окна (до или после потери) — Escape игре не синтезируется; вторая потеря в пределах окна от первой (захват и полный
   *  экран снимаются одним Esc) — та же. Нет keydown за окно — игре одно нажатие Escape. */
  escWindowMs: 300, // число: мс — keydown и pointerlockchange/fullscreenchange одного Esc приходят в пределах кадров
} as const;

/** Кадр на странице: ширина W логического кадра, масштаб k (дробный, без искажения пикселя), размер на экране и отступы
 *  (кадр — по центру клиентской области vw × vh). */
export interface FrameFit { w: number; h: number; k: number; cssW: number; cssH: number; left: number; top: number }

/** Этап 53: W = чётное_вниз(h · vw / vh) в границах режима, k = min(vh / h, vw / W) (design.md §1). vh = 0 — W = maxW. */
export function frameFit(vw: number, vh: number, r: FrameRange = MODES.web.frame): FrameFit {
  const w = fitWidth(r.h * vw / vh, r);
  const k = Math.min(vh / r.h, vw / w); // окно без высоты или ширины (свёрнуто) — 0: кадр не виден
  const cssW = w * k, cssH = r.h * k;
  return { w, h: r.h, k, cssW, cssH, left: (vw - cssW) / 2, top: (vh - cssH) / 2 }; // число: половина — по центру
}

/** Этап 55: способы вывода кадра на страницу (веб-режим; app/scale.ts — выбор и расчёты, app/present.ts — WebGL).
 *  Кадр W×600 растягивается на окно с дробным k (1080 / 600 = 1,8) — способ решает, как: */
export const SCALE_METHODS = ['area', 'bilinear', 'bicubic', 'nearest', 'pixelated'] as const;
export type ScaleMethod = typeof SCALE_METHODS[number];

export const SCALE = {
  /** Способ по умолчанию (stages/55-scale-filter/out/research.md — разбор; до него — area). */
  method: 'area' as ScaleMethod,
  /** Подписи переключателя под кадром. area — «целое увеличение ближайшим соседом, затем плавное уменьшение» (усреднение
   *  по площади пикселя экрана: резкие пиксели, ровные края); nearest — ближайший сосед в WebGL (физические пиксели);
   *  pixelated — буквально прежний вывод (image-rendering: pixelated, растягивает браузер). */
  labels: {
    area: 'Сглаживание: ровные пиксели',
    bilinear: 'Сглаживание: линейное',
    bicubic: 'Сглаживание: бикубическое',
    nearest: 'Без сглаживания: ближайший сосед',
    pixelated: 'Чёткие пиксели (как раньше)',
  } satisfies Record<ScaleMethod, string>,
  /** Ключ localStorage выбранного способа. */
  storageKey: 'theocracy.scale',
  /** Параметр адреса `?scale=<способ>` — перекрывает сохранённое и не пишется в хранилище (снимки разбора, тесты). */
  param: 'scale',
  /** Параметр адреса `?softgl` — WebGL и на программном рендерере (иначе там запасной путь; app/present.ts). */
  softParam: 'softgl',
  /** Бикубический — семейство Митчелла — Нетравали (B, C): B 0, C 0,5 — Catmull-Rom (резкий, без размытия B-сплайна). */
  bicubic: { b: 0, c: 0.5 }, // число: Catmull-Rom (Mitchell, Netravali 1988: B = 0, C = 1/2)
} as const;

/** Этап 57 (спайк, stages/57-realm-wide/out/spike.md): чем заполнить бока широкого кадра у экрана Realm (слой center).
 *  Варианты — view/realm/fill.ts; текстуры — только картинки игры. Выбор — `?realmfill=<вариант>` и список под кадром;
 *  по умолчанию — black (как этап 53). Числа подобраны глазами по картинкам (снимки спайка, work/57-realm-wide/spike). */
export const REALM_FILLS = ['black', 'stone', 'mirror', 'smear', 'frame', 'border', 'wide', 'wide-split'] as const;
export type RealmFill = typeof REALM_FILLS[number];

/** Камень: fopanel2.raw (161×549 — боковая панель провинции, ровный камень без узора) без светлой кромки по краям картинки
 *  и тёмного угла снизу (с ~510). */
const STONE = { img: 'data/panel/fopanel2.raw', rect: { x: 4, y: 4, w: 153, h: 496 } }; // число: по картинке (снимки спайка)
/** Камень светлее камня Realm (terkep.raw у края кадра: средняя яркость столбца 0 — 32 из 255, столбца 60 — 67) — приглушается
 *  у шва до яркости края кадра, наружу темнее. */
const STONE_SHADE = { near: 100, far: 45, fadePx: 320 }; // число: /256 — подбор по снимкам; fadePx — бок при W 1440

/** Заход 2 (просьба человека): широкий экран Realm (view/realm/wide.ts) — полосы до краёв окна, углы рамки у краёв окна,
 *  камень под картой до краёв. Столбцы ff.raw подобраны по увеличенной картинке (снимки work/57-realm-wide/dump/z-ff.raw-*):
 *  [0, 82) — завиток и стенка выемки (с 82 — рамка первой кнопки); [787, 800) — правый конец (за стеклом последнего кувшина 762…786 и
 *  завиток); ровная выемка — [296, 470) (за ней тень и фигура 482…); разрез wide-split — 474: после даты (DATE_AT.x 406 +
 *  «1419/07/04» мелким шрифтом), до фигуры и казны (548). Нижняя полоса и линия — как у широкой провинции (WIDE_CHROME). */
const REALM_WIDE = {
  top: { left: 82, right: 787, cut: 474, fill: { from: 296, to: 470, pingpong: true } }, // число: столбцы ff.raw (см. выше)
  bottom: { cut: WIDE_CHROME.bottom.cut, fill: { from: WIDE_CHROME.bottom.from, to: WIDE_CHROME.bottom.to, pingpong: false } },
  line: { cut: WIDE_CHROME.line.cut, fill: { from: WIDE_CHROME.line.from, to: WIDE_CHROME.line.to, pingpong: false } },
  // камень: средний цвет крайних 86 столбцов terkep.raw (без пергамента: справа он с 712), сглаженный по ±12 строкам, на
  // бесшовной плитке data/teamh/iwbgtile.raw (484×484 — фон окна построений: повтора на боку ≤ 320 не видно); у шва — 48 пикс.
  // перехода в зеркальное продолжение terkep.raw
  stone: { strip: 86, tile: 'data/save/bg.raw', rect: { x: 0, y: 0, w: 190, h: 600 }, fade: 48, smooth: 40 }, // число: столбцы, пикс., строки — подбор по снимкам
  // заход 3 (synth.ts): образец — камень terkep.raw вне пергамента и его тени (замер яркости по строкам и столбцам:
  // пергамент — строки 47…454, тень до ~460; столбцы 99…711): верхняя лента, нижняя лента, левая и правая кромки
  quilt: {
    sample: [{ x: 0, y: 0, w: 800, h: 44 }, { x: 0, y: 462, w: 800, h: 84 }, { x: 0, y: 0, w: 94, h: 546 }, { x: 716, y: 0, w: 84, h: 546 }], // число: прямоугольники terkep.raw (замер выше)
    maxSide: (1440 - 800) / 2, // число: бок при наибольшей ширине W (MODES.web.frame.maxW) — собирается один раз, уже бока — его начало
    params: { patch: 64, overlap: 22, candidates: 100, pick: 6, reuse: 3, step: 3, blur: 40, seed: 57 }, // число: лоскут пикс., перекрытие пикс., кандидатов, выбор из лучших, штраф повтора, шаг ошибки, размытие света пикс., зерно — подбор по снимкам
    floor: 1, // число: нижний предел света (каналы 565) — деление фактуры
  },
} as const;

export const REALM_FILL = {
  /** Вариант по умолчанию (спайк: как было). */
  def: 'black' as RealmFill,
  /** Параметр адреса. */
  param: 'realmfill',
  labels: {
    black: 'Realm: чёрные поля (как было)',
    stone: 'Realm: камень (плитка)',
    mirror: 'Realm: зеркало краёв',
    smear: 'Realm: растянутая кромка',
    frame: 'Realm: рамка (полосы до края)',
    border: 'Realm: резная колонна + камень',
    wide: 'Realm: широкий (полосы до краёв)',
    'wide-split': 'Realm: широкий, кнопки по краям',
  } satisfies Record<RealmFill, string>,
  spec: {
    black: { kind: 'black' },
    stone: { kind: 'tile', patch: STONE, shade: STONE_SHADE },
    // фон Realm у края: камень terkep.raw — слева столбцы 0…98, справа 712…799 (пергамент ближе), и края полос
    mirror: { kind: 'mirror', strip: 86, shade: { near: 230, far: 0, fadePx: 192 } }, // число: столбцы; /256; пикс. — одно отражение и в чёрное
    smear: { kind: 'smear', edge: 0, shade: { near: 220, far: 40, fadePx: 320 } }, // число: крайний столбец; /256; пикс. — подбор
    frame: {
      kind: 'frame', patch: STONE, shade: STONE_SHADE,
      top: { cut: 80, from: 300, to: 470, pingpong: true }, // число: ff.raw — завиток [0, 80), ровная выемка [300, 470) (по картинке)
      bottom: { cut: 366, from: 366, to: 521, pingpong: false }, // число: fopanel3.raw — как WIDE_CHROME.bottom (период 155)
      line: { cut: 367, from: 367, to: 522, pingpong: false }, // число: dd2.raw — как WIDE_CHROME.line
    },
    border: {
      kind: 'border', patch: STONE, shade: STONE_SHADE,
      // panel.raw (656×509, окно Trade Realm): левая резная кайма — столбцы 4…28, ровный кусок строк 110…429 (без углов)
      column: { img: 'data/realm/panel/panel.raw', rect: { x: 4, y: 110, w: 25, h: 320 } }, // число: по картинке (spike.md)
    },
    wide: { kind: 'wide', ...REALM_WIDE, split: false },
    'wide-split': { kind: 'wide', ...REALM_WIDE, split: true },
  } satisfies Record<RealmFill, RealmFillSpec>,
} as const;

/** Заход 3: камень боков wide / wide-split — синтез лоскутами (quilt, по умолчанию) или зеркальный повтор куска (mirror,
 *  заход 2) — для сравнения: `?realmstone=mirror`. */
export const REALM_STONES = ['quilt', 'mirror'] as const;
export type RealmStone = typeof REALM_STONES[number];
export const REALM_STONE = { def: 'quilt' as RealmStone, param: 'realmstone', labels: { quilt: 'Камень: синтез', mirror: 'Камень: зеркало' } } as const;
export function realmStoneOf(search: string): RealmStone {
  const q = new URLSearchParams(search).get(REALM_STONE.param);
  return (REALM_STONES as readonly string[]).includes(q ?? '') ? q as RealmStone : REALM_STONE.def;
}

export const isRealmFill = (s: unknown): s is RealmFill => typeof s === 'string' && (REALM_FILLS as readonly string[]).includes(s);

/** Вариант по адресу `?realmfill=`; нет или не вариант — по умолчанию. */
export function realmFillOf(search: string): RealmFill {
  const q = new URLSearchParams(search).get(REALM_FILL.param);
  return isRealmFill(q) ? q : REALM_FILL.def;
}
