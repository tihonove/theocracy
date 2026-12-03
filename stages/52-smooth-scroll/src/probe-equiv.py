#!/usr/bin/env python3
# Этап 52, кр. 7: проверка «эквивалентных» мутаций прогоном (не рассуждением). В ветки, где мутант отличался бы от кода,
# вставляются зонды: «reach» — ветка достигнута; «DIFF» — двойное исполнение (код и мутант на копии) дало разный результат.
# Прогон — все тесты, где открывается сессия или рисуется провинция (grep по tests/*.test.ts), затем откат файлов.
# Из корня worktree: python3 stages/52-smooth-scroll/src/probe-equiv.py → сводка «зонд: число» в stdout; лог — $THEO_PROBE.
import os, re, subprocess, sys, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
LOG = pathlib.Path(os.environ.get('THEO_PROBE', '/tmp/theo-probe.log'))
HEAD = "import { appendFileSync as __pa } from 'node:fs';\nconst __p = (s: string): void => { const f = process.env.THEO_PROBE; if (f) __pa(f, s + '\\n'); };\n"
P = {
  'src/app/session.ts': [
    # № 74: кадр после входа командой в этом такте при оболочке уже в провинции (в заходе 3 — не эквивалентна, есть тест)
    ("if (!due && provinceFrames(this.game.state) !== f0) this.shell = provFrame(this.shell);",
     "if (!due && provinceFrames(this.game.state) !== f0) { if (this.shell.screen === 'game' && this.shell.prov && this.hit().province?.()) __p('P74 reach'); this.shell = provFrame(this.shell); }"),
  ],
  'src/app/province-input.ts': [
    # № 110: начальная плавная камера с at = (0, 0) — мутант после правила «прыжка» против кода
    ("sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок\n",
     "sm = { ...sm, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId }; // прыжок\n"
     "  if (!i.smooth) { let m: SmoothCam = { sub: ZERO, kv: ZERO, mv: ZERO, glide: ZERO, at: ZERO, viewId: c.viewId };"
     " if (m.at.x !== c.view.x || m.at.y !== c.view.y || m.viewId !== c.viewId) m = { ...m, sub: ZERO, glide: ZERO, at: c.view, viewId: c.viewId };"
     " __p(JSON.stringify(m) === JSON.stringify(sm) ? 'P110 reach' : 'P110 DIFF'); }\n"),
  ],
  'src/view/province/terrain-cache.ts': [
    # № 105, 165: непрозрачный пиксель кадра за пределами маски края
    ("      const sx = xx - x;\n", "      const sx = xx - x;\n      if (!(inMy && sx < mw)) __p('P105 reach');\n"),
    # № 109: клетка вне сетки с подписью ≠ SIG_NONE по её индексу — мутант перерисовал бы её прямоугольник: двойное исполнение
    ("  const changed: Rect[] = [];\n", "  const changed: Rect[] = [], extra: Rect[] = [];\n"),
    ("    if (!inGrid(c.map.grid, x, y)) return;\n",
     "    if (!inGrid(c.map.grid, x, y)) { const j = cellIndex(c.map.grid, x, y); if (c.sig[j] !== SIG_NONE) { __p('P109 reach'); const a = Math.max(0, sx), b = Math.max(0, sy); extra.push({ x: a, y: b, w: Math.min(w, sx + scale.cw) - a, h: Math.min(h, sy + scale.ch) - b }); } return; }\n"),
    ("  for (const r of changed) repaint(c, res, scale, r.x, r.y, r.w, r.h);\n",
     "  for (const r of changed) repaint(c, res, scale, r.x, r.y, r.w, r.h);\n"
     "  for (const r of extra) { const b0 = c.buf.slice(), v0 = c.cov.slice(), g0 = c.sig.slice(); repaint(c, res, scale, r.x, r.y, r.w, r.h);"
     " let d = false; for (let k = 0; k < b0.length; k++) if (v0[k] !== c.cov[k] || (v0[k] && b0[k] !== c.buf[k])) { d = true; break; }"
     " if (d) __p('P109 DIFF'); c.buf.set(b0); c.cov.set(v0); c.sig.set(g0); }\n"),
    # окна, с которыми зовут кэш (вырожденные / у краёв кадра — туда ведут мутации проверок окна)
    ("  if (!TERRAIN_CACHE.on || win.x < 0",
     "  __p(`WIN ${win.x},${win.y},${win.w},${win.h} ${f.width}x${f.height}`);\n  if (!TERRAIN_CACHE.on || win.x < 0"),
  ],
}

def files():
  out = subprocess.run(['grep', '-lE', 'AppSession|paintProvince|paintTerrain|paintProvinceScreen', *sorted(str(p.relative_to(PORT)) for p in (PORT / 'tests').glob('*.test.ts'))], cwd=PORT, capture_output=True, text=True).stdout.split()
  return out

orig = {}
try:
  for f, reps in P.items():
    p = PORT / f; s = p.read_text(); orig[p] = s
    for a, b in reps:
      assert s.count(a) == 1, f'{f}: {a[:60]}'
      s = s.replace(a, b)
    p.write_text(HEAD + s)
  if LOG.exists(): LOG.unlink()
  t = os.environ.get('PROBE_FILES', '').split() or files()
  print(f'файлов тестов: {len(t)}', flush=True)
  r = subprocess.run(['npx', 'vitest', 'run', *t, '--maxWorkers=2'], cwd=PORT, env={**os.environ, 'THEO_PROBE': str(LOG)}, capture_output=True, text=True)
  tail = (r.stdout + r.stderr).strip().splitlines()
  print('\n'.join(l for l in tail if re.search(r'Test Files|Tests |Duration', l)), flush=True)
finally:
  for p, s in orig.items(): p.write_text(s)
cnt = collections.Counter()
wins = collections.Counter()
for l in (LOG.read_text().splitlines() if LOG.exists() else []):
  if l.startswith('WIN '): wins[l[4:]] += 1
  else: cnt[l] += 1
for k in ['P74 reach', 'P105 reach', 'P109 reach', 'P109 DIFF', 'P110 reach', 'P110 DIFF']: print(f'{k}: {cnt[k]}')
print('окна кэша земли (x,y,w,h кадр: вызовов):', '; '.join(f'{k}: {v}' for k, v in sorted(wins.items())))
