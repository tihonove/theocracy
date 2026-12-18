# Этап 74 — что запустить и посмотреть

## save.test.ts

Сплошная проверка кодека (запись(чтение(байты)) ≡ байты) идёт по фиксированному перечню `port/tests/save-manifest.json`
(237 файлов, 144 МБ; правило отбора — в шапке манифеста и в `port/tests/lib/save-manifest.ts`; почему — `research.md`, «3»).
Нужен общий `~/workspace/theocracy/work/` (или `THEO_WORK`).

```sh
cd port
npx vitest run tests/save.test.ts tests/economy-place.test.ts tests/save-manifest.test.ts --maxWorkers=2   # обычный прогон (~20 с)
npm run test:saves-all -- --maxWorkers=2      # полный перебор всех .tsg под work/ (SAVE_ALL=1; 3770 файлов, ~4 мин, предел 1 ч)
npm run gen:save-manifest -- --maxWorkers=2   # пересоздать перечень по текущему work/ (~2,5 мин), затем закоммитить json
```

- Файл перечня пропал из `work/` или его sha256 изменился — `save.test.ts` и `economy-place.test.ts` падают со списком файлов;
  нет `work/` вовсе — ошибка «Нет …/work». Лечение — `npm run gen:save-manifest`.
- `tests/save-manifest.test.ts` (правило и сам перечень) идёт без файлов игры, входит в `npm run check:ci`.

## Облако: гонка и «413»
```sh
cd port
npx vitest run tests/platform tests/cloud-saves.test.ts --maxWorkers=2     # ~15 с; describe «гонка…» и «обрыв соединения»
# 50 повторов «413» под нагрузкой (в другом окне крутится `npx vitest run tests/save.test.ts`):
for i in $(seq 50); do npx vitest run tests/platform/cloud-sync.test.ts -t "413 от сервера|обрыв соединения" --maxWorkers=1 || break; done
# e2e облака (под блокировкой эталона; порты 5192, 5193 и E2E_PORT):
E2E_PORT=5270 npx playwright test -c playwright.cloud67.config.ts
```
Руками (нужен вход Google, два устройства): на втором устройстве изменить слот, на первом сохранить в тот же слот в момент
синхронизации — первое показывает конфликт, а не заменяет сохранение. Локальный сервер облака — `stages/65-cloud-server/out/api.md` §10.

## Знак жреца и счётчик предмета
```sh
cd port
npx vitest run tests/tails-74-priest.test.ts tests/tails-74-lab.test.ts tests/tails-74-mitem.test.ts --maxWorkers=2
npx vite --port 5270   # лаборатория: состояние built/t74-priest-forest — жрец звёзд в лесу (флажок без знака), двое вне леса (со знаком)
```
Кадры эталона — `~/workspace/theocracy/work/74-tails/oracle/save02-priest/` (`crop-in.png`: эталон | порт | порт до правки);
перечень с sha256 — `manifest.sha256`. Пересъёмка: `stages/74-tails/src/oracle74.py` (только через блокировку этапа 0).
