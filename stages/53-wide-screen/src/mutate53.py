#!/usr/bin/env python3
# Этап 53, критерий 11: мутации по правкам этапа 53 (кусок 1 — кадр W×600, слой center, ввод со сдвигом, resize, страница).
# Следующие куски дописывают свои мутации в конец M (номера не переиспользуются). Кусок 2 поменял текст кода под мутациями
# 29, 40–45, 48 (слой province) — строки поправлены, смысл тот же.
# Куски 3–4 (№ 211–322): pointer-lock.ts, page-keys.ts, LOCK в web-mode.ts — юнит; обвязка main.ts и play.html — набор EF
# (e2e wide-fullscreen).
# Кусок 5 (№ 323–): контрольная выборка по всему диффу этапа (git diff main -- port/src port/play.html), без повторов 1–322.
# Из корня worktree: python3 stages/53-wide-screen/src/mutate53.py [номер…] → таблица (markdown) в stdout.
# Мутация — точная замена текста (ровно одно вхождение; или список замен; нет — строка «НЕ ПРИМЕНИЛАСЬ», итог, код 1; --check —
# только проверка применимости) в файле port/<путь>. Наборы тестов — по очереди, до
# первого красного (быстрый первым); набор E2E — свой спек playwright (дев-сервер порта 5192, playwright.wide53.config.ts).
# Файл возвращается в finally; после каждой — `git diff --quiet -- port/src port/play.html` (грязно — стоп).
import os, pathlib, re, signal, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
TIMEOUT = 900  # с: зависание мутанта (бесконечный цикл) — тоже «поймана»
GUARD = ['port/src', 'port/play.html', 'port/playwright.config.ts']

W = [['tests/wide-layout.test.ts']]
WA = W + [['tests/web-mode.test.ts', 'tests/app-frame-version.test.ts', 'tests/app-shell.test.ts']]
E2E = [['E2E', 'wide-layout']]

WM, SE, MA, PH = 'src/app/web-mode.ts', 'src/app/session.ts', 'src/app/main.ts', 'play.html'
# кусок 2
SC, PA, PI, SH = 'src/view/province/screen.ts', 'src/view/province/panel.ts', 'src/app/province-input.ts', 'src/app/shell.ts'
IN, PT, CU, SO, HH = 'src/app/panels/input.ts', 'src/app/panels/patrol.ts', 'src/app/panels/cursors.ts', 'src/app/sound.ts', 'src/app/hover-help.ts'
P = [['tests/wide-province.test.ts']]  # с заходом 2 (после первого прохода) — и новые тесты слоёв, патруля, портрета, switchView
S = [['tests/wide-sim.test.ts']]
L = [['tests/wide-layout.test.ts']]
# классика (кадр 800): прежние тесты провинции — панель, выезд, ввод, подсказки, радар, курсоры
CL = [['tests/side-slide.test.ts', 'tests/province-panel.test.ts', 'tests/input-province.test.ts', 'tests/hover-help.test.ts',
       'tests/province-radar.test.ts', 'tests/windows-cursors.test.ts', 'tests/far-select.test.ts']]
# мутации, подставляющие окно оригинала (mapWindow без fw), добавляют и импорт — иначе мутант падает на ReferenceError
IMP_SH = "import { barShift, FAR, NEAR, placeCellUnder, VIEW_FAR, VIEW_MAP } from '../view/province/index.ts';"
IMP_SH_M = "import { barShift, FAR, mapWindow, NEAR, placeCellUnder, VIEW_FAR, VIEW_MAP } from '../view/province/index.ts';"
IMP_SE = "import { menOnMap, VIEW_FAR } from '../view/province/index.ts';"
IMP_SE_M = "import { mapWindow, menOnMap, VIEW_FAR } from '../view/province/index.ts';"

# куски 3–4
PK, PL = 'src/app/page-keys.ts', 'src/app/pointer-lock.ts'
KT = [['tests/wide-page-keys.test.ts']]
LT = [['tests/wide-pointer-lock.test.ts']]
EF = [['E2E', 'wide-fullscreen']]
# кусок 5: обход экранов 800×600 (юнит) и матрица e2e кр. 9
SCR = [['tests/wide-screens.test.ts']]
MX = [['E2E', 'wide-matrix']]
ED = [['tests/wide-edges.test.ts']]  # кр. 3: углы мира, края прокрутки, регионы панели при выезде
# кусок 6 (№ 364–378): слитый этап 51 на широком кадре, вывод кадра страницы (кр. 10), конфиг playwright
SN, PC = 'src/view/province/scene.ts', 'playwright.config.ts'
M51 = [['tests/wide-merge51.test.ts']]
EP = [['E2E', 'wide-present']]
CFG = [['tests/wide-e2e-configs.test.ts']]
SL = [['tests/wide-slide-input.test.ts']]  # заход 2: ввод посреди выезда панели на широком кадре (V53-13)
CLIP = "{ ...win, w: Math.min(win.w, 800 - win.x) }"  # мутант: отсечение окном оригинала (800)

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
  # ======== кусок 2: широкая провинция
  # ---- view/province/screen.ts: окно карты, вид 2, панель, край мира
  (SC, 'mapWindow: fw не учтён', "return fw === WIN_FULL.w ? r : { ...r, w: r.w + fw - WIN_FULL.w };", "return r;", P),
  (SC, 'mapWindow: прибавка и в классике (без ветки)', "return fw === WIN_FULL.w ? r : { ...r, w: r.w + fw - WIN_FULL.w };", "return { ...r, w: r.w + fw - WIN_FULL.w };", P),
  (SC, 'mapWindow: прибавка к x, не к ширине', "{ ...r, w: r.w + fw - WIN_FULL.w };", "{ ...r, x: r.x + fw - WIN_FULL.w };", P),
  (SC, 'mapWindow: прибавка вдвое', "{ ...r, w: r.w + fw - WIN_FULL.w };", "{ ...r, w: r.w + 2 * (fw - WIN_FULL.w) };", P),
  (SC, 'switchView: окно без ширины кадра', "const win = mapWindow(s.panel, s.slide, s.wide?.fw), grid", "const win = mapWindow(s.panel, s.slide), grid", P),
  (SC, 'paint: окно карты без ширины кадра', "const win = mapWindow(s.panel, s.slide, fw), off", "const win = mapWindow(s.panel, s.slide), off", P),
  (SC, 'paint: dx = 0', "dx = fw - WIN_FULL.w, bars", "dx = 0 * fw, bars", P),
  (SC, 'paint: полосы без разреза (bars нет)', "bars = s.wide && { dx, chrome: s.wide.chrome };", "bars = undefined;", P),
  (SC, 'вид 2: рисует прямо в широкий кадр', "const t = bars ? classicScratch() : f;", "const t = f;", P),
  (SC, 'вид 2: черновик и в классике', "const t = bars ? classicScratch() : f;", "const t = classicScratch();", P + CL),
  (SC, 'вид 2: левый бок не чернится', "    f.px.fill(0, row, row + cx);\n    f.px.set(t.px", "    f.px.set(t.px", P),
  (SC, 'вид 2: правый бок не чернится', "    f.px.fill(0, row + cx + t.width, row + f.width);\n", "", P),
  (SC, 'вид 2: без сдвига к центру', "f.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), row + cx);", "f.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), row);", P),
  (SC, 'вид 2: центр — по всей ширине (dx, не dx/2)', "const cx = (f.width - t.width) >> 1;", "const cx = f.width - t.width;", P),
  (SC, 'вид 2: строки с 0 (полосы затираются)', "for (let y = r.y; y < r.y + r.h; y++) {\n    const row = y * f.width;\n    f.px.fill", "for (let y = 0; y < r.y + r.h; y++) {\n    const row = y * f.width;\n    f.px.fill", P),
  (SC, 'вид 2: последняя строка окна не переносится', "for (let y = r.y; y < r.y + r.h; y++) {\n    const row = y * f.width;\n    f.px.fill", "for (let y = r.y; y < r.y + r.h - 1; y++) {\n    const row = y * f.width;\n    f.px.fill", P),
  (SC, 'край мира: не чернится', "  if (dx) blackOutsideWorld(f, res, s, win);", "", P),
  (SC, 'край мира: чернится и в классике', "  if (dx) blackOutsideWorld(f, res, s, win);", "  blackOutsideWorld(f, res, s, win);", P + CL),
  (SC, 'край мира: мир ближнего вида в дальнем', "grid, s.viewId === VIEW_FAR);\n  const left", "grid, false);\n  const left", P),
  (SC, 'край мира: левый — от x мира 1 (на столбец уже)', "const left = Math.min(win.w, -s.view.x), right", "const left = Math.min(win.w, -s.view.x - 1), right", P),
  (SC, 'край мира: правый от ширины окна, не мира', "Math.min(win.w, world.w - s.view.x); //", "Math.min(win.w, win.w - s.view.x); //", P),
  (SC, 'край мира: правый на столбец раньше', "Math.min(win.w, world.w - s.view.x); //", "Math.min(win.w, world.w - s.view.x - 1); //", P),
  (SC, 'край мира: левый не чернится', "  fill(f, 0, { x: win.x, y: win.y, w: left, h: win.h });\n", "", P),
  (SC, 'край мира: правый не чернится', "  fill(f, 0, { x: win.x + right, y: win.y, w: win.w - right, h: win.h });\n", "", P),
  (SC, 'край мира: по высоте на строку меньше', "fill(f, 0, { x: win.x + right, y: win.y, w: win.w - right, h: win.h });", "fill(f, 0, { x: win.x + right, y: win.y, w: win.w - right, h: win.h - 1 });", P),
  (SC, 'панель: в широком кадре — на месте 640 (ветка классики)', "  if (off === 0 && !dx) { paintSidePanel", "  if (off === 0) { paintSidePanel", P),
  (SC, 'панель: без сдвига dx', "paintSlidingPanel(f, res, s.side, off + dx, fw);", "paintSlidingPanel(f, res, s.side, off, fw);", P),
  (SC, 'панель: ширина переноса от 800', "const x0 = SIDE_AT.x + off, w = fw - x0,", "const x0 = SIDE_AT.x + off, w = WIN_FULL.w - x0,", P),
  (SC, 'панель: черновик — широкий кадр (размер f)', "function paintSlidingPanel(f: Frame, res: Resources, side: ((f: Frame) => void) | undefined, off: number, fw: number): void {\n  const t = classicScratch();", "function paintSlidingPanel(f: Frame, res: Resources, side: ((f: Frame) => void) | undefined, off: number, fw: number): void {\n  const t = createFrame(f.width, f.height);", P),
  # ---- view/province/panel.ts: разрез полос
  (PA, 'barShift: порог > вместо >=', "(x >= DATE_BOX.x ? dx : 0)", "(x > DATE_BOX.x ? dx : 0)", P),
  (PA, 'barShift: всё к правому краю', "(x >= DATE_BOX.x ? dx : 0)", "(dx)", P),
  (PA, 'barShift: ничего не сдвигается', "(x >= DATE_BOX.x ? dx : 0)", "(0 * dx)", P),
  (PA, 'barShift: порог — разрез картинки (442)', "(x >= DATE_BOX.x ? dx : 0)", "(x >= 442 ? dx : 0)", P),
  (PA, 'strip: левая часть до cut − 1', "blit(f, img, x, y, img.pal, mode, { x, y, w: s.cut, h });", "blit(f, img, x, y, img.pal, mode, { x, y, w: s.cut - 1, h });", P),
  (PA, 'strip: левая часть не рисуется', "  blit(f, img, x, y, img.pal, mode, { x, y, w: s.cut, h });\n", "", P),
  (PA, 'strip: щель не заполняется', "  for (let p = s.cut; p < s.cut + dx; p += t) blit", "  for (let p = s.cut; p < s.cut; p += t) blit", P),
  (PA, 'strip: щель — с начала картинки (from = 0)', "blit(f, img, x + p - s.from, y,", "blit(f, img, x + p, y,", P),
  (PA, 'strip: последний кусок щели не обрезан', "w: Math.min(t, s.cut + dx - p), h });", "w: t, h });", P),
  (PA, 'strip: шаг повтора на 1 меньше', "const h = img.height, t = s.to - s.from;", "const h = img.height, t = s.to - s.from - 1;", P),
  (PA, 'strip: правая часть без сдвига', "  blit(f, img, x + dx, y, img.pal, mode, { x: x + s.cut + dx, y, w: img.width - s.cut, h });", "  blit(f, img, x, y, img.pal, mode, { x: x + s.cut + dx, y, w: img.width - s.cut, h });", P),
  (PA, 'strip: правая часть не рисуется', "  blit(f, img, x + dx, y, img.pal, mode, { x: x + s.cut + dx, y, w: img.width - s.cut, h });\n", "", P),
  (PA, 'strip: правая часть с 0 (затирает щель)', "{ x: x + s.cut + dx, y, w: img.width - s.cut, h }", "{ x: x + dx, y, w: img.width, h }", P),
  (PA, 'верх: полоса без разреза', "  if (wide) blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.top);\n  else blit", "  blit", P),
  (PA, 'верх: разрез нижней полосы', "blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.top);", "blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.bottom);", P),
  (PA, 'верх: кнопки без сдвига', "const img = res.image(on ? b.pressedImg : b.img), x = b.x + barShift(b.x, dx);", "const img = res.image(on ? b.pressedImg : b.img), x = b.x;", P),
  (PA, 'верх: кнопки все +dx', "const img = res.image(on ? b.pressedImg : b.img), x = b.x + barShift(b.x, dx);", "const img = res.image(on ? b.pressedImg : b.img), x = b.x + dx;", P),
  (PA, 'верх: затемнение недоступной — на старом месте', "blit(f, n, x, b.y, DPAL, 'sub');", "blit(f, n, b.x, b.y, DPAL, 'sub');", P),
  (PA, 'верх: дата без сдвига', "DATE_BOX.x + dx + ((DATE_BOX.w", "DATE_BOX.x + ((DATE_BOX.w", P),
  (PA, 'верх: Jewel без сдвига', "putText(f, font, String(d.jewel), JEWEL_AT.x + dx, JEWEL_AT.y);", "putText(f, font, String(d.jewel), JEWEL_AT.x, JEWEL_AT.y);", P),
  (PA, 'верх: кувшины без сдвига', "const x = JUG_X0 + s * JUG_DX + dx;", "const x = JUG_X0 + s * JUG_DX;", P),
  (PA, 'низ: полоса без разреза', "  if (wide) blitStrip(f, bar, BOTTOM_AT.x, BOTTOM_AT.y, 'copy', wide.dx, wide.chrome.bottom);\n  else blit", "  blit", P),
  (PA, 'низ: разрез верхней полосы', "wide.dx, wide.chrome.bottom);", "wide.dx, wide.chrome.top);", P),
  (PA, 'углы: dd2 без разреза', "if (wide && c.img === LINE) blitStrip", "if (wide && c.img === 'нет') blitStrip", P),
  (PA, 'углы: dd2 — разрез нижней полосы', "blitStrip(f, img, c.x, c.y, 'key', wide.dx, wide.chrome.line);", "blitStrip(f, img, c.x, c.y, 'key', wide.dx, wide.chrome.bottom);", P),
  (PA, 'углы: dd2 — copy (без прозрачности)', "blitStrip(f, img, c.x, c.y, 'key', wide.dx, wide.chrome.line);", "blitStrip(f, img, c.x, c.y, 'copy', wide.dx, wide.chrome.line);", P),
  (PA, 'углы: правые без сдвига', "else blit(f, img, c.x + barShift(c.x, wide?.dx ?? 0), c.y, img.pal, 'key');", "else blit(f, img, c.x, c.y, img.pal, 'key');", P),
  # ---- app/web-mode.ts: разрезы
  (WM, 'разрез верха — 441', "top: { cut: 442, from: 442, to: 462 }", "top: { cut: 441, from: 442, to: 462 }", P),
  (WM, 'повтор верха — с 443', "top: { cut: 442, from: 442, to: 462 }", "top: { cut: 442, from: 443, to: 462 }", P),
  (WM, 'повтор верха — до 461', "top: { cut: 442, from: 442, to: 462 }", "top: { cut: 442, from: 442, to: 461 }", P),
  (WM, 'разрез низа — 365', "bottom: { cut: 366, from: 366, to: 521 }", "bottom: { cut: 365, from: 366, to: 521 }", P),
  (WM, 'повтор низа — до 520', "bottom: { cut: 366, from: 366, to: 521 }", "bottom: { cut: 366, from: 366, to: 520 }", P),
  (WM, 'разрез dd2 — 368', "line: { cut: 367, from: 367, to: 522 }", "line: { cut: 368, from: 367, to: 522 }", P),
  (WM, 'повтор dd2 — до 521', "line: { cut: 367, from: 367, to: 522 }", "line: { cut: 367, from: 367, to: 521 }", P),
  # ---- app/province-input.ts: окно камеры, край прокрутки
  (PI, 'camWindow: без ширины кадра', "mapWindow(c.panel, c.slide?.off, c.fw);\nconst winOf", "mapWindow(c.panel, c.slide?.off);\nconst winOf", P),
  (PI, 'край: правый — 799 и в широком', "const rightEdge = (c: ProvCamLike): number => (c.fw ?? SCREEN_W) - 1;", "const rightEdge = (c: ProvCamLike): number => SCREEN_W - 1 + 0 * (c.fw ?? 0);", P),
  (PI, 'край: правый — W', "const rightEdge = (c: ProvCamLike): number => (c.fw ?? SCREEN_W) - 1;", "const rightEdge = (c: ProvCamLike): number => (c.fw ?? SCREEN_W - 1);", P + CL),
  (PI, 'край классики: правый край по 799 (не rightEdge)', "  if (pointer.x === rightEdge(c)) mv.x = half(S);", "  if (pointer.x === SCREEN_W - 1) mv.x = half(S);", P),
  (PI, 'край плавный: правый — 799', "pointer.x === 0, pointer.x === rightEdge(c));", "pointer.x === 0, pointer.x === SCREEN_W - 1);", P),
  # ---- app/shell.ts: слой, сдвиги, регионы, ввод
  (SH, 'provinceLayer: и под Province Info', "return s.screen === 'game' && !!s.prov && !s.prov.panels?.info && !s.team", "return s.screen === 'game' && !!s.prov && !s.team", P),
  (SH, 'provinceLayer: и под окном построений', "!s.prov.panels?.info && !s.team && !s.windows?.battleStat;", "!s.prov.panels?.info && !s.windows?.battleStat;", P + L),
  (SH, 'provinceLayer: и под итогами боя', "!s.prov.panels?.info && !s.team && !s.windows?.battleStat;", "!s.prov.panels?.info && !s.team;", P),
  (SH, 'provinceLayer: и в Realm', "return s.screen === 'game' && !!s.prov && !s.prov", "return !!s.prov && !s.prov", P + L),
  (SH, 'wideShift: и вне слоя провинции', "if (fw === undefined || !provinceLayer(s)) return { dx: 0, cx: 0 };", "if (fw === undefined) return { dx: 0, cx: 0 };", P),
  (SH, 'wideShift: cx = dx', "cx: (fw - SCREEN_W) / 2 };", "cx: (fw - SCREEN_W) };", P),
  (SH, 'wideShift: dx = cx', "return { dx: fw - SCREEN_W, cx:", "return { dx: (fw - SCREEN_W) / 2, cx:", P),
  (SH, 'окна: регионы без сдвига', "return cx ? shiftRegions(rs, () => cx) : rs;", "return rs;", P),
  (SH, 'полоса: регионы без сдвига', "...(dx ? shiftRegions(bar, x => barShift(x, dx)) : bar)", "...bar", P),
  (SH, 'полоса: регионы все +dx', "shiftRegions(bar, x => barShift(x, dx))", "shiftRegions(bar, () => dx)", P),
  (SH, 'панель: регионы без dx', "pc.panels, (s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx)", "pc.panels, (s.prov.slide?.off ?? 0), SCREEN_W + dx)", P),
  (SH, 'панель: регионы отсечены по 800', "pc.panels, (s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx)", "pc.panels, (s.prov.slide?.off ?? 0) + dx, SCREEN_W)", P),
  (SH, 'Settings: событие без сдвига', "settingsWindowInput(s.windows!.settings, shifted(e, wideShift(s).cx), r.fired, ph.ctx);", "settingsWindowInput(s.windows!.settings, e, r.fired, ph.ctx);", P),
  (SH, 'shifted: и клавиши', "(d && e.kind !== 'key' && e.kind !== 'keyup' ? { ...e, x: e.x - d } : e)", "(d && e.kind !== 'keyup' ? { ...e, x: (e as { x: number }).x - d } as InputEvent : e)", P),
  (SH, 'shifted: +d', "{ ...e, x: e.x - d } : e)", "{ ...e, x: e.x + d } : e)", P),
  (SH, 'ввод провинции: dx = 0', "    const { dx } = wideShift(st); // этап 53", "    const dx = 0 * wideShift(st).dx; // этап 53", P),
  (SH, 'ввод: панель закрывает карту без dx', "panelCovers(pn, ph.panels, x, y, (st.prov?.slide?.off ?? 0) + dx)", "panelCovers(pn, ph.panels, x, y, (st.prov?.slide?.off ?? 0))", P),
  (SH, 'ввод: бегунок каст без сдвига', "menSliderInput(pn, ph.ctx, shifted(e, dx), pn.side.open", "menSliderInput(pn, ph.ctx, e, pn.side.open", P),
  (SH, 'ввод: правая по касте без сдвига', "panelRightUp(pn, ph.ctx, ph.panels, e.x - dx, e.y)", "panelRightUp(pn, ph.ctx, ph.panels, e.x, e.y)", P),
  (SH, 'ввод: снять постройку — окно 800', [("!pn.choosing && !covered(e.x, e.y) && inMapWindow(e, camWindow(st.prov))) {\n      pn = { ...pn, placing: null };", "!pn.choosing && !covered(e.x, e.y) && inMapWindow(e, mapWindow(st.prov.panel, st.prov.slide?.off))) {\n      pn = { ...pn, placing: null };"), (IMP_SH, IMP_SH_M)], None, P),
  (SH, 'ввод: Ctrl+Tab — окно 800', [("cycleScroll(c.cell, st.prov.view, camWindow(st.prov),", "cycleScroll(c.cell, st.prov.view, mapWindow(st.prov.panel, st.prov.slide?.off),"), (IMP_SH, IMP_SH_M)], None, P),
  (SH, 'ввод: патруль — окно 800', [("st.prov.input?.mouse === MOUSE_PATROL && ph && !covered(e.x, e.y) && inMapWindow(e, camWindow(st.prov))", "st.prov.input?.mouse === MOUSE_PATROL && ph && !covered(e.x, e.y) && inMapWindow(e, mapWindow(st.prov.panel, st.prov.slide?.off))"), (IMP_SH, IMP_SH_M)], None, P),
  (SH, 'ввод: приказ — окно 800', [("      && inMapWindow(e, camWindow(st.prov))) { for (const c of hit?.orders", "      && inMapWindow(e, mapWindow(st.prov.panel, st.prov.slide?.off))) { for (const c of hit?.orders"), (IMP_SH, IMP_SH_M)], None, P),
  (SH, 'ввод: постройка — окно 800', [("      && st.prov.viewId !== VIEW_MAP && inMapWindow(e, camWindow(st.prov))) {", "      && st.prov.viewId !== VIEW_MAP && inMapWindow(e, mapWindow(st.prov.panel, st.prov.slide?.off))) {"), (IMP_SH, IMP_SH_M)], None, P),
  (SH, 'ввод: клетка постройки — окно 800', [("const cell = ghostCell(pn.placing, e, st.prov.view, camWindow(st.prov), st.prov.viewId);", "const cell = ghostCell(pn.placing, e, st.prov.view, mapWindow(st.prov.panel, st.prov.slide?.off), st.prov.viewId);"), (IMP_SH, IMP_SH_M)], None, P),
  # ---- app/panels: регионы, патруль, курсор; звук
  (IN, 'регионы панели: отсечение по 800', "})).filter(r => r.rect.x < fw) : rs;", "})).filter(r => r.rect.x < SCREEN_W) : rs;", P),
  (PT, 'патруль: клетка — окно 800', "export function patrolCell(c: PatrolCam, p: Pt): Pt {\n  const win = mapWindow(c.panel, c.slide?.off, c.fw);", "export function patrolCell(c: PatrolCam, p: Pt): Pt {\n  const win = mapWindow(c.panel, c.slide?.off);", P),
  (PT, 'патруль: команда — окно 800', "Command | null {\n  const win = mapWindow(c.panel, c.slide?.off, c.fw);", "Command | null {\n  const win = mapWindow(c.panel, c.slide?.off);", P),
  (CU, 'курсор: окно 800', "win = mapWindow(sc.panel, sc.slide, sc.wide?.fw);", "win = mapWindow(sc.panel, sc.slide);", P),
  (SO, 'звук: слушатель — окно 800', "const w = mapWindow(c.panel, c.slide?.off, c.fw);", "const w = mapWindow(c.panel, c.slide?.off);", P),
  # ---- app/hover-help.ts
  (HH, 'подсказка: человек — окно 800', "export function manUnderPointer(s: HelpScreen, p: Pt): Man | null {\n  const win = mapWindow(s.panel, s.slide, s.fw);", "export function manUnderPointer(s: HelpScreen, p: Pt): Man | null {\n  const win = mapWindow(s.panel, s.slide);", P),
  (HH, 'подсказка: карта — окно 800', "const win = mapWindow(s.panel, s.slide, s.fw), w = screenToWorld", "const win = mapWindow(s.panel, s.slide), w = screenToWorld", P),
  (HH, 'подсказка: dx = 0', "const dx = (s.fw ?? SCREEN_W) - SCREEN_W, cx", "const dx = 0 * (s.fw ?? SCREEN_W), cx", P),
  (HH, 'подсказка: окно без сдвига', "panelHelpAt({ x: p.x - cx, y: p.y }, { side:", "panelHelpAt(p, { side:", P),
  (HH, 'подсказка: кнопки полосы без сдвига', "inRect(p, { x: b.x + barShift(b.x, dx), y: b.y,", "inRect(p, { x: b.x, y: b.y,", P),
  (HH, 'подсказка: кнопки полосы все +dx', "inRect(p, { x: b.x + barShift(b.x, dx), y: b.y,", "inRect(p, { x: b.x + dx, y: b.y,", P),
  (HH, 'подсказка: кувшины без сдвига', "x: JUG_X0 + JUG_DX * k + dx, y: JUG_Y", "x: JUG_X0 + JUG_DX * k, y: JUG_Y", P),
  (HH, 'подсказка: дата без сдвига', "inRect(p, { ...DATE_BOX, x: DATE_BOX.x + dx })", "inRect(p, DATE_BOX)", P),
  (HH, 'подсказка: Jewel без сдвига', "inRect(p, { ...JEWEL_BOX, x: JEWEL_BOX.x + dx })", "inRect(p, JEWEL_BOX)", P),
  (HH, 'подсказка: панель/карта — окно 800', "const win = mapWindow(s.panel, s.slide, s.fw), off = win.x", "const win = mapWindow(s.panel, s.slide), off = win.x", P),
  # ---- app/session.ts: слой, resize, ширина камеры, рисование
  (SE, 'layoutOf: province всегда, когда партия', "!!this.game && provinceLayer(this.shell) ? 'province' : 'center';", "!!this.game ? 'province' : 'center';", P + L),
  (SE, 'layoutOf: никогда province', "!!this.game && provinceLayer(this.shell) ? 'province' : 'center';", "!!this.game && provinceLayer(this.shell) ? 'center' : 'center';", P + L),
  (SE, 'layoutOf: и под брифингом', "return !this.credits && !this.gameOver && !this.missionWins.info && !!this.game", "return !this.credits && !this.gameOver && !!this.game", P + L),
  (SE, 'layoutOf: и под окном конца', "return !this.credits && !this.gameOver && !this.missionWins.info", "return !this.credits && !this.missionWins.info", P + L),
  (SE, 'layoutOf: и под титрами', "return !this.credits && !this.gameOver", "return !this.gameOver", P + L),
  (SE, 'camFw: поле и в классике', "return this.fw === SCREEN_W ? {} : { fw: this.fw };", "return { fw: this.fw };", P + CL),
  (SE, 'camFw: поля нет никогда', "return this.fw === SCREEN_W ? {} : { fw: this.fw };", "return {};", P),
  (SE, 'layerCam: широкая и под итогами боя', "return c.fw === undefined || provinceLayer(this.shell) ? c : { ...c, fw: undefined };", "return c;", P),
  (SE, 'wideOf: без разрезов (полосы оригинала)', "{ wide: { fw, chrome: WIDE_CHROME } }", "{ wide: { fw, chrome: { top: { cut: 800, from: 0, to: 1 }, bottom: { cut: 800, from: 0, to: 1 }, line: { cut: 800, from: 0, to: 1 } } } }", P),
  (SE, 'resize: камера не узнаёт ширину', "const cam: ProvCam = { ...rest, ...this.camFw(), view: { x: c.view.x - d, y: c.view.y } };", "const cam: ProvCam = { ...c, view: { x: c.view.x - d, y: c.view.y } };", P),
  (SE, 'resize: центр не держится', "view: { x: c.view.x - d, y: c.view.y } };", "view: { x: c.view.x, y: c.view.y } };", P),
  (SE, 'resize: центр — с обратным знаком', "view: { x: c.view.x - d, y: c.view.y } };", "view: { x: c.view.x + d, y: c.view.y } };", P),
  (SE, 'resize: без границ вида', "this.shell = { ...this.shell, prov: pc ? provBoundCam(cam, pc) : cam };", "this.shell = { ...this.shell, prov: cam };", P),
  (SE, 'resize: слой не пересчитан', "    this.layer = this.layoutOf();\n    this.syncPointer();\n  }", "    this.syncPointer();\n  }", P + L),
  (SE, 'toScreen: province — тоже сдвиг', "    if (this.layer === 'province') return { x: p.x, y: p.y };\n", "", P + L),
  (SE, 'relayer: нет пересчёта точки', "    this.layer = l;\n    this.syncPointer();", "    this.layer = l;", P + L),
  (SE, 'relayer: слой не меняется', "    if (l === this.layer) return;\n    this.layer = l;", "    if (l === this.layer) return;", P + L),
  (SE, 'input: клавиши без relayer', "{ this.deliver(e); this.relayer(); return; }", "{ this.deliver(e); return; }", P + L),
  (SE, 'input: мышь без relayer до сдвига', "    if (this.fw === SCREEN_W) { this.deliver(e); return; }\n    this.relayer();\n", "    if (this.fw === SCREEN_W) { this.deliver(e); return; }\n", P + L),
  (SE, 'input: мышь без relayer после', "    this.deliver({ ...e, ...this.toScreen(e) });\n    this.relayer();\n", "    this.deliver({ ...e, ...this.toScreen(e) });\n", P + L),
  (SE, 'input: нажатие в заполнителе отбрасывается и в province', "if (this.layer === 'center' && (x < 0", "if ((x < 0", P + L),
  (SE, 'tick: без relayer', "    this.relayer(); // этап 53: слой сменился без ввода", "    // этап 53: слой сменился без ввода", P + L),
  (SE, 'окно целей: без сдвига', "const cx = this.layer === 'province' ? centerShift(this.fw) : 0, p = this.shell.pointer;", "const cx = 0, p = this.shell.pointer;", P),
  (SE, 'окно целей: курсор без сдвига', "{ x: p.x - cx, y: p.y }, this.res);", "p, this.res);", P),
  (SE, 'вход: камера без ширины кадра', "panels: panelsIdle(sc.panel), ...this.camFw() };", "panels: panelsIdle(sc.panel) };", P + S),
  (SE, 'указатель: экран без wide', "slide: c.slide?.off, ...this.wideOf(c), people: { ...s0.people", "slide: c.slide?.off, people: { ...s0.people", P),
  (SE, 'приказ: окно 800', [("const far = c.viewId === VIEW_FAR, win = camWindow(c);", "const far = c.viewId === VIEW_FAR, win = mapWindow(c.panel, c.slide?.off);"), (IMP_SE, IMP_SE_M)], None, P + S),
  (SE, 'charinfo: человек — окно 800', "slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }", "slide: c.slide?.off, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }", P),
  (SE, 'подсказка: без ширины кадра', "slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana, mapEdits", "slide: c.slide?.off, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana, mapEdits", P),
  (SE, 'призрак: окно 800', "const win = camWindow(this.layerCam(c)), p = this.shell.pointer;", "const win = camWindow({ ...c, fw: undefined }), p = this.shell.pointer;", P),
  (SE, 'рамка: окно 800', "    const win = camWindow(this.layerCam(c));\n", "    const win = camWindow({ ...c, fw: undefined });\n", P),
  (SE, 'экран провинции: без wide', "slide: c.slide?.off, ...this.wideOf(c), top:", "slide: c.slide?.off, top:", P),
  (SE, 'render: province — тоже через картинку 800', "    if (this.layoutOf() === 'province') return this.paint(wf);\n", "", P),
  (SE, 'viaCenter: окна прямо в широкий кадр', "    if (f === this.frame) return g;\n    const t", "    return g;\n    const t", P),
  (SE, 'viaCenter: окна без сдвига (cx = 0)', "const t = this.frame, cx = centerShift(f.width);", "const t = this.frame, cx = 0 * centerShift(f.width);", P),
  (SE, 'viaCenter: черновик без провинции под окном', "      for (let y = 0; y < t.height; y++) t.px.set(w.px.subarray(y * w.width + cx, y * w.width + cx + t.width), y * t.width);\n", "", P),
  (SE, 'viaCenter: окно не возвращается в широкий', "      for (let y = 0; y < t.height; y++) w.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), y * w.width + cx);\n", "", P),
  # ---- куски 3–4: web-mode.ts LOCK, pointer-lock.ts
  (WM, 'окно Escape 301 мс', "escWindowMs: 300, // число", "escWindowMs: 301, // число", LT),
  (PL, 'lockArea: провинция — тоже картинка', "const cx = province ? 0 : centerShift(w);", "const cx = centerShift(w);", LT),
  (PL, 'lockArea: справа до края кадра', "return { x0: cx, x1: w - cx, h: FRAME_H };", "return { x0: cx, x1: w, h: FRAME_H };", LT),
  (PL, 'lockArea: высота 599', "return { x0: cx, x1: w - cx, h: FRAME_H };", "return { x0: cx, x1: w - cx, h: FRAME_H - 1 };", LT),
  (PL, 'lockPoint: x округлён', "({ x: Math.floor(s.x), y: Math.floor(s.y) })", "({ x: Math.round(s.x), y: Math.floor(s.y) })", LT),
  (PL, 'lockPoint: y округлён', "({ x: Math.floor(s.x), y: Math.floor(s.y) })", "({ x: Math.floor(s.x), y: Math.round(s.y) })", LT),
  (PL, 'lockAcquired: флаг захвата не ставится', "  s.locked = true; s.x = p.x; s.y = p.y;", "  s.x = p.x; s.y = p.y;", LT),
  (PL, 'lockAcquired: x не с настоящей точки', "  s.locked = true; s.x = p.x; s.y = p.y;", "  s.locked = true; s.y = p.y;", LT),
  (PL, 'lockAcquired: y не с настоящей точки', "  s.locked = true; s.x = p.x; s.y = p.y;", "  s.locked = true; s.x = p.x;", LT),
  (PL, 'lockMove: x умножение на k', "s.x + dx / k));", "s.x + dx * k));", LT),
  (PL, 'lockMove: y умножение на k', "s.y + dy / k));", "s.y + dy * k));", LT),
  (PL, 'lockMove: x без дроби (trunc шага)', "s.x + dx / k));", "s.x + Math.trunc(dx / k)));", LT),
  (PL, 'lockMove: y без дроби (trunc шага)', "s.y + dy / k));", "s.y + Math.trunc(dy / k)));", LT),
  (PL, 'lockMove: x по dy', "s.x + dx / k));", "s.x + dy / k));", LT),
  (PL, 'lockMove: x справа не прижат', "s.x = Math.min(a.x1 - 1, Math.max(a.x0, s.x + dx / k));", "s.x = Math.max(a.x0, s.x + dx / k);", LT),
  (PL, 'lockMove: x слева не прижат', "s.x = Math.min(a.x1 - 1, Math.max(a.x0, s.x + dx / k));", "s.x = Math.min(a.x1 - 1, s.x + dx / k);", LT),
  (PL, 'lockMove: x справа до x1 (не x1 − 1)', "s.x = Math.min(a.x1 - 1, Math.max(", "s.x = Math.min(a.x1, Math.max(", LT),
  (PL, 'lockMove: x слева к 0, не к x0', "Math.max(a.x0, s.x + dx / k)", "Math.max(0, s.x + dx / k)", LT),
  (PL, 'lockMove: y снизу не прижат', "s.y = Math.min(a.h - 1, Math.max(0, s.y + dy / k));", "s.y = Math.max(0, s.y + dy / k);", LT),
  (PL, 'lockMove: y сверху не прижат', "s.y = Math.min(a.h - 1, Math.max(0, s.y + dy / k));", "s.y = Math.min(a.h - 1, s.y + dy / k);", LT),
  (PL, 'lockMove: y снизу до h (не h − 1)', "s.y = Math.min(a.h - 1, Math.max(", "s.y = Math.min(a.h, Math.max(", LT),
  (PL, 'lockResize: без сдвига', "Math.max(0, s.x + d));", "Math.max(0, s.x));", LT),
  (PL, 'lockResize: сдвиг с обратным знаком', "Math.max(0, s.x + d));", "Math.max(0, s.x - d));", LT),
  (PL, 'lockResize: справа не прижат', "  s.x = Math.min(w - 1, Math.max(0, s.x + d));", "  s.x = Math.max(0, s.x + d);", LT),
  (PL, 'lockResize: слева не прижат', "  s.x = Math.min(w - 1, Math.max(0, s.x + d));", "  s.x = Math.min(w - 1, s.x + d);", LT),
  (PL, 'lockDown: под захватом — не virtual', "  if (s.locked) return 'virtual';\n  if (!s.wanted)", "  if (!s.wanted)", LT),
  (PL, 'lockDown: без режима — тоже relock', "  if (!s.wanted) return 'plain';\n", "", LT),
  (PL, 'lockDown: отпускание не помечено', "  s.swallow.add(button);\n", "", LT),
  (PL, 'lockUp: отпускание не забирается', "  if (s.swallow.delete(button)) return 'swallow';\n", "", LT),
  (PL, 'lockUp: отметка не снимается', "if (s.swallow.delete(button)) return 'swallow';", "if (s.swallow.has(button)) return 'swallow';", LT),
  (PL, 'lockUp: всегда virtual', "  return s.locked ? 'virtual' : 'plain';\n}", "  return 'virtual';\n}", LT),
  (PL, 'exitLock: своя просьба не отмечена', "  s.own.lock = true;\n  return 'exit';", "  return 'exit';", LT),
  (PL, 'exitLock: и без захвата', "  if (!s.locked) return null;\n  s.own.lock = true;", "  s.own.lock = true;", LT),
  (PL, 'lockToggle: включение не ставит режим', "if (!s.wanted) { s.wanted = true; return 'request'; }", "if (!s.wanted) { return 'request'; }", LT),
  (PL, 'lockToggle: выключение не снимает режим', "  s.wanted = false; s.byFs = false;\n  return exitLock(s);", "  s.byFs = false;\n  return exitLock(s);", LT),
  (PL, 'lockToggle: выключение не снимает byFs', "  s.wanted = false; s.byFs = false;\n  return exitLock(s);", "  s.wanted = false;\n  return exitLock(s);", LT),
  (PL, 'lockToggle: выключение не снимает захват', "  s.wanted = false; s.byFs = false;\n  return exitLock(s);", "  s.wanted = false; s.byFs = false;\n  return null;", LT),
  (PL, 'lockFsEntered: byFs и при режиме кнопки', "  if (!s.wanted) { s.wanted = true; s.byFs = true; }", "  s.wanted = true; s.byFs = true;", LT),
  (PL, 'lockFsEntered: byFs не ставится', "  if (!s.wanted) { s.wanted = true; s.byFs = true; }", "  if (!s.wanted) { s.wanted = true; }", LT),
  (PL, 'lockFsEntered: просить захват и под захватом', "  return !s.locked;\n}", "  return true;\n}", LT),
  (PL, 'lockFsExitRequested: ничего', "{ s.own.fs = true; }", "{ }", LT),
  (PL, 'lockLost: захват не снимается', "  if (kind === 'lock') s.locked = false;\n  else if", "  if (kind === 'lock') {}\n  else if", LT),
  (PL, 'lockLost: полный экран не снимает режим', "else if (s.byFs) { s.wanted = false; s.byFs = false; r = exitLock(s); }", "else if (s.byFs) { s.byFs = false; r = exitLock(s); }", LT),
  (PL, 'lockLost: byFs не снимается', "else if (s.byFs) { s.wanted = false; s.byFs = false; r = exitLock(s); }", "else if (s.byFs) { s.wanted = false; r = exitLock(s); }", LT),
  (PL, 'lockLost: захват не снимается с полным экраном', "else if (s.byFs) { s.wanted = false; s.byFs = false; r = exitLock(s); }", "else if (s.byFs) { s.wanted = false; s.byFs = false; }", LT),
  (PL, 'lockLost: своя просьба не расходуется', "  if (s.own[kind]) { s.own[kind] = false; return r; }", "  if (s.own[kind]) { return r; }", LT),
  (PL, 'lockLost: своя просьба не в счёт', "  if (s.own[kind]) { s.own[kind] = false; return r; }\n", "", LT),
  (PL, 'lockLost: своя просьба — только захвата', "  if (s.own[kind]) { s.own[kind] = false; return r; }", "  if (s.own.lock) { s.own.lock = false; return r; }", LT),
  (PL, 'lockLost: фокус не в счёт', "  if (focused && !within(s.escAt, now)", "  if (!within(s.escAt, now)", LT),
  (PL, 'lockLost: keydown не в счёт', "  if (focused && !within(s.escAt, now) && !within(s.lossAt, now))", "  if (focused && !within(s.lossAt, now))", LT),
  (PL, 'lockLost: дубль не отсекается', "  if (focused && !within(s.escAt, now) && !within(s.lossAt, now))", "  if (focused && !within(s.escAt, now))", LT),
  (PL, 'lockLost: время потери не записано', "{ s.lossAt = now; s.pending = true; }", "{ s.pending = true; }", LT),
  (PL, 'lockLost: ожидание не ставится', "{ s.lossAt = now; s.pending = true; }", "{ s.lossAt = now; }", LT),
  (PL, 'within: окно открыто (<)', "now - t <= LOCK.escWindowMs;", "now - t < LOCK.escWindowMs;", LT),
  (PL, 'within: без проверки null', "t !== null && now - t <= LOCK", "now - t! <= LOCK", LT),
  (PL, 'within: знак времени', "now - t <= LOCK.escWindowMs;", "t - now <= LOCK.escWindowMs;", LT),
  (PL, 'lockEscape: время не записано', "{ s.escAt = now; s.pending = false; }", "{ s.pending = false; }", LT),
  (PL, 'lockEscape: ожидание не отменено', "{ s.escAt = now; s.pending = false; }", "{ s.escAt = now; }", LT),
  (PL, 'lockBlur: ничего', "export function lockBlur(s: PointerLock): void { s.pending = false; }", "export function lockBlur(s: PointerLock): void { }", LT),
  (PL, 'lockPoll: окно закрыто (<)', "now - s.lossAt! <= LOCK.escWindowMs) return false;", "now - s.lossAt! < LOCK.escWindowMs) return false;", LT),
  (PL, 'lockPoll: без проверки ожидания', "if (!s.pending || now - s.lossAt!", "if (now - s.lossAt!", LT),
  (PL, 'lockPoll: ожидание не снимается (дважды)', "  s.pending = false;\n  return true;", "  return true;", LT),
  # ---- page-keys.ts
  (PK, 'удержанная клавиша не забирается', "  if (s.held.has(e.code)) return 'swallow';\n", "", KT),
  (PK, 'любая клавиша с Alt', "if (e.key !== 'Enter' || !e.altKey", "if (!e.altKey", KT),
  (PK, 'Enter без Alt', "if (e.key !== 'Enter' || !e.altKey ||", "if (e.key !== 'Enter' ||", KT),
  (PK, 'Ctrl+Alt+Enter тоже', " || e.ctrlKey || e.shiftKey", " || e.shiftKey", KT),
  (PK, 'Shift+Alt+Enter тоже', " || e.shiftKey || e.metaKey", " || e.metaKey", KT),
  (PK, 'Meta+Alt+Enter тоже', " || e.metaKey) return null;", ") return null;", KT),
  (PK, 'забранная клавиша не запоминается', "  s.held.add(e.code);\n", "", KT),
  (PK, 'автоповтор переключает', "return e.repeat ? 'swallow' : 'fullscreen';", "return 'fullscreen';", KT),
  (PK, 'по code, не по key (NumpadEnter)', "if (e.key !== 'Enter'", "if (e.code !== 'Enter'", KT),
  (PK, 'отпускание не снимает отметку', "s.held.delete(e.code);", "s.held.has(e.code);", KT),
  (PK, 'blur не забывает', "export function pageKeysBlur(s: PageKeys): void { s.held.clear(); }", "export function pageKeysBlur(s: PageKeys): void { }", KT),
  # ---- main.ts, play.html (e2e)
  (MA, 'страница: раскладка в полном экране — по документу', "fit = fe ? frameFit(fe.clientWidth, fe.clientHeight, app.mode.frame) : frameFit(", "fit = fe && false ? frameFit(fe.clientWidth, fe.clientHeight, app.mode.frame) : frameFit(", EF),
  (MA, 'страница: курсор захвата не знает resize', "      lockResize(lk, centerShift(app.frameWidth()) - centerShift(w0), app.frameWidth());", "      // lockResize", EF),
  (MA, 'страница: кнопки не показаны', "if (web) { game.after(buttons); buttons.hidden = false; }", "if (web) { game.after(buttons); }", EF),
  (MA, 'страница: подпись кнопки не по режиму', "lockBtn.textContent = `Захват курсора: ${lk.wanted ? 'вкл' : 'выкл'}`;", "lockBtn.textContent = 'Захват курсора: выкл';", EF),
  (MA, 'страница: выход из полного экрана — не своя просьба', "if (document.fullscreenElement) { lockFsExitRequested(lk); document.exitFullscreen()", "if (document.fullscreenElement) { document.exitFullscreen()", EF),
  (MA, 'страница: вход в полный экран без захвата', "    if (lockFsEntered(lk)) requestLock();\n", "    lockFsEntered(lk);\n", EF),
  (MA, 'страница: полный экран на canvas', "    game.requestFullscreen().catch(() => {});", "    canvas.requestFullscreen().catch(() => {});", EF),
  (MA, 'страница: fullscreenchange без пересчёта', "  document.addEventListener('fullscreenchange', () => {\n    relayout = true;\n", "  document.addEventListener('fullscreenchange', () => {\n", EF),
  (MA, 'страница: без Keyboard Lock', "keyboard?.lock?.(['Escape']).catch(() => {});", "keyboard;", EF),
  (MA, 'страница: выход из полного экрана не в lockLost', "    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));\n", "    }\n", EF),
  (MA, 'страница: выход из полного экрана не снимает захват', "    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));", "    } else lockLost(lk, 'fs', msNow(), document.hasFocus());", EF),
  (MA, 'страница: выход из полного экрана — подпись не обновлена', "    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));\n    syncButtons();\n", "    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));\n", EF),
  (MA, 'страница: курсор захвата — не с настоящей точки', "lockAcquired(lk, app.rawPointer() ?? { x:", "lockAcquired(lk, null ?? { x:", EF),
  (MA, 'страница: потеря захвата не в lockLost', "    else if (lk.locked) lockLost(lk, 'lock', msNow(), document.hasFocus());\n", "", EF),
  (MA, 'страница: потеря захвата — без фокуса', "lockLost(lk, 'lock', msNow(), document.hasFocus());", "lockLost(lk, 'lock', msNow(), false);", EF),
  (MA, 'страница: кнопка полного экрана ничего', "fsBtn.addEventListener('click', () => { fsBtn.blur(); toggleFs(); });", "fsBtn.addEventListener('click', () => { fsBtn.blur(); });", EF),
  (MA, 'страница: кнопка полного экрана держит фокус', "fsBtn.addEventListener('click', () => { fsBtn.blur(); toggleFs(); });", "fsBtn.addEventListener('click', () => { toggleFs(); });", EF),
  (MA, 'страница: кнопка захвата держит фокус', "    lockBtn.blur();\n", "", EF),
  (MA, 'страница: кнопка захвата не просит захват', "    if (r === 'request') requestLock(); else exitLock(r);", "    if (r !== 'request') exitLock(r);", EF),
  (MA, 'страница: кнопка захвата не снимает захват', "    if (r === 'request') requestLock(); else exitLock(r);", "    if (r === 'request') requestLock();", EF),
  (MA, 'страница: кнопка захвата — подпись не обновлена', "    if (r === 'request') requestLock(); else exitLock(r);\n    syncButtons();\n", "    if (r === 'request') requestLock(); else exitLock(r);\n", EF),
  (MA, 'страница: движение под захватом — абсолютное', "...(lk.locked\n    ? lockMove(", "...(false\n    ? lockMove(", EF),
  (MA, 'страница: движение под захватом без масштаба', "lockMove(lk, e.movementX, e.movementY, fit.k,", "lockMove(lk, e.movementX, e.movementY, 1,", EF),
  (MA, 'страница: курсор захвата и в заполнитель', "lockArea(app.frameWidth(), app.layoutOf() === 'province')", "lockArea(app.frameWidth(), true)", EF),
  (MA, 'страница: щелчок, вернувший захват, идёт игре', "    if (m === 'relock') { requestLock(); return; }", "    if (m === 'relock') { requestLock(); }", EF),
  (MA, 'страница: щелчок не возвращает захват', "    if (m === 'relock') { requestLock(); return; }", "    if (m === 'relock') { return; }", EF),
  (MA, 'страница: нажатие под захватом — абсолютное', "    send({ kind: 'down', ...(m === 'virtual' ? lockPoint(lk) : at(e)),", "    send({ kind: 'down', ...at(e),", EF),
  (MA, 'страница: отпускание забранного идёт игре', "    if (m !== 'swallow') send({ kind: 'up'", "    send({ kind: 'up'", EF),
  (MA, 'страница: отпускание под захватом — абсолютное', "send({ kind: 'up', ...(m === 'virtual' ? lockPoint(lk) : at(e)),", "send({ kind: 'up', ...at(e),", EF),
  (MA, 'страница: blur не забывает Alt+Enter', " pageKeysBlur(pk); lockBlur(lk); });", " lockBlur(lk); });", EF),
  (MA, 'страница: blur не отменяет Escape', " pageKeysBlur(pk); lockBlur(lk); });", " pageKeysBlur(pk); });", EF),
  (MA, 'страница: Alt+Enter и в классике (без проверки web)', "    if (web) {\n      const c = pageKeyDown(pk, e);", "    if (!web) {\n      const c = pageKeyDown(pk, e);", EF),
  (MA, 'страница: Alt+Enter и игре', "if (c === 'fullscreen') toggleFs(); return; }", "if (c === 'fullscreen') toggleFs(); }", EF),
  (MA, 'страница: Alt+Enter не переключает', "if (c === 'fullscreen') toggleFs(); return; }", "return; }", EF),
  (MA, 'страница: настоящий Escape не отмечен', "    if (e.key === 'Escape') lockEscape(lk, msNow());", "    if (e.key === 'Nope') lockEscape(lk, msNow());", EF),
  (MA, 'страница: отпускание Alt+Enter идёт игре', "    if (pageKeyUp(pk, e)) return; // отпускание", "    pageKeyUp(pk, e); // отпускание", EF),
  (MA, 'страница: Escape не синтезируется', "    if (lockPoll(lk, msNow())) {", "    if (lockPoll(lk, msNow()) && false) {", EF),
  (MA, 'страница: синтез без keyup', "send({ kind: 'key', code: ESC, qualifier: 0 }); send({ kind: 'keyup', code: ESC }); }", "send({ kind: 'key', code: ESC, qualifier: 0 }); }", EF),
  (PH, 'страница: полный экран — кадр не по центру', "  body.web #game:fullscreen { justify-content: center; }", "  body.web #game:fullscreen { }", EF),
  # ---- кусок 5: контрольная выборка по всему диффу этапа (№ 323–) — «как валидатор»: соседние условия, одна ветка, ±1, порядок
  (SE, 'resize: сырая точка прижата к w (не w − 1)', "x: Math.min(w - 1, Math.max(0, this.raw.x + d))", "x: Math.min(w, Math.max(0, this.raw.x + d))", W + P + SCR),
  (SE, 'resize: камера сдвигается и по y', "view: { x: c.view.x - d, y: c.view.y } };", "view: { x: c.view.x - d, y: c.view.y - d } };", W + P + SCR),
  (SE, 'resize: камера — на всю прибавку (2d)', "view: { x: c.view.x - d, y: c.view.y } };", "view: { x: c.view.x - 2 * d, y: c.view.y } };", W + P + SCR),
  (SE, 'input: отброшенное отпускание — до запоминания сырой точки (порядок)', "    this.raw = { x: e.x, y: e.y };\n    if (e.kind === 'up' && this.dropped.delete(e.button)) return;\n", "    if (e.kind === 'up' && this.dropped.delete(e.button)) return;\n    this.raw = { x: e.x, y: e.y };\n", W + P + SCR),
  (SE, 'input: в заполнителе отбрасывается только левая кнопка', "{ this.dropped.add(e.button); return; }", "{ if (e.button === 0) { this.dropped.add(e.button); return; } }", W + SCR),
  (SE, 'render: последняя строка картинки не переносится', "    for (let y = 0; y < f.height; y++) {\n      const row = y * wf.width;", "    for (let y = 0; y < f.height - 1; y++) {\n      const row = y * wf.width;", W + SCR),
  (SE, 'render: правый заполнитель — с последнего столбца картинки', "wf.px.fill(0, row + cx + f.width, row + wf.width);", "wf.px.fill(0, row + cx + f.width - 1, row + wf.width);", W + SCR),
  (SE, 'render: левый заполнитель на столбец шире', "wf.px.fill(0, row, row + cx);", "wf.px.fill(0, row, row + cx + 1);", W + SCR),
  (SE, 'viaCenter: черновик — со сдвигом на столбец', "t.px.set(w.px.subarray(y * w.width + cx, y * w.width + cx + t.width), y * t.width);", "t.px.set(w.px.subarray(y * w.width + cx + 1, y * w.width + cx + 1 + t.width), y * t.width);", P),
  (SE, 'viaCenter: обратно — на столбец левее', "w.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), y * w.width + cx);", "w.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), y * w.width + cx - 1);", P),
  (SE, 'окно миссии: сдвиг и в слое center (брифинг)', "const cx = this.layer === 'province' ? centerShift(this.fw) : 0, p = this.shell.pointer;", "const cx = centerShift(this.fw), p = this.shell.pointer;", P + SCR),
  (SE, 'версия кадра: ширина в ключе — без числа', " + (this.fw === SCREEN_W ? '' : `|${this.fw}`);", " + (this.fw === SCREEN_W ? '' : '|w');", W + P + SCR),
  (SE, 'relayer: и в кадре 800', "    if (this.fw === SCREEN_W) return; // кадр оригинала: слой не важен (точка как есть)\n", "", W + P + SCR + CL),
  (SH, 'wideShift: без проверки fw (кадр оригинала — NaN)', "  if (fw === undefined || !provinceLayer(s)) return { dx: 0, cx: 0 };", "  if (!provinceLayer(s)) return { dx: 0, cx: 0 };", P + CL),
  (SH, 'окна: регионы со сдвигом 2·cx', "return cx ? shiftRegions(rs, () => cx) : rs;", "return cx ? shiftRegions(rs, () => 2 * cx) : rs;", P),
  (SH, 'панель: регионы отсечены по fw − 1', "(s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx) : [])];", "(s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx - 1) : [])];", P + CL + ED),
  (SH, 'бегунок каст: сдвиг dx/2', "pn = menSliderInput(pn, ph.ctx, shifted(e, dx),", "pn = menSliderInput(pn, ph.ctx, shifted(e, dx / 2),", P),
  (SH, 'правая по касте: сдвиг с обратным знаком', "panelRightUp(pn, ph.ctx, ph.panels, e.x - dx, e.y)", "panelRightUp(pn, ph.ctx, ph.panels, e.x + dx, e.y)", P),
  (PA, 'strip: щель на столбец короче', "w: Math.min(t, s.cut + dx - p), h });", "w: Math.min(t, s.cut + dx - p - 1), h });", P),
  (PA, 'strip: правая часть на столбец уже', "w: img.width - s.cut, h });", "w: img.width - s.cut - 1, h });", P),
  (PA, 'углы: d2 — сдвиг dx/2', "blit(f, img, c.x + barShift(c.x, wide?.dx ?? 0), c.y, img.pal, 'key');", "blit(f, img, c.x + barShift(c.x, (wide?.dx ?? 0) >> 1), c.y, img.pal, 'key');", P),
  (SC, 'вид 2: правый бок — с последнего столбца пергамента', "f.px.fill(0, row + cx + t.width, row + f.width);", "f.px.fill(0, row + cx + t.width - 1, row + f.width);", P),
  (SC, 'край мира: левая полоса на столбец шире', "fill(f, 0, { x: win.x, y: win.y, w: left, h: win.h });", "fill(f, 0, { x: win.x, y: win.y, w: left + 1, h: win.h });", P),
  (PI, 'край: правый — W − 2', "(c.fw ?? SCREEN_W) - 1;", "(c.fw ?? SCREEN_W) - 2;", P + CL),
  (PI, 'camWindow: без выезда панели', "mapWindow(c.panel, c.slide?.off, c.fw);", "mapWindow(c.panel, undefined, c.fw);", P + CL),
  (HH, 'подсказка окна: сдвиг с обратным знаком', "panelHelpAt({ x: p.x - cx, y: p.y }", "panelHelpAt({ x: p.x + cx, y: p.y }", P + CL),
  (HH, 'подсказка даты: сдвиг dx/2', "x: DATE_BOX.x + dx })", "x: DATE_BOX.x + (dx >> 1) })", P + CL),
  (HH, 'подсказка кувшинов: сдвиг dx/2', "JUG_X0 + JUG_DX * k + dx, y", "JUG_X0 + JUG_DX * k + (dx >> 1), y", P + CL),
  (HH, 'подсказка: cx = dx', "cx = dx / 2; // число: половина — по центру", "cx = dx; // число: половина — по центру", P + CL),
  (IN, 'регионы панели: только целиком в кадре', "filter(r => r.rect.x < fw)", "filter(r => r.rect.x + r.rect.w <= fw)", CL + P + ED),
  (WM, 'fitWidth: не число — maxW', "  if (Number.isNaN(w)) return r.minW;", "  if (Number.isNaN(w)) return r.maxW;", W),
  (PL, 'lockArea: справа на столбец уже (x1 − 1)', "return { x0: cx, x1: w - cx, h: FRAME_H };", "return { x0: cx, x1: w - cx - 1, h: FRAME_H };", LT + EF),
  (PL, 'lockResize: прижим к w (не w − 1)', "s.x = Math.min(w - 1, Math.max(0, s.x + d));", "s.x = Math.min(w, Math.max(0, s.x + d));", LT + EF),
  (PL, 'lockUp: захват проверяется до забранного (порядок)', "  if (s.swallow.delete(button)) return 'swallow';\n  return s.locked ? 'virtual' : 'plain';", "  if (s.locked) return 'virtual';\n  if (s.swallow.delete(button)) return 'swallow';\n  return 'plain';", LT + EF),
  (PL, 'lockLost: и выход из полного экрана снимает флаг захвата', "  if (kind === 'lock') s.locked = false;\n  else if (s.byFs)", "  s.locked = false;\n  if (kind === 'fs' && s.byFs)", LT + EF),
  (PK, 'отпускание забирается всегда', "export const pageKeyUp = (s: PageKeys, e: { code: string }): boolean => s.held.delete(e.code);", "export const pageKeyUp = (s: PageKeys, e: { code: string }): boolean => (s.held.delete(e.code), true);", KT + EF),
  (PK, 'удержанная — после проверки сочетания (порядок)', "  if (s.held.has(e.code)) return 'swallow';\n  if (e.key !== 'Enter' || !e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return null;", "  if (e.key !== 'Enter' || !e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return null;\n  if (s.held.has(e.code)) return 'swallow';", KT + EF),
  (MA, 'страница: высота canvas не ставится', "canvas.width = app.frameWidth(); canvas.height = SCREEN_H;", "canvas.width = app.frameWidth();", MX),
  (MA, 'страница: ImageData не пересоздаётся', "        img = ctx.createImageData(canvas.width, SCREEN_H);\n", "", MX),
  (MA, 'страница: показанный кадр не сбрасывается', "        shown = null; shownVersion = -1;\n", "", MX),
  (MA, 'страница: курсор захвата — всегда по всему кадру', "lockArea(app.frameWidth(), app.layoutOf() === 'province')", "lockArea(app.frameWidth(), true)", EF + MX),
  # ---- кусок 6: что этап 51 рисует через окно карты (стена М11 — вид снарядов, призрак стадии 2) — отсечение окном 800
  (SN, 'снаряды и стена М11 — отсечены окном 800', "if (s.missiles) paintMissiles(f, res, s.missiles, s.view, win);", f"if (s.missiles) paintMissiles(f, res, s.missiles, s.view, {CLIP});", M51 + P),
  (SN, 'призрак (ближний) — отсечён окном 800', "if (s.ghost) paintGhost(f, res, s.ghost, s.view, win, scale); // 7.", f"if (s.ghost) paintGhost(f, res, s.ghost, s.view, {CLIP}, scale); // 7.", M51 + P),
  (SN, 'призрак (дальний) — отсечён окном 800', "if (s.ghost) paintGhost(f, res, s.ghost, s.view, win, scale); // шаг 7", f"if (s.ghost) paintGhost(f, res, s.ghost, s.view, {CLIP}, scale); // шаг 7", M51 + P),
  # ---- кусок 6: main.ts — вывод кадра на canvas (страж — e2e wide-present: canvas = app.render()); № 367–385 — вариант
  # present.ts (перевод только сменившихся пикселей, dirty-rect) в браузере не ускорил и убран, номера отданы этим мутациям
  (MA, 'вывод: «тот же кадр» всегда (после первого не выводится)', "  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;\n  return true;", "  return a.length === b.length;", EP),
  (MA, 'вывод: «тот же кадр» — по первому слову', "  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;", "  for (let i = 0; i < 1; i++) if (a[i] !== b[i]) return false;", EP),
  (MA, 'вывод: putImageData до перевода (на canvas — прошлый кадр)', "        frameToRgba(f, img.data);\n        ctx.putImageData(img, 0, 0);\n", "        ctx.putImageData(img, 0, 0);\n        frameToRgba(f, img.data);\n", EP),
  (MA, 'вывод: «тот же кадр» — по первой половине', "  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;", "  for (let i = 0; i < a.length >> 1; i++) if (a[i] !== b[i]) return false;", EP),
  (MA, 'вывод: показанный кадр не запоминается (каждый кадр — перевод)', "        shown.set(px);\n", "", EP),
  (MA, 'вывод: RGBA не переводится', "        frameToRgba(f, img.data);\n", "", EP),
  (MA, 'вывод: putImageData не зовётся', "        ctx.putImageData(img, 0, 0);\n", "", EP),
  (MA, 'вывод: показанный — половина кадра', "const f = app.render(), px = new Uint32Array(f.px.buffer, f.px.byteOffset, f.px.length >> 1);", "const f = app.render(), px = new Uint32Array(f.px.buffer, f.px.byteOffset, f.px.length >> 2);", EP),
  (MA, 'вывод: версия кадра не запоминается', "      shownVersion = v;\n", "", EP),
  (MA, 'вывод: рисуется только при той же версии', "    if (v !== shownVersion) {", "    if (v === shownVersion) {", EP),
  (MA, 'вывод: при смене размера показанный не сбрасывается — и версия', "        shown = null; shownVersion = -1;", "        shown = null;", MX),
  # ---- кусок 6: playwright.config.ts — dev не берёт wide-*
  (PC, 'dev снова берёт wide-*.spec.ts (без testIgnore)', " testIgnore: /[\\\\/]wide[^\\\\/]*\\.spec\\.ts$/,", "", CFG),
  # ======== заход 2 (после валидатора, 2026-12-04): пять живых мутаций валидатора (V53-6, 9, 13, 27, 29) — с тестами; затем
  # враждебный проход по всему диффу (№ 384–): умолчания ?? / ||, else if ↔ if, порядок, атрибуты и CSS play.html, обвязка DOM
  # main.ts (источники размера, условия режима, обработчики), сочетания (выезд × широкий кадр, окно × широкий, захват × полный экран)
  (SH, 'V53-13: covered посреди выезда — ?? dx вместо (?? 0) + dx', "panelCovers(pn, ph.panels, x, y, (st.prov?.slide?.off ?? 0) + dx)", "panelCovers(pn, ph.panels, x, y, st.prov?.slide?.off ?? dx)", SL + P),
  (PL, 'V53-9: lockLost — else if → if (потеря захвата снимает режим полного экрана)', "  else if (s.byFs) { s.wanted = false;", "  if (s.byFs) { s.wanted = false;", LT),
  (PH, 'V53-6: #page-buttons без hidden (кнопки видны в ?classic)', '<p id="page-buttons" hidden>', '<p id="page-buttons">', E2E),
  (MA, 'V53-27: кнопки показываются и в классике', "if (web) { game.after(buttons); buttons.hidden = false; }", "game.after(buttons); buttons.hidden = false;", E2E),
  (MA, 'V53-29: ширина окна — innerWidth (с полосой прокрутки)', "frameFit(document.documentElement.clientWidth, window.innerHeight", "frameFit(window.innerWidth, window.innerHeight", E2E),
  # ---- shell.ts: сдвиг выезда + dx, слой, окна
  (SH, 'covered: без выезда (только dx)', "panelCovers(pn, ph.panels, x, y, (st.prov?.slide?.off ?? 0) + dx)", "panelCovers(pn, ph.panels, x, y, dx)", SL + P),
  (SH, 'регионы панели: без выезда (только dx)', "pc.panels, (s.prov.slide?.off ?? 0) + dx, SCREEN_W + dx)", "pc.panels, dx, SCREEN_W + dx)", SL + ED + P),
  (SH, 'wideShift: || → && (кадр оригинала — NaN в слое провинции)', "if (fw === undefined || !provinceLayer(s)) return", "if (fw === undefined && !provinceLayer(s)) return", CL + P),
  (SH, 'Settings: событие со сдвигом dx (не cx)', "settingsWindowInput(s.windows!.settings, shifted(e, wideShift(s).cx),", "settingsWindowInput(s.windows!.settings, shifted(e, wideShift(s).dx),", P),
  (SH, 'provinceLayer: Province Info — по наличию panels (?. снят)', "!s.prov.panels?.info && !s.team", "!s.prov.panels && !s.team", P + L),
  (SH, 'provinceLayer: любое окно — слой center (не только итоги боя)', "!s.team && !s.windows?.battleStat;", "!s.team && !s.windows;", P + L),
  (SH, 'приказ: окно карты без выезда', "      && inMapWindow(e, camWindow(st.prov))) { for (const c of hit?.orders", "      && inMapWindow(e, camWindow({ ...st.prov, slide: undefined }))) { for (const c of hit?.orders", SL + CL + P),
  (SH, 'постройка: окно карты без выезда', "      && st.prov.viewId !== VIEW_MAP && inMapWindow(e, camWindow(st.prov))) {", "      && st.prov.viewId !== VIEW_MAP && inMapWindow(e, camWindow({ ...st.prov, slide: undefined }))) {", SL + CL + P),
  # ---- hover-help.ts
  (HH, 'подсказка: dx = (fw ?? 0) − 800 (умолчание)', "const dx = (s.fw ?? SCREEN_W) - SCREEN_W, cx", "const dx = (s.fw ?? 0) - SCREEN_W, cx", CL + P),
  (HH, 'подсказка панели: сдвиг без dx (off − dx)', "const win = mapWindow(s.panel, s.slide, s.fw), off = win.x + win.w - SIDE_AT.x;", "const win = mapWindow(s.panel, s.slide, s.fw), off = win.x + win.w - SIDE_AT.x - dx;", SL + P),
  (HH, 'человек под курсором: окно без выезда', "export function manUnderPointer(s: HelpScreen, p: Pt): Man | null {\n  const win = mapWindow(s.panel, s.slide, s.fw);", "export function manUnderPointer(s: HelpScreen, p: Pt): Man | null {\n  const win = mapWindow(s.panel, undefined, s.fw);", SL + CL + P),
  (HH, 'подсказка: окно карты/панели без выезда', "const win = mapWindow(s.panel, s.slide, s.fw), off = win.x", "const win = mapWindow(s.panel, undefined, s.fw), off = win.x", SL + CL + P),
  # ---- cursors.ts, patrol.ts, sound.ts — посреди выезда
  (CU, 'курсор: окно без выезда', "win = mapWindow(sc.panel, sc.slide, sc.wide?.fw);", "win = mapWindow(sc.panel, undefined, sc.wide?.fw);", SL + CL + P),
  (PT, 'патруль: команда — окно без выезда', "Command | null {\n  const win = mapWindow(c.panel, c.slide?.off, c.fw);", "Command | null {\n  const win = mapWindow(c.panel, undefined, c.fw);", SL + CL + P),
  (PT, 'патруль: клетка — окно без ширины кадра и выезда', "export function patrolCell(c: PatrolCam, p: Pt): Pt {\n  const win = mapWindow(c.panel, c.slide?.off, c.fw);", "export function patrolCell(c: PatrolCam, p: Pt): Pt {\n  const win = mapWindow(c.panel, undefined, c.fw);", SL + CL + P),
  (SO, 'звук: слушатель — окно без выезда', "const w = mapWindow(c.panel, c.slide?.off, c.fw);", "const w = mapWindow(c.panel, undefined, c.fw);", SL + CL + P),
  # ---- province-input.ts, panels/input.ts — умолчания
  (PI, 'camWindow: выезд ?? 0 (закрытая панель — окно 640)', "mapWindow(c.panel, c.slide?.off, c.fw);\nconst winOf", "mapWindow(c.panel, c.slide?.off ?? 0, c.fw);\nconst winOf", CL + P),
  (IN, 'регионы панели: умолчание fw — без отсечки (Infinity)', "off = 0, fw = SCREEN_W): Region[]", "off = 0, fw = Infinity): Region[]", CL + P + ED),
  # ---- view/province: умолчания и ветки
  (SC, 'paint: ширина кадра ?? 0 (классика)', "const fw = s.wide?.fw ?? WIN_FULL.w, dx", "const fw = s.wide?.fw ?? 0, dx", CL + P),
  (SC, 'панель посреди выезда: содержимое панели не рисуется', "  paintSidePanel(t, res);\n  side?.(t);\n", "  paintSidePanel(t, res);\n", SL + P + CL),
  (PA, 'полоса: dx ?? 1 в классике', "const bar = res.image(TOP_BAR), dx = wide?.dx ?? 0;", "const bar = res.image(TOP_BAR), dx = wide?.dx ?? 1;", CL + P),
  (PA, 'углы: прочие углы — со сдвигом и в классике (?? 0 → ?? 1)', "barShift(c.x, wide?.dx ?? 0), c.y", "barShift(c.x, wide?.dx ?? 1), c.y", CL + P),
  # ---- web-mode.ts
  (WM, 'fitWidth: чётное вверх (ceil)', "Math.floor(w / 2) * 2));", "Math.ceil(w / 2) * 2));", W + E2E),
  (WM, 'fitWidth: бесконечность (свёрнутое окно) — как NaN', "  if (Number.isNaN(w)) return r.minW;", "  if (!Number.isFinite(w)) return r.minW;", W),
  # ---- page-keys.ts
  (PK, 'забранная клавиша запоминается по key, не по code', "  s.held.add(e.code);\n", "  s.held.add(e.key);\n", KT),
  # ---- pointer-lock.ts
  (PL, 'начало: своя просьба полного экрана уже стоит', "own: { lock: false, fs: false }", "own: { lock: false, fs: true }", LT),
  (PL, 'начало: keydown Escape в момент 0', "own: { lock: false, fs: false }, escAt: null", "own: { lock: false, fs: false }, escAt: 0", LT),
  (PL, 'lockLost: время потери пишется и у своей/без фокуса (дубль глушит следующую)', "  if (s.own[kind]) { s.own[kind] = false; return r; }\n  if (focused", "  s.lossAt ??= now;\n  if (s.own[kind]) { s.own[kind] = false; return r; }\n  if (focused", LT),
  (PL, 'lockMove: y прижат к x0 (не к 0)', "s.y = Math.min(a.h - 1, Math.max(0, s.y + dy / k));", "s.y = Math.min(a.h - 1, Math.max(a.x0, s.y + dy / k));", LT),
  (PL, 'lockDown: режим проверяется до захвата (порядок)', "  if (s.locked) return 'virtual';\n  if (!s.wanted) return 'plain';", "  if (!s.wanted) return 'plain';\n  if (s.locked) return 'virtual';", LT),
  (PL, 'lockToggle: режим кнопки помечен как режим полного экрана (byFs)', "if (!s.wanted) { s.wanted = true; return 'request'; }", "if (!s.wanted) { s.wanted = true; s.byFs = true; return 'request'; }", LT),
  # ---- session.ts
  (SE, 'layerCam: || → && (широкая камера снимается в слое провинции)', "return c.fw === undefined || provinceLayer(this.shell) ? c", "return c.fw === undefined && provinceLayer(this.shell) ? c", P),
  (SE, 'resize к 800: камера сохраняет прежнее fw', "const cam: ProvCam = { ...rest, ...this.camFw(),", "const cam: ProvCam = { ...c, ...this.camFw(),", P + L),
  (SE, 'syncPointer: || → && (отстала по одной оси — не двигается)', "if (p.x !== this.shell.pointer.x || p.y !== this.shell.pointer.y) this.deliver", "if (p.x !== this.shell.pointer.x && p.y !== this.shell.pointer.y) this.deliver", W + P + SCR),
  (SE, 'input: keyup — как мышь (сырая точка затирается)', "if (e.kind === 'key' || e.kind === 'keyup') { this.deliver(e); this.relayer(); return; }", "if (e.kind === 'key') { this.deliver(e); this.relayer(); return; }", W + P + SCR),
  (SE, 'input: заполнитель по сырой x (без сдвига центра)', "    const x = e.x - centerShift(this.fw);\n", "    const x = e.x;\n", W + SCR),
  (SE, 'resize: без проверки сырой точки (мыши ещё не было)', "    if (this.raw) this.raw = { x: Math.min(w - 1", "    this.raw = { x: Math.min(w - 1", W + P),
  (SE, 'wideOf: и в классике (wide с fw 800)', "return fw === undefined ? {} : { wide: { fw, chrome: WIDE_CHROME } };", "return { wide: { fw: fw ?? SCREEN_W, chrome: WIDE_CHROME } };", CL + P),
  (SE, 'подсказка: fw камеры, не слоя (под итогами боя — широкая)', "slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana, mapEdits", "slide: c.slide?.off, fw: c.fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana, mapEdits", P + SCR),
  (SE, 'charinfo: fw камеры, не слоя', "slide: c.slide?.off, fw: this.layerCam(c).fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }", "slide: c.slide?.off, fw: c.fw, people: { ...sc.people, pose: combatPose, sight: this.sightOf(sc) }, mana: sc.top.mana }", P + SCR),
  (SE, 'окно целей над широкой провинцией — прямо в широкий кадр (без черновика)', "paint: windowsOpen(w) || this.missionWins.objectives ? this.viaCenter(f,", "paint: windowsOpen(w) ? this.viaCenter(f,", P + SCR),
  (SE, 'render: слой — запомненный (layer), не текущий', "    if (this.layoutOf() === 'province') return this.paint(wf);\n", "    if (this.layer === 'province') return this.paint(wf);\n", W + P + SCR),
  # ---- main.ts: обвязка DOM (e2e)
  (MA, 'полный экран: высота — innerHeight, не элемента', "fe ? frameFit(fe.clientWidth, fe.clientHeight, app.mode.frame)", "fe ? frameFit(fe.clientWidth, window.innerHeight, app.mode.frame)", EF),
  (MA, 'полный экран: ширина — документа, не элемента', "fe ? frameFit(fe.clientWidth, fe.clientHeight, app.mode.frame)", "fe ? frameFit(document.documentElement.clientWidth, fe.clientHeight, app.mode.frame)", EF),
  (MA, 'окно: высота — clientHeight документа, не innerHeight', "frameFit(document.documentElement.clientWidth, window.innerHeight", "frameFit(document.documentElement.clientWidth, document.documentElement.clientHeight", E2E),
  (MA, 'движение: относительное по режиму (wanted), не по захвату', "...(lk.locked\n    ? lockMove(", "...(lk.wanted\n    ? lockMove(", EF),
  (MA, 'вход в полный экран: захват просится после requestFullscreen', "    if (lockFsEntered(lk)) requestLock();\n    game.requestFullscreen().catch(() => {});", "    game.requestFullscreen().catch(() => {});\n    if (lockFsEntered(lk)) requestLock();", EF),
  (MA, 'Alt+Enter забирается и в классике (без if (web))', "    if (web) {\n      const c = pageKeyDown(pk, e);", "    {\n      const c = pageKeyDown(pk, e);", E2E),
  (MA, 'класс body — всегда web', "  document.body.classList.add(app.modeId);\n", "  document.body.classList.add('web');\n", E2E),
  (MA, 'захват до первой мыши: курсор в (0, 0), не в середине', "app.rawPointer() ?? { x: app.frameWidth() >> 1, y: SCREEN_H >> 1 }", "app.rawPointer() ?? { x: 0, y: 0 }", EF),
  (MA, 'точка мыши — по #game, не по canvas', "canvasPoint(e.clientX, e.clientY, canvas.getBoundingClientRect(), app.frameWidth()", "canvasPoint(e.clientX, e.clientY, game.getBoundingClientRect(), app.frameWidth()", E2E),
  (MA, 'pointerlockchange: else if → if (захват тут же «потерян»)', "    else if (lk.locked) lockLost(lk, 'lock', msNow(), document.hasFocus());", "    if (lk.locked) lockLost(lk, 'lock', msNow(), document.hasFocus());", EF),
  (MA, 'fullscreenchange: else снят (вход — как выход для режима)', "    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));", "    }\n    exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));", EF),
  (MA, 'resize: курсор захвата — прибавка 0 (w0 после resize)', "      const w0 = app.frameWidth();\n      app.resize(fit.w);\n", "      app.resize(fit.w);\n      const w0 = app.frameWidth();\n", EF + MX),
  (MA, 'canvas: только расширяется (условие <)', "      if (canvas.width !== app.frameWidth()) {", "      if (canvas.width < app.frameWidth()) {", E2E),
  (MA, 'Alt+Enter: выход — по режиму захвата (byFs), не по полному экрану', "    if (document.fullscreenElement) { lockFsExitRequested(lk);", "    if (lk.byFs) { lockFsExitRequested(lk);", EF),
  # ---- play.html
  (PH, '#game: высота 100% (не окна) — кадр не по центру высоты', "body.web #game { height: 100vh; display: flex;", "body.web #game { height: 100%; display: flex;", E2E),
  (PH, '#game во всю высоту и в классике (без body.web)', "  body.web #game { height: 100vh;", "  #game { height: 100vh;", E2E),
  (PH, 'отступ #wrap веба — и в классике (без body.web)', "  body.web #wrap { padding: 0 0 8px; }", "  #wrap { padding: 0 0 8px; }", E2E),
  (PL, 'lockLost: выход из полного экрана снимает и режим кнопки (else if по wanted)', "  else if (s.byFs) { s.wanted = false;", "  else if (s.wanted) { s.wanted = false;", LT),
  (PL, 'lockFsEntered: режим кнопки становится режимом полного экрана (условие по byFs)', "  if (!s.wanted) { s.wanted = true; s.byFs = true; }", "  if (!s.byFs) { s.wanted = true; s.byFs = true; }", LT),
  (SE, 'клавиша: слой пересчитан до неё, не после (порядок)', "if (e.kind === 'key' || e.kind === 'keyup') { this.deliver(e); this.relayer(); return; }", "if (e.kind === 'key' || e.kind === 'keyup') { this.relayer(); this.deliver(e); return; }", W + P + SCR),
  (MA, 'страница: первой раскладки нет (только по resize)', "  layout();\n  window.addEventListener('resize'", "  window.addEventListener('resize'", E2E),
]
# эквивалентные: номер → почему
EQ: dict[int, str] = {
  14: 'ширина связывает k только при W = minW (W прижата снизу: W > h·vw/vh); иначе W ≤ h·vw/vh ⇒ vw/W ≥ vh/h. При W = minW vw/minW = vw/W',
  8: 'minW ≤ maxW у всех режимов: min(maxW, max(minW, v)) = max(minW, min(maxW, v))',
  67: 'в классике fw = 800: прибавка 0 — те же числа (ветка — без лишнего объекта в классике; сравнений по ссылке на WIN_* нет)',
  75: 'классика: f шириной 800, cx = 0 — черновик переносится строка в строку, пиксели те же',
  80: 'строки 0…29 следом целиком закрывает верхняя полоса (blitStrip copy на [0, W))',
  83: 'классика: окно не шире мира, boundView держит камеру внутри (minX ≥ 0, x + w ≤ мир) — left ≤ 0, right = w, заливка пуста',
  85: 'крайние клетки мира рисуются пилой за его край (полклетки) — столбец x мира −1 всё равно закрывает земля (map13 W 1422: мусора 0)',
  87: 'то же у правого края: столбец мира w − 1 закрывает земля',
  95: 'на полосе нет элемента с x = DATE_BOX.x (0x19d): кнопки ≤ 0x168, справа — Jewel 0x20d, sp 0x26f, d2 0x300',
  98: 'то же: между DATE_BOX.x и 442 элементов нет — порог в этом промежутке не меняет раскладку',
  103: 'переполнение последнего куска щели ложится на место правой части, которую blitStrip рисует следом; на картинках игры снимки совпали',
  112: 'справа от порога одна кнопка — sp, у неё dim: false (затемнения нет никогда)',
  137: 'prov есть только на экране game: shellToRealm/goto обнуляют его, Load/Save — из Realm',
  147: 'у клавиш нет x; settingsWindowInput клавиш x не читает',
  158: 'ghostCell читает у окна только x, y (placeCellUnder → screenToWorld), ширину — нет',
  160: 'patrolCell — то же (manCellUnder → screenToWorld: только x, y окна)',
  200: 'ordersAt — то же: окно для перевода точки экрана в мир (x, y), ширина не читается',
  37: 'движение в ту же точку: shellInput даёт ту же оболочку (точка та же, кнопки — по той же точке), журнал не растёт; версия кадра растёт и так (ширина в ключе)',
  # кусок 5
  326: 'сырая точка отброшенного отпускания: страница перед mouseup всегда шлёт mousemove в ту же точку (main.ts: mousemove по окну; под захватом — точка курсора, её двигает тоже mousemove) — сырая точка уже там',
  330: 'лишний чёрный столбец слева затирает следующий же set той же строки (картинка пишется с row + cx после fill) — кадр тот же',
  335: 'кадр 800: toScreen слоя center — clamp(x − 0, 0, 799), сырая точка из canvasPoint уже в [0, 800) — та же точка, syncPointer движения не шлёт',
  345: 'столбец мира x = 0 всегда под землёй (paintProvince рисует после заливки) — проверено зондом: 96 кадров (map13/17/18/20 × W 1066/1300/1422 × ближний/дальний × левый/правый край × панель) — хэши мутанта = исходные',
  360: 'смена canvas.width не трогает canvas.height (600 из play.html, классика его не меняет) — присваивание того же значения',
  # кусок 6
  165: 'после слияния этапа 51 (кусок 6): mapHelp ищет человека через manUnderPointer (своё окно с fw), а окно здесь — только для screenToWorld, которое читает x, y окна (не ширину); до слияния мутация ловилась (поиск человека шёл по этому окну)',
  371: 'shown остаётся выделенным нулями: сравнение с ним всегда «другой кадр» — каждый кадр переводится и выводится; картинка та же (лишняя работа, не поведение)',
  375: 'версия не запоминается — render и сравнение каждый кадр rAF; samePixels отсекает тот же кадр, картинка та же (лишняя работа)',
  # заход 2
  398: 'patrolCell читает у окна только x и y (screenToWorld; дальний вид — p − win.x/y); выезд меняет одну ширину (mapWindow: WIN_PANEL с w + slide, x = 0, y = 0x1e те же) — клетка та же. В первом проходе «поймана» тестом, который в тот момент правился',
  401: 'умолчание fw читается только при off ≠ 0 (иначе регионы без фильтра), а единственный вызов с off (shell.ts regionsOf) передаёт fw явно; Province Info и panelRightUp зовут без off',
  422: 'layerCam(c).fw ≠ c.fw только вне provinceLayer: Province Info и окно построений — hoverHelp() = undefined до вызова; итоги боя — окно открыто, подсказка идёт веткой modal (объекты окна итогов строки не дают — GetHelpText 0), точка/fw для неё не читаются, кроме сдвига cx — а у окна итогов строк нет ни в одной точке',
  377: 'canvas.width меняется только со сменой W, а W — в ключе версии кадра (frameKey: |fw): версия после resize и так новая — кадр выводится',
}

def git_clean() -> bool:
  return subprocess.run(['git', 'diff', '--quiet', '--', *GUARD], cwd=ROOT).returncode == 0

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
  if tests[0] == 'E2E':
    cmd = ['npx', 'playwright', 'test', '-c', 'playwright.wide53.config.ts', *tests[1:]]
  else:
    cmd = ['npx', 'vitest', 'run', *tests, '--maxWorkers=2']
  try:
    r = run_group(cmd, TIMEOUT)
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
  check = '--check' in sys.argv  # только проверить, что каждая мутация применяется (подстрока — ровно одна), тесты не гонять
  pick = [int(a) for a in sys.argv[1:] if a != '--check'] or range(1, len(M) + 1)
  tally = {'пойманы': 0, 'эквивалентны': 0, 'НЕ ПОЙМАНЫ': 0, 'НЕ ПРИМЕНИЛИСЬ': 0}
  print('| № | файл | мутация | красные тесты |')
  print('|---|---|---|---|')
  for n in pick:
    f, what, old, new, tests = M[n - 1] if len(M[n - 1]) == 5 else (*M[n - 1][:2], M[n - 1][2], None, M[n - 1][3])
    p = PORT / f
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
