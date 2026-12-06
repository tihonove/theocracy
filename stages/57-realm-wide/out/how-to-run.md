# Этап 57 (спайк) — как посмотреть

1. Дев-сервер порта (после слияния — общий, порт 5180): `cd port && npx vite --port 5180`.
2. Открыть http://localhost:5180/play.html?realmfill=wide (заход 2; или `wide-split`) (веб-режим), пройти Prophecy → Ok → Escape — экран Realm.
3. Заход 3: камень боков `wide` / `wide-split` по умолчанию — синтез по образцу; для сравнения — `&realmstone=mirror`
   (камень захода 2) или список «Камень: синтез / зеркало» под кадром.
4. Сменить вариант — списком под кадром («Realm: …») или адресом `?realmfill=black|stone|mirror|smear|frame|border|wide|wide-split`.
   Без параметра — `black` (как было). Классический режим (`?classic`) вариантов не видит.

Снимки всех вариантов: `node stages/57-realm-wide/src/shoot-spike.mjs http://localhost:<порт>` (нужен дев-сервер на этом
порту; снимки — `work/57-realm-wide/spike/`, манифест — `out/spike-manifest.json`; скрипт сам проверяет середину кадра,
бока, ввод и полный экран и падает при расхождении).

Тесты: `cd port && npx vitest run tests/wide-realm-fill.test.ts tests/wide-realm-quilt.test.ts`.
