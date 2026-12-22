# Этап 89 — как запустить (клавиши закрытия окон)

Все команды — из `port/`. Нужны файлы игры. Свой дев-сервер: `npx vite --port 5420`.

## В игре

Адрес: `http://localhost:5420/play.html` (веб-режим) или `/play.html?classic`. Полный экран — Alt+Enter.

**Караван (замечание 58).** Нужна партия с караваном: своё сохранение или готовая из лаборатории — откройте
`/?view=play&state=built/fb80-caravan-scroll`, нажмите «сохранить .tsg», затем на `/play.html` выберите файл в «свой .tsg в слот»
и загрузите его через Load.

1. Щёлкните по отряду на карте, потом ещё раз. Откроются сведения о караване (кнопка Exit). Escape закроет их.
2. Снова выделите отряд, если он не выделен, и щёлкните правой по провинции. Откроется окно перехода (Cancel). Escape закроет его.
3. Ещё Escape — окно выхода из Realm: других окон уже нет.

**Остальные изменения:**

- Realm: `i`, щелчок по своей провинции, кнопка Limit, стрелкой поменяйте лимит. Escape закроет оба окна, лимит запишется. `p` закроет
  только Storage Limit, `i` — оба без записи. В провинции так же.
- Realm: `d`, держава, Declare War. Escape — отмена вопроса, `d` — закрыть всю Diplomacy.
- Save, слот. В окне имени Escape ничего не делает, как в оригинале: закрывает кнопка Cancel, сохраняет Return.

Полная таблица «окно — клавиши» — `research.md`, «Таблица критерия 1».

## Тесты

```
npx vitest run tests/escape-89.test.ts tests/escape-89-all.test.ts          # окно × клавиша, классика и веб
npx vitest run tests/escape-89-oracle.test.ts tests/escape-89-windows-oracle.test.ts   # против записей эталона (без них — пропуск)
E2E_PORT=5420 npx playwright test -c playwright.fb89.config.ts              # Chromium: классика, веб, полный экран с захватом
```

Записи эталона (из корня, живой эталон под блокировкой): `python3 -I stages/89-escape-exit/src/oracle89.py shoot`,
`python3 -I stages/89-escape-exit/src/windows89.py`, затем `oracle89.py manifest`.
