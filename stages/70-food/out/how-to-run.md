# Этап 70 — что запустить и посмотреть (пища, замечание 38)

Ответ человеку — `research.md` (вверху): мясо копится при «красном» окне еды и у оригинала; ошибки порта нет.

## Тест (по записям эталона; без work/ сверка пропускается, правило проверяется всегда)
```sh
cd port && npx vitest run tests/food-70.test.ts --silent=false
```
Печатает по каждой из 7 сцен: запас кукурузы/мяса и людей/лам на вехах, «разница 0», «трасса: сверено суток N, расходятся 0».

## Лаборатория (дев-сервер, `cd port && npm run dev -- --port 5220 --strictPort`)
```
http://localhost:5220/?modules=economy=original&view=food&state=built/food70-human            # окно еды: 0,29 у людей и лам (красное)
http://localhost:5220/?modules=economy=original&view=economy&state=built/food70-human-200     # через 200 суток: мясо 0 → 13, кукуруза 599 → 368
http://localhost:5220/?modules=economy=original&view=economy&state=built/food70-lamas-meat-120 # ламы голодны при мясе в складах
http://localhost:5220/?modules=economy=original&view=economy&state=built/food70-human&play=1&speed=12  # пустить время
```
Состояния: `built/food70-{human,human-200,human-empty,plenty,meat-only,corn-only,lamas-meat,lamas-meat-120,empty,empty-150}`.

## Пересоздать записи эталона (под блокировкой этапа 0, ~2 мин на сцену)
```sh
python3 -I stages/70-food/src/food_oracle.py list
python3 -I stages/70-food/src/food_oracle.py all && python3 -I stages/70-food/src/food_oracle.py manifest
```

## Браузер (e2e лаборатории: 10 состояний в виде economy + окно еды)
```sh
cd port && E2E_PORT=5220 npx playwright test --project=dev --workers=1 tests/e2e/food-70-lab.spec.ts
```
