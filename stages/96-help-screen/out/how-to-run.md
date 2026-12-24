# Этап 96 — как посмотреть

```
cd port && npx vite --port 5490 --strictPort
```
**В игре.** `http://localhost:5490/play.html` (классика — `?classic`): Prophecy → Ok → в провинции **Shift+F1** → GAMEPLAY → Hotkeys. Листать —
стрелки, PageUp / PageDown, бегунок, в веб-режиме колесо. Exit или Escape — назад. Затем Escape на Realm и снова Shift+F1.

**В лаборатории** (`http://localhost:5490/?view=help&state=init` плюс):

| Добавка | Что видно |
|---|---|
| — | оглавление |
| `&menu=0&sub=5` | Hotkeys; `&y=-300` — прокручена |
| `&menu=5&sub=1` | Buildings, страница с картинками |
| `&menu=6&sub=0&down=back` | Resources, BACK нажата |
| `&menu=4&sub=1` | Magic, Spheres |
| `&menu=7&sub=1` | Diplomacy, Relationships |
| `&menu=0&sub=5&fw=1422` | Hotkeys в широком кадре веб-режима |

## Проверки
```
cd port
npx vitest run tests/help-96.test.ts          # расшифровка, .cfg, вёрстка, ввод
npx vitest run tests/help-96-app.test.ts      # путь в игре, сохранение байт в байт, нет файлов
npx vitest run tests/help-96-oracle.test.ts   # 38 кадров против эталона (нет записи — пропуск)
npx vitest run tests/help-96-lab.test.ts      # лаборатория
npx vitest run tests/help-96-leak.test.ts tests/build.test.ts   # справки нет в git и в сборке
E2E_PORT=5490 npx playwright test -c playwright.h96.config.ts
```
Снять эталон заново (из корня worktree, ~2 мин под блокировкой): `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/96-help-screen/src/oracle96.py run`, затем
`… oracle96.py manifest`.
