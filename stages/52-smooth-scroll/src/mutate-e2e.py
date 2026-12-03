#!/usr/bin/env python3
# Этап 52: мутации страницы (main.ts) и прокрутки в браузере (shell.ts, дальний вид) — ловит браузер: tests/e2e/scroll-web-game.spec.ts (проект dev).
# Из корня worktree: python3 stages/52-smooth-scroll/src/mutate-e2e.py [номер…]; порт дев-сервера — E2E_PORT (по умолчанию 5193).
import os, subprocess, sys, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[3]
PORT = ROOT / 'port'
MAIN = PORT / 'src/app/main.ts'
M = [
  ('Б1: режим из адреса не передаётся в AppSession', "{ mode: modeOf(location.search, env.VITE_PLAY_MODE) }", "{}"),
  ('Б2: data-mode не из сессии', "state.dataset.mode = app.modeId;", "state.dataset.mode = 'web';"),
  ('Б3: режим сборки (VITE_PLAY_MODE) не читается', "modeOf(location.search, env.VITE_PLAY_MODE)", "modeOf(location.search)"),
  ('Б4: крючок scroll — S не из партии', "const S = app.game?.state.save.game.settings51 ?? SCROLL.refSpeed;", "const S = 40;"),
  ('Б5: крючок scroll — порог шага не maxStepPx', "maxStep: maxStepPx(S)", "maxStep: maxStepPx(S * 2)"),
  ('Б6: крючок scroll — скорости стрелок', "arrows: SCROLL.arrowsPxPerSec,", "arrows: { x: 600, y: 372 },"),
  ('Б7: крючок scroll — скорость края', "edge: SCROLL.edgePxPerSec }", "edge: 500 }"),
  ('Б8 (H3): веб — классическая прокрутка и в дальнем виде (shell.ts)', "prov: smooth ? s.prov : provScrollFrame(", "prov: smooth && s.prov.viewId !== 1 ? s.prov : provScrollFrame(", PORT / 'src/app/shell.ts'),
]

def run():
  env = {**os.environ, 'E2E_PORT': os.environ.get('E2E_PORT', '5193')}
  r = subprocess.run(['npx', 'playwright', 'test', '--project=dev', '--workers=1', 'tests/e2e/scroll-web-game.spec.ts'], cwd=PORT, env=env, capture_output=True, text=True)
  out = r.stdout + r.stderr
  failed = sorted(set(re.findall(r'^\s*\d+\) \[dev\] › \S+ › [^›]+ › (.+?)(?:\s+─+)?\s*$', out, re.M)))
  return r.returncode, failed

pick = [int(a) for a in sys.argv[1:]] or range(1, len(M) + 1)
print('| № | мутация | красные тесты |')
print('|---|---|---|')
for n in pick:
  what, old, new, *f = M[n - 1]
  path = f[0] if f else MAIN
  src = path.read_text()
  assert src.count(old) == 1, f'{n}: строка не найдена или не одна: {old[:60]}'
  path.write_text(src.replace(old, new))
  try:
    code, failed = run()
  finally:
    path.write_text(src)
  res = '; '.join(failed) if failed else ('**НЕ ПОЙМАНА**' if code == 0 else f'код {code} (ошибка прогона)')
  print(f'| {n} | {what} | {res} |', flush=True)
