# Доля пометок ✅ / 📖 / ❓

Генерирует `out/marks` (`src/marks.py`). ✅ — подтверждено в эталоне, 📖 — только по коду/данным, ❓ — предположение.
Тексты — число знаков во всех `out/**/*.md` (строки легенды не считаются); таблицы — колонки `source`/`mark`
в `names/*.tsv` и `balance/meaning*.tsv` (у имени/смысла без знака пометки нет: источник — ключ конфига, строка, поле сейва).

Пометок всего 3331: ✅ 206, 📖 2909, ❓ 216 — **доля ❓ 6.5 %**; в текстах 12.9 %, в таблицах 3.5 %.

## Тексты (`.md`)

| файл | ✅ | 📖 | ❓ | всего | доля ❓ |
|---|---|---|---|---|---|
| `README.md` | 1 | 1 | 1 | 3 | 33.3 % |
| `balance/README.md` | 12 | 28 | 6 | 46 | 13.0 % |
| `balance/_notes-B.md` | 0 | 1 | 2 | 3 | 66.7 % |
| `balance/ai.md` | 3 | 39 | 8 | 50 | 16.0 % |
| `balance/autobattle.md` | 0 | 18 | 4 | 22 | 18.2 % |
| `balance/caravans.md` | 0 | 13 | 3 | 16 | 18.8 % |
| `balance/combat.md` | 8 | 72 | 9 | 89 | 10.1 % |
| `balance/construction.md` | 15 | 21 | 4 | 40 | 10.0 % |
| `balance/diplomacy.md` | 1 | 20 | 2 | 23 | 8.7 % |
| `balance/education.md` | 1 | 16 | 1 | 18 | 5.6 % |
| `balance/food.md` | 2 | 20 | 1 | 23 | 4.3 % |
| `balance/governor-jobs.md` | 0 | 18 | 2 | 20 | 10.0 % |
| `balance/governor.md` | 1 | 5 | 2 | 8 | 25.0 % |
| `balance/heroes-items.md` | 1 | 10 | 5 | 16 | 31.2 % |
| `balance/mana.md` | 6 | 37 | 3 | 46 | 6.5 % |
| `balance/missions.md` | 5 | 25 | 8 | 38 | 21.1 % |
| `balance/population.md` | 4 | 11 | 2 | 17 | 11.8 % |
| `balance/production.md` | 13 | 31 | 3 | 47 | 6.4 % |
| `balance/repair.md` | 0 | 6 | 2 | 8 | 25.0 % |
| `balance/spells.md` | 1 | 53 | 14 | 68 | 20.6 % |
| `balance/start.md` | 16 | 5 | 5 | 26 | 19.2 % |
| `balance/trade.md` | 0 | 11 | 1 | 12 | 8.3 % |
| `readability.md` | 0 | 0 | 1 | 1 | 100.0 % |
| `structs.md` | 6 | 155 | 19 | 180 | 10.6 % |
| `summary.md` | 37 | 97 | 16 | 150 | 10.7 % |
| `validation.md` | 16 | 0 | 9 | 25 | 36.0 % |
| `verdict.md` | 1 | 5 | 3 | 9 | 33.3 % |
| `verified.md` | 46 | 1 | 0 | 47 | 0.0 % |
| **всего тексты** | 196 | 719 | 136 | 1051 | **12.9 %** |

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

**Всё вместе:** 3331 пометок, доля ❓ **6.5 %**.
