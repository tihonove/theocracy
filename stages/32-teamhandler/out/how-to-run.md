# Этап 32 — что запустить и посмотреть

## Кусок Б — окно построений TeamHandler

**В игре** (`cd port && npx vite`, страница игры): Prophecy → Ok (провинция 25) →
- `t` без выделения (или кнопка **form** верхней полосы, (0x10b, 3)) — окно «одиноких»: бойцы-одиночки 17 в ряд, справа
  командиры (герой Jarakhi — с именем и мигающим выделением, когда он лидер окна), внизу полоса подсказок объекта под курсором;
- **Alt+h**, `t` — окно героя: сетка строя 11 × 11, радио 4 строев и 6 шаблонов (мини-схема шаблона на красной кнопке);
- мышью: значок «одинокого» тащить на командира в списке (вступает в отряд, если тот может его вести); щелчок по командиру —
  он лидер окна; щелчок по портрету слева вверху (cVOLClub) — лидера нет; в сетке — тащить человека в другую клетку; человека
  на портрет — уходит из отряда; кнопки строев (с Shift — копия текущей сетки в новую) и шаблонов; Exit / Escape / `t` —
  закрыть (у героя — сбор строя, выделение — лидер окна). Партия во время окна идёт.

**Лаборатория** (`view=teamhandler`, состояния `built/team-*`):
- `view=teamhandler&state=init` — без лидера (= кадр эталона none);
- `view=teamhandler&state=init&leader=768&at=100,12` — герой, курсор на кнопке строя 1 («Formation 1 (F9)»);
- `view=teamhandler&state=built/team-hero-squad&leader=768` — герой с 12 копейщиками в сетке;
- `view=teamhandler&state=built/team-hero-overfull&leader=768` — кресты на шаблонах, где мест меньше подчинённых;
- `view=teamhandler&state=built/team-mojaguar&leader=838` — лидер без строя: его подчинённые в окне «одиноких»;
- ещё `team-hero-grid3`, `team-comm-squad` (`leader=1612`, `blink=1`), `team-wounded`, `team-highpriest`, `team-no-leaders`;
  `drag=№&at=x,y` — указатель-человек.

**Тесты:** `cd port && npx vitest run tests/team-frames.test.ts tests/team-window.test.ts tests/team-lab.test.ts tests/team-help-oracle.test.ts tests/team-window-oracle.test.ts`.
Пересъёмка эталона: `ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamhelp_oracle.py shoot`
(полоса по сетке точек и действия окна → `work/32-teamhandler/teamhelp/`), затем `… teamhelp_oracle.py manifest`;
кадры окна — скрипт этапа 31 (`stages/31-ui-tails-2/out/scenarios.md`, Г3).
