# Этап 68 — как посмотреть

Дев-сервер: `cd port && npx vite` (или окно `play`, порт 5180). Адреса — относительные.

**Игра.** `/play.html` (веб) или `/play.html?classic`: Prophecy → провинция 25 → Escape на Realm, включить время.
Когда в своей провинции что-то случится (безработные, голод, склад полон, постройка готова, нападение…), внизу в полосе
появится красная строка и кнопка письма слева от неё, провинция на карте начнёт мерцать синим. Кнопка письма или клавиша
`l` — окно Message History; щелчок по строке своей провинции — вход в неё; OK, Escape, Return, `l` — закрыть. Выход из
провинции на Realm — её сообщения прочитаны, мерцание гаснет. Сообщение живёт 600 кадров Realm (~10 с).

**Лаборатория** — вид `realm-events` (адрес задаёт всё):
- `/?view=realm-events&state=built/re-starving` — «Halls of Freedom: Starving», провинция 25 мерцает, кнопка письма;
- `/?view=realm-events&state=built/re-starving&us=100000` — фаза пульса 0,1 с (`us` — мкс от начала секунды);
- `/?view=realm-events&state=built/re-many&hist=1` — окно Message History, 24 сообщения (переполнено);
- `/?view=realm-events&state=built/re-starving&ticks=601` — после 601 Process полосы: истекло, провинция погасла;
- `/?view=realm-events&state=built/re-debug` — отладочное cMsg: строка чёрным, без кнопки письма;
- остальные состояния: `re-unemployed`, `re-built`, `re-attack`, `re-storefull`, `re-building-msgs`, `re-mine`,
  `re-foreign`, `re-caravan`, `re-expiring`, `re-read`; `at=x,y` — курсор.

**Тесты.**
- `cd port && npx vitest run tests/realm-events.test.ts --maxWorkers=2` — юнит, кодек, оболочка, кадры против эталона
  (кадры — `~/workspace/theocracy/work/68-realm-events/`, без них пропускаются), веб-режим.
- `E2E_PORT=5210 npx playwright test -c playwright.re68.config.ts` — лаборатория и `/play.html` `?classic` / `?web`.
