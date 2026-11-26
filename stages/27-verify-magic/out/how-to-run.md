# Этап 27 — что можно запустить и посмотреть

## Заклинание против записи эталона кадр в кадр (лаборатория, критерий 4)
Всё — из `port/`: `npm run dev` (у человека — окно tmux `play`, порт **5180**). Лаборатория `/`, вид `magic-exact`.
Записи эталона — только с дев-сервера (он раздаёт `work/`); статическая сборка их не видит — вид так и пишет «записи нет».

Адрес сцены (порт сам ведёт её от Load `start.tsg` эталона; один шаг лаборатории = один кадр провинции; людей консоли и
приказы эталона вид отдаёт сам в те же кадры — в адресе они появляются как `cmd=<такт>@cast:…`, `manSelect`):
```
http://localhost:5180/?view=magic-exact&state=magic/sun1&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&game=pause&cmd=enterProvince:province=25&t=0
```
## Таблица: 33 заклинания → адрес лаборатории
Префикс адреса (дальше — имя сцены и кадр, напр. `sun1&t=335`):
```
http://localhost:5180/?view=magic-exact&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&game=pause&cmd=enterProvince:province=25&state=magic/
```
| № | заклинание | адрес (префикс выше + сцена и кадр) | что видно |
|---|---|---|---|
| 1 | Sun1 Sacred Fire | `sun1&t=335` | Sun1 охраны бьёт всадника и соседей |
| 2 | Sun2 Arms of the Father | `sun2&t=200` | огни вокруг жреца; `sun2b` t=225 — жрец на нечётной строке |
| 3 | Sun3 Daemon Ball | `sun3&t=400` | шар летит, бьёт каждый кадр |
| 4 | Sun4 Cloud of the Dragon | `sun4&t=400` | ATT +25 мечнику |
| 5 | Sun5 Flash of Sun | `sun5&t=410` | вспышка, ослепление, слепые бродят |
| 6 | Sun6 Ring of Flame | `sun6&t=410` | кольцо огня по 10 людям |
| 7 | Moon1 Anger of the Moon | `moon1&t=380` | удар по клетке цели и соседям |
| 8 | Moon2 Shield of the Sky | `moon2&t=400` | мечники бьют жреца под щитом по 4; `moon2b` t=680 — после снятия meleeRes 20 |
| 9 | Moon3 White Wind | `moon3&t=470` | 25 частиц, удары |
| 10 | Moon4 Skin of Stone | `moon4&t=500` | DEF +20 мечнику |
| 11 | Moon5 Shroud of the Moon | `moon5&t=400` | мечник невидим; `moon5b` t=600 — всадник переключился, когда тот стал видим |
| 12 | Moon6 Grey Death | `moon6&t=460` | 8 каменных воинов; `moon6b` t=3000 — гибнут на конце |
| 13 | Stars1 Charge of the Stars | `stars1&t=330` | звезда 0 бьёт |
| 14 | Stars2 Cloud of Sparks | `stars2&t=290` | искры бьют мечников; `stars2b` t=850 — конец на 720 |
| 15 | Stars3 Night Vortex | `stars3&t=470` | вихрь бродит |
| 16 | Stars4 Dark Flower | `stars4&t=500` | всаднику DEF/ATT −10 |
| 17 | Stars5 Eyes of the Snake | `stars5b&t=500` | 2 всадника оглушены (`stars5` — 0 оглушённых) |
| 18 | Stars6 Black Death | `stars6&t=500` | 5 теней, угасание, лечение от удара |
| 19 | Nature1 Winged Eye | `nature1&t=300` | глаз бродит |
| 20 | Nature2 Ring of Love | `nature2&t=250` | лечение жреца, которого рубит мечник |
| 21 | Nature3 Sprouting of Roots | `nature3&t=450` | корни бьют всадников |
| 22 | Nature4 White Collar | `nature4&t=470` | всадник №327 стал ламой племени 0 |
| 23 | Nature5 Help from Nature | `nature5&t=520` | лечение мечника под ударами всадника |
| 24 | Nature6 Yellow Death | `nature6&t=300` | 12 ягуаров |
| 25 | Soul1 Daemon of Blood | `soul1&t=330` | удары, лечение жреца |
| 26 | Soul2 Protecting Veil | `soul2&t=300` | лучники по жрецу под Veil; `soul2b` t=650 — missileRes 20 после снятия |
| 27 | Soul3 Charge of Souls | `soul3&t=450` | клин душ, залпы |
| 28 | Soul4 Spirit of Braveness | `soul4&t=500` | ATT/DEF +10 мечнику |
| 29 | Soul5 Mouth of the Void | `soul5&t=175` | жрец перенесён |
| 30 | Soul6 Souls of Betrayal | `soul6&t=470` | 2 мечника перешли в племя 0 |
| 31 | Vampire1 Daemon Touch | `vampire1&t=420` | вампир бьёт всадника (30) и соседей; `vampire1b` t=485 — второй каст после перезарядки |
| 32 | Vampire2 Advanced Daemon Touch | `vampire2&t=450` | король вампиров бьёт по 60 |
| 33 | ChPriest (иезуит) | `chpriest&t=140` | на 140 Sun1 жреца снят (отмена), иезуит в анимации каста; `chpriest2` — свой иезуит снимает Sun1 своего жреца |

Вторые сцены: `moon2b`, `moon5b`, `moon6b`, `stars2b`, `stars5b`, `sun2b`, `soul2b`, `vampire1b`, `chpriest2` (что в каждой —
`scenarios.md`). Тест-перечень «33 из 33» — `npx vitest run tests/magic-exact-lab.test.ts -t "33 из 33"` (без work/).

Что видно:
- слева — кадр провинции (вид `combat`), расходящиеся люди помечены (красная рамка — порт, жёлтая — эталон);
- справа — кадр порта, «совпадает / расходится», ГСЧ порта и эталона, первый расходящийся кадр (вид `battle-exact` этапа 26) и
  **заклинания ufoList** порта и эталона текущего кадра (номер, фаза, кадр фазы, урон, отмена, жрец, цель, пиксель цели,
  позиция, цена) — «совпадают / расходятся»; ввод эталона (кадр → команда) и кадры людей консоли.

Срез для лаборатории (после каждой пересъёмки сцены):
`cd stages/27-verify-magic/src && node --import ./register.mjs lab-slice.ts [<сцена> …]` → `work/27-verify-magic/lab/<сцена>.json`,
описания `port/states/battles/magic-<сцена>.json`, манифест `out/manifest-lab.sha256`.

## Проверки
- Строгая сверка: `cd port && npx vitest run tests/magic-exact.test.ts --silent=false` — по сцене строка «ГСЧ / люди /
  заклинания / мана / сервер осмотра до кадра …» и первое расхождение.
- Лаборатория: `npx vitest run tests/magic-exact-lab.test.ts` (синтетика без work/ + сцены из work/, если есть).
- Юнит: `npx vitest run tests/magic-sun.test.ts tests/magic-moon.test.ts tests/magic-nature.test.ts tests/magic-vampire.test.ts
  tests/magic-exact-rules.test.ts` — исправления по сверке (`scenarios.md`, «Исправления формул»).
- Браузер (дымовой): `npx playwright test tests/e2e/magic-exact-lab.spec.ts --project dev` (поднимает серверы сам; записи — из
  work/, нет — пропуск).

## Пересъёмка (эталон, под его блокировкой — `out/run` берёт её сам)
```
python3 -I stages/27-verify-magic/src/magic_oracle.py list
python3 -I stages/27-verify-magic/src/magic_oracle.py run sun1 sun2 sun3 sun4 sun5 sun6    # ~1,5 мин на сцену
python3 -I stages/27-verify-magic/src/magic_oracle.py slice       # → out/records/magic-exact.json (в git)
python3 -I stages/27-verify-magic/src/magic_oracle.py manifest    # → out/manifest-magic.sha256
python3 -I stages/27-verify-magic/src/magic_oracle.py check       # work/27-verify-magic/spells против манифеста
```
Все 42 сцены: `run` без имён (≈2 мин на сцену, держит блокировку эталона). Срез лаборатории после пересъёмки —
`lab-slice.ts <сцена>` (выше); его манифест `out/manifest-lab.sha256` сверяет `tests/magic-exact-lab.test.ts` «описания сцен».
Как добавить сцену следующей школы — `src/README.md`.
