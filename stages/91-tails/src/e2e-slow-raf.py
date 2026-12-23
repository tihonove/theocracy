#!/usr/bin/env python3
"""Этап 91, часть Б: копия спека battle-button-81 / pyramid-priest-76, где страница игры после входа в провинцию получает не больше
HZ вызовов requestAnimationFrame в секунду (модель нагрузки: длинные кадры). Файлы временные, в git не кладутся.
  python3 -I stages/91-tails/src/e2e-slow-raf.py port battle-button-81 fb81 tmp91n     # port/tests/e2e/tmp91n-game.spec.ts + конфиг
  cd port && HZ=5 E2E_PORT=5440 npx playwright test -c playwright.tmp91n.config.ts -g fullscreen --repeat-each=4
Старая версия спека — перед запуском `git show <коммит>:port/tests/e2e/<спек>` на его место в отдельном дереве."""
import sys
port, spec, cfg, out = sys.argv[1:]
RAF = '''  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let last = 0, on = false; const q: FrameRequestCallback[] = [];
    const pump = (ts: number) => { on = false; const hz = (window as never as { __hz?: number }).__hz; if (!hz || ts - last >= 1000 / hz) { last = ts; const c = q.splice(0); c.forEach(f => f(ts)); } if (q.length && !on) { on = true; raf(pump); } };
    window.requestAnimationFrame = f => { q.push(f); if (!on) { on = true; raf(pump); } return 0; }; });
'''
HZ = "  await page.evaluate(hz => { (window as never as { __hz: number }).__hz = hz; }, Number(process.env.HZ));\n"
s = open(f'{port}/tests/e2e/{spec}-game.spec.ts').read()
goto = "  await page.goto(`/play.html"
enter = 'await entered(page, 25); // число: Halls of Freedom\n' if 'entered(page, 25)' in s else '  await untilFrames(page, 12);\n'
assert s.count(goto) == 1 and s.count(enter) == 1
s = s.replace(goto, RAF + goto).replace(enter, enter + HZ)
open(f'{port}/tests/e2e/{out}-game.spec.ts', 'w').write(s)
c = open(f'{port}/playwright.{cfg}.config.ts').read()
open(f'{port}/playwright.{out}.config.ts', 'w').write(c.replace(f'{spec}-game', f'{out}-game'))
