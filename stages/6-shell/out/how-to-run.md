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

## Лаборатория
- `/?view=menu&state=init` — вид «стартовый экран» (кадр 800×600 на canvas; курсор в 0,0, как кадр `menu` эталона).
- `/?view=intro&state=init&t=30&dt=100000` — вид «заставка Prophecy»: клик по Prophecy, затем t тактов по dt мкс
  (здесь 3 с — свиток сдвинулся на 45 пикселей). Шаг/пуск лаборатории двигают время заставки.
Состояние каталога этим видам не нужно (экраны до загрузки партии), но столбцы есть у каждого состояния.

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
```
Нет кадра — тест падает с путём и этой командой.

## Код
- `port/src/view/` — кадр 565 и режимы вывода (`frame.ts`), текст (`text.ts`), ресурсы через шов файлов (`resources.ts`),
  кнопка-надпись (`button.ts`), меню (`menu.ts`), заставка (`intro.ts`), экран оболочки и курсор (`shell.ts`); PNG — `node/png.ts`.
- `port/src/input/` — события, клавиши → eKeyCode, кнопки cVOAButton.
- `port/src/app/` — автомат экранов (`shell.ts`), сессия без браузера (`session.ts`), страница (`main.ts`), виды
  лаборатории (`lab-views.ts`).
