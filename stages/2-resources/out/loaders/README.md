# Загрузчики ресурсов Theocracy

`npm install`, затем:
- `npm test` — все тесты (Vitest); нужны данные игры, иначе тесты падают с сообщением «Нет данных игры…»;
- `npm run typecheck` — tsc;
- `npm run level1 [-- --all]` — уровень 1 по ресурсам из `0-oracle/out/prophecy-files.txt`: сводка по форматам и строки не «ok»; код 1, если есть ошибка, остаток, нет загрузчика или файла.
- `npm run level1:gfx [-- --list]` — уровень 1 по ВСЕМ файлам графических форматов в `data/` (mhwanh, спрайты, .anim, .ico, Green).
- `npm run level1:other [-- --list]` — уровень 1 по ВСЕМ файлам неграфических форматов в `data/` и `mvos.cfg` (тексты RSA4096 и их разборы, ini, .sdb, .wav, .map, init.dat).
- `npm run level2 [-- --all | --write | --jobs]` — уровень 2: сверка с родной загрузкой оригинала по дампам харнесса (`work/2-resources/level2/`,
  пересоздать: `stages/2-resources/src/level2/make`); `--write` — `out/level2.json` и таблица в `out/level2.md`. Итог — [`../level2.md`](../level2.md).
- `npm run dump-png -- <пути> [--pal data/…raw] [--scale N]` — картинки/листы кадров в PNG (`work/2-resources/tmp/png`), для глаз.
- `npm run report [-- --no-level1]` — отчёт по каждому файлу (уровни 1–4, использование в Prophecy) → `../resources-report.tsv` и `../resources-report.md` (скрипт `stages/2-resources/src/usage/report.ts`); проверка — `tests/report.test.ts`.

- `npm run viewer` — **просмотрщик ресурсов** (уровень 4): http://127.0.0.1:5174/ (Ctrl+C — остановить). Подробнее ниже.
- `npm run viewer:shots` — снимки просмотрщика headless-браузером в `work/2-resources/viewer-shots/` (сервер и браузер сами закрываются).
- `npm run refs:make` — кадры эталона для опорных картинок → `work/2-resources/refs/frames/` + `../manifest-refs.sha256` (`-- --shoot` — переснять эталоном).
- `npm run refs` — склейки «ресурс | кадр | разница» в `work/2-resources/refs/compare/` и таблица для `../refs.md`.

Данные игры (только читать): `THEO_GAME_DIR` (по умолчанию `~/workspace/theocracy/work/0-oracle/chroot/usr/games/theocracy_base`),
`THEO_CD_DIR` (`…/chroot/mnt/cdrom`), `THEO_CHROOT` — см. `src/node/gamedata.ts`.

## Соглашения
- **Один формат — один файл** `src/formats/<имя>.ts`: `read<Имя>(r: ByteReader)` и `parse<Имя>(bytes: Uint8Array)` (= `parseStrict(bytes, read<Имя>)`).
  Чистый код: без fs/DOM. Вверху файла — раскладка формата и пометки ✅/📖/❓.
- **Каждый байт учтён**: читать только через `ByteReader` (`src/reader.ts`) — `u8/u16/u32/…`, `take`, `bytesAt`, `str`, `zeros`;
  данные, разобранные «по месту», помечать `mark`. `parseStrict` бросает, если хоть один байт не учтён; `measure` — возвращает покрытие.
  Резерв/выравнивание — `zeros(n)` (проверяет нули) или явно `take(n)` с комментарием, что это.
- **Реестр** `src/registry.ts`: одна строка на формат в `RULES` (`ext('raw')`, `under('data/8/visible', 'raw')` или своё RegExp);
  частные правила — выше общих. Формат, не нужный Prophecy, — `notNeeded(имя, причина)`.
- **Тесты** `tests/<имя>.test.ts`: файлы игры — через `readGameFile('data/…')` из `src/node/gamedata.ts`, в `beforeAll` — `requireGameDir()`.
  Тест `tests/level1.test.ts` сам прогоняет уровень 1 для всех файлов Prophecy, у которых есть загрузчик.
- `src/node/` — только node (тесты, скрипты); в браузерный код не импортировать.
- Импорты — с расширением `.ts` (скрипты идут прямо через `node`, без сборки).

## Просмотрщик ресурсов (уровень 4)
`npm run viewer` → http://127.0.0.1:5174/. Страница — `index.html`, код — `viewer/` (`main.ts` — интерфейс, `server.ts` — плагин Vite).
- Слева — все 7889 файлов из `../resources-report.tsv` (формат, статус использования, ✅ открыт в эталоне, ◎ опорный, пометка);
  фильтры: поиск по пути, формат, статус, «открыт в эталоне», пометка, «только опорные». Ссылка на файл — `#<путь>`.
- В центре — файл по формату (загрузчики из `src/`): картинка mhwanh (масштаб, цветовой ключ, палитра); спрайт — кадр с
  проигрыванием и лист всех кадров, выбор палитры (своя / палитра экрана `8/pointer.raw` — по умолчанию для SPR без палитры /
  серая / из любого mhwanh); шрифт — все глифы и проба строки; `.map` — схема сетки клеток по выбранному полю + объекты;
  wav — проигрывание, параметры, осциллограмма; тексты/idx/dsc/ini/… — расшифрованный текст и разобранная структура; `.sdb` — таблица
  с фильтром; `init.dat` — дерево секций; без загрузчика или с ошибкой — hex.
- Справа — кадр эталона из `work/2-resources/refs/frames/` (любой на выбор); у опорных ресурсов — их кадр с рамкой места и
  сверкой «совпало N из N» прямо в браузере (те же функции, что в `tests/refs.test.ts`).
- **Пометки «ок / подозрительно» + комментарий ставит человек**; кнопки пишут в `../marks.json` (POST `/api/marks`,
  отсортированный JSON — для git); `npm run report` переносит их в колонку «ур4» отчёта («подозрительно» → итог «ПРОБЛЕМА: ур.4»).
  Другой файл пометок — `THEO_MARKS_FILE`.
- Раздача: `/game/` — каталог игры, `/cd/` — CD (`/mnt/cdrom/…` из отчёта), `/refs/` — кадры, `/api/report|frames|marks`.
- Дымок — `tests/viewer.test.ts` (входит в `npm test`, ~3 с): сервер Vite в процессе + headless Chromium (Playwright,
  браузер `npx playwright install chromium`, если его нет): страница, список, canvas, виды форматов, пометка на временном файле.

## Опорные картинки (критерий 5)
`src/refs.ts` — список: ресурс → кадр эталона, место; `src/screen.ts` — приведение к RGB565 и сравнение; `src/text.ts` — строка шрифтом.
`tests/refs.test.ts` требует точного совпадения пикселей; отчёт — `../refs.md`. Кадры — `npm run refs:make`.
