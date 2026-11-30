# Этап 39, реализатор А — что посмотреть (пункты 9, 10, 11)

Дев-сервер: `cd port && npx vite --port 5188` (у менеджера — свой порт; 5180 — общий сервер `main`).

## Страница игры `/play.html` (как играет человек)
1. **Строка 11 — копейщики у края.** Prophecy → Ok (провинция 25). Слева вверху у края — копейщик 55 (клетка (71, 114)), слева внизу —
   1458. Через пару секунд Escape → Realm → снова правый щелчок по 25: оба стоят внутри рамки (73, 120) и (60, 327), как у оригинала.
   Так же любой, кто стоял у самого края карты при выходе, при следующем входе — у рамки.
2. **Строка 9 — работники при входе.** Лаборатория `/?view=play&state=built/fb39-hut-carriers&modules=…` (модули игры) → кнопка
   «сохранить .tsg» → `/play.html` → «открыть .tsg» → Load → слот 1 → правый щелчок по 25. На лесопилке (462) внутри — часть рабов,
   остальные сразу идут носильщиками с деревом к складу или обратно (до этапа — все 8 внутри и никого у склада).

## Лаборатория (адреса; модули — `economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`)
| Состояние | Что видно | Адрес |
|---|---|---|
| `built/fb39-hut-carriers` | при входе: внутри n − q, остальные — носильщики на пути | `?view=play&state=built/fb39-hut-carriers&modules=…&cmd=enterProvince:province=25&t=1` |
| `built/fb39-worker-away` | раб с работой в другой провинции — снят с работы и стоит | то же с `fb39-worker-away` |
| `built/fb39-edge-stack` | восемь копейщиков у верхнего края; вход, затем Escape — все в (73, 120) | `…&state=built/fb39-edge-stack&…&cmd=enterProvince:province=25&t=1`, затем Escape |
| `built/fb39-inferiors` | отряд 768 с тремя подчинёнными — при входе в строю у командира | `…&state=built/fb39-inferiors&…&cmd=enterProvince:province=25&t=1` |
| `built/fb39-school-site` | стройка школы, 20 рабов — внутрь по квоте BUILD_TRANSPORT_PERCENT, остальные носильщики | `…&state=built/fb39-school-site&…&cmd=enterProvince:province=25&t=1` |

## Проверки
- node: `cd port && npx vitest run tests/feedback-39a.test.ts` (сценарии против эталона, части FUN_081ca040, состояния).
- браузер: `cd port && E2E_PORT=5188 npx playwright test tests/e2e/feedback-39a-game.spec.ts --project=dev --workers=1`.
- эталон (живой, под блокировкой): `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/39-province-enter/src/enter_oracle.py run s3 s6 school`.
