#!/usr/bin/env python3
# Этап 53, критерий 11 (остаток этапа 52): сплошной проход мутациями по правкам этапа 52 в port/src — новые мутации, которых нет
# в stages/52-smooth-scroll/src/mutate.py (1–169) и в выборках валидатора этапа 52 (заходы 1–3: V*, T*, P*, W*, H*, S*, SC1, N1–N33).
# Из корня worktree: python3 stages/53-wide-screen/src/mutate52.py [номер…] → таблица (markdown) в stdout.
# Мутация — точная замена текста (ровно одно вхождение; или список замен; нет — строка «НЕ ПРИМЕНИЛАСЬ», итог, код 1; --check —
# только проверка применимости). Наборы тестов — по очереди, до первого красного
# (быстрый первым). Файл возвращается в finally; после каждой — `git diff --quiet -- port/src` (грязно — стоп).
import os, pathlib, re, signal, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
TIMEOUT = 900  # с: зависание мутанта (бесконечный цикл) — тоже «поймана»

MUT53 = ['tests/smooth-scroll-mut53.test.ts']
U = [['tests/smooth-camera.test.ts', 'tests/web-mode.test.ts', *MUT53]]
UA = U + [['tests/app-frame-version.test.ts', 'tests/smooth-camera-sim.test.ts']]
T = [['tests/terrain-cache.test.ts', '-t', 'напрямую'], ['tests/terrain-cache.test.ts', *MUT53]]
V = [MUT53, ['tests/province-view.test.ts', 'tests/province-fog.test.ts']]
P = [['tests/feedback-50-t12.test.ts', 'tests/feedback-39c-pipe.test.ts', 'tests/feedback-38b.test.ts', 'tests/input-repeat.test.ts']]
I = UA + [['tests/input-province.test.ts']]

PI, WM, SH, SE, SC, TC = 'app/province-input.ts', 'app/web-mode.ts', 'app/shell.ts', 'app/session.ts', 'view/province/scene.ts', 'view/province/terrain-cache.ts'

M = [
  # ---- province-input.ts: provSmoothFrame
  (PI, 'путь Ctrl+Tab без первого члена (mv/2 + mv/4 + …)', "for (let v = m; v; v = half(v)) t += v;", "for (let v = half(m); v; v = half(v)) t += v;", U),
  (PI, 'Ctrl+Tab: путь y не добавляется', "y: sm.glide.y + halvingSum(i.mv.y) };", "y: sm.glide.y };", U),
  (PI, 'Ctrl+Tab: прошлое скольжение x теряется', "x: sm.glide.x + halvingSum(i.mv.x)", "x: halvingSum(i.mv.x)", U),
  (PI, 'карта: состояние — прежнее i.smooth (без правила прыжка)', "input: { ...i, mv: ZERO, smooth: { ...sm, kv: ZERO", "input: { ...i, mv: ZERO, smooth: { ...(i.smooth ?? sm), kv: ZERO", U),
  (PI, 'затухание края: путь — Эйлер (mv0·dt)', "mv = mv0 * e; d += mv0 * tau * (1 - e);", "mv = mv0 * e; d += mv0 * sec;", U),
  (PI, 'стрелки: запаздывание пути без цели (kv0·τ·(1−e))', "d = target * sec + (kv0 - target) * tau * (1 - e);", "d = target * sec + kv0 * tau * (1 - e);", U),
  (PI, 'край: путь по скорости прошлого такта', "if (edge) { mv = edge; d += edge * sec; }", "if (edge) { mv = edge; d += mv0 * sec; }", U),
  (PI, 'край затирает путь стрелок (= вместо +=)', "if (edge) { mv = edge; d += edge * sec; }", "if (edge) { mv = edge; d = edge * sec; }", U),
  (PI, 'край без стрелок: у края стрелки не едут (путь стрелок обнулён)', "if (edge) { mv = edge; d += edge * sec; }", "if (edge) { mv = edge; d = edge * sec; kv = 0; }", U),
  (PI, 'скорость края затухает как e²', "mv = mv0 * e; d += mv0", "mv = mv0 * e * e; d += mv0", U),
  (PI, 'скольжение: путь без остатка, отрезанного порогом', "    d += g0 - g;\n", "    d += g0 * (1 - e);\n", U),
  (PI, 'целая часть: допуск без знака (+EPS и для отрицательных)', "Math.trunc(v + Math.sign(v) * EPS)", "Math.trunc(v + EPS)", U),
  (PI, 'остаток x — от trunc, не от whole', "sub: { x: hitX ? 0 : tx - whole(tx),", "sub: { x: hitX ? 0 : tx - Math.trunc(tx),", U),
  (PI, 'упор по x — только у меньшей границы (>)', "const hitX = view.x !== want.x,", "const hitX = view.x > want.x,", U),
  (PI, 'упор по y — только у меньшей границы (>)', "hitY = view.y !== want.y; // упор", "hitY = view.y > want.y; // упор", U),
  (PI, 'at = желаемая камера (до границы), не итоговая', "glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }, at: view,", "glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }, at: want,", U),
  (PI, 'вид в состоянии — всегда ближний', "at: view, viewId: c.viewId,", "at: view, viewId: VIEW_NEAR,", U),
  (PI, 'прыжок гасит и скорости (kv, mv)', "sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок", "sm = { ...sm, sub: ZERO, glide: ZERO, kv: ZERO, mv: ZERO, at: c.view, viewId: c.viewId }; // прыжок", U),
  (PI, 'прыжок не сбрасывает только остаток sub (скольжение — да)', "sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок", "sm = { ...sm, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок", U),
  (PI, 'стрелки: цель без масштаба S', "* arrowV * k;", "* arrowV;", U),
  (PI, 'обе стрелки оси (← и →) — едет в «плюс», не стоит', "const target = ((plus ? 1 : 0) - (minus ? 1 : 0))", "const target = (plus ? 1 : minus ? -1 : 0)", U),
  (PI, 'стоп стрелок — по скорости прошлого такта (kv0)', "if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", "if (!target && Math.abs(kv0) < SCROLL.stopPxPerSec) kv = 0;", U),
  (PI, 'стоп края — по скорости прошлого такта (mv0)', "if (Math.abs(mv) < SCROLL.stopPxPerSec) mv = 0; }", "if (Math.abs(mv0) < SCROLL.stopPxPerSec) mv = 0; }", U),
  (PI, 'стоп скольжения — по остатку прошлого такта (g0)', "if (Math.abs(g) < SCROLL.stopGlidePx) g = 0;", "if (Math.abs(g0) < SCROLL.stopGlidePx) g = 0;", U),
  (PI, 'путь края у края — с масштабом S дважды', "const edge = atMin ? -SCROLL.edgePxPerSec * k : atMax ? SCROLL.edgePxPerSec * k : 0;", "const edge = atMin ? -SCROLL.edgePxPerSec * k * k : atMax ? SCROLL.edgePxPerSec * k * k : 0;", U),
  (PI, 'нижний/правый край — только по y (x-край — по строке)', "pointer.x === 0, pointer.x === rightEdge(c));", "pointer.x === 0, pointer.y === SCREEN_H - 1);", U),
  (PI, 'карта: камера уезжает на путь скольжения (ранний выход без view)', "if (c.viewId === VIEW_MAP) return { ...c, input:", "if (c.viewId === VIEW_MAP) return { ...c, view: { x: c.view.x + Math.trunc(glide0.x), y: c.view.y + Math.trunc(glide0.y) }, input:", U),
  (PI, 'предел dt — по сырому dt и в разгоне стрелок (цель·sec), затухание — с пределом', "let kv = target + (kv0 - target) * e, d = target * sec", "let kv = target + (kv0 - target) * e, d = target * Math.max(0, dtUs) / US_PER_SEC", U),
  # ---- web-mode.ts
  (WM, 'порог шага не зависит от S', "const k = speedScale(S) * SCROLL.maxDtUs / 1e6;", "const k = SCROLL.maxDtUs / 1e6;", U),
  (WM, 'масштаб S перевёрнут (80 / S)', "export const speedScale = (S: number): number => S / SCROLL.refSpeed;", "export const speedScale = (S: number): number => SCROLL.refSpeed / S;", U),
  (WM, 'классический — с плавной прокруткой', "classic: { smoothScroll: false, frame: CLASSIC_FRAME },", "classic: { smoothScroll: true, frame: CLASSIC_FRAME },", UA),
  (WM, 'предел dt — один кадр 60 Гц', "maxDtUs: 33334,", "maxDtUs: 16667,", U),
  (WM, 'предел dt — 33333 (на 1 мкс меньше)', "maxDtUs: 33334,", "maxDtUs: 33333,", U),
  # ---- shell.ts
  (SH, 'веб: кадр провинции оболочки выходит сразу (нет чистки выделения умерших и анимации указателя)',
   "  const st = { ...s, prov: smooth ? s.prov : provScrollFrame(s.prov, s.pointer, pc) };",
   "  if (smooth) return s;\n  const st = { ...s, prov: provScrollFrame(s.prov, s.pointer, pc) };", UA),
  (SH, 'shellProvinceFrame: по умолчанию smooth = true', "hit?: ShellHit, smooth = false): ShellState {", "hit?: ShellHit, smooth = true): ShellState {", I),
  (SH, 'shellCameraFrame: dt ограничен кадром 60 Гц', "return { ...s, prov: provSmoothFrame(s.prov, s.pointer, dtUs, pc) };", "return { ...s, prov: provSmoothFrame(s.prov, s.pointer, Math.min(dtUs, 16667), pc) };", UA),
  # ---- session.ts: этап 52 и слияние (труба, повтор кнопки — порядок такта)
  (SE, 'веб: камера только в такты без кадра провинции', "if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());", "if (smooth && !due) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());", UA),
  (SE, 'веб: камера только когда ядро в провинции', "if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());", "if (smooth && sc.kind === 'province') this.shell = shellCameraFrame(this.shell, dtUs, this.hit());", UA),
  (SE, 'веб: камера по dt, обрезанному кадром провинции (min(dt, 83333))', "shellCameraFrame(this.shell, dtUs, this.hit());", "shellCameraFrame(this.shell, Math.min(dtUs, 83333), this.hit());", UA),
  (SE, 'слияние: повтор кнопки — до кадра ядра (как до этапа 50)',
   [("      if (due) this.repeatActions(shellRepeatFrame(this.shell, this.lay, this.hit()));\n", ""),
    ("        this.shell = provFrame(sl.state);\n", "        this.shell = provFrame(sl.state);\n        this.repeatActions(shellRepeatFrame(this.shell, this.lay, this.hit()));\n")], P),
  (SE, 'слияние: труба — после кадра провинции оболочки',
   [("      if (due && this.pipe.length && this.openProvince() !== null) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; this.selShown = null; }\n", ""),
    ("      const work = this.workBefore();", "      if (due && this.pipe.length && this.openProvince() !== null) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; this.selShown = null; }\n      const work = this.workBefore();")], P),
  (SE, 'режим из opts — веб при любом заданном', "app.modeId = opts.mode ?? 'classic';", "app.modeId = opts.mode ? 'web' : 'classic';", UA),
  # ---- scene.ts
  (SC, 'сцена: земля без тумана (vis не передан кэшу)', "paintTerrainCached(f, res, map, s.view, win, scale, false, s.vis, water);", "paintTerrainCached(f, res, map, s.view, win, scale, false, undefined, water);", V),
  (SC, 'сцена: земля всегда ближним масштабом', "paintTerrainCached(f, res, map, s.view, win, scale, false, s.vis, water);", "paintTerrainCached(f, res, map, s.view, win, NEAR, false, s.vis, water);", V),
  # ---- terrain-cache.ts
  (TC, 'шаг воды и в дальнем виде (таблиц нет)', "step = water && tables ? water.step : 0;", "step = water ? water.step : 0;", T),
  (TC, 'число масок — всегда все (не загруженные)', "fogFiles().reduce((n, p) => n + (res.has(p) ? 1 : 0), 0)", "fogFiles().length", T),
  (TC, 'новый буфер запоминает dark = false', "      vis, step, tables, dark, masks,\n", "      vis, step, tables, dark: false, masks,\n", T),
  (TC, 'новый буфер запоминает vis = undefined', "      vis, step, tables, dark, masks,\n", "      vis: undefined, step, tables, dark, masks,\n", T),
  (TC, 'подписи нового буфера — SIG_NONE, не «не видел»', ".fill(SIG_UNSET)", ".fill(SIG_NONE)", T),
  (TC, 'подписи нового буфера — 0 (без fill)', "new Int32Array(map.tiles.length).fill(SIG_UNSET)", "new Int32Array(map.tiles.length)", T),
  (TC, 'боковая полоса: высота win.h − dy (не |dy|)', "h = win.h - Math.abs(dy);", "h = win.h - dy;", T),
  (TC, 'верхняя полоса на столбец уже', "else if (dy < 0) repaint(c, res, scale, 0, 0, win.w, -dy);", "else if (dy < 0) repaint(c, res, scale, 0, 0, win.w - 1, -dy);", T),
  (TC, 'нижняя полоса со столбца 1', "if (dy > 0) repaint(c, res, scale, 0, win.h - dy, win.w, dy);", "if (dy > 0) repaint(c, res, scale, 1, win.h - dy, win.w - 1, dy);", T),
  (TC, 'сдвиг только по x (dy без сдвига)', "    if (dx || dy) {\n", "    if (dx) {\n", T),
  (TC, 'сверка: окно на столбец уже', "walkCells(c.view, { x: 0, y: 0, w, h }, scale.cw", "walkCells(c.view, { x: 0, y: 0, w: w - 1, h }, scale.cw", T),
  (TC, 'сверка: окно на строку короче', "walkCells(c.view, { x: 0, y: 0, w, h }, scale.cw", "walkCells(c.view, { x: 0, y: 0, w, h: h - 1 }, scale.cw", T),
  (TC, 'сверка: прямоугольник клетки не обрезан справа', "x1 = Math.min(w, sx + scale.cw)", "x1 = sx + scale.cw", T),
  (TC, 'сверка: прямоугольник клетки не обрезан слева', "const x0 = Math.max(0, sx),", "const x0 = sx,", T),
  (TC, 'сверка: прямоугольник клетки не обрезан снизу', "y1 = Math.min(h, sy + scale.ch)", "y1 = sy + scale.ch", T),
  (TC, 'сверка: прямоугольник клетки не обрезан сверху', "y0 = Math.max(0, sy),", "y0 = sy,", T),
  (TC, 'перерисовка: палитра всегда светлая', "pal = pals[(s >> 8) & 1]", "pal = pals[0]", T),
  (TC, 'перерисовка: маска края без учёта подписи (и незагруженная)', "const m = mk ? edgeMask(c.vis, i, c.far) : null;", "const m = edgeMask(c.vis, i, c.far);", T),
  (TC, 'клетка: смещение кадра атласа по y не учтено', "sx + fr.x, sy + fr.y, pal", "sx + fr.x, sy, pal", T),
  (TC, 'клетка: смещение кадра атласа по x не учтено', "sx + fr.x, sy + fr.y, pal", "sx, sy + fr.y, pal", T),
  (TC, 'клетка: отсечение слева снято', "const xa = Math.max(x, cx0),", "const xa = x,", T),
  (TC, 'клетка: отсечение справа снято', "xb = Math.min(x + src.width, cx1),", "xb = x + src.width,", T),
  (TC, 'клетка: отсечение снизу снято', "yb = Math.min(y + src.height, cy1);", "yb = y + src.height;", T),
  (TC, 'клетка: отсечение сверху снято', "ya = Math.max(y, cy0),", "ya = y,", T),
  (TC, 'копия: окно по словам при w % 2 (не % 4)', "if (w % 4) {", "if (w % 2) {", T),
  (TC, 'копия: отрезок слов без конца строки', "while (x < e && words[x >> 2] === ALL) x += 4;", "while (words[x >> 2] === ALL) x += 4;", T),
  (TC, 'номер маски с 0 (первая маска = «без маски»)', "n = maskNos.size + 1;", "n = maskNos.size;", T),
  (TC, 'подпись: маска без проверки загрузки', "const mk = m && res.has(m) ? maskNo(m) : 0;", "const mk = m ? maskNo(m) : 0;", T),
  (TC, 'подпись: клетка вне сетки не отсекается', "  if (!inGrid(map.grid, x, y)) return SIG_NONE;\n", "", T),
  (TC, 'подпись: кадр атласа не проверяется (нет кадра)', "  if (!fr) return SIG_NONE;", "", T),
  (TC, 'покрытие пикселя без маски не ставится', "if (k !== 0) { buf[d + xx] = pal[k]; cov[d + xx] = 1; }", "if (k !== 0) { buf[d + xx] = pal[k]; }", T),
  (TC, 'покрытие пикселя с маской не ставится', "      cov[d + xx] = 1;\n    }\n  }\n}", "    }\n  }\n}", T),
  (TC, 'вид клеток сверяется после сдвига (только при сдвиге)', "    if (c.vis !== vis || c.step !== step", "    if ((view.x !== c.view.x || view.y !== c.view.y) && c.vis !== vis || c.step !== step", T),
  # ---- после первого прогона: № 34 поймана только указателем — отдельно чистка выделения
  (SH, 'веб: кадр провинции оболочки без чистки выделения умерших', "  if (st.prov.selectedMen.length) {", "  if (!smooth && st.prov.selectedMen.length) {", UA),
  # ======== заход 2 этапа 53 (2026-12-04): страховочный проход по правкам этапа 52 (№ 79–) — оси y, знаки, умолчания, порядок
  (PI, 'прыжок: смена вида не сбрасывает состояние (только камера)', " || sm.viewId !== c.viewId) sm = { ...sm, sub: ZERO,", ") sm = { ...sm, sub: ZERO,", U),
  (PI, 'dt без прижима снизу (отрицательный dt)', "const dt = Math.min(SCROLL.maxDtUs, Math.max(0, dtUs)), sec", "const dt = Math.min(SCROLL.maxDtUs, dtUs), sec", U),
  (PI, 'стрелки y: вверх/вниз переставлены', "const ay = axis(up, down, sm.kv.y,", "const ay = axis(down, up, sm.kv.y,", U),
  (PI, 'остаток y гасит упор по x (ось)', "y: hitY ? 0 : ty - whole(ty) },", "y: hitX ? 0 : ty - whole(ty) },", U),
  (PI, 'скорость края y гасит упор по x (ось)', "mv: { x: hitX ? 0 : ax.mv, y: hitY ? 0 : ay.mv },", "mv: { x: hitX ? 0 : ax.mv, y: hitX ? 0 : ay.mv },", U),
  (PI, 'скольжение y гасит упор по x (ось)', "glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }", "glide: { x: hitX ? 0 : ax.g, y: hitX ? 0 : ay.g }", U),
  (PI, 'целая часть пути x — round (не whole)', "const want = { x: c.view.x + whole(tx),", "const want = { x: c.view.x + Math.round(tx),", U),
  (PI, 'край у меньшей границы — без масштаба S', "const edge = atMin ? -SCROLL.edgePxPerSec * k :", "const edge = atMin ? -SCROLL.edgePxPerSec :", U),
  (PI, 'стоп скольжения — без модуля (отрицательное гаснет сразу)', "if (Math.abs(g) < SCROLL.stopGlidePx) g = 0;", "if (g < SCROLL.stopGlidePx) g = 0;", U),
  (PI, 'стоп стрелок — без модуля', "if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", "if (!target && kv < SCROLL.stopPxPerSec) kv = 0;", U),
  (PI, 'стоп края — без модуля', "if (Math.abs(mv) < SCROLL.stopPxPerSec) mv = 0; }", "if (mv < SCROLL.stopPxPerSec) mv = 0; }", U),
  (PI, 'карта: скорость края не гасится', "smooth: { ...sm, kv: ZERO, mv: ZERO, glide: ZERO } } };", "smooth: { ...sm, kv: ZERO, glide: ZERO } } };", U),
  (PI, 'карта: скорость стрелок не гасится', "smooth: { ...sm, kv: ZERO, mv: ZERO, glide: ZERO } } };", "smooth: { ...sm, mv: ZERO, glide: ZERO } } };", U),
  (WM, 'режим без адреса и сборки — классика (умолчание)', "return fallback === 'classic' ? 'classic' : 'web';", "return fallback === 'web' ? 'web' : 'classic';", U),
  (WM, 'порог шага x — round вместо ceil', "return { x: Math.ceil((SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k),", "return { x: Math.round((SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k),", U),
  (SH, 'камера едет и под окном построений (без s.team)', "if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "if (!pc || !s.prov || s.windows?.settings) return s;\n  return { ...s, prov: provSmoothFrame", UA),
  (SH, 'камера стоит под любым окном (не только Settings)', "if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "if (!pc || !s.prov || s.windows || s.team) return s;\n  return { ...s, prov: provSmoothFrame", UA),
  (TC, 'кэш и для окна во всю ширину кадра (>= вместо >)', "win.x + win.w > f.width ||", "win.x + win.w >= f.width ||", T),
  (TC, 'таблицы воды и в дальнем виде', "const tables = water && !far ? water.tables : null,", "const tables = water ? water.tables : null,", T),
  (TC, 'боковая полоса при dy < 0 — со строки 0 (не −dy)', "const y0 = dy > 0 ? 0 : -dy, h", "const y0 = 0, h", T),
  (TC, 'маска: зелёный канал — 5 бит (& 0x1f)', "((((col >> 5) & 0x3f) * s) >> 8) << 5", "((((col >> 5) & 0x1f) * s) >> 8) << 5", T),
  (TC, 'маска: ниже маски — полная яркость (не 1/256)', "const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1;", "const s = (inMy && sx < mw ? mp[sy * mw + sx] + 1 : 256);", T),
  (TC, 'сдвиг: k по высоте окна (dy·h)', "const k = dy * c.win.w + dx, n", "const k = dy * c.win.h + dx, n", T),
]
# эквивалентные: номер → почему (доказательство — out/mutations-52.md)
EQ: dict[int, str] = {
  100: 'зонд (заход 2 этапа 53): у всех кадров атласов near (1940) и far (1019) нет ни одного непрозрачного пикселя за пределами масок края vv001…vv013 / svv001…svv013 (ни по x ≥ ширины, ни по y ≥ высоты маски) — ветка «вне маски» не красит ни одного пикселя',
  38: 'ядро не в провинции при экране игры — только переходно (зонд: 2 раза, Load/вход командой); prov затем заменяет enterScreen (provInputIdle)',
  39: 'provSmoothFrame сам ограничивает dt до maxDtUs = 33334 < 83333 — min лишний',
  41: 'труба шлёт команды ядру, кадр выезда панели и окно построений их не читают; selShown обнуляется до отрисовки',
  45: 'в дальнем виде таблиц воды нет (null) — waterTile(null, …) = тайл; шаг лишь вызывает пустую сверку',
  49: 'начальная подпись не читается: каждую клетку, задевающую окно, до сверки уже записал repaint (с нуля / полоса)',
  50: 'то же, что 49',
  51: 'при dy < 0 полоса длиннее окна: строки ≥ h вне буфера — запись типизированного массива за концом игнорируется, внутри — те же пиксели',
  59: 'прямоугольник ниже окна — строки за концом буфера, запись игнорируется',
  63: 'по данным: у всех 1940 / 1019 кадров атласов fr.x = fr.y = 0 (зонд по 1940 / 1019 кадрам)',
  64: 'то же, что 63',
  68: 'выше прямоугольника клетка пишет свои же пиксели: любая клетка ниже по порядку, накрывающая их, задевает прямоугольник и рисуется следом; строки < 0 — отрицательный индекс, игнорируется',
  73: 'cellSig зовут только repaint и refreshChanged, оба уже отсекли клетку вне сетки',
  74: 'по данным: каждый тайл карт (и шаги воды ближнего вида) имеет кадр атласа (зонд: 0 пропусков)',
}

def git_clean() -> bool:
  return subprocess.run(['git', 'diff', '--quiet', '--', 'port/src'], cwd=ROOT).returncode == 0

def run_group(cmd, timeout):
  """subprocess.run с таймаутом, убивающим всю группу (npx → vitest → воркеры): иначе зависший мутант оставляет сирот."""
  pr = subprocess.Popen(cmd, cwd=PORT, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
  try:
    out, err = pr.communicate(timeout=timeout)
  except subprocess.TimeoutExpired:
    os.killpg(pr.pid, signal.SIGKILL); pr.communicate()
    raise
  return subprocess.CompletedProcess(cmd, pr.returncode, out, err)

def run1(tests):
  try:
    r = run_group(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], TIMEOUT)
  except subprocess.TimeoutExpired:
    return 124, ['ТАЙМАУТ (зависание мутанта)']
  out = r.stdout + r.stderr
  failed = sorted(set(re.findall(r'^\s*×\s+(.+?)\s+\d+ms$', out, re.M)))
  if r.returncode and not failed:
    errs = re.findall(r'(Error[^\n]{0,160}|No test files found[^\n]*)', out)
    failed = [f'ошибка: {errs[0]}' if errs else f'код {r.returncode}']
  return r.returncode, failed

def run(stages):
  for tests in stages:
    code, failed = run1(tests)
    if code != 0 or failed: return code, failed
  return 0, []

if __name__ == '__main__':
  if not git_clean(): sys.exit('port/src грязный до начала — стоп')
  check = '--check' in sys.argv  # только проверить, что каждая мутация применяется (подстрока — ровно одна), тесты не гонять
  pick = [int(a) for a in sys.argv[1:] if a != '--check'] or range(1, len(M) + 1)
  tally = {'пойманы': 0, 'эквивалентны': 0, 'НЕ ПОЙМАНЫ': 0, 'НЕ ПРИМЕНИЛИСЬ': 0}
  print('| № | файл | мутация | красные тесты |')
  print('|---|---|---|---|')
  for n in pick:
    f, what, old, new, tests = M[n - 1] if len(M[n - 1]) == 5 else (*M[n - 1][:2], M[n - 1][2], None, M[n - 1][3])
    p = PORT / 'src' / f
    src = p.read_text()
    mut, miss = src, None
    for o, w in (old if isinstance(old, list) else [(old, new)]):
      if mut.count(o) != 1: miss = f'строка не найдена или не одна ({mut.count(o)}): {o[:70]}'; break
      mut = mut.replace(o, w)
    if miss is None and mut == src: miss = 'замена не меняет файл'
    # мутация, которая не применилась (код уехал), — не «поймана»: строка таблицы и итог, прогон идёт дальше, код выхода 1
    if miss is not None:
      tally['НЕ ПРИМЕНИЛИСЬ'] += 1
      print(f'| {n} | {f} | {what} | **НЕ ПРИМЕНИЛАСЬ**: {miss} |', flush=True); continue
    if check: continue
    def restore(*_):
      p.write_text(src); sys.exit(1)
    prev = signal.signal(signal.SIGTERM, restore)
    p.write_text(mut)
    try:
      code, failed = run(tests)
    finally:
      p.write_text(src); signal.signal(signal.SIGTERM, prev)
    if not git_clean(): sys.exit(f'{n}: port/src грязный после отката — стоп')
    res = ('; '.join(failed)[:400] if failed else (f'эквивалентна: {EQ[n]}' if n in EQ else '**НЕ ПОЙМАНА**'))
    tally['пойманы' if failed else 'эквивалентны' if n in EQ else 'НЕ ПОЙМАНЫ'] += 1
    print(f'| {n} | {f} | {what} | {res} |', flush=True)
  print(f'\nИтог: {len(pick)} — ' + ', '.join(f'{k} {v}' for k, v in tally.items()), flush=True)
  if tally['НЕ ПРИМЕНИЛИСЬ'] or tally['НЕ ПОЙМАНЫ']: sys.exit(1)
