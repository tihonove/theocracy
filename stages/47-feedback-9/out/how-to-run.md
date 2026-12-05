# Этап 47 — как посмотреть (замечание 21, логово лам)

Дев-сервер: `cd port && npm run dev` (или окно `play` менеджера спринта, порт 5180). Ниже адреса — от него.

## Лаборатория (состояния каталога `built/fb47-*`)
Состояния собраны кодом (`port/states/built/feedback-47.ts`), открываются в лаборатории и на странице игры:

| Состояние | Что в нём | Адрес (вход в провинцию 25) |
|---|---|---|
| `fb47-lair` | логово 629 готово, никого | `/?view=play&state=built/fb47-lair&cmd=enterProvince:province=25` |
| `fb47-lair-slave` | один раб внутри | `/?view=play&state=built/fb47-lair-slave&cmd=enterProvince:province=25` |
| `fb47-lair-slaves10` | десять рабов внутри | `/?view=play&state=built/fb47-lair-slaves10&cmd=enterProvince:province=25` |
| `fb47-lair-free-driver` | свободный готовый погонщик | `/?view=play&state=built/fb47-lair-free-driver&cmd=enterProvince:province=25` |
| `fb47-lair-driver` | погонщик внутри | `/?view=play&state=built/fb47-lair-driver&cmd=enterProvince:province=25` |
| `fb47-lair-driver9` | погонщик и 9 лам внутри (10 из 10), до ламы сутки | `/?view=play&state=built/fb47-lair-driver9&cmd=enterProvince:province=25` |
| `fb47-lair-full2` | полный погонщик (10 лам) и второй погонщик, до ламы сутки | `/?view=play&state=built/fb47-lair-full2&cmd=enterProvince:province=25` |

Без `cmd=…` состояние открывается в Realm; время — кнопкой Pause (или `game=run` в адресе).
Панель логова: `/?view=panel-bld&state=built/fb47-lair-driver9&bld=629`.

## На странице игры (`/play.html?classic`), мышью
Взять состояние в лаборатории → кнопка «сохранить .tsg» → `/play.html?classic` → «открыть .tsg» → Load → слот 1. Дальше:

1. **Обучение.** (`fb47-lair`) Правый щелчок по своей провинции (Halls of Freedom) → кнопка вида 2 (186, 13) → щелчок по
   логову (≈ 252, 458; у главного храма слева снизу) → в панели «+» под рабом (правая колонка, 767, 271). Раб идёт в логово.
   Escape → Realm → Pause (пуск времени). Через 120 суток раб — погонщик (Llama Master): назначен логову, стоит снаружи.
2. **Прирост лам.** Войти в провинцию — погонщик уходит в логово. Escape → пуск: каждые 100 суток лама в его отряде, внутри.
   Готовый погонщик (`fb47-lair-free-driver`): «+» под погонщиком (левая колонка, 685, 271) — назначен, сам идёт в логово.
3. **Вместимость 10.** (`fb47-lair-driver9`) В Realm пуск: на следующие сутки десятая лама — снаружи (мест нет).
4. **Полный погонщик.** (`fb47-lair-full2`) пуск: лама — второму погонщику; первый (полный) получил приказ «выйти» —
   см. `research-21.md` §1.5, что видно при входе в провинцию.

В веб-режиме (`/play.html` без `?classic`) — то же; координаты кнопок панели зависят от размера окна.

## Тесты
- `cd port && npx vitest run tests/feedback-47-lair.test.ts tests/feedback-47-states.test.ts --maxWorkers=2`
- e2e: `cd port && npx playwright test -c playwright.f47.config.ts --workers=1` (дев-сервер на 5192, `/play.html?classic`).
