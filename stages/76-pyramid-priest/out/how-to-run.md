# Этап 76 — что запустить и посмотреть

## Замечание 46 («повысить» в командиры)
**В игре** (`cd port && npx vite`, или окно `play` на 5180 после слияния): `/play.html` → Prophecy → Ok (провинция 25) →
пробел (показать боковую панель) → щелчок по лучнику (мечнику, копейщику) → под портретом левая кнопка «повысить»
(подсказка «Promote this man»; окна нет) → он становится командиром: в панели «Commander», «повысить» серая,
появляются кнопки строя. Правая кнопка «понизить» → окно → Yes — снова лучник. У раба, разведчика, жреца, героя, командира
«повысить» серая. Работает и в веб-режиме (`/play.html?web`), и в классике (`?classic`).

**Тесты:**
- `cd port && npx vitest run tests/promote-46.test.ts` — правка: таблица повышения у всех каст, три касты → Comm1, отказы,
  группа выделенных, подчинённый отряда, повысить → понизить, тот же ввод — то же сохранение.
- `cd port && npx vitest run tests/promote-46-oracle.test.ts` — сценарии против записи эталона (P1–P6; без записей
  `work/76-pyramid-priest/commander/` — пропуск).
- `cd port && E2E_PORT=5294 npx playwright test -c playwright.fb76c.config.ts` — e2e на `/play.html`, классика и веб
  (снимок панели «Commander» — в `test-results/…/promote-*.png`).

**Эталон** (только под блокировкой, сеанс берёт её сам): `ORACLE_LOCK_TIMEOUT=10800 python3 -I
stages/76-pyramid-priest/src/oracle76c.py run p` (P1–P5), `… run6 p6` (P6), `… manifest`. Кадры сцен —
`~/workspace/theocracy/work/76-pyramid-priest/commander/{p,p6}/*.png` (`*-before`, `*-hover`, `*-after`). Итоги —
`out/research-commander.md`, раздел «Сверка».
