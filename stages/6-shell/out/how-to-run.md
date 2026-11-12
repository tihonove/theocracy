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

## Проверки
```sh
npm run check                                 # в т. ч. tests/view-*.test.ts, input, app-shell (кадры против эталона)
E2E_PORT=5195 npm run e2e                     # в т. ч. tests/e2e/game.spec.ts (страница игры, виды лаборатории)
```
Кадры эталона для тестов — `~/workspace/theocracy/work/6-shell/frames/` (манифест `out/manifest-frames.sha256`).
Пересоздать (живой эталон, блокировку этапа 0 берёт сам, ~1 мин):
```sh
python3 -I stages/6-shell/src/frames.py shoot          # все наборы (menu, intro); манифест пишется сам
python3 -I stages/6-shell/src/frames.py list           # какие наборы есть
python3 -I stages/6-shell/src/frames.py shoot load-empty realm-s0-start realm-s2-days realm-s4-console realm-s6-year realm-s7-days  # кусок Б (~2 мин)
```
Нет кадра — тест падает с путём и этой командой.

## Код
- `port/src/view/` — кадр 565 и режимы вывода (`frame.ts`), текст (`text.ts`), ресурсы через шов файлов (`resources.ts`),
  кнопка-надпись (`button.ts`), меню (`menu.ts`), заставка (`intro.ts`), экран оболочки и курсор (`shell.ts`); PNG — `node/png.ts`.
- `port/src/input/` — события, клавиши → eKeyCode, кнопки cVOAButton.
- `port/src/view/realm/` — карта Realm (`map.ts`: маска провинций FUN_081fb170, цвета племён, сборка cMapBitmap) и
  экран Realm (`realm.ts`: верхняя полоса, кувшины, ползунок, отряды, рамка); `port/src/view/saveload/` — «Load/Save Game».
- `port/src/app/` — автомат экранов (`shell.ts`), сессия без браузера (`session.ts`), страница (`main.ts`), виды
  лаборатории (`lab-views.ts`).
