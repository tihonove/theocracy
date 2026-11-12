# Как запустить оболочку (этап 6: экраны и ввод)

Всё — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md)
(`npm ci`; каталог игры эталона находится сам, иначе `THEO_GAME_DIR`). Кадры эталона для тестов — общий
`~/workspace/theocracy/work/6-shell/` (иначе `THEO_WORK`).

## 1. Запустить
```sh
PORT=5185 npm run dev        # 5180 занят окном play менеджера спринта
```
- **Игра:** <http://localhost:5185/play.html> — экран 800×600 (масштабируется под окно), под ним строка «экран: …».
- **Лаборатория:** <http://localhost:5185/> — таблица «вид × состояние»; ссылка ведёт на кадр.

## 2. Что делать на странице игры
Стартовый экран оригинала (попиксельно как эталон). Работают только **Prophecy** и **Load**; остальные пункты, включая
**Exit**, нарисованы и на клик не реагируют (Exit в браузере ничего не делает — `assumptions.md`).
**Решено без человека:** кроме Prophecy работает Load — в оригинале загрузка есть только в главном меню (в Realm только
Save), без него не выполнить критерий 12; Tutorials, Chronicles, Multiplay, Help, Credits, Intro, Exit не реагируют.

| Где | Что нажать | Что будет (команда ядра — если меняет партию) |
|---|---|---|
| меню | Prophecy; Load | заставка; список сохранений |
| заставка | Ok / Enter; Back / Escape; Pause / BackSpace; Replay / пробел | провинция 25, как в оригинале (`enterProvince 25`); меню; свиток стоит; с начала |
| провинция | стрелки (держать); курсор к краю окна (можно увести за canvas) | прокрутка: x ±⌊S·32/100⌋, y ±⌊S/5⌋ пикс. за кадр; у края ±⌊S/2⌋ (S — скорость прокрутки сохранения: 80 у эталона, 50 у новой партии) |
| провинция | F1 / F2 / F3; кнопки w1 / w2 / w3 полосы | ближний вид (с центром в курсоре) / дальний / карта провинции; w1 из дальнего — «выбор точки», затем клик по карте |
| провинция | левый клик по своему человеку / постройке / пустому месту; Shift+клик | выделить его / её / снять; переключить человека |
| провинция | протянуть рамку вправо-вниз (≥ 10×10, в дальнем ≥ 4×4); с Shift — добавить | выделить своих в рамке (кольцо под ними) |
| провинция | Escape или кнопка выхода (5.raw) | Realm (`leaveProvince`) |
| Realm | правый клик по провинции | вход (`enterProvince`) |
| Realm | Pause / BackSpace | пуск / пауза (`resume` / `pause`) — дата идёт |
| Realm | клик по ползунку, перетащить бегунок; b / n / m | шкала времени (`timeScale`); скорость 1 / 50 / 100 и пуск (`speedKey`) |
| Realm | диск (F5) → слот → имя (набрать, BackSpace) → Ok | сохранение в слот (IndexedDB `theocracy-saves`, `save/saveNN.tsg`) |
| Realm | Exit (Escape) | главное меню (партия выброшена) |
| меню Load | слот | Realm загруженной партии (на паузе) |

Камера, вид и выделение — состояние оболочки, партию не меняют; всё, что меняет партию, — команда ядра. Правила ещё не
считаются (заглушки модулей): время идёт, но люди не работают. Отладка в консоли страницы: `__theo.shell()`,
`__theo.save()` (base64 байтов партии), `__theo.slot(i)`.

## 3. Лаборатория: адреса видов этапа 6
Любой вид × любое состояние каталога (стартовое `init`, сохранения эталона `oracle/<имя>@X|Y|W`, собранные кодом
`built/<имя>`); всё на заглушках модулей симуляции. Проверено тестами: каждое сочетание в node
(`tests/shell-lab-matrix.test.ts`), адреса ниже — в браузере (`tests/e2e/shell-lab.spec.ts`).

| Вид | Пример адреса | Что видно |
|---|---|---|
| стартовый экран | `/?view=menu&state=init` | меню, курсор в 0,0 (= кадр `menu` эталона) |
| заставка Prophecy | `/?view=intro&state=init&t=30&dt=100000` | клик Prophecy, затем t тактов по dt мкс (3 с — свиток сдвинулся на 45 пикс.); шаг/пуск лаборатории двигают свиток |
| Realm | `/?view=realm&state=oracle/s4-console@X`; `&mode=run` — время пущено | карта по владельцам, города, отряд, верхняя полоса (дата, казна, кувшины маны, Pause, ползунок) |
| экран сохранения | `/?view=save&state=oracle/s0-start@X`; `&mode=name` — окно имени | «Save Game»: 10 слотов, в слоте 1 — это состояние |
| экран загрузки | `/?view=load&state=init` | «Load Game» |
| провинция | `/?view=province&state=init` | провинция 25: земля, постройки, люди, туман, полосы, курсор |
| провинция, параметры | `&v=0` ближний / `&v=1` дальний / `&v=2` карта; `&prov=N`; `&x=…&y=…` камера; `&panel=0|1`; `&px=…&py=…` курсор | пример: `/?view=province&state=oracle/s1-orders@X` — дальний вид с панелью (как открывает эталон); `/?view=province&state=oracle/s3-built@X&v=1` — туман виден лучше всего |
| карта провинции («мини-карта») | `/?view=minimap&state=oracle/s3-built@X` | пергамент, радар (земля, туман, постройки и люди цветом племени). **С кадром эталона `province-*/map` попиксельно не совпадает, и это нормально:** зерно земли радара (типы 2, 3, 6) в лаборатории — сдвиг ГСЧ 0 (`rngDither()`), а в эталоне — столько вызовов RandomServer, сколько было с загрузки до входа (1361 / 1509 / 1449; в сохранении его нет, тест `province-radar` подбирает по кадру); кнопки верхней полосы — по правилу вида 2 (`sp` нажата и недоступна, `build` недоступна), а сценарий эталона перед картой нажимал «build» (371, 13), и тест рисует её нажатой. Цвета и места клеток, пергамент, полосы — те же |
| панели ресурсов и даты | `/?view=panels&state=oracle/s6-year@X` | только полосы: дата, драгоценности, кувшины маны, кнопки, нижняя полоса |

Свои состояния этапа (собраны кодом, описание с полями — в лаборатории и `port/states/built/index.ts`):
`built/realm-owners` (владельцы переставлены), `built/realm-siege` (подсветка осады), `built/realm-mana-full` (кувшины
полны), `built/realm-rich` (казна 123456, ползунок на 100), `built/realm-unit` (отряд у своего города) — смотреть в виде
`realm`; `built/prov-empty`, `built/prov-construction`, `built/prov-crowd`, `built/prov-tribes`, `built/prov-walk`,
`built/prov-far` — в виде `province` (и `minimap`).

## 4. Что не сделано
- Боковые панели провинции (постройки, люди, Province Info), панели Realm (Info, Storage, Diplomacy, Settings), окно
  выхода, строка ввода имени `cVOEditRow` (рамка, курсор) — предложенный этап «панели оболочки» (`sprints/sprint-3.md`).
- Анимации (вода, постройки, птицы и ящерицы, шаг людей), бегущие подсказки нижней полосы.
- Старт кампании для новой партии (`playerTribe` 7 → 0 и др.): сохранение новой партии порта эталон грузит, но падает при
  входе в провинцию; люди без места при входе не расставляются (`FUN_081ca040`) — швы ядра/экономики.
- Правая кнопка в провинции (приказы), цифры (группы), прочие клавиши провинции. Звук, ролики. Подробно — `assumptions.md`.

## 5. Проверки
```sh
npm run check                  # типы, границы, юнит, сценарии по записям (без эталона), покрытие ≥ 90 % строк
E2E_PORT=5195 npm run e2e      # браузер: три сервера на 5195…5197 (дев, сборка «с сервера», «принеси свои»)
npm run check:full             # то же + живой эталон (tests/full/, ~5 мин; блокировку этапа 0 берут скрипты)
```
Этап 6 в них: кадры против эталона — `tests/view-*.test.ts`, `realm-view`, `saveload-view`, `province-view`,
`province-radar`, `province-panel`; ввод — `input*.test.ts`, `app-shell`, `app-flow`; лаборатория — `shell-lab-matrix`,
`lab-frame-views`, `realm-lab`; документы — `layout-doc` (таблица `layout.md`), `assumptions` (перечень ❓),
`shell-manifests` (манифесты); e2e — `game`, `realm`, `province`, `flow`, `shell-lab`. Сводка «критерий → тест» —
[README.md](README.md).

**Покрытие.** Порог 90 % строк — на каждом модуле этапа (`src/view`, `src/input`, `src/app`) и на каждом подкаталоге
`src/view/*` (`province`, `realm`, `saveload`, `node`) — `port/vitest.config.ts`. Полностью покрытые файлы отчёт не
печатает. Исключён из покрытия один файл этапа — `src/app/main.ts`: страница игры (DOM, canvas, requestAnimationFrame,
IndexedDB) — в node не исполнима; её проходит Playwright (`tests/e2e/game.spec.ts`, `realm.spec.ts`, `flow.spec.ts`).
Вся логика страницы — в `src/app/session.ts` / `shell.ts` (покрыты в node).

**Сторож чисел баланса** (`tests/balance-constants.test.ts`) смотрит и модули этапа 6 (`view` с подкаталогами, `input`,
`app`): число в коде без пометки «число: причина» роняет тест (проверено: подложенное `200` в `menu.ts`, `fog.ts`,
`keys.ts`, `shell.ts` — 4 ошибки с подсказкой «то же значение у CORNSTRENGTH…»). Числа баланса вид берёт только из
параметров (`MANA_GRADIENT`, `VRADIUS_PERCENT_IN_FOREST`, `INFO_SCROLL_PIXEL_PER_SEC` — `selap.txt`).

## 6. Пересоздать записи эталона
Живой эталон, только через блокировку этапа 0 (скрипты берут её сами, один прогон за раз):
```sh
python3 -I stages/6-shell/src/frames.py list            # наборы кадров (menu, intro, realm-*, load-empty, province-*)
python3 -I stages/6-shell/src/frames.py shoot [набор…]  # снять (по умолчанию все); манифест out/manifest-frames.sha256 пишется сам
python3 -I stages/6-shell/src/frames.py manifest        # пересчитать манифест кадров
cd port && THEO_FULL=1 npx vitest run tests/full/oracle-port-saves.test.ts   # .tsg порта в эталоне (~4 мин), пишет work/6-shell/port-saves
python3 -I stages/6-shell/src/port_saves.py selbit      # бит выделения в .tsg эталона (~1 мин)
python3 -I stages/6-shell/src/port_saves.py manifest    # out/manifest-port-saves.sha256 и manifest-port-saves-body.sha256
python3 -I stages/6-shell/src/province_tables.py        # таблицы построек, людей, тумана из кода оригинала → port/src/view/province/tables.gen.ts
```
Нет кадра или sha256 не тот — тест падает с путём и командой пересоздания. Манифесты и файлы `work/` сверяет
`tests/shell-manifests.test.ts`. Под манифестами — только то, что пересъёмка не меняет (`check:full` переснимает
`port-saves` и кадры `port-save-*`, манифесты после него те же):
- `manifest-frames.sha256` — sha256 каждого PNG кадров эталона;
- `manifest-port-saves.sha256` — `P.tsg`, `P.json` (сохранения порта), `gamesettings`, `selbit/selected.png` целиком;
- `manifest-port-saves-body.sha256` — пересохранения эталона `Q.tsg` (и `selbit/Q.tsg`): sha256 байт **с 0x40** —
  первые 0x40 байт `.tsg` оригинала — имя позиции и мусор памяти (этап 5, «Заголовок»), от прогона к прогону другие;
- не под sha256, только наличие: `run.json` (каталог прогона и время) у каждого набора кадров и записи, `game.log`
  (журнал оригинала: номер дисплея, адреса) у каждой записи — его смысл (Loading OK, Saving OK, заставка) сверяет
  `tests/port-saves.test.ts`; копии `in/save/*.tsg`, подложенные эталону, — тест сверяет, что это `P.tsg`.

## 7. Код
- `port/src/view/` — кадр 565 и режимы вывода (`frame.ts`), текст (`text.ts`), ресурсы через шов файлов (`resources.ts`),
  кнопка-надпись (`button.ts`), меню (`menu.ts`), заставка (`intro.ts`), экран оболочки и курсор (`shell.ts`); PNG — `node/png.ts`.
- `port/src/view/realm/` — карта Realm (`map.ts`) и экран Realm (`realm.ts`); `port/src/view/saveload/` — «Load/Save Game».
- `port/src/view/province/` — экран провинции: земля, постройки, люди (`terrain.ts`, `buildings.ts`, `people.ts`), туман
  (`fog.ts`), карта провинции (`radar.ts`), полосы (`panel.ts`), камера, попадание; таблицы из кода — `tables.gen.ts`.
- `port/src/input/` — события, клавиши → eKeyCode, кнопки cVOAButton.
- `port/src/app/` — автомат экранов (`shell.ts`), ввод провинции (`province-input.ts`), сессия без браузера
  (`session.ts`), страница (`main.ts`), виды лаборатории (`lab-views.ts`).
