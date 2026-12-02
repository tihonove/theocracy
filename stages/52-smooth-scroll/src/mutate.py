#!/usr/bin/env python3
# Этап 52: мутации правок поведения (критерий 7). Каждая мутация — замена строки в port/src, прогон тестов, откат.
# Из корня worktree: python3 stages/52-smooth-scroll/src/mutate.py [номер…] → таблица (markdown) в stdout.
# e2e-мутации (main.ts) — отдельно, см. out/mutations.md.
import subprocess, sys, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
U = ['tests/smooth-camera.test.ts', 'tests/web-mode.test.ts']
T = ['tests/terrain-cache.test.ts']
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
  ('view/province/terrain-cache.ts', 'смена карты не сбрасывает кэш', "c.atlas !== atlas || c.map !== map ||", "c.atlas !== atlas ||", T),
  ('view/province/terrain-cache.ts', 'смена окна (боковая панель) не сбрасывает кэш', "|| c.win.x !== win.x || c.win.y !== win.y || c.win.w !== win.w || c.win.h !== win.h) {", ") {", T),
  ('view/province/terrain-cache.ts', 'смена атласа (ближний ↔ дальний) не сбрасывает кэш', "c.atlas !== atlas || c.map !== map ||", "c.map !== map ||", T),
  ('view/province/terrain-cache.ts', 'перерисовка клетки — без соседей (только она сама)', "    const i = cellIndex(map.grid, x, y), s = cellSig(c, res, x, y);\n    c.sig[i] = s;\n    if (s === SIG_NONE) return;", "    const i = cellIndex(map.grid, x, y), s = cellSig(c, res, x, y);\n    if (rw === scale.cw && rh === scale.ch && (sx !== rx || sy !== ry)) return;\n    c.sig[i] = s;\n    if (s === SIG_NONE) return;", T),
  ('view/province/terrain-cache.ts', 'прыжок больше окна — сдвиг вместо перерисовки', "if (Math.abs(dx) >= win.w || Math.abs(dy) >= win.h) {", "if (false) {", T),
]

def run(tests):
  r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], cwd=PORT, capture_output=True, text=True)
  out = r.stdout + r.stderr
  failed = sorted(set(re.findall(r'^\s*×\s+(.+?)\s+\d+ms$', out, re.M)))
  return r.returncode, failed

pick = [int(a) for a in sys.argv[1:]] or range(1, len(M) + 1)
print('| № | файл | мутация | красные тесты |')
print('|---|---|---|---|')
for n in pick:
  f, what, old, new, tests = M[n - 1]
  p = PORT / 'src' / f if '/' in f else PORT / 'src/app' / f
  src = p.read_text()
  assert src.count(old) == 1, f'{n}: строка не найдена или не одна: {old[:60]}'
  p.write_text(src.replace(old, new))
  try:
    code, failed = run(tests)
  finally:
    p.write_text(src)
  res = '; '.join(failed) if failed else ('**НЕ ПОЙМАНА**' if code == 0 else f'код {code} (ошибка прогона)')
  print(f'| {n} | {f} | {what} | {res} |', flush=True)
