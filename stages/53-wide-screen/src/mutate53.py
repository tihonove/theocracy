#!/usr/bin/env python3
# Этап 53, критерий 11: мутации по правкам этапа 53 (кусок 1 — кадр W×600, слой center, ввод со сдвигом, resize, страница).
# Следующие куски дописывают свои мутации в конец M (номера не переиспользуются). Кусок 2 поменял текст кода под мутациями
# 29, 40–45, 48 (слой province) — строки поправлены, смысл тот же.
# Из корня worktree: python3 stages/53-wide-screen/src/mutate53.py [номер…] → таблица (markdown) в stdout.
# Мутация — точная замена текста (ровно одно вхождение; или список замен) в файле port/<путь>. Наборы тестов — по очереди, до
# первого красного (быстрый первым); набор E2E — свой спек playwright (дев-сервер порта 5192, playwright.wide53.config.ts).
# Файл возвращается в finally; после каждой — `git diff --quiet -- port/src port/play.html` (грязно — стоп).
import pathlib, re, signal, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
TIMEOUT = 900  # с: зависание мутанта (бесконечный цикл) — тоже «поймана»
GUARD = ['port/src', 'port/play.html']

W = [['tests/wide-layout.test.ts']]
WA = W + [['tests/web-mode.test.ts', 'tests/app-frame-version.test.ts', 'tests/app-shell.test.ts']]
E2E = [['E2E', 'wide-layout']]

WM, SE, MA, PH = 'src/app/web-mode.ts', 'src/app/session.ts', 'src/app/main.ts', 'play.html'

M = [
  # ---- web-mode.ts: границы, fitWidth, centerShift, frameFit
  (WM, 'классический кадр шире 800 (maxW 802)', "{ h: 600, minW: 800, maxW: 800 }; // число: cVVC", "{ h: 600, minW: 800, maxW: 802 }; // число: cVVC", WA),
  (WM, 'предел W веб — 1438', "frame: { ...CLASSIC_FRAME, maxW: 1440 } }", "frame: { ...CLASSIC_FRAME, maxW: 1438 } }", W),
  (WM, 'fitWidth: NaN без защиты', "  if (Number.isNaN(w)) return r.minW;\n", "", W),
  (WM, 'fitWidth: без чётности', "Math.floor(w / 2) * 2));", "Math.floor(w)));", W),
  (WM, 'fitWidth: чётное ближайшее (round)', "Math.floor(w / 2) * 2));", "Math.round(w / 2) * 2));", W),
  (WM, 'fitWidth: снизу не прижата', "return Math.min(r.maxW, Math.max(r.minW, Math.floor(w / 2) * 2));", "return Math.min(r.maxW, Math.floor(w / 2) * 2);", W),
  (WM, 'fitWidth: сверху не прижата', "return Math.min(r.maxW, Math.max(r.minW, Math.floor(w / 2) * 2));", "return Math.max(r.minW, Math.floor(w / 2) * 2);", W),
  (WM, 'fitWidth: порядок прижима (max снаружи)', "return Math.min(r.maxW, Math.max(r.minW, Math.floor(w / 2) * 2));", "return Math.max(r.minW, Math.min(r.maxW, Math.floor(w / 2) * 2));", W),
  (WM, 'centerShift: без половины', "(w - CLASSIC_FRAME.minW) / 2;", "(w - CLASSIC_FRAME.minW);", W),
  (WM, 'centerShift: от maxW, не от minW (классика 800)', "(w - CLASSIC_FRAME.minW) / 2;", "(w - CLASSIC_FRAME.maxW + 2) / 2;", W),
  (WM, 'frameFit: W по vh/vw (перевёрнуто)', "fitWidth(r.h * vw / vh, r);", "fitWidth(r.h * vh / vw, r);", W),
  (WM, 'frameFit: k = max', "const k = Math.min(vh / r.h, vw / w);", "const k = Math.max(vh / r.h, vw / w);", W),
  (WM, 'frameFit: k только по высоте', "const k = Math.min(vh / r.h, vw / w);", "const k = vh / r.h;", W),
  (WM, 'frameFit: k по ширине от minW, не от W', "const k = Math.min(vh / r.h, vw / w);", "const k = Math.min(vh / r.h, vw / r.minW);", W),
  (WM, 'frameFit: k по высоте от W, не от h', "const k = Math.min(vh / r.h, vw / w);", "const k = Math.min(vh / w, vw / w);", W),
  (WM, 'frameFit: cssW = vw', "const cssW = w * k, cssH", "const cssW = vw, cssH", W),
  (WM, 'frameFit: cssH = vh', "cssH = r.h * k;", "cssH = vh;", W),
  (WM, 'frameFit: left без половины', "left: (vw - cssW) / 2,", "left: vw - cssW,", W),
  (WM, 'frameFit: top без половины', "top: (vh - cssH) / 2 };", "top: vh - cssH };", W),
  (WM, 'frameFit: границы по умолчанию — классические', "r: FrameRange = MODES.web.frame): FrameFit", "r: FrameRange = MODES.classic.frame): FrameFit", W),
  # ---- session.ts: resize
  (SE, 'resize: та же ширина — новый кадр (нет раннего выхода)', "    if (w === this.fw) return;\n    const d", "    const d", W),
  (SE, 'resize: границы веб-режима и в классике', "const w = fitWidth(width, this.mode.frame);", "const w = fitWidth(width, MODES.web.frame);", W),
  (SE, 'resize: сдвиг сырой точки с обратным знаком', "const d = centerShift(w) - centerShift(this.fw);", "const d = centerShift(this.fw) - centerShift(w);", W),
  (SE, 'resize: сырая точка не сдвигается', "const d = centerShift(w) - centerShift(this.fw);", "const d = 0;", W),
  (SE, 'resize: 800 — тоже широкий кадр (копия)', "this.wide = w === SCREEN_W ? null : createFrame(w, this.frame.height);", "this.wide = createFrame(w, this.frame.height);", W),
  (SE, 'resize: сырая точка не прижата справа', "x: Math.min(w - 1, Math.max(0, this.raw.x + d))", "x: Math.max(0, this.raw.x + d)", W),
  (SE, 'resize: сырая точка не прижата слева', "x: Math.min(w - 1, Math.max(0, this.raw.x + d))", "x: Math.min(w - 1, this.raw.x + d)", W),
  (SE, 'resize: сырая y теряется', "this.raw.x + d)), y: this.raw.y };", "this.raw.x + d)), y: 0 };", W),
  (SE, 'resize: точка игры не пересчитывается', "    this.layer = this.layoutOf();\n    this.syncPointer();\n  }", "    this.layer = this.layoutOf();\n  }", W),
  (SE, 'resize: версия кадра не знает ширины', " + (this.fw === SCREEN_W ? '' : `|${this.fw}`);", ";", W),
  # ---- session.ts: точка, ввод
  (SE, 'toScreen: x + cx', "p.x - centerShift(this.fw))), y: p.y };", "p.x + centerShift(this.fw))), y: p.y };", W),
  (SE, 'toScreen: не прижата справа', "x: Math.min(SCREEN_W - 1, Math.max(0, p.x - centerShift(this.fw))), y", "x: Math.max(0, p.x - centerShift(this.fw)), y", W),
  (SE, 'toScreen: не прижата слева', "x: Math.min(SCREEN_W - 1, Math.max(0, p.x - centerShift(this.fw))), y", "x: Math.min(SCREEN_W - 1, p.x - centerShift(this.fw)), y", W),
  (SE, 'toScreen: прижата к 800, не 799', "x: Math.min(SCREEN_W - 1, Math.max(0,", "x: Math.min(SCREEN_W, Math.max(0,", W),
  (SE, 'syncPointer: без проверки сырой точки', "    if (!this.raw) return;\n    const p = this.toScreen", "    const p = this.toScreen", W),
  (SE, 'syncPointer: отстала только по y — не ставится', "if (p.x !== this.shell.pointer.x || p.y !== this.shell.pointer.y) this.deliver", "if (p.x !== this.shell.pointer.x) this.deliver", W),
  (SE, 'syncPointer: движение всегда (и без отставания)', "if (p.x !== this.shell.pointer.x || p.y !== this.shell.pointer.y) this.deliver", "this.deliver", W),
  (SE, 'input: отпускание отброшенного нажатия идёт', "    if (e.kind === 'up' && this.dropped.delete(e.button)) return;\n", "", W),
  (SE, 'input: отметку снимает любое событие с кнопкой (и нажатие)', "if (e.kind === 'up' && this.dropped.delete(e.button)) return;", "if (e.kind !== 'move' && this.dropped.delete(e.button)) return;", W),
  (SE, 'input: кадр 800 — тоже сдвиг и отбрасывание', "    if (this.fw === SCREEN_W) { this.deliver(e); return; }\n    this.relayer();\n", "    this.relayer();\n", W),
  (SE, 'input: нажатие в заполнителе идёт (прижатым)', "      if (this.layer === 'center' && (x < 0 || x >= SCREEN_W)) { this.dropped.add(e.button); return; }\n", "", W),
  (SE, 'input: левая граница заполнителя x <= 0', "&& (x < 0 || x >= SCREEN_W)) {", "&& (x <= 0 || x >= SCREEN_W)) {", W),
  (SE, 'input: правая граница заполнителя x > 800', "&& (x < 0 || x >= SCREEN_W)) {", "&& (x < 0 || x > SCREEN_W)) {", W),
  (SE, 'input: только левый заполнитель', "&& (x < 0 || x >= SCREEN_W)) {", "&& (x < 0)) {", W),
  (SE, 'input: только правый заполнитель', "&& (x < 0 || x >= SCREEN_W)) {", "&& (x >= SCREEN_W)) {", W),
  (SE, 'input: отброшенное нажатие не отмечается', "{ this.dropped.add(e.button); return; }", "{ return; }", W),
  (SE, 'input: нажатие на картинке не снимает отметку', "      this.dropped.delete(e.button); // отпускание потерялось", "      // отпускание потерялось", W),
  (SE, 'input: отпускание в заполнителе тоже отброшено', "    if (e.kind === 'down') {\n      if (this.layer", "    if (e.kind !== 'move') {\n      if (this.layer", W),
  (SE, 'input: без сдвига (точка как есть)', "this.deliver({ ...e, ...this.toScreen(e) });", "this.deliver(e);", W),
  (SE, 'input: сырая точка не запоминается', "    this.raw = { x: e.x, y: e.y };\n", "", W),
  # ---- session.ts: render
  (SE, 'render: левый заполнитель не чистится', "      wf.px.fill(0, row, row + cx);\n", "", W),
  (SE, 'render: правый заполнитель не чистится', "      wf.px.fill(0, row + cx + f.width, row + wf.width);\n", "", W),
  (SE, 'render: картинка без сдвига', "(y + 1) * f.width), row + cx);", "(y + 1) * f.width), row);", W),
  (SE, 'render: строка картинки со сдвигом на 1', "wf.px.set(f.px.subarray(y * f.width, (y + 1) * f.width), row + cx);", "wf.px.set(f.px.subarray(y * f.width + 1, (y + 1) * f.width), row + cx);", W),
  # ---- main.ts / play.html (только e2e)
  (MA, 'страница: точка мыши по ширине 800', "canvas.getBoundingClientRect(), app.frameWidth(), SCREEN_H);", "canvas.getBoundingClientRect(), SCREEN_W, SCREEN_H);", E2E),
  (MA, 'страница: нет пересчёта по resize окна', "  window.addEventListener('resize', () => { relayout = true; });\n", "", E2E),
  (MA, 'страница: сессия не узнаёт ширину', "      app.resize(fit.w);\n", "", E2E),
  (MA, 'страница: размер на экране не задан', "      canvas.style.width = `${fit.cssW}px`; canvas.style.height = `${fit.cssH}px`;\n", "", E2E),
  (MA, 'страница: полоса файлов над кадром', "  if (app.modeId === 'web') game.after(document.getElementById('boot')!);", "  if (app.modeId === 'nope') game.after(document.getElementById('boot')!);", E2E),
  (MA, 'страница: и классика растягивается', "    if (app.modeId === 'web') {\n      // клиентская", "    if (app.modeId !== 'nope') {\n      // клиентская", E2E),
  (MA, 'страница: классу режима нет', "  document.body.classList.add(app.modeId);\n", "", E2E),
  (PH, 'страница: блок кадра не во всю высоту окна', "body.web #game { height: 100vh; display", "body.web #game { display", E2E),
  (PH, 'страница: блок кадра не flex (не по центру высоты)', "height: 100vh; display: flex; align-items: center; }", "height: 100vh; align-items: center; }", E2E),
  (PH, 'страница: отступ сверху у кадра (padding классики)', "  body.web #wrap { padding: 0 0 8px; }\n", "", E2E),
  (PH, 'страница: кадр не по центру высоты', "height: 100vh; display: flex; align-items: center; }", "height: 100vh; display: flex; }", E2E),
]
# эквивалентные: номер → почему
EQ: dict[int, str] = {
  14: 'ширина связывает k только при W = minW (W прижата снизу: W > h·vw/vh); иначе W ≤ h·vw/vh ⇒ vw/W ≥ vh/h. При W = minW vw/minW = vw/W',
  8: 'minW ≤ maxW у всех режимов: min(maxW, max(minW, v)) = max(minW, min(maxW, v))',
  37: 'движение в ту же точку: shellInput даёт ту же оболочку (точка та же, кнопки — по той же точке), журнал не растёт; версия кадра растёт и так (ширина в ключе)',
}

def git_clean() -> bool:
  return subprocess.run(['git', 'diff', '--quiet', '--', *GUARD], cwd=ROOT).returncode == 0

def run1(tests):
  if tests[0] == 'E2E':
    cmd = ['npx', 'playwright', 'test', '-c', 'playwright.wide53.config.ts', *tests[1:]]
  else:
    cmd = ['npx', 'vitest', 'run', *tests, '--maxWorkers=2']
  try:
    r = subprocess.run(cmd, cwd=PORT, capture_output=True, text=True, timeout=TIMEOUT)
  except subprocess.TimeoutExpired:
    return 124, ['ТАЙМАУТ (зависание мутанта)']
  out = r.stdout + r.stderr
  failed = sorted(set(re.findall(r'^\s*(?:×|✘)\s+(?:\d+\s+)?(.+?)\s+\(?\d+(?:\.\d+)?m?s\)?$', out, re.M)))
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
  pick = [int(a) for a in sys.argv[1:]] or range(1, len(M) + 1)
  print('| № | файл | мутация | красные тесты |')
  print('|---|---|---|---|')
  for n in pick:
    f, what, old, new, tests = M[n - 1] if len(M[n - 1]) == 5 else (*M[n - 1][:2], M[n - 1][2], None, M[n - 1][3])
    p = PORT / f
    src = p.read_text()
    mut = src
    for o, w in (old if isinstance(old, list) else [(old, new)]):
      assert mut.count(o) == 1, f'{n}: строка не найдена или не одна ({mut.count(o)}): {o[:70]}'
      mut = mut.replace(o, w)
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
    print(f'| {n} | {f} | {what} | {res} |', flush=True)
