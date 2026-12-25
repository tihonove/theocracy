# Этап 97 — как посмотреть

```
cd port && npx vite --port 5500 --strictPort
```
**В игре.** `http://localhost:5500/play.html` (классика — `?classic`, веб — по умолчанию): в меню **Tutorials** → экран выбора урока.
Урок — щелчком по кнопке слева (описание справа бежит снизу вверх), **Start** или Return — ролик урока с субтитрами, Escape — назад на
экран выбора. **Exit** или Escape — в меню.

Ролики уроков берутся из набора «ролики» (этап 61): локальный режим (дев-сервер) сам тянет их из `~/workspace/theocracy/raw/video/tutorial/`
(`THEO_VIDEO_DIR`) и перекодирует фоном после роликов Prophecy (урок 3 — 5 минут видео, перекодирование не мгновенное); сборка «принеси
свои» — из образа CD2 / папки / zip при импорте. Пока ролика нет или он не готов, Start возвращает на экран выбора с подписью
`No video: …` и просит этот урок следующим. Без роликов вовсе: `?novideo`.

**В лаборатории** (`http://localhost:5500/?view=tutorial&state=init` плюс):

| Добавка | Что видно |
|---|---|
| — | экран выбора, урок 1 |
| `&t=2.51` | то же через 2,51 с — как кадр эталона A01 |
| `&lesson=2&t=6` | урок 3, описание поехало (уроки 0…6) |
| `&down=start` | Start нажата |
| `&lesson=2&missing=2` | подпись «ролика урока 3 нет» |
| `&movie=0&t=8` | экран ролика урока 1 на 8-й секунде: субтитры (само видео в лаборатории не играет) |
| `&movie=6&t=12` | урок 7, 12-я секунда |
| `&lesson=1&t=6&fw=1422` | экран выбора в широком кадре веб-режима |

## Проверки
```
cd port
npx vitest run tests/tutorial-97-subtitles.test.ts   # разбор субтитров и выбор по времени — все ветви (без файлов игры)
npx vitest run tests/tutorial-97-video.test.ts       # ролики уроков в наборе «ролики», место экрана ролика (без файлов игры)
npx vitest run tests/tutorial-97-select.test.ts      # ввод мышью и клавишами; 13 кадров экрана выбора против эталона
npx vitest run tests/tutorial-97-oracle.test.ts      # 22 полосы субтитров уроков 1–7 против эталона
npx vitest run tests/tutorial-97-lessons.test.ts     # сценарии 7 уроков через AppSession; экраны после Escape и меню против эталона
npx vitest run tests/tutorial-97-lab.test.ts         # лаборатория: 18 видов (PNG — work/97-tutorial/lab)
npx vitest run tests/tutorial-97-leak.test.ts tests/build.test.ts   # текстов, картинок, роликов туториала нет в git и в сборке
E2E_PORT=5500 npx playwright test -c playwright.t97.config.ts        # классика и веб: меню → урок 1 → субтитры → Escape → Exit
```
Нет файлов игры или кадров эталона (`~/workspace/theocracy/work/97-tutorial/oracle`) — тесты с ними пропускаются.
Снять эталон заново (из корня worktree, под блокировкой): `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/97-tutorial/src/oracle97.py run`.

## Чего не хватает без файлов
| Нет | Что будет |
|---|---|
| роликов уроков | экран выбора работает, Start — подпись «ролика нет» |
| `data/tutorial/scripting/…` | ролик без субтитров |
| `data/tutorial/panel/…` | урок без картинки и описания |
| `data/scenario/panel/` (фон, кнопки), шрифты | экран выбора не открывается |
