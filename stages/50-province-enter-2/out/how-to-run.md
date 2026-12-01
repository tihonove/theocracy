# Как посмотреть — этап 50

Дев-сервер: `cd port && npx vite` (порт по умолчанию) — дальше адреса относительно него.

## Реализатор К

### П. 10 — солдат в чужой постройке выходит сам
Мышью на `/play.html`:
1. Prophecy → Ok → провинция 25 (Halls of Freedom).
2. Рамкой выделить воинов слева (у эталона — от (25, 185) до (310, 375) экрана, 41 человек).
3. Стрелкой вправо прокрутить карту до хижины лесоруба (Hut) справа вверху; правый щелчок по ней.
4. Воины идут к хижине (≈ 60 с). Каждый вошедший через 0,5…2 с (остаток шага: 5…21 кадр) выходит обратно — на клетку, откуда
   вошёл (если она свободна), и стоит. Внутри одновременно — не больше трёх. Чужие для хижины люди в ней не остаются: хижина
   держит только раба или лесоруба, чьё место работы — она. До этапа 50 вошедшие сидели внутри до заполнения (8).
5. Если выходящему некуда встать (клетка до входа занята), он выходит на другое место выхода хижины; если на первом по порядку
   месте кто-то стоит, тот отходит на шаг (как у оригинала).

Быстрее — с готового состояния (один копейщик у двери): лаборатория → `view=play&state=built/fb50-hut-soldier` → «Сохранить .tsg»
→ `/play.html` → «Открыть .tsg» → Load → слот 1 → правый щелчок по 25 → стрелкой вправо до хижины → рамка вокруг копейщика у её
двери → правый щелчок по хижине: вошёл и через ≈ 1 с вышел на ту же клетку.

Лаборатория (на заглушках остальных модулей можно убрать `magic`, `realm`, `ai`, `missions`, `sound`):
- `?view=play&state=built/fb50-hut-soldier&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=25&cmd=1@manToBuilding:tribe=0,province=25,men=759.,building=462&t=40`
  — такт 40: копейщик 759 снаружи, на клетке (195, 205); `t=10…20` — внутри (шаг доигрывает).
- `?view=play&state=built/fb50-hut-woodc&modules=…(те же)…&cmd=enterProvince:province=25&t=300` — п. 11 (ниже).

### П. 11 — вход в постройку в кадре по местам (экономика, боевой ИИ)
- Лаборатория: `?view=play&state=built/fb50-hut-woodc&modules=…&cmd=enterProvince:province=25&t=300` — у хижины 462 (8 мест)
  десять её лесорубов (правка полей); внутри 8, двое стоят у следа и снова пытаются войти. До этапа 50 — внутри 10.
- Мышью этот случай у оригинала не собрать (больше мест назначить нельзя — AssignMan; чужие люди не задерживаются — п. 10).

### П. 15 — отряд при входе (PlaceInferior)
Так и было (сверено с эталоном `sqenter`, `sqblock2`) — правок нет. Посмотреть: Load сохранения с отрядом (командир + мечники,
кнопка GROUP), выйти в Realm, войти снова — подчинённые стоят в клетках строя от клетки командира; занятая клетка строя —
ближайшая свободная к ней.

### Тесты
- `cd port && npx vitest run tests/feedback-50-hutwait.test.ts tests/feedback-50-ranchfull.test.ts tests/feedback-50-squad.test.ts tests/feedback-50-k.test.ts tests/feedback-50-k11.test.ts tests/feedback-50-k-tail.test.ts tests/feedback-50-k-wave.test.ts tests/feedback-50-states.test.ts --maxWorkers=2`
- e2e: `cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts`
- Мутации: `python3 -I stages/50-province-enter-2/src/mutate_k.py . [id…]` (таблица — `out/mutations-k.md`).

## Реализатор Н

### П. 13 — носильщики после входа трогаются, как у оригинала
Мышью на `/play.html`: Prophecy → Ok → 25 → щелчок по хижине лесоруба (или любой постройке с рабами) → «+» раба несколько раз →
Escape → правый щелчок по 25 на карте Realm (вход). Рабы-носильщики после входа не трогаются все разом: каждый стоит 1…4 кадра
(своя очередь «раз в 4 кадра»), потом ещё кадр ждёт путь, поворачивается (по 45° за кадр) и только тогда шагает. Коснувшись цели
(склад, лесопилка), носильщик на миг замирает и разворачивается обратно не сразу. До этапа 50 все шли с первого кадра.
Лаборатория: `?view=play&state=built/fb50-carriers&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=25&t=1`
— шагать по такту (кнопка «шаг») и смотреть, кто из четырёх рабов хижины 462 тронулся в каком такте.

### П. 16 — «−» выводит первого вошедшего
Мышью на `/play.html`:
1. С готового состояния: лаборатория → `view=play&state=built/fb37-school-built` → «Сохранить .tsg» → `/play.html` → «Открыть .tsg»
   → Load → слот 1 → правый щелчок по 25.
2. Щелчок по школе (School1 у дворца) — справа её панель.
3. «+» в строке раба три раза, с паузой (≈ 0,3 с) — три раба идут в школу; дождаться, пока войдут (число «внутри» растёт).
4. «−» в строке раба: выходит тот, кто вошёл **первым**, и снимается с работы; двое других остаются. Если потом снова нажать
   «+», новый ученик займёт освободившееся первое место — следующий «−» выведет его.
Лаборатория: `?view=play&state=built/fb50-school-slots&modules=…(те же)…&cmd=enterProvince:province=25&t=1` — школа с тремя
учениками; «−» (кнопка панели или `cmd=2@manDismiss:tribe=0,province=25,man=<первый в слотах>`) — слот 0 пуст, остальные на месте.

### Тесты
- `cd port && npx vitest run tests/feedback-50-n13.test.ts tests/feedback-50-n16.test.ts tests/feedback-50-n.test.ts tests/feedback-50-states.test.ts tests/feedback-39c-oracle.test.ts tests/feedback-39a.test.ts --maxWorkers=2`
- e2e: `cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts` (п. 10 — К, п. 16 — Н).
- Мутации: `python3 -I stages/50-province-enter-2/src/mutate_n.py . [id…]` (таблица — `out/mutations-n.md`).
