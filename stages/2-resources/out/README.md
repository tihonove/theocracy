# Этап 2 — выходы: ресурсы

Вход этапа 1 (`code-map.md`) принят: родные загрузчики найдены по бинарникам и сверено с принятой `code-map.md` (тег s1-1-code-map); расхождения — в `level2.md` (раздел «Сверка с code-map»).

| Что | Где |
|---|---|
| Пакет загрузчиков на TS + тесты | `loaders/` (как запускать — `loaders/README.md`); всё одной командой: `cd loaders && npm ci && npm test` |
| Описание форматов и родных функций | `formats.md` |
| Опись типов файлов | `inventory.md`, `inventory.json` |
| Уровень 1 (каждый байт) | `cd loaders && npm run level1` (файлы Prophecy), `npm run level1:gfx`, `npm run level1:other` (все файлы `data/`) |
| Уровень 2 (сверка с родным кодом) | `level2.md`, `level2.json`, `manifest-level2.sha256`; сверка `npm run level2`; пересоздать дампы — `../src/level2/make` (берёт блокировку эталона) |
| Уровень 3 (использование) и отчёт по каждому файлу | `resources-report.md`, `resources-report.tsv`; пересобрать — `npm run report` |
| Уровень 4: опорные картинки против кадров эталона | `refs.md`, `manifest-refs.sha256`; тест `tests/refs.test.ts`; кадры — `npm run refs:make` |
| Просмотрщик с пометками человека | `cd loaders && npm run viewer`; пометки — `marks.json` (ставит человек; сейчас пусто) |

Данные игры, дампы и кадры в git не лежат: `~/workspace/theocracy/work/0-oracle/` (этап 0) и `~/workspace/theocracy/work/2-resources/` (пересоздаётся командами выше).
