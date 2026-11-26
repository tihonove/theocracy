# Этап 24 — сценарии против эталона

## Кусок А — окно еды Province Info, Days left оружейной

| Что | Кадры эталона | Тест | Результат |
|---|---|---|---|
| Полосы еды Province Info (люди; люди + ламы; v = 0 — две точки; v ∈ (0, 1) красная; строки без едоков скрыты) | 79 кадров Info этапа 7 (`work/7-economy/scenarios/e7-*/info-*.png`: 20 сценариев, v от 0 до 0,75, e7-lama — с ламами) и этапа 14 (`panels-new`, `panels-s3-built`, `panels-s6-year` — info, info-button) | `tests/economy-panels-frames.test.ts` (маска `FOOD_LINES` снята; маски — только бегущая строка и курсор) | ✅ все 100 % (остаток 0) |
| Длина полосы и точки нулевой ширины | те же кадры: 8 значений v → длина | `tests/economy-food-window.test.ts` (таблица VERIFIED) | ✅ |
| Зелёная полоса (люди и ламы, v = 1,081 → 49 пикс.) и потолок 0x5c (v = 10,81) | `work/24-ui-tails/food/f24-green`, `f24-cap` — `info.png` и `t1.tsg` (эталон с selap CORNSTRENGTH 600 / 6000 грузит e7-lama/t1; `stages/24-ui-tails/src/food_oracle.py`, манифест `out/manifest-food.sha256`) | `tests/food-window-frames.test.ts` | ✅ окно еды и весь экран 100 % (маски — бегущая строка, курсор) |
| Ягуары | не снято: консоль `man jaguar 0 N` начинает бой в провинции, Escape в Realm не проходит (f24-jag: `meta.json` error, `game.log`) | — | ❌ нет кадра — строка ягуаров только по коду (assumptions.md) |
| Days left оружейной: 180 (wb-cycle), «----» без дерева (wb-nowood), «----» при нехватке рабов (wb-short) | `work/23-mechanics/wonderbow/wb-*/panel.png` (этап 23) | `tests/armoury-daysleft-frames.test.ts` | ✅ поле Days left 100 % (504 пикс.) во всех трёх; остаток панели вне поля — MIB «3(5)/0(5)» и кнопка человека внутри (кто внутри при входе в провинцию, как у этапа 15): wb-cycle 1192, wb-nowood 1172, wb-short 0 |

Расхождений в окне еды нет. Итого состояний с кадром: 81 Info без маски (e7-*, panels-*, f24-*): v = 0, 0 < v < 1, v ≥ 1, потолок, с ламами и без; ягуары — нет.
