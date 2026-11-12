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
