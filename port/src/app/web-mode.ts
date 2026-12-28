// Этап 52: настройки веб-режима — одно место для чисел, которыми порт отходит от оригинала (корневой CLAUDE.md,
// «Модификации для веба»). Это вид и ввод, не правила игры: симуляция этих чисел не видит. Исключение одно — ViewMode.rules
// (этап 107, слово человека): правило дипломатии, приходит в симуляцию явным входом (core/seams.ts SimRules).
// Режимы:
//   classic — как оригинал (кадр 800×600, прокрутка провинции раз в кадр провинции ядра — provScrollFrame); по умолчанию у
//             AppSession, лаборатории и всех тестов;
//   web     — /play.html по умолчанию: камера провинции едет каждый кадр браузера (shellCameraFrame, province-input.ts).
// Адрес /play.html: `?classic` — классический, `?web` — веб; без параметра — веб (или VITE_PLAY_MODE сборки/дев-сервера —
// так e2e прежних этапов остаются классическими одной настройкой в playwright-конфигах).
// Этап 53: размер логического кадра — высота 600, ширина W по окну (frame, frameFit; stages/53-wide-screen/out/design.md §1).
import { PROVINCE_FRAME_US, type SimRules } from '../core/index.ts';

export type ModeId = 'classic' | 'web';

/** Что меняет режим. */
export interface ViewMode {
  /** Камера провинции — по кадру браузера (true) или по кадру провинции ядра, как оригинал (false). */
  smoothScroll: boolean;
  /** Этап 53: границы ширины логического кадра (высота — всегда h). Классический — только 800 (кадр оригинала). */
  frame: FrameRange;
  /** Этап 92 (замечание 59): клетку карты с пустым тайлом (тайл 0 — сплошной чёрный ромб; изъян данных оригинала: карты 41, 37,
   *  38) рисовать тайлом соседа (fillBlankTiles, view/province/terrain.ts) — true; как оригинал, чёрным ромбом ✅ — false. */
  fillBlankTiles: boolean;
  /** Этап 92: фон картинки постройки, записанный цветом, а не ключом (развалины Barrackb3 — 1bbar-d.spn / s1bbar-d.spn, индекс 238),
   *  — прозрачный (связная с краем область углового индекса; keyedBackground, view/province/buildings.ts) — true; как оригинал,
   *  чёрным прямоугольником ✅ — false. */
  keyBuildingBackground: boolean;
  /** Этап 107 (замечание 76, слово человека 2026-12-28): отступления от правил оригинала для партий этого режима — вход такта,
   *  берётся при старте и загрузке партии, в .tsg не пишется. Пусто — как оригинал. */
  rules: SimRules;
}

/** Границы логического кадра: ширина W — чётная, в [minW, maxW]; высота h. */
export interface FrameRange { readonly h: number; readonly minW: number; readonly maxW: number }

/** Кадр оригинала 800×600 (SCREEN_W × SCREEN_H вида; картинки экранов, хит-тесты). */
const CLASSIC_FRAME: FrameRange = { h: 600, minW: 800, maxW: 800 }; // число: cVVC::OpenDisplay 800×600 (view/frame.ts)

export const MODES: Readonly<Record<ModeId, ViewMode>> = {
  classic: { smoothScroll: false, frame: CLASSIC_FRAME, fillBlankTiles: false, keyBuildingBackground: false, rules: {} },
  // W от 800 (4:3, уже — полосы сверху/снизу) до 1440 (2,4:1 — все мониторы 21:9; шире — полосы по бокам): design.md §1
  web: { smoothScroll: true, frame: { ...CLASSIC_FRAME, maxW: 1440 }, fillBlankTiles: true, keyBuildingBackground: true, // число: предел W, design.md §1
    rules: { cedingAllyKeepsPeace: true } },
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

/** Этап 78, замечание 49 (stages/78-feedback-16/out/differences-49.md): колесо мыши над списками построек и людей Province Info
 *  — только веб-режим (у оригинала колеса нет: X-драйвер libmvos берёт кнопки 1–3; классика — как оригинал). Один щелчок
 *  колеса (notchPx пикс. браузера) — сдвиг списка на stepPx пикс. кадра; тачпад (мелкие deltaY) — пропорционально, остаток
 *  копится. */
export const WHEEL = {
  /** Сдвиг списка за щелчок колеса — один ряд значков (cVOScrollItem 0x26, FUN_0808c020: ряд · 0x26). */
  stepPx: 0x26, // число: высота ряда списка Info (view/panels/province/info.ts ITEM_H)
  /** deltaY одного щелчка колеса в пикселях (WheelEvent.deltaMode 0): Chromium и Firefox — 100 при масштабе 1. */
  notchPx: 100, // число: пикс. браузера на щелчок колеса (Chromium, Firefox)
  /** Строка (deltaMode 1 — Firefox старых версий, 3 строки на щелчок) и страница (deltaMode 2) в пикселях. */
  linePx: 100 / 3, pagePx: 300, // число: щелчок колеса = 3 строки; страница — 3 щелчка
  /** Этап 80, замечание 50 (stages/80-feedback-17/out/differences.md): люди каравана в Transportation Panel — сдвиг за щелчок
   *  колеса в портретах (портрет — ширина pap4, cClient::vslot1 0x82d5390); тачпад — пропорционально. */
  tradeNotchItems: 1, // число: портретов за щелчок колеса (выбрано без человека)
} as const;

/** Этап 80: сдвиг wheelPx (stepPx пикс. на щелчок) → сдвиг списка людей каравана (tradeNotchItems портретов по itemPx на щелчок). */
export const tradeWheelPx = (px: number, itemPx: number): number => Math.trunc((px * itemPx * WHEEL.tradeNotchItems) / WHEEL.stepPx);

/** deltaY колеса (WheelEvent) → целый сдвиг списка в пикс. кадра и новый остаток (acc — дробная часть прошлых событий). */
export function wheelPx(acc: number, deltaY: number, deltaMode: number): { px: number; acc: number } {
  const k = deltaMode === 1 ? WHEEL.linePx : deltaMode === 2 ? WHEEL.pagePx : 1; // число: WheelEvent.DOM_DELTA_LINE / DOM_DELTA_PAGE
  const v = acc + (deltaY * k * WHEEL.stepPx) / WHEEL.notchPx, px = Math.trunc(v);
  return { px, acc: v - px };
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

/** Этап 75: шаг времени Realm на странице игры (app/realm-pace.ts; оба режима — classic и web: у оригинала сутки идут по
 *  настенному времени, кадр Realm ≈ 1–5 мс, stages/75-realm-speed/out/research.md §1). Правило ядра (≤ 10 суток за такт,
 *  сброс таймера) не меняется — страница режет кадр монитора на такты по границам суток. */
export const REALM_PACE = {
  /** Бюджет кадра монитора на сутки, мс: новый кусок с сутками начинается, только если с начала шага прошло меньше. Кадр
   *  = бюджет + сутки, начатые на краю (save02: 10–20 мс) + отрисовка (≈ 1–5 мс) ≤ 83 мс — не реже 12 кадров/с (кадр
   *  провинции оригинала); машина не успевает — суток/с меньше, а не реже кадры. */
  budgetMs: 50, // число: мс — 1000/12 = 83 мс кадра минус сутки на краю (p95 ≈ 20 мс) и отрисовка с запасом
  /** Предел тактов ядра за кадр монитора (страж: часы бюджета стоят). Больше не нужно: шкала 100 при предельном dt 250 мс
   *  (main.ts MAX_DT_US) — 25 суток. */
  maxSlices: 64, // число: > 250 / 10 = 25 суток при предельном dt
} as const;

/** Этап 83, замечание 53 (stages/83-feedback-20/out/research-53.md): часы кадров окон без ограничителя кадра — ящики cVOValueBox
 *  ▲/▼ с разгоном (обучение и Trash Province Info, Storage Limit, груз Tharm1) и поле JewelBox. Оба режима (classic и web).
 *  У оригинала эти окна — свои циклы без ограничителя (Province Info FUN_0807b7e0, Realm FUN_081a67a0) 📖: кадр 0x40 — сколько
 *  успеет машина (эталон Xvfb — 0,86 мс ✅). До этапа 83 порт шагал раз в кадр браузера — темп зависел от монитора
 *  (60/144 Гц) и нагрузки: Province Info большой провинции давал 6–10 кадров/с, и 2 с удержания ▲ — +5 вместо +600 малой
 *  провинции (замер research-53.md). Теперь кадры идут по настенному времени с фиксированным периодом (input/repeat.ts
 *  clockFrames; такт дольше периода — догон). Шаги разгона по кадрам — как у оригинала ✅ (research-20.md этапа 38). */
export const REPEAT_CLOCK = {
  /** Период кадра 0x40 окна, мкс. ❓ У оригинала числа нет (зависит от машины): 1/60 с — частота, при которой ящики сверены и
   *  приняты этапом 38 (кадр браузера 60 Гц), решено без человека (stages/83-feedback-20/out/assumptions.md). */
  windowFrameUs: 16667, // число: 1/60 с — кадр монитора 60 Гц (этап 38: e2e и допущение «кадр оболочки»)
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

/** Этап 57 (stages/57-realm-wide/out/differences.md): широкий экран Realm в веб-режиме (view/realm/wide.ts) — полосы до
 *  краёв окна, верхняя разрезана как в широкой провинции (кнопки и дата — у левого края, казна и кувшины — у правого), углы
 *  рамки карты у краёв окна, камень под картой до краёв — синтез лоскутами из камня самой карты (view/realm/synth.ts).
 *  Столбцы ff.raw подобраны по увеличенной картинке (снимки спайка, work/57-realm-wide/dump/z-ff.raw-*): [0, 82) — завиток и
 *  стенка выемки (с 82 — рамка первой кнопки); [787, 800) — правый конец (за стеклом последнего кувшина 762…786 и завиток);
 *  ровная выемка — [296, 470) (за ней тень и фигура 482…); разрез — 474: после даты (DATE_AT.x 406 + «1419/07/04» мелким
 *  шрифтом), до фигуры и казны (548). */
const REALM_WIDE = {
  top: { left: 82, right: 787, cut: 474, fill: { from: 296, to: 470, pingpong: true } }, // число: столбцы ff.raw (см. выше)
  // нижняя полоса и линия над ней — разрез у начала правого орнамента fopanel3.raw (0x280, этап 53 design.md §5): левее —
  // кнопка письма и окно текста подсказок (gomb + 0x96 … 0x96 + 0x1e0 = 630, view/province/msgbar.ts) — на месте, как у
  // широкой провинции; щель — повтор ровного камня той же полосы (как WIDE_CHROME). Так фон полос под текстом — тот же, что
  // у картинки 800 (перенос кадра ничего не теряет).
  bottom: { cut: 0x280, fill: { from: WIDE_CHROME.bottom.from, to: WIDE_CHROME.bottom.to, pingpong: false } }, // число: столбец fopanel3.raw
  line: { cut: 0x280 + WIDE_CHROME.line.cut - WIDE_CHROME.bottom.cut, fill: { from: WIDE_CHROME.line.from, to: WIDE_CHROME.line.to, pingpong: false } }, // число: dd2.raw — сдвинута на столбец, как у провинции
  // свет камня боков: средний цвет крайних 86 столбцов terkep.raw (до пергамента: справа он с 712) по строке, сглаженный по
  // ±40 строкам; эти же столбцы у краёв картинки — без её виньетки (к краю камень темнел вдвое)
  stone: { strip: 86, smooth: 40 }, // число: столбцы, строки — подбор по снимкам
  // синтез (synth.ts): образец — камень terkep.raw вне пергамента и его тени (замер яркости по строкам и столбцам:
  // пергамент — строки 47…454, тень до ~460; столбцы 99…711): верхняя лента, нижняя лента, левая и правая кромки
  quilt: {
    sample: [{ x: 0, y: 0, w: 800, h: 44 }, { x: 0, y: 462, w: 800, h: 84 }, { x: 0, y: 0, w: 94, h: 546 }, { x: 716, y: 0, w: 84, h: 546 }], // число: прямоугольники terkep.raw (замер выше)
    maxSide: (1440 - 800) / 2, // число: бок при наибольшей ширине W (MODES.web.frame.maxW) — собирается один раз, уже бока — его начало
    params: { patch: 64, overlap: 22, candidates: 100, pick: 6, reuse: 3, step: 3, blur: 40, seed: 57 }, // число: лоскут пикс., перекрытие пикс., кандидатов, выбор из лучших, штраф повтора, шаг ошибки, размытие света пикс., зерно — подбор по снимкам
    floor: 1, // число: нижний предел света (каналы 565) — деление фактуры
  },
} as const;

/** Выключатель широкого Realm: wide — широкий экран, black — прежний вид этапа 53 (картинка 800 по центру, чёрные поля).
 *  Этап 60 (stages/60-feedback-11/out/differences.md): тот же выключатель — фона на всех экранах 800×600 (wide — бока камнем
 *  Realm, black — чёрные поля везде). */
export const REALM_FILLS = ['wide', 'black'] as const;
export type RealmFill = typeof REALM_FILLS[number];

export const REALM_FILL = {
  /** Умолчание сессии (тесты, лаборатория) — как было до этапа 57: умолчание веб-режима задаёт страница (pageDef). */
  def: 'black' as RealmFill,
  /** Умолчание /play.html в веб-режиме. */
  pageDef: 'wide' as RealmFill,
  /** Параметр адреса `?realmfill=wide|black` — перекрывает сохранённое и не пишется в хранилище (как ?scale= этапа 55). */
  param: 'realmfill',
  /** Ключ localStorage выбора в списке под кадром. */
  storageKey: 'theocracy.realmfill',
  labels: {
    wide: 'Фон во всё окно (Realm — во всю ширину)',
    black: 'Чёрные поля (картинка 800×600)',
  } satisfies Record<RealmFill, string>,
  wide: REALM_WIDE,
  /** Фон Save/Load data/save/bg.raw с камнем по бокам (view/realm/wide.ts buildSaveBg).
   *  y — этап 60: bg.raw тот же камень, что terkep.raw карты Realm, но ниже на 35 строк своей картинки (корреляция яркости 0,85
   *  при сдвиге 35 и 0 по x; stages/60-feedback-11/out/research.md, «27»), а карта стоит под верхней полосой (y 30) — у оригинала
   *  камень при переходе Realm ↔ Save прыгает на 5 строк; в веб-режиме bg.raw рисуется на столько выше: камень на месте.
   *  blend — этап 62 (замечание 30; stages/62-feedback-12/out/research-30.md): у bg.raw свой свет (пятно в середине, виньетка
   *  к краям) — у стыка с боками была ступень яркости; на полосе blend столбцов от левого и правого края картинки bg.raw плавно
   *  переходит в фон Realm на том же месте (у края — ровно он). Ширина — подбор по снимкам: уже — переход виден как полоса
   *  (свет bg.raw у края меняется быстро), шире — заходит в тень окна сохранения (bg.raw, с x ≈ 200). */
  save: { y: 30 - 35, blend: 96 }, // число: высота ff.raw − сдвиг bg.raw к terkep.raw (замер выше); столбцы — подбор по снимкам
  /** Сборка камня боков (~0,5 с в браузере) — заранее и кусками между кадрами: кусок не дольше sliceMs (затем отдаём кадр). */
  build: { sliceMs: 4 }, // число: мс — четверть кадра 60 Гц
} as const;

export const isRealmFill = (s: unknown): s is RealmFill => typeof s === 'string' && (REALM_FILLS as readonly string[]).includes(s);

/** Вид Realm страницы: `?realmfill=` (не сохраняется) → сохранённое → pageDef. */
export function realmFillOf(search: string, stored: string | null = null): RealmFill {
  const q = new URLSearchParams(search).get(REALM_FILL.param);
  return isRealmFill(q) ? q : isRealmFill(stored) ? stored : REALM_FILL.pageDef;
}

/** Этап 60, замечание 28 (stages/60-feedback-11/out/differences.md): стартовое меню веб-режима — работают только Prophecy и Load
 *  (корневой CLAUDE.md, «Цель»), прочие пункты серые и без ввода. Вида «неактивна» у пунктов оригинала нет (кнопки-надписи
 *  cVOAButton без картинки: CreateDPal/Disable красят только картинку, PaintText флаг не читает — research.md, «28»), поэтому
 *  серый — программно: цвет шрифта → серый той же яркости × gray. */
export const MENU_WEB = {
  /** Пункты, которые работают (имена menu.cfg). Exit — если есть куда выйти (этап 102: страница игры — на лаунчер, AppSession.open
   *  exit); без этого (лаборатория, тесты) он серый, как раньше: Yes ничего не делал. */
  enabled: ['single', 'tutorial', 'load', 'help', 'credits', 'intro'] as readonly string[], // этап 97: Tutorials; этап 98: + Help, Credits, Intro
  /** Яркость серого относительно яркости красного шрифта меню. */
  gray: 0.75, // число: подбор по снимку — серый той же яркости, что красный, кажется ярче рабочих пунктов; ×0,75 — тусклее их, но читается
} as const;
