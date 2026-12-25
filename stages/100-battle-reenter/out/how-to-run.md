# Этап 100 — как запустить (повторный вход после победы)

Все команды — из `port/`. Нужны файлы игры. Свой дев-сервер: `npx vite --port 5530`.

## В игре

Адрес: `http://localhost:5530/play.html` (веб-режим) или `/play.html?classic`.

1. Нужна сцена «бой в своей провинции». Соберите её: `THEO_WRITE_D=1 npx vitest run tests/battle-reenter-100-oracle.test.ts`
   (нужны записи этапа 51; файл появится в `~/workspace/theocracy/work/100-battle-reenter/d-save/save00.tsg`). Подойдёт и своё
   сохранение, где враг стоит в вашей провинции.
2. На `/play.html` выберите файл в «свой .tsg в слот», затем Load → слот 1.
3. Правый щелчок по своей провинции 25: начнётся бой, играет боевая музыка. Ничего не нажимайте, пока не появится окно
   итогов (Victory), затем Ok или Return — вы в Realm.
4. Снова правый щелчок по 25. Играет музыка мира, бой не начинается, люди стоят там, где кончили бой. Escape сразу выводит
   в Realm, окна «что делать с боем» нет.

## Тесты

```
npx vitest run tests/battle-reenter-100.test.ts            # правило «только живые» + путь человека в AppSession, классика и веб
npx vitest run tests/battle-reenter-100-oracle.test.ts     # против записей эталона (без них — пропуск)
E2E_PORT=5530 npx playwright test -c playwright.br100.config.ts   # Chromium: путь человека на /play.html, классика и веб
```

## Запись эталона

`ORACLE_LOCK_TIMEOUT=3600 ../stages/100-battle-reenter/src/oracle100.sh [d s1 s5]`. Блокировку эталона скрипт берёт сам
через `out/run`. Набору d нужна собранная сцена (п. 1 выше). Прогоны пишутся в `work/100-battle-reenter/<набор>-{a,b}/`,
манифест — `out/manifest-oracle100.sha256`. Что видно в записях — `research.md`, «Как у оригинала».
