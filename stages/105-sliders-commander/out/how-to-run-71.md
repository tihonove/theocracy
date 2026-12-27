# Этап 105, замечание 71 — что запустить

Глазами: `cd port && npx vite --port 5584 --strictPort`, открыть `http://localhost:5584/play.html` (классика — `?classic`).
1. Prophecy → Ok. Alt+h (герой), Shift+Alt+f (все бойцы), кнопка GROUP.
2. T — в разметке отряда видны лучники; T — закрыть.
3. Щёлкнуть по лучнику отряда, в боковой панели «повысить» (стрелка под портретом).
4. T — открыта разметка нового командира: он один в середине. Щёлкнуть героя в списке справа — на прежнем месте лучника пусто.

Проверки (из `port/`):
- `npx vitest run tests/commander-105-71.test.ts tests/commander-105-71-oracle.test.ts` — юниты и сверка с записью эталона;
- `E2E_PORT=5584 npx playwright test -c playwright.c105.config.ts` — путь человека: классика, веб, веб на весь экран.

Запись эталона: `ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/105-sliders-commander/src/oracle71.py run` →
`work/105-sliders-commander/commander/p/`; манифест — `out/manifest-oracle-71.sha256`.
