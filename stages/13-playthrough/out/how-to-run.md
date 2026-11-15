# Как посмотреть сквозную партию (этап 13)

Всё — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md)
(`npm ci`; каталог игры эталона находится сам, иначе `THEO_GAME_DIR`).

```sh
cd port && PORT=5194 npm run dev     # дев-сервер ветки stage/13-playthrough; после слияния — main, порт 5180 (окно play)
```

## 1. Играть: `/play.html`
<http://localhost:5194/play.html> — полная Prophecy: все модули симуляции настоящие (`PLAY_MODULES`: экономика, бой, магия,
Realm, ИИ, миссии — `src/registry.ts`); звук немой, роликов нет. Prophecy → Ok — провинция 25; L — лагерь (щелчок по траве, рамка вокруг
воинов, правый клик по палатке, Escape — отряд в Realm; этап 20); Escape — Realm; правый клик по провинции — вход; Pause / BackSpace — пуск времени; b / n / m — скорость; диск (F5) — сохранение; Load в меню — загрузка.
Управление целиком — [`stages/6-shell/out/how-to-run.md`](../../6-shell/out/how-to-run.md) §2 и how-to-run этапов 7–17.

## 2. Лаборатория: вид `play` — «полная игра»
Кадр по экрану партии (Realm — карта; провинция — кадр боя с людьми) и сводка: дата, исход, казна, свои провинции, отряды,
какие модули настоящие (`#pt-full`: «полная игра» — все настоящие), события. Управление — пуск/шаг/скорость лаборатории.

`P = /?view=play&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original`
(без `modules=` — те же состояния на заглушках: открываются, время стоит).

| состояние | адрес | что видно |
|---|---|---|
| `pt-month` | P + `&state=built/pt-month` | первый месяц: 1419/08/04, люди работают, ИИ растит армии |
| `pt-built` | P + `&state=built/pt-built` | стройка в 25 командами build: лесопилка готова, школа и склад строятся (8 рабов на каждую) |
| `pt-training` | P + `&state=built/pt-training` | казарма учит мечников: 5 рабов, 30 суток |
| `pt-march` | P + `&state=built/pt-march&play=1&speed=12` | отряд из 6 бойцов идёт в 39 (Axocopan) — на карте Realm |
| `pt-gates` | P + `&state=built/pt-gates` | перед боем: 24 бойца у входа в 31, война с Axocopan |
| `pt-gates` + вход | P + `&state=built/pt-gates&cmd=enterProvince:province=31&t=300&play=1&speed=4` | в бою: провинция 31, ИИ ставит армию, бой |
| `pt-emulated` | P + `&state=built/pt-emulated` | после автобоя в 31 (окно выхода → «эмуляция») |
| `pt-escape` | P + `&state=built/pt-escape` | после бегства из 31 |
| `pt-diplomacy` | P + `&state=built/pt-diplomacy` | война, предложения мира и договора Axocopan (ответ ИИ) |
| `pt-year` | P + `&state=built/pt-year` | год спустя (наместник включён) |
| `pt-famine` | P + `&state=built/pt-famine&play=1&speed=12` | 600 суток без игрока: голод в 25 (см. assumptions.md) |
| `pt-saveload` | P + `&state=built/pt-saveload` | месяц → сохранение → загрузка → ещё месяц |

## 3. Сквозная партия против эталона (5 лет, 8 сценариев)
Что сверено и результат — [`scenarios.md`](scenarios.md) (Р-1…Р-4 после этапа 20: Р-1, Р-2 закрыты, Р-3 — не расхождение,
от Р-4 — следствия боя c2); подмостки — [`assumptions.md`](assumptions.md).
```sh
npx vitest run tests/playthrough/c0-start.test.ts tests/playthrough/c1-march.test.ts tests/playthrough/c2-battle.test.ts \
  tests/playthrough/c3-spell.test.ts tests/playthrough/c4-year.test.ts tests/playthrough/c5-port-save.test.ts \
  tests/playthrough/c6-years.test.ts tests/playthrough/play-records.test.ts tests/playthrough/play-chain.test.ts
#   куски c0…c6 (порт от вехи эталона), срезы records/play.json, партия целиком своим состоянием от c0 порта; входят в
#   npm run check («до» — из ~/workspace/theocracy/work/13-playthrough/play/, без него эти тесты пропускаются, срезы — всегда)
THEO_FULL=1 npx vitest run tests/full/playthrough.test.ts       # живой эталон: c1 заново (~2 мин); входит в check:full
```
Пересъёмка эталона — [`scenarios.md`](scenarios.md), «Как пересоздать».

## 4. Автопрогон случайными командами
```sh
npx vitest run tests/playthrough/soak.test.ts                       # укороченный: 3 сида × 1500 тактов (~30 с), входит в npm run check
THEO_FULL=1 npx vitest run tests/full/soak-hour.test.ts             # час игры (43 200 тактов), сид 1 (~3 мин); входит в check:full
THEO_FULL=1 SOAK_SEEDS=1,2,3 npx vitest run tests/full/soak-hour.test.ts
E2E_PORT=5330 npx playwright test tests/e2e/soak-game.spec.ts --project dev   # браузер: дымовой (2 мин случайных кликов)
SOAK_MS=3600000 SOAK_SEED=13 SOAK_OUT=/tmp/soak.json E2E_PORT=5330 npx playwright test tests/e2e/soak-game.spec.ts --project dev   # настоящий час
npx vitest run tests/playthrough/soak-known.test.ts                 # бывшее падение боя (исправлено этапом 20): такт не падает
SOAK_DUMP=1:13174 npx vitest run tests/playthrough/soak-dump.test.ts # снять состояние перед тактом падения (сид:такт) в work/
```
Результаты — [`soak.md`](soak.md). Известных падений нет (`tests/playthrough/lib/soak-known.ts` пуст).

## 5. Проверки этапа
```sh
npx vitest run tests/playthrough-lab.test.ts tests/playthrough/soak tests/playthrough/formulas-all.test.ts tests/playthrough-assumptions.test.ts
#   лаборатория (вид × состояние, снимки), автопрогон, известные падения, сторож чисел, сводка формул, сводный список допущений
E2E_PORT=5330 npx playwright test tests/e2e/playthrough-lab.spec.ts tests/e2e/ai-battle-game.spec.ts --project dev
node ../stages/13-playthrough/src/gen-assumptions-all.ts          # пересобрать сводный список допущений → out/assumptions-all.md
```

## Что нужно для полного `npm run check`
Общий `work/` (`~/workspace/theocracy/work/` или `THEO_WORK=<каталог>`): записи партии `work/13-playthrough/play/` и дамп
`work/13-playthrough/soak/crash1-13174.json.gz` (манифесты `out/manifest-*.sha256`). Без него куски c0…c6 и `play-chain`
пропускаются, `soak-known.test.ts` падает с ошибкой «Нет … work/», а покрытие `tests/playthrough/lib` — 67,65 % строк
(порог 90 % не проходит). Подробно — [`assumptions.md`](assumptions.md), «Что нужно для полного npm run check».

## 6. Документы этапа
- [`assumptions-all.md`](assumptions-all.md) — допущения всех этапов одним документом: сверху «Самое важное для играющего».
- [`soak.md`](soak.md) — результаты автопрогонов (node и браузер), найденные падения.
- [`assumptions.md`](assumptions.md) — допущения этапа 13.
- [`scenarios.md`](scenarios.md) — сквозная партия: эталон и порт, сценарии, расхождения Р-1…Р-4.
