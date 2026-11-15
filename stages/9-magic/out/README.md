# Этап 9 — мана и заклинания. Критерии → чем проверяется

Модуль — `port/src/magic/` (памятка `port/src/magic/README.md`; 33 класса — `spells/`, мана — `mana.ts`, пирамиды —
`pyramid.ts`, объект заклинания — `cast.ts`, `base.ts`; включение — `port/src/registry.ts`, таблица модулей —
`port/src/modules.ts`, `stage: '9-magic'`). Файлы этапа в чужих модулях: жрец-заклинатель и охрана — `port/src/combat/cast.ts`,
осмотр тип 9 — `port/src/combat/look.ts`, тень/иезуит в кадре — `combat/frame.ts`, `combat/fighter.ts`, `combat/heroes.ts`;
швы ядра `SpellCaster`, `SpellBody`, `MagicModule.provincesPass` — `port/src/core/seams.ts` (коммиты и «Входящие» соседей —
журнал `STAGE.md`). Все команды — из `port/`.

## Что в папке
| файл | что |
|---|---|
| [mechanics.md](mechanics.md) | разбор оригинала: `cSpell`, жрец, мана, место в кадре, ГСЧ, псевдокод 33 классов (§7) |
| [formulas.md](formulas.md) | формула → функция оригинала → источник → файл порта → тест (критерий 1) |
| [areas.md](areas.md) | формы областей 7 площадных (и ещё 7) + где в порте, тест, сверено ли (критерий 7) |
| [original-bugs.md](original-bugs.md) | ошибки оригинала: где, как, где повторено, тест, эталон, флаг починки (критерий 9) |
| [scenarios.md](scenarios.md) | записи эталона (как снято) и сверка порта с ними (критерии 3, 8) |
| [assumptions.md](assumptions.md) | допущения, не сверенное с эталоном, блок «❓ в коде» (критерий 6) |
| [how-to-run.md](how-to-run.md) | что запустить и посмотреть: лаборатория (критерий 4; пишет кусок Д) |
| [records/](records/) | срезы записей эталона для тестов без эталона: `spells.json` (40), `mana.json` (3) |
| [manifest.sha256](manifest.sha256) | манифест записей эталона в `~/workspace/theocracy/work/9-magic/` (195 файлов, не в git) |
| validation.md | вердикт валидатора (пишет валидатор) |

## Критерии
| № | Критерий | Чем доказан | Как проверить |
|---|---|---|---|
| 1 | Формулы: приток маны, жертва, цена, урон и эффект каждого из 33, опыт жреца — реализованы, у каждой тест со ссылкой на источник | [formulas.md](formulas.md): 57 строк (мана и жрец — 24, заклинания — 33), у каждой — адрес оригинала, раздел `mana.md`/`spells.md`/`mechanics.md`, файл порта, тест; формул без теста нет (оговорки — §3 там же). Ссылка на источник — шапка каждого файла теста и адрес в `describe` | `npx vitest run tests/magic-mana.test.ts tests/magic-pyramid.test.ts tests/magic-cast.test.ts tests/magic-sun.test.ts tests/magic-moon.test.ts tests/magic-stars.test.ts tests/magic-nature.test.ts tests/magic-soul.test.ts tests/magic-vampire.test.ts` |
| 2 | В коде модуля нет констант баланса | `tests/balance-constants.test.ts` «смотрит файлы этапа 9: магия (src/magic/**)»: все `src/magic/**`, кроме `sprites.gen.ts` (рамки кадров `.sp0` из файлов игры, генератор `stages/9-magic/src/gen_sprites.ts`); числа — `w.P.<ключ>` из `selap.txt`, числа кода — с пометкой `// число: причина` | `npx vitest run tests/balance-constants.test.ts` |
| 3 | Сценарии против эталона ≥ 10; каждое расхождение объяснено | [scenarios.md](scenarios.md) «Сверка порта с эталоном»: 43 записи, **сошлось 42**, 1 — только запись (`e-nature5-heal`, объекта нет); объяснены Moon2 509, жертва +70, Nature4 0 лам, Stars5 0 оглушённых, Stars4 не снят, Sun5 «4 из 9» | `npx vitest run tests/magic-oracle.test.ts tests/magic-oracle-stars.test.ts tests/magic-oracle-nature-soul.test.ts --reporter=verbose` (170 тестов) |
| 4 | Лаборатория: панель заклинаний, пирамида, применение заклинания; ≥ 10 состояний; на заглушках | [how-to-run.md](how-to-run.md): виды `magic` (панель заклинаний, применение в провинции) и `magic-pyramid` (пирамида: приток, Sacrifice, Ceremony); 17 состояний `magic-*` (`port/states/built/magic.ts`); `tests/magic-lab.test.ts` — каждый вид × состояние на заглушках и с настоящими модулями, связки кнопок, снимки; `tests/e2e/magic-lab.spec.ts` — браузер. Применение заклинания требует `combat=original` (жрец живёт в автомате человека боя) — на заглушках вид открывается и показывает состояние | `npx vitest run tests/magic-lab.test.ts`; `E2E_PORT=5280 npx playwright test tests/e2e/magic-lab.spec.ts --project dev` |
| 5 | `npm run check` зелёный, покрытие модуля ≥ 90 % | порог: `vitest.config.ts` — каждый модуль слоя sim (в т. ч. `src/magic/**/*.ts`) lines 90. Полный прогон менеджера этапа 2026-11-15: 144 файла, 2928 тестов — все зелёные; строки `src/magic` 98,44 %, `src/magic/spells` 99,46 % | `npm run check` |
| 6 | `assumptions.md` полон: всё с ❓ и всё, что не сверено | [assumptions.md](assumptions.md): (а) допущения поведения, (б) не сверено с эталоном поимённо, (в) сверено — ссылкой; блок «❓ в коде» — сторож `tests/assumptions.test.ts` | `npm run gen:assumptions` (менеджер), затем `npx vitest run tests/assumptions.test.ts`; полный перечень несверенного — `python3 -I stages/9-magic/src/gen_unverified.py` (из корня, `git diff` после запуска пуст) |
| 7 | Все 33 заклинания реализованы; формы 7 площадных из кода записаны в `out/` | реестр 33 классов — `tests/magic-cast.test.ts` «реестр классов: все 33 (куски Г1–Г3)»; формы Sun3, Sun5, Sun6, Moon3, Stars1, Soul3, Nature3 — [areas.md](areas.md), там же «В порте и проверка»: файл порта, тест формы, ✅/📖 | `npx vitest run tests/magic-cast.test.ts tests/magic-sun.test.ts tests/magic-moon.test.ts tests/magic-stars.test.ts tests/magic-soul.test.ts tests/magic-nature.test.ts` |
| 8 | Приток маны и цена ≥ 5 заклинаний сверены в эталоне; эффект ≥ 5 | [scenarios.md](scenarios.md) «Сводка»: приток — малая и High пирамида, жертва, церемония (`m-inflow`, `m-sacrifice`, `m-ceremony`); цена и опыт — **29** заклинаний; эффект — **24** заклинания | как в критерии 3 и `npx vitest run tests/magic-pyramid.test.ts` |
| 9 | Ошибки оригинала повторены и перечислены в `original-bugs.md` | [original-bugs.md](original-bugs.md): 52 пункта; повторено 49 (все со своим тестом), не повторено 3 (падения — чем заменено); ✅ эталоном 17, в т. ч. обнуление сопротивления после Ring of Love / Protecting Veil (`NATURE2_RES_ZERO`, `SOUL2_RES_ZERO`) | команда в шапке original-bugs.md |

## Что не сделано / спорно
- Stars4, Vampire1/2, ChPriest эталоном не сняты — только по коду (`assumptions.md` (б)).
- Флагов `FIX_<КОД>` в коде нет: ошибки повторены безусловно, место флага — файл в `original-bugs.md`.
- Срез `records/mana.json` читает `port/tests/magic-oracle-mana.test.ts` (приток, жертва, церемония). Выход жреца из пирамиды
  после церемонии: порт выводит (по коду), в записи остался — ❓, `scenarios.md` «m-ceremony».
