# Этап 51 — вердикт валидатора, заход №2

Дата: 2026-12-03. Ветка `stage/51-verify-tails-2`, коммит `d1974a0f` (в нём уже влит `main` с этапом 52).
Валидатор работал в свежем контексте. Читал критерии `STAGE.md`, `out/`, код, тесты и записи эталона. Журнал и переписку
реализаторов не читал. Вердикт первого захода (`validation-1.md`) взял как перечень того, что перепроверить: 14 из 15,
не выполнен кр. 3, выжили V1, V2, V16.

После `2b988e4b` (заход 1) этап в `port/src` ничего не правил. Изменения `port/src` в `git diff 2b988e4b..HEAD
--first-parent` пришли из `main` с этапом 52. Сам этап за это время добавил только тесты: `verify-51-mut3.test.ts`,
`verify-51-mut3-app.test.ts`, `verify-51-mut4.test.ts`, `verify-51-merge52.test.ts` и e2e `verify-41v-game`.

**Итог: 15 из 15.**

| № | Критерий | Вердикт | Как проверял |
|---|---|---|---|
| 1 | Разбор по каждому пункту «Свои» (звенья, сверка, итог) | ✅ | Читал `scenarios.md` («Критерии 9–15: итог») и `part-{r,t,k,e,ya}-*.md`. По каждому пункту есть звенья «у оригинала / в порте / вывод» (например, таблица кр. 13 в `part-t-fog.md` по каждому читателю) и итог «исправлено / так и было / нельзя сверить». «Нельзя сверить» стоит у искр cSpell::vslot3, причина указана: StartConc в Prophecy не вызывается. Одно звено сверил с псевдокодом сам: `work/4-balance/readable/theocracy.real/cProvince.c:27938` FUN_081d7e40 — `FUN_081ca000(this) == 0x2b && !FUN_0820f240(missionObj)` даёт «врага», затем `hostilesPresent \|\|= MissionList_AnyKeepsBattle`. Это совпадает с `core/step.ts hostilesAtEntry` и `combat/battle.ts battleFrame` |
| 2 | Нет констант в коде | ✅ | Тест констант баланса и тест границ импортов зелёные в полном check (ниже). Числа в правках помечены `// число:` и источником |
| 3 | Сцена эталона на пункт; расхождения объяснены; тест-убийца на каждую правку | ✅ | Сцен 17 на 7 пунктов (`scenarios.md`): на каждый пункт хотя бы одна. Расхождения объяснены в «Остатке» и в разборах. Манифесты: `sha256sum -c` по всем `manifest-part-{e,k,r,r-m6}.sha256` (от `~/workspace/theocracy`) и `{t,ya}` (от `work/`) — все OK. Тесты сравнивают порт с записями эталона, а не сам с собой: `verify-51t-fog` берёт `r.blds` из трассы эталона и сверяет с `lf.bCount/lf.lit` порта, `verify-51t-nodes` — узлы по кадрам. **V1, V2, V16 из захода 1 теперь убиты** (новые тесты `verify-51-mut3-app`, `verify-51-mut3`), без мутации эти тесты зелёные (16/16). **Свои мутации: 24 новые и 3 повторные, все 27 красные**, выживших нет (таблица ниже) |
| 4 | Состояния в каталоге и лаборатории (по одному на пункт) | ✅ | В `port/states/battles/` есть `r51-b-m8-frame`, `r51-b-m7-frame`, `r51-r-m6`, `k51-k-wall`, `e51-e-win`, `e51-e-lose`, `t51-*` (10 файлов), `ya51-m2`; в `states/built/k51.ts` — `k51-ghost`. Адреса по пунктам — в `how-to-run.md`. Тесты лаборатории `verify-51{k,e,t,ya}-lab` и `r51-frame` («состояния r51/*») зелёные в check |
| 5 | `npm run check` зелёный (2 воркера), покрытие ≥ 90 % | ✅ | Под блокировкой эталона: `ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock sh -c "cd port && npm run check -- --maxWorkers=2"`, лог `work/51-verify-tails-2/check-val2.log`. **Файлов: 432 пройдено, 1 пропущен. Тестов: 8032 пройдено, 2 пропущено. EXIT 0**, 4730 с. Покрытие: строки **98,94 %**, операторы 96,49 %, ветви 89,03 %, функции 97,37 % |
| 6 | `out/assumptions.md` полон | ✅ | Все 8 строк с ❓, которые этап добавил в `port/src` (`git diff 9b85d1d9..HEAD --first-parent -- port/src \| grep '^+' \| grep ❓`), есть в `assumptions.md`: порядок ufoList стены и снарядов, подчинённые «упрощено», порядок клеток дельты, порядок кругов Nature1, maskFromFlags без экономики, узел при исчезнувшей жертве, открытая провинция без шва. Подмостки сцен перечислены там же: ИИ-заглушка e-win, кадр приказа 258 k-wall, смещение ГСЧ k = 3, 532 снимка ya-m2, правка .tsg в e2e hover |
| 7 | Видимое — e2e на `/play.html`, шаги в `how-to-run.md` | ✅ | `E2E_PORT=5188 npx playwright test tests/e2e/verify-51 … --project=dev --workers=1` в классическом режиме: все 7 тестов `verify-51*-game` зелёные (r-frame 2, k-wall, k-ghost, e-emulate, t-hover, ya-jaguars). В `how-to-run.md` есть шаги мышью по пунктам 9–15, указан режим `/play.html?classic` и отмечено, что пункт 12 на экране не виден (сверен сценами) |
| 8 | Не сломаны соседи | ✅ | В полном check упавших файлов нет (432/433, 1 пропущен по данным), в том числе `combat-rng-exact`, `play-chain`, `magic-exact`, `tests/sound/*`, кадровые тесты, `feedback-3*`, `verify-41*`. e2e `verify-51*`, `verify-41*`, `feedback-3*`, `landing-game`, `win-game`, `camp-game` одним прогоном — **42 из 42 зелёные** за 15,1 мин (лог `work/51-verify-tails-2/e2e-val2.log`). Нестабильный в заходе 1 `verify-41v-game` «жрец погиб» тоже зелёный: его переделали на детерминированный |
| 9 | Рамка края мира (b-m8, b-m7) | ✅ | `r51-frame` зелёный в check. Он сверяет вход без рамки, misi008 60 из 60, клетки с эталоном, героя в (51,134) при Finish, b-m7 92 из 92 и r-m6. e2e `verify-51r-frame-game` 2/2. Мутации захода 1 (V4, V5) красные; таблицы реализаторов M1–M17 и A/B аудита — красные (выборочно не перепроверял) |
| 10 | Анимация обрушения стены М11 | ✅ | `verify-51k-wall` зелёный в check: 30 стоп-кадров k-wall — счётчик, тайлы, пиксели. e2e `verify-51k-wall-game` зелёный. Мои мутации X11 (длина 32 → 33 кадра), X12 (выход не снимает объект), X13 (звук при тайлах анимации) — красные |
| 11 | Автобой с флагом 1 (Emulate) | ✅ | `verify-51e-emulate` зелёный: e-win и e-lose, люди 25 по номерам = `after.tsg`. e2e `verify-51e-emulate-game` 2/2. Мои мутации X14 (флаг chain наоборот), X15 (шов боя и для закрытой провинции), X16 (Escape без флага выхода), X17 (ранний выход без проверки «бой идёт») — красные |
| 12 | Счёт тумана по событиям | ✅ | `verify-51t-fog` зелёный: 3 сцены t-fogwalk*, [+0x11, +0x15] обеих построек каждый кадр сверяются с `trace.jsonl` эталона. Дыра V16 из захода 1 закрыта (красный `verify-51-mut3` «V16»). Мои X1–X5 по `core/fog.ts fogSync/fogOps.move` красные, X22 (кэш вида) красный |
| 13 | Прочие читатели `Man_IsVisibleToPlayer` | ✅ | `verify-51t-nodes` (по кадрам против эталона), `verify-51t-readers`, `verify-51t-hover` (36 точек = эталону) зелёные; e2e `verify-51t-hover-game` зелёный. Мои X6–X10, X19–X21, X23, X24 красные. Искры концентрации недостижимы в Prophecy, это объяснено |
| 14 | Призрак Store1/Farm1 «в руке» | ✅ | `verify-51k-ghost` (8 кадров эталона, 100 %) зелёный, e2e `verify-51k-ghost-game` зелёный. Дыры V1 (`session.ts`) и V2 (`tent-lab.ts`) из захода 1 теперь убиты тестами `verify-51-mut3-app` V1/V2 (Goldsmith1, Blacksmith, Store2 — типов нет в провинции, без стадии 2 призрака нет). X18 (палатка стадией 2) красный в `tent-frames` |
| 15 | FollowMaster «в отряде» | ✅ | `verify-51ya-jaguars` (ya-m2: ГСЧ каждый кадр 1657 кадров, люди в 532 снимках = эталону) зелёный; e2e `verify-51ya-jaguars-game` зелёный |

## Мутации валидатора

Взял временный worktree `51-val2` на `d1974a0f`, `node_modules` подключил симлинком; после проверки worktree удалён.
Каждый мутант — замена одной строки правки этапа. Для каждого запускал относящиеся тесты: `npx vitest run <набор>
--maxWorkers=2 --bail=1`, затем `git checkout`. Наборы такие:
- туман: `verify-51t-fog`, `-livefog`, `-order`, `verify-51-mut*`, `verify-51ya-fog`, `verify-41g-fog`, `province-fog`, `feedback-fog`;
- магия: `verify-51t-nodes`, `-readers`, `verify-51-mut*`, `magic-exact`, `verify-41v-magic`;
- оболочка: `verify-51t-hover`, `hover-help`, `verify-51k-ghost`, `-lab`, `tent-frames`, `verify-51-mut*-app`, `verify-51t-lab`;
- стена: `verify-51k-wall`, `verify-51-mut*`, `verify-41d-wall`, `tests/sound/`;
- Emulate: `verify-51e-emulate`, `-lab`, `verify-51-mut2`, `-mut4`, `combat-capture`, `verify-41d-units`, `verify-41m-realm`.

V1, V2, V16 — повтор дыр захода 1. Мутации X1–X24 новые: в таблицах `mutations.md`, `part-*.md` и `validation-1.md`
не искал совпадений построчно, поэтому часть может повторять уже проверенное.

| № | файл | что изменено | итог (тест, который покраснел) |
|---|---|---|---|
| V1 | `app/session.ts` | в игре грузить `ghostFiles(pl)` (стадия 0) | **красный** (было: выжил): `verify-51-mut3-app` «V1: … Goldsmith1, Blacksmith, Store2» |
| V2 | `app/tent-lab.ts` | лаборатория грузит `ghostFiles(type)` | **красный** (было: выжил): `verify-51-mut3-app` «V2: лаборатория tent-hand» |
| V16 | `core/fog.ts fogSync` | `ops.neighbor(ca, cb)` → `true` | **красный** (было: выжил): `verify-51-mut3` «V16: … обратный прыжок (3,11) → (5,11) гасит обе» |
| X1 | `core/fog.ts fogSync` | смена радиуса снимает круг со старой клетки `ca` вместо новой `cb` | красный: `verify-51-mut3` «перенос со сменой радиуса», `verify-51t-fog` |
| X2 | `core/fog.ts fogSync` | круги Nature1 не сравнивают `n` | красный: `verify-51t-livefog` «круги Nature1: поставлен, сменился, снят» |
| X3 | `core/fog.ts fogOps.move` | дельта, если **хоть один** круг внутри (`&&` → `\|\|`) | красный: `verify-51-mut4` N10 «у левого края» |
| X4 | `core/fog.ts fogSync` | исчезнувшие люди не снимаются | красный: `verify-51t-livefog` «ушёл с карты (в постройку)» |
| X5 | `core/fog.ts fogSync` | без проверки непрерывности кадров (`prev.frame !== frame − 1`) | красный: `verify-51t-livefog` «пропуск кадра … счёт заново» |
| X6 | `magic/spells/betray.ts nodesFly` | делитель `21 − кадр` → `22 − кадр` | красный: `verify-51t-nodes` t-nature4-fog (эталон) |
| X7 | `magic/spells/nature4.ts` | узлы гаснут на кадр позже (`LAST + 1`) | красный: `verify-51t-nodes` t-nature4-fog |
| X8 | `app/magic-view.ts nodeSprites` | Nature4 рисует жертву в постройке | красный: `verify-51t-readers` «погашенный узел и жертва в постройке» |
| X9 | `app/magic-view.ts nodeSprites` | рисует мёртвых, умирающих, призраков | красный: `verify-51t-readers` «мёртвый, умирающий, призрак — нет» |
| X10 | `app/magic-view.ts casterShown` | жрец в постройке «виден» | красный: `verify-51t-readers` «класс 14: … в постройке — нет» |
| X11 | `missions/descr/m11.ts wallUfoFrame` | счётчик до 32 (`< FRAMES`) | красный: `verify-51k-wall` «жизнь объекта: кадры 0…31» |
| X12 | `missions/descr/m11.ts wallUfoLeave` | выход не удаляет `wallUfo` | красный: `verify-51k-wall` «provinceLeave … удаляет Province.wallUfo» |
| X13 | `sound/index.ts` | звук стены и при `wallDestroyed` с анимацией | красный: `verify-51k-wall` «звук 0x1c …» |
| X14 | `combat/tactics-ops.ts` | `transferTribe(…, !chain)` | красный: `verify-51e-emulate` e-win (= `after.tsg`) |
| X15 | `realm/province.ts transferTribeFlag` | шов боя и для закрытой провинции | красный: `verify-51e-emulate` «закрытая: шов не спрашивается» |
| X16 | `realm/autobattle.ts emulatedEscape` | без `endFlag` | красный: `verify-51e-emulate` «e-lose, Escape: следующий кадр — выход» |
| X17 | `combat/battle.ts battleLeaveEarly` | без проверки `!b.situation` | красный: `combat-capture` «боя нет: … окна итогов нет» |
| X18 | `app/panels/input.ts ghostStage` | палатка тоже стадии 2 | красный: `tent-frames` «призрак 100 %» (кадры эталона) |
| X19 | `app/session.ts` (подсказка) | без `sight` | красный: `verify-51-mut-app` «подсказка под курсором — не его» |
| X20 | `app/session.ts` (charinfo) | без `sight` | красный: `verify-51-mut3-app` «портрет: враг в тумане под курсором — не он» |
| X21 | `app/session.ts` (кадр) | `ufoSprites` без видимости | красный: `verify-51-mut-app` «Stars2 не рисуется ни в кадре игры» |
| X22 | `view/province/screen.ts` | кэш живого тумана без сверки объекта и кадра | красный: `verify-51-mut` «новый кадр с тем же ключом не берётся из кэша» |
| X23 | `magic/spells/soul6.ts` | шаг `−1` → `+1` | красный: `verify-51t-nodes` t-soul6-fog (эталон) |
| X24 | `magic/spells/betray.ts nodesInit` | начальный шаг `1` → `0` | красный: `verify-51t-nodes` t-nature4-fog (эталон) |

Итог: 27 из 27 красные.

## Замечания (на вердикт не влияют)

- Пути в манифестах заданы от разных корней: в `t`, `ya` — от `work/`, в `e`, `k`, `r`, `r-m6` — от `~/workspace/theocracy`.
  Замечено ещё в заходе 1.
- Ожидания тестов-убийц V16 и N10 выведены по коду оригинала (📖), эталонной сцены у них нет. В `mutations.md` и
  `assumptions.md` это так и записано.
