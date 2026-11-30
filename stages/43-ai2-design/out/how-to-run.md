# Этап 43 — что запустить и посмотреть

Свой ИИ на этапе 43 **пустой**: племена 1…5 ничего не делают (ни команд, ни «армии числом»); испанцы (6), нейтралы (7) и
боевой ИИ в провинции — оригинальные. По умолчанию везде — оригинальный ИИ.

## Дев-сервер
```
cd port && npm ci && PORT=5192 npm run dev
```
(порт этапа — 5192; основной `play` на 5180 — из `main`).

## Игра: `/play.html`
1. Открыть **http://localhost:5192/play.html**. Под экраном 800×600 — строка «ИИ новой партии: [оригинальный ▾]».
2. Выбрать в списке «свой (ai2; пока ничего не делает)».
3. На экране игры: **Prophecy** → **Ok** — партия идёт со своим ИИ. Проверить: в консоли браузера
   `__theo.modules().ai` → `"own"` (без выбора — `"original"`).
4. Сразу со своим ИИ: **http://localhost:5192/play.html?ai=own** (список уже на «свой»).
5. Что видно: внешне партия та же — пустой ИИ ничего не строит и не воюет, оригинальный ИИ без игрока тоже почти стоит
   (см. арену). Разница — внутри: у племён 1…5 нет «армии числом», и при входе игрока в их провинцию людей из числа не
   появляется (проверено тестом `tests/ai2/seam.test.ts`, провинция 22 Axocopan: с оригинальным — 246 человек, со своим — 0).
6. Load: сохранение грузится как раньше, с ИИ страницы (оригинальным); выбор ИИ в сохранение не пишется (этап 46).

## Лаборатория
- **http://localhost:5192/?view=ai&state=built/ai-transfer-timer&modules=economy=original,realm=original,ai=own&game=run** —
  вид «Realm с ходом ИИ»; в таблице модулей `ai = own`; шаг по суткам: журнал «шаги» только у племён 6, 7, армии 1…5 стоят.
- Для сравнения то же с `ai=original` — шаги и рост армий у всех племён ИИ.
- Любой вид лаборатории открывается с `…,ai=own` в `modules=`.

## Арена (Node, без браузера)
```
cd port
node scripts/arena.ts --years 10 --ai original                       # одна партия, сид 42, таблица Markdown в stdout
node scripts/arena.ts --years 5 --ai own --seed 7 --out /tmp/a.json  # JSON (+ /tmp/a.md рядом)
node scripts/arena.ts --years 10 --ai original --seeds 42,7,1001,2024,31337   # разброс по сидам
```
Файлы игры — как у тестов (`THEO_GAME_DIR` / `THEO_CHROOT`, по умолчанию chroot эталона в `~/workspace/theocracy/work`).
База для этапов 44–46 — [`arena-baseline.md`](arena-baseline.md) (+ `.json`): что значат столбцы и что осмысленно у
оригинального ИИ.

## Тесты этапа
```
cd port
npx vitest run tests/ai2 tests/boundaries.test.ts tests/balance-constants.test.ts tests/ai-toy.test.ts \
  --coverage --coverage.include='src/ai2/**'
```
`tests/ai2/`: `seam` (реестр, составная, вход в провинцию, лаборатория, новая партия), `guards` (импорты, числа только в
`params.ts`), `empty-5y` (пустой ИИ 5 лет), `arena` (сводка, сид, CLI). Браузер: `tests/e2e/ai2-game.spec.ts` (проект
`dev` общего конфига Playwright).

## Что читать
- [`design.md`](design.md) — разбор оригинального ИИ и проект своего (§0 — главные решения одной таблицей).
- [`arena-baseline.md`](arena-baseline.md) — база арены; [`thresholds.md`](thresholds.md) — пороги для этапов 44–46.
- [`assumptions.md`](assumptions.md) — решения без человека и вопросы человеку (они же — в `sprints/sprint-5.md`).
