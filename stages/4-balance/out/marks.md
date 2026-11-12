# Доля пометок ✅ / 📖 / ❓

Генерирует `out/marks` (`src/marks.py`). ✅ — подтверждено в эталоне, 📖 — только по коду/данным, ❓ — предположение.
Тексты — число знаков во всех `out/**/*.md` (строки легенды не считаются); таблицы — колонки `source`/`mark`
в `names/*.tsv` и `balance/meaning*.tsv` (у имени/смысла без знака пометки нет: источник — ключ конфига, строка, поле сейва).

Пометок всего 3264: ✅ 156, 📖 2899, ❓ 209 — **доля ❓ 6.4 %**; в текстах 13.1 %, в таблицах 3.5 %.

## Тексты (`.md`)

| файл | ✅ | 📖 | ❓ | всего | доля ❓ |
|---|---|---|---|---|---|
| `README.md` | 2 | 4 | 7 | 13 | 53.8 % |
| `balance/README.md` | 8 | 26 | 5 | 39 | 12.8 % |
| `balance/_notes-B.md` | 0 | 1 | 2 | 3 | 66.7 % |
| `balance/ai.md` | 3 | 39 | 8 | 50 | 16.0 % |
| `balance/autobattle.md` | 0 | 15 | 2 | 17 | 11.8 % |
| `balance/caravans.md` | 0 | 13 | 3 | 16 | 18.8 % |
| `balance/combat.md` | 7 | 72 | 9 | 88 | 10.2 % |
| `balance/construction.md` | 6 | 19 | 3 | 28 | 10.7 % |
| `balance/diplomacy.md` | 1 | 20 | 2 | 23 | 8.7 % |
| `balance/education.md` | 0 | 16 | 1 | 17 | 5.9 % |
| `balance/food.md` | 2 | 20 | 1 | 23 | 4.3 % |
| `balance/governor-jobs.md` | 0 | 18 | 2 | 20 | 10.0 % |
| `balance/governor.md` | 0 | 5 | 2 | 7 | 28.6 % |
| `balance/heroes-items.md` | 0 | 10 | 5 | 15 | 33.3 % |
| `balance/mana.md` | 6 | 35 | 5 | 46 | 10.9 % |
| `balance/missions.md` | 5 | 25 | 8 | 38 | 21.1 % |
| `balance/population.md` | 2 | 11 | 2 | 15 | 13.3 % |
| `balance/production.md` | 3 | 29 | 3 | 35 | 8.6 % |
| `balance/repair.md` | 0 | 6 | 2 | 8 | 25.0 % |
| `balance/spells.md` | 1 | 53 | 14 | 68 | 20.6 % |
| `balance/start.md` | 10 | 5 | 5 | 20 | 25.0 % |
| `balance/trade.md` | 0 | 11 | 1 | 12 | 8.3 % |
| `readability.md` | 0 | 0 | 1 | 1 | 100.0 % |
| `structs.md` | 6 | 155 | 19 | 180 | 10.6 % |
| `summary.md` | 37 | 95 | 14 | 146 | 9.6 % |
| `verdict.md` | 1 | 6 | 2 | 9 | 22.2 % |
| `verified.md` | 46 | 0 | 1 | 47 | 2.1 % |
| **всего тексты** | 146 | 709 | 129 | 984 | **13.1 %** |

## Таблицы (колонки source / mark)

| файл | ✅ | 📖 | ❓ | всего | доля ❓ |
|---|---|---|---|---|---|
| `balance/meaning.combat.tsv` | 1 | 343 | 4 | 348 | 1.1 % |
| `balance/meaning.econ.tsv` | 0 | 287 | 0 | 287 | 0.0 % |
| `balance/meaning.realm.tsv` | 3 | 301 | 0 | 304 | 0.0 % |
| `names/fields.combat.tsv` | 1 | 44 | 2 | 47 | 4.3 % |
| `names/fields.econ.tsv` | 0 | 47 | 0 | 47 | 0.0 % |
| `names/fields.realm.tsv` | 0 | 13 | 1 | 14 | 7.1 % |
| `names/fields.tsv` | 0 | 305 | 25 | 330 | 7.6 % |
| `names/functions.combat.tsv` | 4 | 145 | 14 | 163 | 8.6 % |
| `names/functions.econ.tsv` | 0 | 214 | 10 | 224 | 4.5 % |
| `names/functions.realm.tsv` | 1 | 195 | 19 | 215 | 8.8 % |
| `names/functions.tsv` | 0 | 271 | 2 | 273 | 0.7 % |
| `names/globals.combat.tsv` | 0 | 19 | 3 | 22 | 13.6 % |
| `names/globals.tsv` | 0 | 6 | 0 | 6 | 0.0 % |
| **всего таблицы** | 10 | 2190 | 80 | 2280 | **3.5 %** |

**Всё вместе:** 3264 пометок, доля ❓ **6.4 %**.
