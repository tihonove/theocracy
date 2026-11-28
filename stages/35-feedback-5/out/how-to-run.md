# Этап 35 — как посмотреть (реализатор А, строка 13)

Дев-сервер этапа: `cd port && npx vite --port 5188` → игра `http://localhost:5188/play.html`, лаборатория `http://localhost:5188/`.

## Строка 13 — после «9 холмов» жители Pueblo — рабы

**В игре, как человек** (`/play.html`): Prophecy → Ok (провинция 25) → рамкой выделить воинов → **Escape** (Realm) →
щелчок по своему отряду у 25 → правый щелчок по 19 (Mystery of Nine Hills, к северо-западу от 25) → **Attack** → кнопка
Pause (или BackSpace) — время идёт, отряд дойдёт к воротам 19 → правый щелчок по 19 — вход, окно миссии — Ok. Захватить 5
домов лам (Lamal): воины заходят в след здания (правый щелчок по нему). После пятого — «Mission complete», окно итога — Ok.
Сразу после Ok все воины и погонщики Pueblo — **рабы** игрока (ламы остаются ламами); бой кончается — окно **Victory**:
«Your People After» Slave 118, «Enemy's People After» — нули. До правки они становились воинами игрока.

**Быстро, без боя** (5 домов лам уже у игрока — как «до» эталона):
1. Лаборатория `/?view=play&state=built/fb35-m1-won` → кнопка «сохранить .tsg».
2. `/play.html` → «свой .tsg в слот» (файл из п. 1) → Load → слот 1 → Realm.
3. Правый щелчок по 19 (точка (400, 327) экрана) → Ok окна миссии → через ~2 с «Mission complete», окно итога → Ok →
   окно Victory (Slave 118) → Ok → Realm. Правый щелчок по 19, затем Province Info (i) — жители.

**Лаборатория:**
- `/?view=play&state=built/fb35-gates-19` — 24 бойца у ворот 19, Realm (вход — правый щелчок по 19);
- `/?view=play&state=built/fb35-m1-won&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=19&t=60`
  — сразу внутри 19 после развязки: все жители — племени игрока, рабы.

**Эталон:** кадры `work/0-oracle/runs/e35-capture/` — `outcome.png` (окно итога М1), `battlestat.png` (Victory: 118 рабов),
`realm-after.png`; сохранение после — `save/save01.tsg`.

**Тесты:** `cd port && npx vitest run tests/feedback-35a.test.ts`;
`E2E_PORT=5188 npx playwright test tests/e2e/feedback-35a-game.spec.ts --project=dev --workers=1`.
