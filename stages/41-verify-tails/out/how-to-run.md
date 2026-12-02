# Этап 41 — как посмотреть

Запуск: `cd port && npm ci && PORT=5180 npm run dev` → игра **http://localhost:5180/play.html**, лаборатория
**http://localhost:5180/** (после приёмки это окно `play`). Ниже адреса — от `http://localhost:5180`.

`<все>` в адресах — `economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`.
Состояния `a41/*`, `b41/*`, `d41/*`, `g41/*`, `v41/*` — сохранения эталона: открываются, если у дев-сервера есть
`~/workspace/theocracy/work/41-verify-tails/` (пересоздаются скриптами `stages/41-verify-tails/src/`, см. `scenarios.md`).

**Своё состояние в игре:** открыть `/?view=play&state=<состояние>&modules=<все>` → кнопка «сохранить .tsg» → `/play.html` →
«открыть .tsg» (под экраном) → **Load** → слот 1 → Realm.

## Мирное присоединение (критерий 9; замечание 13)
1. Состояние `a41/a-annex` → Load. На карте Realm **Backspace** — время пошло. Через ~3 суток провинция 33 (Axocopan, восток)
   меняет цвет — она ваша (союзник отдал её миром).
2. **Backspace** — пауза; правый щелчок по городу 33 (≈ 514, 383) — внутри: 18 копейщиков, 14 мечников, 8 лучников, 6 крестьян,
   2 лесоруба и 8 рабов — **все ваши, касты те же** (рабов не прибавилось). При захвате боем было бы иначе — все стали бы рабами.
3. Состояние `a41/a-m9` → Load → правый щелчок по городу 38 (≈ 220, 405) → **Ok** окна М9 → внутри все 67 бывших нейтралов
   ваши: 26 мечников, 12 лучников, 5 копейщиков, 3 жреца, 5 командиров, 16 рабов — как были.

## Успех миссий с наградами (критерий 11)
1. `b41/b-m7` → Load → правый щелчок по городу 5 (318, 200) → **Ok** окна брифинга → внутри через ~2 с окно успеха М7 →
   Ok: открыта оружейная (Armoury).
2. `b41/b-m2` → Load → правый щелчок по городу 26 (499, 357) → Ok → окно успеха М2 → Ok: у (194, 273) герой Garkuna с **надетым**
   Axe of Nature (прибавки к HP и атаке), на земле у (205, 253) Jaguar Killer; открыто логово ягуаров.
3. М4, М8, М10 сверены сценариями (подмостки консоли эталона) — в лаборатории: `/?view=missions&state=b41/b-m4&modules=<все>`
   (так же `b41/b-m8`, `b41/b-m10`).

## Стена М11 (критерий 11)
1. `d41/d-wall` → Load → правый щелчок по городу 2 (196, 139) → **Ok** окон М11.
2. Стрелками вправо-вверх — к круглой площадке со знаками (ключ) и скалам над ней.
3. Рамкой выделить копейщика слева от площадки (у него Symbol of Power), правый щелчок по центру площадки — он идёт; через ~1 с
   после прихода скала справа-сверху **рассыпается в проход** (анимации обрушения нет — скала сменяется проходом).
4. Правый щелчок за скалами — копейщик проходит сквозь пролом.
5. После сохранения и Load пролом при входе в 2 на месте (сверено сценой эталона `d-load`; состояние `d41/d-load` — сразу так).
   Короче: `b41/b-m11w` → Load → вход в 2 — копейщик уже стоит у ключа, стена рушится сама после входа.

## Туман и М3; правая кнопка по стройке (критерии 14, 15)
1. **Туман у построек.** `/play.html` → Prophecy → Ok → провинция 25: все постройки светлые, вокруг туман. Building Panel (371, 13) →
   Lumberyard → щелчок по траве (≈ 320, 500) — стройка светлая.
2. **Правая кнопка.** Щелчок по стройке — её панель; щелчок по рабу — панель людей; правый щелчок по земле, затем по стройке —
   панель людей **остаётся**, раб идёт строить.
3. **М3.** `g41/g-m3` → Load → кнопка паузы (277, 13) — время пошло → брифинг М3 (Ok) → в 28 **F2**, рамкой своих мечников,
   правый щелчок по вору (разведчик Teotitlan; повторять, пока жив) → после его смерти исчезают воины Teotitlan, которых вы
   **не видите** (в тумане или в засаде), видимые остаются. У эталона на его расстановке — 34 погибших, 4 живых. В сохранении
   мечники заранее у начала пути вора (иначе вор обычно уходит).

## Ягуары за жрецом, заклинание на отряд (критерии 12, 13)
Горячие клавиши заклинаний работают при открытой боковой панели (**пробел**) — как у оригинала.
1. **Ягуары за жрецом.** `v41/jag-follow` → Load → правый щелчок по 25 (421, 352) → щелчок по верховному жрецу Природы, пробел,
   **PageDown** (Nature6) — 12 ягуаров. Щелчок по жрецу, правый щелчок по земле далеко (≥ 16 клеток, вверх) — жрец идёт, ягуары
   догоняют группами.
2. **Дикие ягуары.** Если жрец погибнет (враг рядом), ягуары по одному становятся дикими — бьют и своих (в e2e жреца убивает
   подставленный жрец Солнца врага; в лаборатории — `v41/jag-wild`, ниже).
3. **Sun4 на отряд.** Жрец Солнца у своего отряда: щелчок по жрецу, пробел, **End** (Sun4), правый щелчок по любому бойцу отряда —
   цель становится командир, атака +25 у всех шести (`v41/squad-sun4` — отряд и жрец, жрец появляется консолью эталона —
   смотреть в лаборатории).

Лаборатория, вид `magic-exact` (кадр в кадр с эталоном, ползунок кадра `t`):
`/?view=magic-exact&state=v41/jag-follow&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&game=pause&cmd=enterProvince:province=25&t=700`
— ягуары у ушедшего жреца; так же `jag-wild` t=500 (дикие рвут своего мечника), `squad-sun4` t=500 (ATT +25 отряду),
`neutral-sun5` t=300 (слепые всадники племени 2), `twice-nature2` t=400 (−70 при живом втором кольце).

## Все состояния этапа (24)
| Состояние | Что | Адрес |
|---|---|---|
| `a41/a-annex` | союз ≥ 10 лет → Province_Annex 33 (варианты: X, `annexed`, `after`) | `/?view=missions&state=a41/a-annex&modules=<все>&t=20` |
| `a41/a-m9` | 38 игрока, люди — нейтралы → развязка М9 | `/?view=play&state=a41/a-m9&modules=<все>` |
| `a41/win-19` | отряд у ворот 19 → консольное `win` (С12 этапа 12) | `/?view=play&state=a41/win-19&modules=<все>` |
| `b41/b-m2` | М2: вход в 26 — успех, герой Garkuna | `/?view=missions&state=b41/b-m2&modules=<все>` |
| `b41/b-m4` | М4: нападение Teotitlan, автовход | `/?view=missions&state=b41/b-m4&modules=<все>` |
| `b41/b-m7` | М7: вход в 5 — успех, Armoury | `/?view=missions&state=b41/b-m7&modules=<все>` |
| `b41/b-m8` | М8: носитель половин у дома колец в 11 | `/?view=missions&state=b41/b-m8&modules=<все>` |
| `b41/b-m10` | М10: нападение Iztahuacan, автовход | `/?view=missions&state=b41/b-m10&modules=<все>` |
| `b41/b-m11w` | М11: копейщик с Symbol of Power у ключа | `/?view=missions&state=b41/b-m11w&modules=<все>` |
| `d41/d-wall` | стена стоит, носитель в стороне (`@after` — после сноса) | `/?view=play&state=d41/d-wall&modules=<все>&cmd=enterProvince:province=2&t=1` |
| `d41/d-load` | после сноса: вход в 2 — пролом (М12 Start) | `/?view=play&state=d41/d-load&modules=<все>&cmd=enterProvince:province=2&t=1` |
| `g41/g-m3` | М3: 28 у игрока, мечники у пути вора | `/?view=missions&state=g41/g-m3` (или `view=play`) |
| `built/g41-site-foreign` | стройка и три готовые постройки 25 племени 3 — светятся кольцом | `/?view=play&state=built/g41-site-foreign&cmd=enterProvince:province=25` |
| `built/g41-m11-foreign-key` | воин Teotitlan с Symbol of Power у стены — стена стоит | `/?view=missions&state=built/g41-m11-foreign-key` |
| `v41/jag-follow` | Nature6, жрец уходит | `/?view=magic-exact&state=v41/jag-follow&modules=<все без sound>&game=pause&cmd=enterProvince:province=25&t=700` |
| `v41/jag-wild` | жрец погиб — ягуары дичают | то же, `state=v41/jag-wild&t=500` |
| `v41/jag-far` | дикие вдали от своих | то же, `state=v41/jag-far` |
| `v41/jag-dark` | дикие в 40 клетках | то же, `state=v41/jag-dark` |
| `v41/panel` | выделение и панель — ГСЧ не тратится | то же, `state=v41/panel` |
| `v41/squad-sun4` | Sun4 по подчинённому отряда | то же, `state=v41/squad-sun4&t=500` |
| `v41/ai-priest` | жрец Солнца ИИ колдует сам | то же, `state=v41/ai-priest` |
| `v41/neutral-sun5` | Sun5 по нейтралам | то же, `state=v41/neutral-sun5&t=300` |
| `v41/twice-nature2` | Nature2 дважды | то же, `state=v41/twice-nature2&t=400` |
| `v41/twice-moon2` | Moon2 дважды | то же, `state=v41/twice-moon2` |

`<все без sound>` — `economy=original,combat=original,magic=original,realm=original,ai=original,missions=original`.

## Тесты
`cd port && npx vitest run tests/verify-41*.test.ts tests/b41-*.test.ts tests/missions-records-province.test.ts --maxWorkers=2`;
e2e (дев-сервер на своём порту, например 5192): `E2E_PORT=5192 npx playwright test tests/e2e/verify-41a-annex-game.spec.ts
tests/e2e/verify-41b-missions-game.spec.ts tests/e2e/verify-41d-wall-game.spec.ts tests/e2e/verify-41g-game.spec.ts
tests/e2e/verify-41v-game.spec.ts --project=dev --workers=1`. Сверки с эталоном — `scenarios.md`; допущения — `assumptions.md`.
