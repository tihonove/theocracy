# Доля пометок ✅ / 📖 / ❓

Генерирует `out/marks` (`src/marks.py`). ✅ — подтверждено в эталоне, 📖 — только по коду/данным, ❓ — предположение.
Тексты — число знаков во всех `out/**/*.md` (строки легенды не считаются); таблицы — колонки `source`/`mark`
в `names/*.tsv` и `balance/meaning*.tsv` (у имени/смысла без знака пометки нет: источник — ключ конфига, строка, поле сейва).

Пометок всего 3011: ✅ 63, 📖 2764, ❓ 184 — **доля ❓ 6.1 %**; в текстах 14.2 %, в таблицах 3.5 %.

## Тексты (`.md`)

| файл | ✅ | 📖 | ❓ | всего | доля ❓ |
|---|---|---|---|---|---|
| `README.md` | 1 | 3 | 4 | 8 | 50.0 % |
| `balance/_notes-B.md` | 0 | 1 | 2 | 3 | 66.7 % |
| `balance/ai.md` | 3 | 39 | 8 | 50 | 16.0 % |
| `balance/autobattle.md` | 0 | 15 | 2 | 17 | 11.8 % |
| `balance/caravans.md` | 0 | 13 | 3 | 16 | 18.8 % |
| `balance/combat.md` | 7 | 71 | 9 | 87 | 10.3 % |
| `balance/construction.md` | 6 | 18 | 3 | 27 | 11.1 % |
| `balance/diplomacy.md` | 1 | 20 | 2 | 23 | 8.7 % |
| `balance/education.md` | 0 | 16 | 1 | 17 | 5.9 % |
| `balance/food.md` | 2 | 20 | 1 | 23 | 4.3 % |
| `balance/governor-jobs.md` | 0 | 18 | 2 | 20 | 10.0 % |
| `balance/governor.md` | 0 | 4 | 2 | 6 | 33.3 % |
| `balance/heroes-items.md` | 0 | 10 | 5 | 15 | 33.3 % |
| `balance/mana.md` | 6 | 35 | 5 | 46 | 10.9 % |
| `balance/missions.md` | 5 | 25 | 8 | 38 | 21.1 % |
| `balance/population.md` | 2 | 11 | 2 | 15 | 13.3 % |
| `balance/production.md` | 3 | 29 | 3 | 35 | 8.6 % |
| `balance/repair.md` | 0 | 6 | 2 | 8 | 25.0 % |
| `balance/spells.md` | 1 | 53 | 14 | 68 | 20.6 % |
| `balance/start.md` | 10 | 5 | 5 | 20 | 25.0 % |
| `balance/trade.md` | 0 | 9 | 3 | 12 | 25.0 % |
| `readability.md` | 0 | 0 | 1 | 1 | 100.0 % |
| `structs.md` | 6 | 154 | 17 | 177 | 9.6 % |
| **всего тексты** | 53 | 575 | 104 | 732 | **14.2 %** |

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
| `names/functions.tsv` | 0 | 270 | 2 | 272 | 0.7 % |
| `names/globals.combat.tsv` | 0 | 19 | 3 | 22 | 13.6 % |
| `names/globals.tsv` | 0 | 6 | 0 | 6 | 0.0 % |
| **всего таблицы** | 10 | 2189 | 80 | 2279 | **3.5 %** |

**Всё вместе:** 3011 пометок, доля ❓ **6.1 %**.
