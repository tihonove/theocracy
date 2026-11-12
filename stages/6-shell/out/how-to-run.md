# Как запустить оболочку (этап 6, кусок А)

Всё — из `port/` (установка, файлы игры — как в `stages/5-core/out/how-to-run.md`).

## Страница игры
```sh
PORT=5185 npm run dev        # http://localhost:5185/play.html
```
Стартовый экран оригинала (кадр совпадает с эталоном попиксельно). Работает только **Prophecy**: клик → заставка
(текст «Welcome to Central America…» едет вверх, кнопки Back / Ok / Pause / Replay; клавиши Escape / Enter / BackSpace /
пробел). **Back** — в меню, **Ok** — в игру: пока заглушка «Province 25 1419/07/04» (Realm и провинция — следующие куски).
Остальные пункты меню, включая Exit, нарисованы и не реагируют. Под canvas — строка «экран: …».
Ссылка «лаборатория» ведёт на `/`.

**Кусок Б (Realm, сохранение, загрузка).** На заглушке экрана игры (после Ok) **Escape** — в Realm: карта с провинциями
по владельцам, города, верхняя полоса (дата, казна, кувшины маны, Pause, ползунок шкалы времени). **Правый клик** по
провинции — вход в неё (пока заглушка «Province N»), **Pause** (или BackSpace) — пуск/пауза времени, клик по ползунку —
шкала, **диск** (Save, F5) — «Save Game»: 10 слотов → слот → окно имени (по умолчанию дата) → Ok; **Exit** (Escape) —
в главное меню. В меню **Load** → «Load Game» → слот → Realm (на паузе). Сохранения живут в IndexedDB браузера
(`theocracy-saves`, пути `save/saveNN.tsg`).

## Лаборатория
- `/?view=menu&state=init` — вид «стартовый экран» (кадр 800×600 на canvas; курсор в 0,0, как кадр `menu` эталона).
- `/?view=intro&state=init&t=30&dt=100000` — вид «заставка Prophecy»: клик по Prophecy, затем t тактов по dt мкс
  (здесь 3 с — свиток сдвинулся на 45 пикселей). Шаг/пуск лаборатории двигают время заставки.
Состояние каталога этим видам не нужно (экраны до загрузки партии), но столбцы есть у каждого состояния.
- `/?view=realm&state=oracle/s4-console` — вид «Realm» по состоянию каталога (кадр совпадает с эталоном целиком;
  курсор в 760,300, как на кадрах); `&mode=run` — время пущено (кнопка Pause отжата). Свои состояния:
  `built/realm-owners` (владельцы переставлены), `built/realm-siege` (подсветка осады), `built/realm-mana-full`
  (кувшины полны), `built/realm-rich` (казна 123456, ползунок на 100), `built/realm-unit` (отряд у своего города).
- `/?view=save&state=oracle/s0-start` — «Save Game» (в слоте 1 — это состояние); `&mode=name` — окно имени.
- `/?view=load&state=init` — «Load Game».

## Провинция (кусок В)
На странице игры: Prophecy → Ok — провинция 25 (ближний вид, как в оригинале); из Realm — правый клик по своей провинции
(вид и камера — из сохранения); Escape — в Realm. Управление — раздел «Управление на /play.html» ниже.
Лаборатория (любое состояние каталога):
- `/?view=province&state=init` — экран провинции 25: земля, постройки, люди, полосы (дата, драгоценности, мана), курсор.
- Адрес: `prov=<номер>` (по умолчанию 25), `v=0|1` (ближний/дальний; нет — как в сохранении), `x=…&y=…` (камера),
  `panel=0|1` (боковая панель), `px=…&py=…` (курсор). Пример: `/?view=province&state=oracle/s1-orders@X` — дальний вид
  с панелью, как открывает эталон; `/?view=province&state=oracle/s1-orders@X&v=0` — ближний.
- Туман войны (кусок В2) — в любом виде провинции: тёмные клетки вне обзора своих людей и построек, мягкий край; лучше
  всего виден в дальнем: `/?view=province&state=oracle/s3-built@X&v=1`.
- `/?view=minimap&state=oracle/s3-built@X` — **карта провинции** (вид 2, «мини-карта»): пергамент, радар (земля, туман,
  постройки и люди цветом племени), точки людей; то же — `/?view=province&…&v=2` или кнопка w3 / F3 на странице игры.
- `/?view=panels&state=oracle/s6-year@X` — только полосы (дата, драгоценности, кувшины маны, кнопки).
- Состояния куска В: `built/prov-empty`, `built/prov-construction`, `built/prov-crowd`, `built/prov-tribes`,
  `built/prov-walk`, `built/prov-far`.

## Управление на /play.html (кусок Г)
| Где | Что нажать | Что будет (команда ядра — если меняет партию) |
|---|---|---|
| меню | Prophecy; Load | заставка; список сохранений |
| заставка | Ok / Enter; Back / Escape; Pause / BackSpace; Replay / пробел | провинция 25 (`enterProvince 25`); меню; свиток стоит; с начала |
| провинция | стрелки (держать) | прокрутка: x ±⌊S·32/100⌋, y ±⌊S/5⌋ пикс за кадр (S — скорость прокрутки из сохранения: 80 у эталона, 50 у новой партии) |
| провинция | курсор к краю окна (можно увести за canvas) | прокрутка ±⌊S/2⌋ за кадр |
| провинция | F1 / F2 / F3; кнопки w1 / w2 / w3 полосы | ближний вид (с центром в курсоре) / дальний / карта; w1 из дальнего — «выбор точки», затем клик по карте |
| провинция | левый клик по своему человеку / постройке / пустому месту; Shift+клик | выделить его / её / снять; переключить человека |
| провинция | протянуть рамку вправо-вниз (≥ 10×10, в дальнем ≥ 4×4); с Shift — добавить | выделить своих в рамке |
| провинция | Escape или кнопка выхода (5.raw) | Realm (`leaveProvince`) |
| Realm | правый клик по провинции | вход (`enterProvince`) |
| Realm | Pause / BackSpace | пуск / пауза (`resume` / `pause`) |
| Realm | клик по ползунку, перетащить бегунок | шкала времени (`timeScale` при каждой смене значения) |
| Realm | b / n / m | скорость 1 / 50 / 100 и пуск (`speedKey`) |
| Realm | диск (F5) → слот → имя (набрать, BackSpace) → Ok; Exit (Escape) | сохранение в слот (IndexedDB); главное меню |

Камера, вид и выделение — состояние оболочки, партию не меняют; всё, что меняет партию, — команда ядра (тест
`tests/input-province.test.ts`, «вид не меняет состояние сам»). Для отладки в консоли страницы: `__theo.shell()`,
`__theo.save()` (base64 байтов saveGame партии), `__theo.slot(i)`.

## Проверки
```sh
npm run check                                 # в т. ч. tests/view-*.test.ts, input, app-shell (кадры против эталона)
E2E_PORT=5195 npm run e2e                     # в т. ч. tests/e2e/game.spec.ts, flow.spec.ts (сквозной путь: … → Save → Load — то же состояние)
```
Кадры эталона для тестов — `~/workspace/theocracy/work/6-shell/frames/` (манифест `out/manifest-frames.sha256`).
Пересоздать (живой эталон, блокировку этапа 0 берёт сам, ~1 мин):
```sh
python3 -I stages/6-shell/src/frames.py shoot          # все наборы (menu, intro, realm-*, province-*); манифест пишется сам
python3 -I stages/6-shell/src/province_tables.py       # таблицы построек и людей из кода оригинала → port/src/view/province/tables.gen.ts
python3 -I stages/6-shell/src/frames.py list           # какие наборы есть
cd port && THEO_FULL=1 npx vitest run tests/full/oracle-port-saves.test.ts   # .tsg порта в эталоне (~4 мин), см. scenarios.md
python3 -I stages/6-shell/src/port_saves.py selbit     # бит выделения cMan +0xf8 в .tsg эталона (~1 мин)
python3 -I stages/6-shell/src/frames.py shoot load-empty realm-s0-start realm-s2-days realm-s4-console realm-s6-year realm-s7-days  # кусок Б (~2 мин)
```
Нет кадра — тест падает с путём и этой командой.

## Код
- `port/src/view/` — кадр 565 и режимы вывода (`frame.ts`), текст (`text.ts`), ресурсы через шов файлов (`resources.ts`),
  кнопка-надпись (`button.ts`), меню (`menu.ts`), заставка (`intro.ts`), экран оболочки и курсор (`shell.ts`); PNG — `node/png.ts`.
- `port/src/input/` — события, клавиши → eKeyCode, кнопки cVOAButton.
- `port/src/view/province/` — экран провинции: земля, постройки, люди (`terrain.ts`, `buildings.ts`, `people.ts`), туман
  войны (`fog.ts`: FUN_080759b0, FUN_08074e40, FUN_081b6310), карта провинции (`radar.ts`: cRadarVO 0x8126580,
  cRealRadarVO 0x8124e10), полосы (`panel.ts`), камера, попадание; таблицы из кода — `tables.gen.ts`.
- `port/src/view/realm/` — карта Realm (`map.ts`: маска провинций FUN_081fb170, цвета племён, сборка cMapBitmap) и
  экран Realm (`realm.ts`: верхняя полоса, кувшины, ползунок, отряды, рамка); `port/src/view/saveload/` — «Load/Save Game».
- `port/src/app/` — автомат экранов (`shell.ts`), сессия без браузера (`session.ts`), страница (`main.ts`), виды
  лаборатории (`lab-views.ts`).
