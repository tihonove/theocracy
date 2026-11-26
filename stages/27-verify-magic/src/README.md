# Этап 27 — как добавить сцену заклинания (для следующих кусков: Moon, Stars, Nature, Soul, Vampire1/2, ChPriest)

Сцена = «старт `.tsg` + люди консоли + приказы человека у эталона + N кадров» → запись с трассой ГСЧ → порт повторяет её
кадр в кадр. Всё снимается одним сеансом эталона на сцену (~1,5 мин; блокировку эталона берёт `out/run` сам — если её держит
другой этап, скрипт просто ждёт).

## Файлы
| что | где |
|---|---|
| съёмка (эталон) | `src/magic_oracle.py` (помощники — `olib27.py`: копия `olib17.py` этапа 26 + поля магии из `mlib.py` этапа 9) |
| правка `.tsg` кодеком порта | `src/edit-tsg.ts`, `src/peek-tsg.ts` (копии этапа 26), `register.mjs`/`alias-hook.mjs` |
| срез лаборатории | `src/lab-slice.ts` → `work/27-verify-magic/lab/<сцена>.json`, `port/states/battles/magic-<сцена>.json`, `out/manifest-lab.sha256` |
| разбор записи, сверка | `port/tests/lib/magic-exact.ts` (`SCENES`, `EXPECT`, `loadScene`, `fitCasts`, `magicRun`) |
| строгий тест | `port/tests/magic-exact.test.ts` (сцены из `EXPECT`) |
| лаборатория | `port/src/lab/magic-exact.ts` (запись, консоль, заклинания ufoList), `port/src/app/magic-exact-lab.ts` (вид), `port/tests/magic-exact-lab.test.ts` |
| записи (жирное) | `~/workspace/theocracy/work/27-verify-magic/spells/<сцена>/`: `start.tsg`, `trace.jsonl`, `rnd.jsonl`, `meta.json`, `game.log` |

## Шаги
1. **Сцена** — строка в `SCENES` `magic_oracle.py`: `base` — старт этапа 9 (`moon`, `stars`, `nature`, `soul`, …; `h<сфера>` —
   верховный жрец, нужен для кнопок 4–5), `mana` (по умолчанию 1000 во всех сферах; правка кодеком порта), `act(c, tr)` —
   что делает человек после входа. Готовые действия: `act_guard` (охрана кнопкой 0 — без приказов), `act_self_melee(кнопка)`
   (на себя, потом враги вплотную), `act_area(кнопка, n)` (в центр n прижатых всадников), `act_friend(кнопка)` (свой мечник).
   Кнопка = индекс заклинания у жреца 0…5 (горячие клавиши Insert/Delete/Home/End/PgUp/PgDn).
2. **Съёмка**: `python3 -I stages/27-verify-magic/src/magic_oracle.py run <сцена>` (из корня worktree). Проверить:
   `meta.json` → `ok`, шаги (`spawn`, `select`, `cast` с `accepted: true`), в `trace.jsonl` есть само заклинание (`ufo[].no`).
   `python3 -I … list` — список сцен. `--reprep` — заново собрать `start.tsg`.
3. **Порт**: строка в `SCENES` и `EXPECT` `port/tests/lib/magic-exact.ts` (номер заклинания, кнопка → номер; ожидание — `END`).
   `cd port && npx vitest run tests/magic-exact.test.ts --silent=false` — строка теста печатает кадр первого расхождения
   ГСЧ / людей / заклинаний / маны / сервера осмотра и что именно разошлось.
4. **Расхождение** — чинить `port/src/magic/` по источнику (`work/4-balance/readable/theocracy.real/cSpell_<Класс>.c`, `_other/`,
   `stages/9-magic/out/mechanics.md`), юнит-тест с адресом (`tests/magic-<сфера>.test.ts`). Отладка: ГСЧ порта с местом вызова —
   `tracedRng` (`tests/lib/rng-battles.ts`), вызовы эталона по кадрам — `rnd.jsonl` (`at` — цепочка вызывающих). Не сходится и
   причина не магия — честно в `EXPECT` числом (кадр) и в `out/scenarios.md`.
5. **Лаборатория**: `cd stages/27-verify-magic/src && node --import ./register.mjs lab-slice.ts <сцена>` (после каждой
   пересъёмки!), затем `cd port && npx vitest run tests/magic-exact-lab.test.ts`. Адрес — `out/how-to-run.md`.
6. **Манифест записей**: `python3 -I stages/27-verify-magic/src/magic_oracle.py manifest` → `out/manifest-magic.sha256`;
   срез в git — `… slice` → `out/records/magic-exact.json`. Документы: строка в `out/scenarios.md`.

## Грабли (найдено на Sun)
- **Врагов в сохранении не держать.** Escape при врагах в провинции — окно «Do you surrender? Escape / Emulate / Cancel»; до
  сохранения жрец и враги убивают друг друга. Поэтому люди сцены ставятся консолью уже после входа (`c.spawn`), порт ставит их
  тем же кадром из записи (`applySpawn`). Номера людей у эталона раздаёт его распределитель (бывают «дыры») — берутся из записи.
- **Кадр ввода.** Щелчок обрабатывается между кадрами, но в этот момент игра догоняет кадры без сна — снимков трассы у щелчка
  нет. Кадр приказа ищется окном: первый снимок, где у жреца `userCmd` (+0x98, ждёт исполнения) или `currentSpell` сменился; кадр
  в окне выбирается сверкой (`fitCasts`, первый совпавший). Клетка «в точку» — из `userCmd` (+0xa0/+0xa2), а **не** из журнала
  «Actual position MM»: клетки разные (MM(130,242) → приказ (130,244)).
- **Выделение влияет на симуляцию.** Колдун, выделенный один в своём племени (`posFlags` +0xf8 бит 0x80, SelectedMen = 1),
  в охране цель сам не ищет (0x80a4a38). Щелчок по жрецу перед приказом его выделяет — порт получает `manSelect` в кадре, где
  в трассе сменился бит (окно, сверкой). Трасса пишет `posFlags` с 2026-11-26.
- **Кадр анимации человека консоли** — по первому снимку минус прошедшие кадры, по модулю `endFrame` (у этапа 26 было
  `+ 256·8` — неверно при `endFrame` 20).
- Охрана кнопкой 0 стреляет и в сценах других заклинаний (Sun1 в `sun3/5/6`) — это нормально, порт обязан повторить.
- Тест читает файлы игры из `work/0-oracle/chroot`: ENOENT во время чужой пересборки chroot — повторить позже.
- Срез лаборатории — 1–2 МБ на сцену (в трассе ~130 призраков `killtribe 0` в каждом кадре) — только в work/.

## Сколько времени
Стенд готов: на одно заклинание — съёмка ~2 мин (если эталон свободен), сверка и разбор расхождения — от 10 мин (сошлось
сразу: Sun1, Sun6) до 1–2 ч (новое правило в бою или магии, как выделение и позиция Sun4).
