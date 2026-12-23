# Этап 94 — как посмотреть

Обзор провинций **в самой игре не виден** — оригинал рисует все провинции всегда. Для показа есть вид лаборатории `realm-vision`: открытые
провинции подкрашены зелёным, их номера — в строке состояния.

```
cd port && npx vite --port 5470 --strictPort
```
| Адрес (`http://localhost:5470`) | Что видно |
|---|---|
| `/?view=realm-vision&state=built/vision-ally` | союз с Yaxuna: её провинции и их соседи открыты |
| `/?view=realm-vision&state=built/vision-ally-war` | Yaxuna объявила войну — открыто то же самое |
| `/?view=realm-vision&state=built/vision-ally-loaded` | после загрузки — закрыты |
| `/?view=realm-vision&state=built/vision-break` | союз с Axocopan, который игрок может разорвать |
| `/?view=realm-vision&state=built/vision-loss` | канун потери пустой 31 |
| `/?view=realm-vision&state=built/vision-unit` | 22 открыта отрядом |
| `/?view=realm-vision&state=built/vision-unit-gone` | отряд исчез, 22 ещё открыта |

**В игре:** `/?view=play&state=built/vision-ally&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`,
кнопка Pause → письмо Yaxuna → Return. Карта та же. Заметно другое: потеря пустой провинции (`state=built/vision-loss`) теперь даёт сообщение
«You have lost …».

## Проверки
```
cd port
npx vitest run tests/ally-vision.test.ts          # моменты пересчёта
npx vitest run tests/ally-vision-oracle.test.ts   # против записей эталона (без них — пропуск)
npx vitest run tests/ally-vision-lab.test.ts      # состояния и вид
E2E_PORT=5470 npx playwright test -c playwright.av94.config.ts
ORACLE_LOCK_TIMEOUT=10800 python3 -I ../stages/94-ally-vision/src/oracle94.py shoot   # снять заново
```
