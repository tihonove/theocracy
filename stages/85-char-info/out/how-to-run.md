# Этап 85 — как запустить (окно Character Info)

Все команды — из `port/`. Нужны файлы игры. Свой дев-сервер: `npx vite --port 5380`.

## В игре

1. Откройте `/play.html` (веб-режим) или `/play.html?classic`.
2. Prophecy → Ok. Вы в провинции 25.
3. Откройте боковую панель пробелом и щёлкните по человеку.
4. Щёлкните по его портрету в правой панели. Откроется окно Character Info: большой портрет, имя, Experience / Hit Points /
   Stamina / Attack / Defense, описание, два слота предметов.
5. Закрыть окно: Close, Escape или пробел.

Ещё:

- Клавиша `c` открывает окно выделенного одного, даже если боковая панель скрыта.
- Если выделена группа, окна нет.
- Пока окно открыто, игра идёт, а щелчки по карте ничего не делают.

Предметы в слотах уже нарисованы, но на мышь пока не отвечают: это часть 3.

## Лаборатория

`/?view=charpanel&state=built/<id>&panel=1&selmen=f8`. Параметры:

- `win=0` — без окна;
- `down=1` — портрет нажат;
- `fw=1280` — веб-режим;
- `man=<Index>` — другой человек.

Состояния `fb85-*`:

| Состояние | Что в окне |
|---|---|
| `fb85-commander` | командир |
| `fb85-swordsman` | мечник |
| `fb85-slave` | раб |
| `fb85-lama` | лама |
| `fb85-farmer` | крестьянин |
| `fb85-priest` | жрец |
| `fb85-highpriest` | верховный жрец |
| `fb85-wounded` | раненый мечник |
| `fb85-hero-noid` | копейщик-герой без heroId |
| `fb85-hero7-items` | герой 7 с маской и щитом, как кадр K02 эталона |
| `fb85-hero7-spear` | герой 7 с копьём, не надето |
| `fb85-hero7-half` | герой 7: один предмет надет, другой нет |
| `fb85-group` | двое выделены, окна нет |

## Тесты

| Команда | Что проверяет |
|---|---|
| `npx vitest run tests/feedback-85-charpanel.test.ts` | состав окна, таблица каст, кнопка-портрет, окна (без файлов игры, в CI) |
| `npx vitest run tests/feedback-85-charpanel-app.test.ts` | ввод в AppSession: портрет, c, Close / Escape / пробел, группа, модальность, призрак, сохранение не меняется |
| `npx vitest run tests/feedback-85-charpanel-lab.test.ts` | 17 снимков лаборатории, веб-сдвиг |
| `npx vitest run tests/feedback-85-charpanel-oracle.test.ts` | кадры против эталона (A, C, H2, K; портрет A02/A04); без `work/85-char-info/oracle` пропускается |
| `npx vitest run tests/hotkeys-69-web.test.ts -t "Character Info"` | `c` в классике и в веб-режиме |
| `E2E_PORT=5380 npx playwright test -c playwright.fb85.config.ts` | путь человека в браузере, классика и веб-режим |

Кадры эталона и сохранения лежат в `~/workspace/theocracy/work/85-char-info/oracle/`, манифест — `manifest-oracle.sha256`.
Кадры порта из тестов пишутся в `work/85-char-info/port-frames/` и `work/85-char-info/lab/`.
