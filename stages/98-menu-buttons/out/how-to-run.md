# Этап 98 — как посмотреть

```
cd port && npx vite --port 5510 --strictPort
```
**В игре.** `http://localhost:5510/play.html` (классика — `?classic`): на стартовом экране **Help** (или Shift+H) → экран справки
(оглавление; разделы и страницы — как у Shift+F1 этапа 96) → Escape или Exit → снова стартовый экран. **Credits** → титры: 9 картинок, листать
Space или левой кнопкой; Escape, правая кнопка или Space на 9-й — снова стартовый экран; музыка меню не прерывается. В веб-режиме
Help и Credits больше не серые; Intro — пока серый (в классике нажимается, но ничего не делает).

**В лаборатории** (`http://localhost:5510/?view=menu-buttons&state=init` плюс):

| Добавка | Что видно |
|---|---|
| — | меню (= кадр эталона M00) |
| `&do=down-help` (`down-credits`, `down-intro`) | пункт нажат (= M02) |
| `&do=help` | справка, открытая пунктом Help (= H01) |
| `&do=help-hotkeys` | справка из меню: GAMEPLAY → Hotkeys (= H03) |
| `&do=credits` | титры, открытые пунктом Credits: картинка 1 (= C01) |
| `&do=credits-9` | титры: картинка 9 (= C10) |
| `&mode=web` | меню веб-режима: Help, Credits красные |
| `&mode=web&do=credits` | титры из меню в широком кадре |
| `&mode=web&do=help&fw=1280` | справка из меню в широком кадре |

## Проверки
```
cd port
npx vitest run tests/menu-buttons-98.test.ts          # пункт → действие, пути меню → Help / Credits → назад (классика и веб), звук, нет файлов
npx vitest run tests/menu-buttons-98-oracle.test.ts   # 40 кадров против эталона до пикселя: меню, справка, титры (нет записи — пропуск)
npx vitest run tests/menu-buttons-98-lab.test.ts      # вид лаборатории menu-buttons (11 адресов, 8 — против эталона)
npx vitest run tests/feedback-60-28.test.ts tests/help-96-leak.test.ts tests/credits-98-leak.test.ts
E2E_PORT=5510 npx playwright test -c playwright.mb98.config.ts
```
Снять эталон заново (из корня worktree, под блокировкой): `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/98-menu-buttons/src/oracle98.py run`
(~2 мин; `movies`, `movies2` — с роликами, проигрыватель эталона может зависнуть), затем `… oracle98.py manifest`.
