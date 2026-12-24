# Этап 98 — как посмотреть

```
cd port && npx vite --port 5510 --strictPort
```
**В игре.** `http://localhost:5510/play.html` (классика — `?classic`): на стартовом экране **Help** (или Shift+H) → экран справки
(оглавление; разделы и страницы — как у Shift+F1 этапа 96) → Escape или Exit → снова стартовый экран. В веб-режиме Help больше
не серый; Credits и Intro — пока серые (в классике нажимаются, но ничего не делают).

**В лаборатории** (`http://localhost:5510/?view=menu-buttons&state=init` плюс):

| Добавка | Что видно |
|---|---|
| — | меню (= кадр эталона M00) |
| `&do=down-help` (`down-credits`, `down-intro`) | пункт нажат (= M02) |
| `&do=help` | справка, открытая пунктом Help (= H01) |
| `&do=help-hotkeys` | справка из меню: GAMEPLAY → Hotkeys (= H03) |
| `&mode=web` | меню веб-режима: Help красный |
| `&mode=web&do=help&fw=1280` | справка из меню в широком кадре |

## Проверки
```
cd port
npx vitest run tests/menu-buttons-98.test.ts          # пункт → действие, путь меню → Help → назад (классика и веб), звук, нет файлов
npx vitest run tests/menu-buttons-98-oracle.test.ts   # 20 кадров против эталона до пикселя (нет записи — пропуск)
npx vitest run tests/menu-buttons-98-lab.test.ts      # вид лаборатории menu-buttons (8 адресов, 6 — против эталона)
npx vitest run tests/feedback-60-28.test.ts tests/help-96-leak.test.ts
E2E_PORT=5510 npx playwright test -c playwright.mb98.config.ts
```
Снять эталон заново (из корня worktree, под блокировкой): `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/98-menu-buttons/src/oracle98.py run`
(~2 мин; `movies`, `movies2` — с роликами, проигрыватель эталона может зависнуть), затем `… oracle98.py manifest`.
