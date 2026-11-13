# Этап 14 — как запустить и посмотреть панели (кусок А: провинция)

Всё из `port/` (установка — `stages/5-core/out/how-to-run.md`). Дев-сервер этапа — порт 5183.
```sh
PORT=5183 npm run dev
```

## Игра: <http://localhost:5183/play.html>
Prophecy → Ok → провинция 25. Панели — как в оригинале:

| Что нажать | Что будет |
|---|---|
| пробел / кнопка sp (справа на верхней полосе) | показать/скрыть боковую панель |
| b / кнопка build (360, 3) | сетка построек 3×7 (боковая открывается сама); «Pyramids» — страница пирамид; ещё раз b — панель людей |
| кнопка постройки в сетке, затем щелчок по карте (ближний вид) | команда ядра `build` (исполнит этап 7; сейчас — `unhandled`) |
| щелчок по своей постройке | панель постройки (скрытая боковая открывается); кнопка с огнём внизу — окно «снести?», Yes — команда `demolish` |
| рамка вокруг своих | панель группы: HP/ST/XP |
| i / кнопка 5.raw (242, 3) | Province Info; закрыть — OK, Enter, Escape или i |
| кнопка map.raw (83, 3) / Escape | выход в Realm |

## Лаборатория: <http://localhost:5183/>
Виды `panel-side`, `panel-build`, `panel-bld`, `panel-men`, `panel-info` × любое состояние каталога; адрес — как у вида
`province` (`prov`, `v`, `x`, `y`, `px`, `py`) и ещё `bld=<Building.index>`, `men=<i,i,…>`, `page=1` (пирамиды). Примеры:
- `/?view=panel-build&state=built/panels-all-enabled` — все рамки заняты; `&page=1` — пирамиды;
- `/?view=panel-bld&state=built/panels-construction` — храм-стройка; `/?view=panel-bld&state=oracle/s3-built@X`;
- `/?view=panel-men&state=built/panels-wounded` — полосы на половину; `/?view=panel-info&state=oracle/s6-year@X`.
Свои состояния: `built/panels-all-enabled`, `panels-none-enabled`, `panels-side-open`, `panels-construction`,
`panels-many-lumberyards`, `panels-wounded` (`port/states/built/panels.ts`).

## Проверки
```sh
npm run check                                              # типы, границы, юнит, кадры (в т. ч. panels-*.test.ts)
E2E_PORT=5220 npx playwright test --project=dev tests/e2e/panels-province.spec.ts
```
Тесты этапа: `panels-build` (сетка против 6 кадров этапа 6), `panels-frames` (кадры этапа 14), `panels-commands`
(открытие, команды, saveGame не меняется), `panels-lab` (виды × каталог в node), `panels-targets` (точки щелчков съёмки).
Пересъёмка кадров — [scenarios.md](scenarios.md). Как дополнять панели — [panels.md](panels.md).
