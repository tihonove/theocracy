#!/usr/bin/env python3
# Этап 52: мутации правок поведения (критерий 7). Каждая мутация — замена строки в port/src, прогон тестов, откат.
# Из корня worktree: python3 stages/52-smooth-scroll/src/mutate.py [номер…] → таблица (markdown) в stdout.
# Мутация — замена строки (или список замен). Наборы тестов — по очереди, до первого красного (быстрый — первым).
# e2e-мутации (main.ts) — отдельно, см. out/mutations.md.
import subprocess, sys, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
U = [['tests/smooth-camera.test.ts', 'tests/web-mode.test.ts']]
UA = U + [['tests/app-frame-version.test.ts', 'tests/smooth-camera-sim.test.ts']]
T = [['tests/terrain-cache.test.ts', '-t', 'напрямую'], ['tests/terrain-cache.test.ts']]
M = [
  ('session.ts', 'режим по умолчанию — веб', "app.modeId = opts.mode ?? 'classic'", "app.modeId = opts.mode ?? 'web'", U),
  ('web-mode.ts', 'без параметра адреса — классический', "return fallback === 'classic' ? 'classic' : 'web';", "return 'classic';", U),
  ('web-mode.ts', '?classic не работает', "if (p.has('classic')) return 'classic';", "", U),
  ('session.ts', 'нет вызова shellCameraFrame', "if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());", "", U),
  ('shell.ts', 'в веб-режиме и классическая прокрутка', "prov: smooth ? s.prov : provScrollFrame(", "prov: false ? s.prov : provScrollFrame(", U),
  ('province-input.ts', 'шаг — Эйлер (v·dt), не интеграл', "d = target * sec + (kv0 - target) * tau * (1 - e);", "d = kv * sec;", U),
  ('province-input.ts', 'скорость не зависит от settings51', "k = speedScale(ctx.speed);", "k = 1;", U),
  ('web-mode.ts', 'τ вдвое больше', "tauUs: PROVINCE_FRAME_US,", "tauUs: PROVINCE_FRAME_US * 2,", U),
  ('web-mode.ts', 'предел dt 100 мс', "maxDtUs: 33334,", "maxDtUs: 100000,", U),
  ('province-input.ts', 'dt не ограничен', "const dt = Math.min(SCROLL.maxDtUs, Math.max(0, dtUs))", "const dt = Math.max(0, dtUs)", U),
  ('web-mode.ts', 'порог шага — только стрелки', "(SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k", "SCROLL.arrowsPxPerSec.x * k", U),
  ('province-input.ts', 'прыжок не сбрасывает остаток', "sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок", "sm = { ...sm, at: c.view, viewId: c.viewId };", U),
  ('province-input.ts', 'упор в границу не гасит скорость', "kv: { x: hitX ? 0 : ax.kv, y: hitY ? 0 : ay.kv }", "kv: { x: ax.kv, y: ay.kv }", U),
  ('province-input.ts', 'упор в границу не гасит остаток', "sub: { x: hitX ? 0 : tx - whole(tx), y: hitY ? 0 : ty - whole(ty) }", "sub: { x: tx - whole(tx), y: ty - whole(ty) }", U),
  ('province-input.ts', 'нет порога остановки', "if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", "", U),
  ('province-input.ts', 'край — с разгоном, не сразу', "if (edge) { mv = edge; d += edge * sec; }", "if (edge) { mv = edge + (mv0 - edge) * e; d += edge * sec + (mv0 - edge) * tau * (1 - e); }", U),
  ('shell.ts', 'Settings / окно построений не глушат камеру', "  if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "  if (!pc || !s.prov) return s;\n  return { ...s, prov: provSmoothFrame", U),
  ('province-input.ts', 'карта (вид 2) не стоит', "if (c.viewId === VIEW_MAP) return { ...c, input:", "if (false) return { ...c, input:", U),
  ('province-input.ts', 'Ctrl+Tab не скользит', "const glide0 = { x: sm.glide.x + halvingSum(i.mv.x), y: sm.glide.y + halvingSum(i.mv.y) };", "const glide0 = sm.glide;", U),
  ('province-input.ts', 'нет допуска на погрешность суммы', "const EPS = 1e-9;", "const EPS = 0;", U),
  ('session.ts', 'дробный остаток в ключе кадра', "if (k === 'smooth') return undefined;", "if (k === 'smooth_') return undefined;", U),
  ('session.ts', 'кадр провинции оболочки без флага веб-режима (оба вызова)', "shellProvinceFrame(s, this.frames, this.hit(), smooth);", "shellProvinceFrame(s, this.frames, this.hit());", U),
  # кусок 3: кэш земли (port/src/view/province/terrain-cache.ts) — «кэш == с нуля»
  ('view/province/terrain-cache.ts', 'земля копируется и в дыры (пиксели прошлого кадра затёрты)', "if (words[x >> 2] === ALL) {", "if (true) {", T),
  ('view/province/terrain-cache.ts', 'дыры при окне не по словам — тоже', "for (let x = o; x < e; x++) if (cov[x]) px[d + x] = buf[x];", "for (let x = o; x < e; x++) px[d + x] = buf[x];", T),
  ('view/province/terrain-cache.ts', 'вид клеток не сверяется (вода, туман не обновляются)', "      refreshChanged(c, res, scale);\n", "", T),
  ('view/province/terrain-cache.ts', 'сверка — только при смене тумана (вода не обновляется)', "if (c.vis !== vis || c.step !== step ||", "if (c.vis !== vis ||", T),
  ('view/province/terrain-cache.ts', 'открывшаяся полоса справа/слева не дорисовывается', "if (dx > 0) repaint(c, res, scale, win.w - dx, y0, dx, h);", "if (dx > 0) {}", T),
  ('view/province/terrain-cache.ts', 'открывшаяся полоса снизу не дорисовывается', "if (dy > 0) repaint(c, res, scale, 0, win.h - dy, win.w, dy);", "if (dy > 0) {}", T),
  ('view/province/terrain-cache.ts', 'покрытие не сдвигается с буфером', "for (const a of [c.buf, c.cov]) {", "for (const a of [c.buf]) {", T),
  ('view/province/terrain-cache.ts', 'смена карты не сбрасывает кэш', "c.atlas !== atlas || c.map !== map\n", "c.atlas !== atlas\n", T),
  ('view/province/terrain-cache.ts', 'смена окна (боковая панель) не сбрасывает кэш', "|| c.win.x !== win.x || c.win.y !== win.y || c.win.w !== win.w || c.win.h !== win.h) {", ") {", T),
  ('view/province/terrain-cache.ts', 'смена атласа (ближний ↔ дальний) не сбрасывает кэш', "c.atlas !== atlas || c.map !== map\n", "c.map !== map\n", T),
  ('view/province/terrain-cache.ts', 'перерисовка клетки — без соседей (только она сама)', "    const i = cellIndex(map.grid, x, y), s = cellSig(c, res, x, y);\n    c.sig[i] = s;\n    if (s === SIG_NONE) return;", "    const i = cellIndex(map.grid, x, y), s = cellSig(c, res, x, y);\n    if (rw === scale.cw && rh === scale.ch && (sx !== rx || sy !== ry)) return;\n    c.sig[i] = s;\n    if (s === SIG_NONE) return;", T),
  ('view/province/terrain-cache.ts', 'прыжок больше окна — сдвиг вместо перерисовки', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (false) {", T),
  # заход 2 (после валидатора: V*, T* — его номера; остальное — свой проход по git diff main -- port/src)
  ('province-input.ts', 'V1: скорость края не зависит от settings51', "const edge = atMin ? -SCROLL.edgePxPerSec * k : atMax ? SCROLL.edgePxPerSec * k : 0;", "const edge = atMin ? -SCROLL.edgePxPerSec : atMax ? SCROLL.edgePxPerSec : 0;", U),
  ('province-input.ts', 'V2: у затухания края нет порога остановки', "if (Math.abs(mv) < SCROLL.stopPxPerSec) mv = 0; }", "}", U),
  ('province-input.ts', 'V11: знак у левого/верхнего края', "const edge = atMin ? -SCROLL.edgePxPerSec * k", "const edge = atMin ? SCROLL.edgePxPerSec * k", U),
  ('province-input.ts', 'знак у правого/нижнего края', "atMax ? SCROLL.edgePxPerSec * k : 0", "atMax ? -SCROLL.edgePxPerSec * k : 0", U),
  ('province-input.ts', 'верхний край — по столбцу 0, не по строке 0', "pointer.y === 0, pointer.y === SCREEN_H - 1", "pointer.x === 0, pointer.y === SCREEN_H - 1", U),
  ('province-input.ts', 'правый край — столбец 800 вместо 799', "pointer.x === SCREEN_W - 1);", "pointer.x === SCREEN_W);", U),
  ('province-input.ts', 'стрелки влево/вправо перепутаны', "axis(left, right, sm.kv.x", "axis(right, left, sm.kv.x", U),
  ('province-input.ts', 'стрелки вверх/вниз перепутаны', "axis(up, down, sm.kv.y", "axis(down, up, sm.kv.y", U),
  ('province-input.ts', 'по y — скорость стрелок x', "glide0.y, SCROLL.arrowsPxPerSec.y,", "glide0.y, SCROLL.arrowsPxPerSec.x,", U),
  ('province-input.ts', 'V9: целая часть — округление', "const whole = (v: number): number => Math.trunc(v + Math.sign(v) * EPS);", "const whole = (v: number): number => Math.round(v);", U),
  ('province-input.ts', 'целая часть — вниз (floor), не к нулю', "const whole = (v: number): number => Math.trunc(v + Math.sign(v) * EPS);", "const whole = (v: number): number => Math.floor(v + Math.sign(v) * EPS);", U),
  ('province-input.ts', 'V10: прыжок — без сравнения вида', " || sm.viewId !== c.viewId) sm = ", ") sm = ", U),
  ('province-input.ts', 'V14: порог стопа стрелок и при удержании', "if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", "if (Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", U),
  ('province-input.ts', 'V15: упор не гасит скольжение', "glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }", "glide: { x: ax.g, y: ay.g }", U),
  ('province-input.ts', 'упор не гасит скорость края', "mv: { x: hitX ? 0 : ax.mv, y: hitY ? 0 : ay.mv }", "mv: { x: ax.mv, y: ay.mv }", U),
  ('province-input.ts', 'V4: упор по y не гасит остаток', "y: hitY ? 0 : ty - whole(ty)", "y: ty - whole(ty)", U),
  ('province-input.ts', 'V5: упор по y не гасит скорость стрелок', "y: hitY ? 0 : ay.kv", "y: ay.kv", U),
  ('province-input.ts', 'V16: dt без max(0, ·)', "Math.min(SCROLL.maxDtUs, Math.max(0, dtUs))", "Math.min(SCROLL.maxDtUs, dtUs)", U),
  ('province-input.ts', 'V3: нет порога остатка скольжения', "if (Math.abs(g) < SCROLL.stopGlidePx) g = 0;", "", U),
  ('province-input.ts', 'V8: путь Ctrl+Tab = 2·mv', "const halvingSum = (m: number): number => { let t = 0; for (let v = m; v; v = half(v)) t += v; return t; };", "const halvingSum = (m: number): number => 2 * m;", U),
  ('province-input.ts', 'V12: нижний край — строка 600', "pointer.y === SCREEN_H - 1);", "pointer.y === SCREEN_H);", U),
  ('province-input.ts', 'карта: скорости и скольжение не обнуляются', "smooth: { ...sm, kv: ZERO, mv: ZERO, glide: ZERO } } };", "smooth: sm } };", U),
  ('province-input.ts', 'карта: скорость Ctrl+Tab оригинала (input.mv) не обнуляется', "return { ...c, input: { ...i, mv: ZERO, smooth: { ...sm,", "return { ...c, input: { ...i, smooth: { ...sm,", U),
  ('province-input.ts', 'кадр: input.mv не обнуляется (скольжение добавляется каждый кадр)', "return { ...c, view, input: { ...i, mv: ZERO, smooth: next } };", "return { ...c, view, input: { ...i, smooth: next } };", U),
  ('province-input.ts', 'путь без дробного остатка прошлых кадров', "const tx = sm.sub.x + ax.d, ty = sm.sub.y + ay.d;", "const tx = ax.d, ty = ay.d;", U),
  ('province-input.ts', 'затухание без пути (камера встаёт сразу)', "mv = mv0 * e; d += mv0 * tau * (1 - e);", "mv = mv0 * e;", U),
  ('province-input.ts', 'скольжение без пути', "    d += g0 - g;\n", "", U),
  ('web-mode.ts', 'W1: ?web не работает', "if (p.has('web')) return 'web';", "", U),
  ('web-mode.ts', 'W2: веб без плавной прокрутки', "web: { smoothScroll: true },", "web: { smoothScroll: false },", U),
  ('web-mode.ts', 'W3: refSpeed 40', "refSpeed: 80,", "refSpeed: 40,", U),
  ('web-mode.ts', 'W4: порог шага — round, не ceil', "{ x: Math.ceil((SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k), y: Math.ceil(", "{ x: Math.round((SCROLL.arrowsPxPerSec.x + SCROLL.edgePxPerSec) * k), y: Math.round(", U),
  ('web-mode.ts', 'W5: скорость края 500', "edgePxPerSec: 480,", "edgePxPerSec: 500,", U),
  ('web-mode.ts', 'W6: стрелки 600 по x', "arrowsPxPerSec: { x: 588, y: 372 },", "arrowsPxPerSec: { x: 600, y: 372 },", U),
  ('web-mode.ts', 'W7: порог стопа 20 пикс./с', "stopPxPerSec: 2,", "stopPxPerSec: 20,", U),
  ('web-mode.ts', 'W8: порог остатка скольжения 0', "stopGlidePx: 0.5,", "stopGlidePx: 0,", U),
  ('session.ts', 'S1: режим веб — без MODES (всегда classic)', "app.mode = MODES[app.modeId];", "app.mode = MODES.classic;", U),
  ('session.ts', 'S2: shellCameraFrame с dt = 16667 (V7)', "shellCameraFrame(this.shell, dtUs, this.hit())", "shellCameraFrame(this.shell, 16667, this.hit())", U),
  ('session.ts', 'S3: плавная камера и в классике', "const smooth = this.mode.smoothScroll;", "const smooth = true;", U),
  ('session.ts', 'S4: кадр провинции оболочки (выезд панели) без флага веб-режима', "        this.shell = provFrame(sl.state);", "        this.shell = shellProvinceFrame(sl.state, this.frames, this.hit());", U),
  ('session.ts', 'S5: кадр после входа командой без флага веб-режима', "!== f0) this.shell = provFrame(this.shell);", "!== f0) this.shell = shellProvinceFrame(this.shell, this.frames, this.hit());", U),
  ('session.ts', 'S6: камера — после кадра ядра', [("      if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());\n", ""), ("      this.msgFrame(f0, from, work);\n", "      this.msgFrame(f0, from, work);\n      if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());\n")], UA),
  ('shell.ts', 'H1: окно Settings не глушит камеру (V6)', "  if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "  if (!pc || !s.prov || s.team) return s;\n  return { ...s, prov: provSmoothFrame", U),
  ('shell.ts', 'H2: окно построений не глушит камеру', "  if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "  if (!pc || !s.prov || s.windows?.settings) return s;\n  return { ...s, prov: provSmoothFrame", U),
  ('shell.ts', 'H3: камера и вне экрана игры', "  const pc = s.screen === 'game' && s.prov ? hit?.province?.() ?? null : null;\n  if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", "  const pc = s.prov ? hit?.province?.() ?? null : null;\n  if (!pc || !s.prov || s.windows?.settings || s.team) return s;\n  return { ...s, prov: provSmoothFrame", UA),
  ('view/province/terrain-cache.ts', 'T5: подпись не различает маски края', "const mk = m && res.has(m) ? maskNo(m) : 0;", "const mk = m && res.has(m) ? 1 : 0;", T),
  ('view/province/terrain-cache.ts', 'T1: сверка без числа масок', " || c.dark !== dark || c.masks !== masks) {", " || c.dark !== dark) {", T),
  ('view/province/terrain-cache.ts', 'T2: сверка без «тёмной» земли', " || c.dark !== dark || c.masks", " || c.masks", T),
  ('view/province/terrain-cache.ts', 'сверка без таблиц воды', " || c.tables !== tables ||", " ||", T),
  ('view/province/terrain-cache.ts', 'вода и в дальнем виде', "const tables = water && !far ? water.tables : null", "const tables = water ? water.tables : null", T),
  ('view/province/terrain-cache.ts', '«тёмная» земля с маской края', "const m = c.dark ? null : edgeMask(vis, i, c.far);", "const m = edgeMask(vis, i, c.far);", T),
  ('view/province/terrain-cache.ts', 'T6: палитра тумана не в подписи', "const pal = c.dark || !cellVisible(vis, i) ? 1 : 0;", "const pal = c.dark ? 1 : 0;", T),
  ('view/province/terrain-cache.ts', 'T4: клетки построек не исключены', "if (map.flags[i] & SKIP_FLAG || (vis && vis.owner[i] >= 0)) return SIG_NONE;", "if (map.flags[i] & SKIP_FLAG) return SIG_NONE;", T),
  ('view/province/terrain-cache.ts', 'клетки с флагом «не рисовать» рисуются', "if (map.flags[i] & SKIP_FLAG || (vis", "if ((vis", T),
  ('view/province/terrain-cache.ts', 'T8: смена win.x не сбрасывает кэш', "|| c.win.x !== win.x || c.win.y", "|| c.win.y", T),
  ('view/province/terrain-cache.ts', 'смена win.y не сбрасывает кэш', " || c.win.y !== win.y ||", " ||", T),
  ('view/province/terrain-cache.ts', 'смена win.w не сбрасывает кэш', " || c.win.w !== win.w ||", " ||", T),
  ('view/province/terrain-cache.ts', 'смена win.h не сбрасывает кэш', " || c.win.h !== win.h) {", ") {", T),
  ('view/province/terrain-cache.ts', 'окно за левым краем кадра — через кэш', "|| win.x < 0 || win.y < 0", "|| win.y < 0", T),
  ('view/province/terrain-cache.ts', 'окно за верхним краем кадра — через кэш', "|| win.y < 0 || win.w <= 0", "|| win.w <= 0", T),
  ('view/province/terrain-cache.ts', 'пустое окно по ширине — через кэш', "|| win.w <= 0 || win.h <= 0", "|| win.h <= 0", T),
  ('view/province/terrain-cache.ts', 'пустое окно по высоте — через кэш', "|| win.h <= 0 || win.x + win.w", "|| win.x + win.w", T),
  ('view/province/terrain-cache.ts', 'окно за правым краем кадра — через кэш', "|| win.x + win.w > f.width || win.y", "|| win.y", T),
  ('view/province/terrain-cache.ts', 'окно за нижним краем кадра — через кэш', " || win.y + win.h > f.height) {", ") {", T),
  ('view/province/terrain-cache.ts', 'полоса сверху (камера вверх) не дорисовывается', "else if (dy < 0) repaint(c, res, scale, 0, 0, win.w, -dy);", "", T),
  ('view/province/terrain-cache.ts', 'полоса слева (камера влево) не дорисовывается', "else if (dx < 0) repaint(c, res, scale, 0, y0, -dx, h);", "", T),
  ('view/province/terrain-cache.ts', 'T3: боковая полоса при сдвиге вверх — от строки 0', "const y0 = dy > 0 ? 0 : -dy", "const y0 = 0", T),
  ('view/province/terrain-cache.ts', 'сдвиг буфера — всегда в одну сторону', "    if (k > 0) a.copyWithin(0, k, n);\n    else a.copyWithin(-k, 0, n + k);", "    a.copyWithin(0, Math.abs(k), n);", T),
  ('view/province/terrain-cache.ts', 'перерисовка не сбрасывает покрытие', "  for (let y = ry; y < ry + rh; y++) cov.fill(0, y * bw + rx, y * bw + rx + rw);\n", "", T),
  ('view/province/terrain-cache.ts', 'прозрачные пиксели тайла рисуются', "if (k !== 0) { buf[d + xx] = pal[k]; cov[d + xx] = 1; }", "{ buf[d + xx] = pal[k]; cov[d + xx] = 1; }", T),
  ('view/province/terrain-cache.ts', 'маска без +1', "const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1;", "const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0);", T),
  ('view/province/terrain-cache.ts', 'маска без проверки размера', "const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1;", "const s = (mp[sy * mw + sx] ?? 0) + 1;", T),
  ('view/province/terrain-cache.ts', 'слово с дырой — копируется целиком', "} else for (const z = x + 4; x < z; x++) if (cov[x]) px[d + x] = buf[x];", "} else for (const z = x + 4; x < z; x++) px[d + x] = buf[x];", T),
  ('view/province/terrain-cache.ts', 'T9 (заход 1 — эквивалентна) убрана: подпись пишет repaint; мутация — repaint не пишет подпись', "    c.sig[i] = s;\n    if (s === SIG_NONE) return;", "    if (s === SIG_NONE) return;", T),
  # эквивалентные (доказательство — out/mutations.md, раздел «Эквивалентные»); номера — в EQ ниже
  ('view/province/terrain-cache.ts', 'T7: прыжок ровно на ширину окна — сдвиг, не перерисовка', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (Math.abs(dx) > win.w || Math.abs(dy) > win.h) {", T),
  ('view/province/terrain-cache.ts', 'сверка: клетка вне сетки не пропускается', "    if (!inGrid(c.map.grid, x, y)) return;\n    const i = cellIndex(c.map.grid, x, y), s = cellSig(c, res, x, y);\n    if (s === c.sig[i]) return;", "    const i = cellIndex(c.map.grid, x, y), s = cellSig(c, res, x, y);\n    if (s === c.sig[i]) return;", T),
  ('province-input.ts', 'начальная плавная камера — at = (0, 0)', "let sm: SmoothCam = i.smooth ?? { sub: ZERO, kv: ZERO, mv: ZERO, glide: ZERO, at: c.view, viewId: c.viewId };", "let sm: SmoothCam = i.smooth ?? { sub: ZERO, kv: ZERO, mv: ZERO, glide: ZERO, at: ZERO, viewId: c.viewId };", U),
  # заход 3: пять живых у валидатора (H3, S74 = № 74, P1, P4, W5) и проход по классам: сравнения ±1 и строгость, флаги режима и
  # вида в каждой точке вызова, перепутанные оси и знаки
  ('shell.ts', 'H3: веб — классическая прокрутка и в дальнем виде', "prov: smooth ? s.prov : provScrollFrame(", "prov: smooth && s.prov.viewId !== 1 ? s.prov : provScrollFrame(", U),
  ('shell.ts', 'H3: веб — классическая прокрутка и в ближнем виде', "prov: smooth ? s.prov : provScrollFrame(", "prov: smooth && s.prov.viewId !== 0 ? s.prov : provScrollFrame(", U),
  ('shell.ts', 'H3: веб — классическая прокрутка и на карте', "prov: smooth ? s.prov : provScrollFrame(", "prov: smooth && s.prov.viewId !== 2 ? s.prov : provScrollFrame(", U),
  ('province-input.ts', 'P1: край — 2 столбца (≤ 1, ≥ 798)', "pointer.x === 0, pointer.x === SCREEN_W - 1);", "pointer.x <= 1, pointer.x >= SCREEN_W - 2);", U),
  ('province-input.ts', 'P1: край — 2 строки (≤ 1, ≥ 598)', "pointer.y === 0, pointer.y === SCREEN_H - 1);", "pointer.y <= 1, pointer.y >= SCREEN_H - 2);", U),
  ('province-input.ts', 'левый край — столбец 1', "pointer.x === 0, pointer.x === SCREEN_W - 1);", "pointer.x === 1, pointer.x === SCREEN_W - 1);", U),
  ('province-input.ts', 'правый край — столбец 798', "pointer.x === 0, pointer.x === SCREEN_W - 1);", "pointer.x === 0, pointer.x === SCREEN_W - 2);", U),
  ('province-input.ts', 'верхний край — строка 1', "pointer.y === 0, pointer.y === SCREEN_H - 1);", "pointer.y === 1, pointer.y === SCREEN_H - 1);", U),
  ('province-input.ts', 'нижний край — строка 598', "pointer.y === 0, pointer.y === SCREEN_H - 1);", "pointer.y === 0, pointer.y === SCREEN_H - 2);", U),
  ('province-input.ts', 'P4: сброс остатка у упора — оси перепутаны', "sub: { x: hitX ? 0 : tx - whole(tx), y: hitY ? 0 : ty - whole(ty) }", "sub: { x: hitY ? 0 : tx - whole(tx), y: hitX ? 0 : ty - whole(ty) }", U),
  ('province-input.ts', 'сброс скорости стрелок у упора — оси перепутаны', "kv: { x: hitX ? 0 : ax.kv, y: hitY ? 0 : ay.kv }", "kv: { x: hitY ? 0 : ax.kv, y: hitX ? 0 : ay.kv }", U),
  ('province-input.ts', 'сброс скорости края у упора — оси перепутаны', "mv: { x: hitX ? 0 : ax.mv, y: hitY ? 0 : ay.mv }", "mv: { x: hitY ? 0 : ax.mv, y: hitX ? 0 : ay.mv }", U),
  ('province-input.ts', 'сброс скольжения у упора — оси перепутаны', "glide: { x: hitX ? 0 : ax.g, y: hitY ? 0 : ay.g }", "glide: { x: hitY ? 0 : ax.g, y: hitX ? 0 : ay.g }", U),
  ('province-input.ts', 'упор по x — по сравнению y', "const hitX = view.x !== want.x, hitY", "const hitX = view.y !== want.y, hitY", U),
  ('province-input.ts', 'упор по y — по сравнению x', "hitY = view.y !== want.y; // упор", "hitY = view.x !== want.x; // упор", U),
  ('web-mode.ts', 'W5: порог стопа 0,5 пикс./с', "stopPxPerSec: 2,", "stopPxPerSec: 0.5,", U),
  ('province-input.ts', 'порог стопа стрелок — ≤ (не <)', "if (!target && Math.abs(kv) < SCROLL.stopPxPerSec) kv = 0;", "if (!target && Math.abs(kv) <= SCROLL.stopPxPerSec) kv = 0;", U),
  ('province-input.ts', 'порог стопа края — ≤ (не <)', "if (Math.abs(mv) < SCROLL.stopPxPerSec) mv = 0; }", "if (Math.abs(mv) <= SCROLL.stopPxPerSec) mv = 0; }", U),
  ('province-input.ts', 'порог скольжения — ≤ (не <)', "if (Math.abs(g) < SCROLL.stopGlidePx) g = 0;", "if (Math.abs(g) <= SCROLL.stopGlidePx) g = 0;", U),
  ('province-input.ts', 'dt не меньше 1 мкс (max(1, ·))', "Math.min(SCROLL.maxDtUs, Math.max(0, dtUs))", "Math.min(SCROLL.maxDtUs, Math.max(1, dtUs))", U),
  ('province-input.ts', 'прыжок — без сравнения x', "if (sm.at.x !== c.view.x || ", "if (", U),
  ('province-input.ts', 'прыжок — без сравнения y', " || sm.at.y !== c.view.y || ", " || ", U),
  ('province-input.ts', 'прыжок — x камеры сравнивается с y', "if (sm.at.x !== c.view.x || ", "if (sm.at.x !== c.view.y || ", U),
  ('province-input.ts', 'стоит дальний вид, а не карта', "if (c.viewId === VIEW_MAP) return { ...c, input:", "if (c.viewId === VIEW_FAR) return { ...c, input:", U),
  ('province-input.ts', 'ось x — скорость стрелок оси y', "axis(left, right, sm.kv.x, sm.mv.x, glide0.x,", "axis(left, right, sm.kv.y, sm.mv.x, glide0.x,", U),
  ('province-input.ts', 'ось x — скорость края оси y', "axis(left, right, sm.kv.x, sm.mv.x, glide0.x,", "axis(left, right, sm.kv.x, sm.mv.y, glide0.x,", U),
  ('province-input.ts', 'ось x — скольжение оси y', "axis(left, right, sm.kv.x, sm.mv.x, glide0.x,", "axis(left, right, sm.kv.x, sm.mv.x, glide0.y,", U),
  ('province-input.ts', 'ось y — скорость стрелок оси x', "axis(up, down, sm.kv.y, sm.mv.y, glide0.y,", "axis(up, down, sm.kv.x, sm.mv.y, glide0.y,", U),
  ('province-input.ts', 'ось y — скорость края оси x', "axis(up, down, sm.kv.y, sm.mv.y, glide0.y,", "axis(up, down, sm.kv.y, sm.mv.x, glide0.y,", U),
  ('province-input.ts', 'ось y — скольжение оси x', "axis(up, down, sm.kv.y, sm.mv.y, glide0.y,", "axis(up, down, sm.kv.y, sm.mv.y, glide0.x,", U),
  ('province-input.ts', 'Ctrl+Tab: путь x из mv по y', "x: sm.glide.x + halvingSum(i.mv.x)", "x: sm.glide.x + halvingSum(i.mv.y)", U),
  ('province-input.ts', 'Ctrl+Tab: путь y из скольжения x', "y: sm.glide.y + halvingSum(i.mv.y)", "y: sm.glide.x + halvingSum(i.mv.y)", U),
  ('province-input.ts', 'камера: x += путь y', "const want = { x: c.view.x + whole(tx), y: c.view.y + whole(ty) };", "const want = { x: c.view.x + whole(ty), y: c.view.y + whole(tx) };", U),
  ('province-input.ts', 'путь x — с остатком y', "const tx = sm.sub.x + ax.d, ty = sm.sub.y + ay.d;", "const tx = sm.sub.y + ax.d, ty = sm.sub.y + ay.d;", U),
  ('province-input.ts', 'остаток y — от пути x', "y: hitY ? 0 : ty - whole(ty) }", "y: hitY ? 0 : tx - whole(tx) }", U),
  ('province-input.ts', 'знак стрелок перепутан', "const target = ((plus ? 1 : 0) - (minus ? 1 : 0))", "const target = ((minus ? 1 : 0) - (plus ? 1 : 0))", U),
  ('session.ts', 'камера — в начале такта (до титров, конца партии, окон миссий, итогов боя)', [("      if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());\n", ""), ("    this.repeatActions(shellBoxFrame(this.shell, this.lay, this.hit()));", "    this.repeatActions(shellBoxFrame(this.shell, this.lay, this.hit()));\n    if (this.mode.smoothScroll) this.shell = shellCameraFrame(this.shell, dtUs, this.hit());")], U),
  ('session.ts', 'оба кадра провинции оболочки — с обратным флагом', "shellProvinceFrame(s, this.frames, this.hit(), smooth);", "shellProvinceFrame(s, this.frames, this.hit(), !smooth);", U),
  ('web-mode.ts', '?web проверяется раньше ?classic', "  if (p.has('classic')) return 'classic';\n  if (p.has('web')) return 'web';", "  if (p.has('web')) return 'web';\n  if (p.has('classic')) return 'classic';", U),
  ('web-mode.ts', 'запасной режим: всё, кроме web, — классика', "return fallback === 'classic' ? 'classic' : 'web';", "return fallback !== 'web' && fallback !== undefined ? 'classic' : 'web';", U),
  ('view/province/terrain-cache.ts', 'прыжок — уже с |dx| ≥ w − 1', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (Math.abs(dx) >= win.w - 1 || Math.abs(dy) >= win.h) {", T),
  ('view/province/terrain-cache.ts', 'прыжок — уже с |dy| ≥ h − 1', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h - 1) {", T),
  ('view/province/terrain-cache.ts', 'T14: прыжок только по |dx|', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (Math.abs(dx) >= win.w) {", T),
  ('view/province/terrain-cache.ts', 'окно у левого края кадра (x = 0) — без кэша', "|| win.x < 0 || win.y < 0", "|| win.x <= 0 || win.y < 0", T),
  ('view/province/terrain-cache.ts', 'окно вровень с правым краем кадра — без кэша', "|| win.x + win.w > f.width ||", "|| win.x + win.w >= f.width ||", T),
  ('view/province/terrain-cache.ts', 'сдвиг: dx и dy перепутаны', "        shift(c, dx, dy);", "        shift(c, dy, dx);", T),
  ('view/province/terrain-cache.ts', 'сдвиг буфера по строке — на высоту окна', "const k = dy * c.win.w + dx, n = c.buf.length;", "const k = dy * c.win.h + dx, n = c.buf.length;", T),
  ('view/province/terrain-cache.ts', 'полоса снизу — от строки h − dy + 1', "if (dy > 0) repaint(c, res, scale, 0, win.h - dy, win.w, dy);", "if (dy > 0) repaint(c, res, scale, 0, win.h - dy + 1, win.w, dy - 1);", T),
  ('view/province/terrain-cache.ts', 'полоса справа — на столбец уже', "if (dx > 0) repaint(c, res, scale, win.w - dx, y0, dx, h);", "if (dx > 0) repaint(c, res, scale, win.w - dx + 1, y0, dx - 1, h);", T),
  ('view/province/terrain-cache.ts', 'боковая полоса — на строку короче', "const y0 = dy > 0 ? 0 : -dy, h = win.h - Math.abs(dy);", "const y0 = dy > 0 ? 0 : -dy, h = win.h - Math.abs(dy) - 1;", T),
  ('view/province/terrain-cache.ts', 'перерисовка: начало обхода — y окна вместо x', "walkCells({ x: c.view.x + rx, y: c.view.y + ry }", "walkCells({ x: c.view.x + ry, y: c.view.y + ry }", T),
  ('view/province/terrain-cache.ts', 'покрытие: строка — по высоте буфера', "for (let y = ry; y < ry + rh; y++) cov.fill(0, y * bw + rx, y * bw + rx + rw);", "for (let y = ry; y < ry + rh; y++) cov.fill(0, y * bw + rx, y * bw + rx + rw - 1);", T),
  ('view/province/terrain-cache.ts', 'копия в кадр — строка кадра со сдвигом x окна по y', "const o = y * w, d = (c.win.y + y) * f.width + c.win.x - o, e = o + w;\n    let x = o;", "const o = y * w, d = (c.win.y + y) * f.width + c.win.y - o, e = o + w;\n    let x = o;", T),
  ('view/province/terrain-cache.ts', 'маска: строка — по высоте маски', "const sy = yy - y, mw = mask.width, mp = mask.pixels, inMy = sy < mask.height;", "const sy = yy - y, mw = mask.width, mp = mask.pixels, inMy = sy < mask.height - 1;", T),
  ('view/province/terrain-cache.ts', 'маска: столбец ≤ ширины (≤ вместо <)', "const s = (inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1;", "const s = (inMy && sx <= mw ? mp[sy * mw + sx] : 0) + 1;", T),
  ('view/province/terrain-cache.ts', 'клетки построек: owner > 0 (T11)', "(vis && vis.owner[i] >= 0)", "(vis && vis.owner[i] > 0)", T),
  # заход 4: каждое место, где в provSmoothFrame берётся dt, — сырой dtUs вместо ограниченного (N12 валидатора и соседи)
  ('province-input.ts', 'N12: затухание e = exp(−dtUs/τ) по сырому dt', "const e = Math.exp(-dt / SCROLL.tauUs)", "const e = Math.exp(-dtUs / SCROLL.tauUs)", U),
  ('province-input.ts', 'путь sec = dtUs/10⁶ по сырому dt', "sec = dt / US_PER_SEC,", "sec = dtUs / US_PER_SEC,", U),
  ('province-input.ts', 'и e, и sec по сырому dt', [("const e = Math.exp(-dt / SCROLL.tauUs)", "const e = Math.exp(-dtUs / SCROLL.tauUs)"), ("sec = dt / US_PER_SEC,", "sec = dtUs / US_PER_SEC,")], U),
]
# эквивалентные: номер → почему (не «поймана», а доказано, что поведение то же)
EQ = {
  105: 'у кадров ближнего вида столбцы ≥ 95 прозрачны (src/atlas-bounds.ts) — за узкой маской пикселей нет',
  109: 'клетка вне сетки — SIG_NONE, лишняя перерисовка тех же пикселей',
  110: 'сброс при «прыжке» обнуляет sub и glide, а они в начальном значении и так 0',
  165: 'то же, что 105: столбец 95 у кадров ближнего вида прозрачен — чтение за узкой маской не случается',
}

def run1(tests):
  r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], cwd=PORT, capture_output=True, text=True)
  out = r.stdout + r.stderr
  failed = sorted(set(re.findall(r'^\s*×\s+(.+?)\s+\d+ms$', out, re.M)))
  return r.returncode, failed

def run(stages):
  for tests in stages:
    code, failed = run1(tests)
    if code != 0 or failed: return code, failed
  return 0, []

pick = [int(a) for a in sys.argv[1:]] or range(1, len(M) + 1)
print('| № | файл | мутация | красные тесты |')
print('|---|---|---|---|')
for n in pick:
  f, what, old, new, tests = M[n - 1] if len(M[n - 1]) == 5 else (*M[n - 1][:2], M[n - 1][2], None, M[n - 1][3])
  p = PORT / 'src' / f if '/' in f else PORT / 'src/app' / f
  src = p.read_text()
  mut = src
  for o, w in (old if isinstance(old, list) else [(old, new)]):
    assert mut.count(o) == 1, f'{n}: строка не найдена или не одна: {o[:60]}'
    mut = mut.replace(o, w)
  p.write_text(mut)
  try:
    code, failed = run(tests)
  finally:
    p.write_text(src)
  res = '; '.join(failed) if failed else (f'эквивалентна: {EQ[n]}' if code == 0 and n in EQ else '**НЕ ПОЙМАНА**' if code == 0 else f'код {code} (ошибка прогона)')
  print(f'| {n} | {f} | {what} | {res} |', flush=True)
