# Этап 90 — как запустить (письмо державы о войне)

Все команды — из `port/`. Нужны файлы игры. Свой дев-сервер: `npx vite --port 5430`.

## Быстро посмотреть

Только окно, без игры: `http://localhost:5430/?view=realm-letter&state=built/letter-war`. Держава — `sel=4`, отношение до войны —
`before=5` (5 союз, 4 торговля, 3 нейтралитет, 2 границы закрыты).

## В игре

1. Откройте `/?view=play&state=built/letter-war&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`
   и нажмите «сохранить .tsg».
2. На `/play.html` (веб-режим) или `/play.html?classic` выберите файл в «свой .tsg в слот» и загрузите его через Load.
3. Нажмите Pause в верхней полосе. В первые же сутки Yaxuna объявит войну — появится окно «Diplomatic Message».
4. Escape, пробел и щелчки мимо его не закрывают, дата стоит. Return или OK — закрывают.
5. После письма игра на паузе. Время пускает кнопка Pause.

Другие состояния: `letter-allied` (войну объявляет союзник), `letter-queue` (окно миссии, потом три письма подряд), `letter-fast`
(быстрая шкала), `letter-friendly` и `letter-hostile` (в обычной игре не встречаются).

В обычной партии письмо придёт, когда Yaxuna, Iztahuacan или Teotitlan станет соседом игрока и решит воевать.

## Тесты

```
npx vitest run tests/power-letter.test.ts          # ядро, клавиши, очередь; классика и веб
npx vitest run tests/power-letter-oracle.test.ts   # кадры, звуки, сохранения против записей эталона (без них — пропуск)
npx vitest run tests/power-letter-lab.test.ts      # состояния и вид лаборатории, снимки
E2E_PORT=5430 npx playwright test -c playwright.fb90.config.ts   # Chromium: классика, веб, полный экран
```

Записи эталона: `stages/90-power-letter/src/oracle90.py`, sha256 — `manifest-oracle90.sha256`.
