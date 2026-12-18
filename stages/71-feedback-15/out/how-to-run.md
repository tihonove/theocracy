# Этап 71 — что запустить и посмотреть

## Замечание 39 (ювелир)

- Лаборатория: `cd port && npm run dev -- --port 5240`, затем
  `http://localhost:5240/?view=play&state=built/fb71-jeweler-work&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=25`
  — ювелирная с тремя ювелирами внутри: у двери фигурки (анимация постройки), щелчок по ним выбирает ювелирную.
  `state=built/fb71-jeweler-out` — ювелир без работы на земле, щелчок выделяет его; `built/fb71-castes` — 16 каст рабочих
  и мастеров, каждый выделяется.
- Игра: `/play.html` → Load → своё сохранение. Ювелиры за работой — внутри ювелирной (как у оригинала); вывести их —
  выбрать ювелирную и стрелкой «−» в её панели снять ювелиров с работы, тогда они выйдут и выделятся.
- Тесты: `cd port && npx vitest run tests/feedback-71-jeweler.test.ts` (сохранения человека — если есть
  `~/workspace/theocracy/work/human-saves/`); e2e: `E2E_PORT=5240 npx playwright test -c playwright.fb71.config.ts`.
- Эталон: `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/71-feedback-15/src/oracle39.py run` (касты) и
  `… oracle39.py human` (сохранение человека save02); кадры — `~/workspace/theocracy/work/71-feedback-15/oracle39/`.
- Второй заход — «ювелиры» в столице, которые не свои, это предметы на земле: лаборатория
  `?view=play&state=built/fb71-mitem&modules=…(как выше)&cmd=enterProvince:province=25` — у пирамиды три предмета (подставка и
  вращающийся бирюзовый предмет) и свой ювелир рядом; щелчок по предмету никого не выделяет, по ювелиру — выделяет. Игра:
  `/play.html` → Load → save02 человека → 25 → у пирамиды столбик из 16 предметов (раньше — белые фигурки).
  Тесты: `cd port && npx vitest run tests/feedback-71-mitem.test.ts tests/feedback-71-mitem-game.test.ts`; e2e:
  `E2E_PORT=5244 npx playwright test -c playwright.fb71.config.ts -g "столица 25"`.
  Скан выделения по тактам и путём `/play.html` без браузера: `cd stages/71-feedback-15/src && node --import ./register.mjs
  scan39.ts save01:43:2000:10` и `… scan39-app.ts web 1422 save01:43 save01:6` (`ALL=1` — все люди на земле; `FAR=1` — дальний
  вид); кадры порта по камере — `… frames39.ts save02:25:3:3560:2140`. Эталон: `… oracle39.py items save02` (под блокировкой).
  Попиксельная сверка предметов save02/25 с кадрами эталона: `… items39-compare.ts 40 after` → таблица по предметам,
  `work/71-feedback-15/oracle39/items-save02/compare-after.json`.

## Замечание 40 (звёзды жреца звёзд, Stars1)

- Лаборатория: `cd port && npm run dev -- --port 5240`, затем (три жреца звёзд по врагу — приказ уже в адресе, такт 96):
  `http://localhost:5240/?view=magic&state=built/magic-stars1-fan&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=1643,spell=13,target=1646&cmd=1@cast:tribe=0,province=25,caster=1644,spell=13,target=1646&cmd=1@cast:tribe=0,province=25,caster=1645,spell=13,target=1646&t=96`
  — веер звёзд от жрецов через врагов; кнопками вида — пауза/шаг. Враг вплотную:
  `http://localhost:5240/?view=magic&state=built/magic-stars1-near&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=1643,spell=13,target=1644&t=90`.
  Без приказа в адресе: `state=built/magic-stars1-fan` … `t=1`, выделить жреца, кнопка 1 Charge of the Stars, правая по врагу.
- Игра: `/play.html` → Load → своё сохранение (или новая партия), жрец звёзд, кнопка 1 по врагу — звёзды летят к врагу веером
  и дальше; жрец звёзд в охране колдует сам, когда враг в дальности.
- Тесты: `cd port && npx vitest run tests/feedback-71-stars1.test.ts tests/feedback-71-stars1-lab.test.ts
  tests/feedback-71-stars1-oracle.test.ts` (сверка с эталоном — при записях `~/workspace/theocracy/work/71-feedback-15/spells/`,
  сохранение человека — при `work/human-saves/save02.tsg`; без них — пропуск).
- Кадры до/после: из `stages/71-feedback-15/src` — `node --import ./register.mjs stars1-after.ts fan|near|human` и
  `node --import ./register.mjs stars1-proto.ts stars1x3 --port` → `~/workspace/theocracy/work/71-feedback-15/after/`.

## Критерий 3, пачка S (вид заклинаний с одним спрайтом)

- Лаборатория: `cd port && npm run dev -- --port 5240`, затем (приказ уже в адресе; жрец 1643, враг 1644):
  - Sun6 Ring of Flame — пламя в клетке приказа:
    `http://localhost:5240/?view=magic&state=built/magic-s-sun6&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=1643,spell=6,x=126,y=241&t=60`
  - Stars5 Eyes of the Snake — глаза в клетке приказа: `state=built/magic-s-stars5`, `spell=17,x=126,y=241`, `t=80`;
  - Nature1 Winged Eye — глаз летит: `state=built/magic-s-nature1`, `spell=19,x=126,y=241`, `t=120`;
  - Moon1 Anger of the Moon — по врагу: `state=built/magic-s-moon1`, `spell=7,target=1644`, `t=90`;
  - Moon6 / Stars6 (без цели) — у жреца ничего, только воины/тени: `state=built/magic-s-moon6` `spell=12`, `magic-s-stars6`
    `spell=18`, `t=100`;
  - Sun2 (без цели) `magic-s-sun2` `spell=2`; Sun1 `magic-s-sun1` `spell=1,target=1644`; Sun3 `magic-s-sun3` `spell=3,x=126,y=241`;
    Stars3 `magic-s-stars3` `spell=15,x=126,y=241`;
  - вампир (номер 55) по врагу 1643: `state=built/magic-s-vampire1` (`spell=31`) / `magic-s-vampire2` (`spell=32`),
    `cmd=1@cast:tribe=0,province=25,caster=55,spell=31,target=1643`, `t=15`.
- Тесты: `cd port && npx vitest run tests/feedback-71-spells-s.test.ts tests/feedback-71-spells-s-lab.test.ts`.
- Кадры до/после: из `stages/71-feedback-15/src` — `node --import ./register.mjs spells-s-after.ts [sun6 stars5 …]` →
  `~/workspace/theocracy/work/71-feedback-15/spells-s/<id>/`; против скриншотов эталона — съёмка
  `python3 -I stages/71-feedback-15/src/stars_oracle.py run sun6r` (из корня worktree; сцены `<сцена>r` — повтор сцены этапа 27 со
  скриншотами), затем `node --import ./register.mjs spells-s-compare.ts sun6r 6` → `work/71-feedback-15/after/sun6r/compare.json`.

## Критерий 3, пачка «эффект на людях» (Sun4, Moon2, Moon4, Stars4, Nature2, Nature5, Soul2, Soul4, Soul5)

- Лаборатория: `cd port && npm run dev -- --port 5240`, затем (приказ в адресе):
  - Sun4 Cloud of the Dragon — огонь на каждом из отряда Comm1 (жрец 55, командир 1645):
    `http://localhost:5240/?view=magic&state=built/magic-men-sun4&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=55,spell=4,target=1645&t=70`
  - так же по командиру 1645 жрецом 55: Moon4 `magic-men-moon4` `spell=10`, `t=90`; Stars4 `magic-men-stars4` `spell=16`, `t=85`;
    Nature5 `magic-men-nature5` `spell=23`, `t=90`; Soul4 `magic-men-soul4` `spell=28`, `t=80` (розовое свечение ярче/темнее);
  - Soul5 — отряд мерцает и переносится: `magic-men-soul5`, `cmd=1@cast:tribe=0,province=25,caster=55,spell=29,x=126,y=230`, `t=62`;
  - на себя (жрец 1643): Moon2 `magic-men-moon2` `spell=8` (`t=100` — щит), Nature2 `magic-men-nature2` `spell=20` (`t=100`), Soul2
    `magic-men-soul2` `spell=26` (`t=90`), например
    `http://localhost:5240/?view=magic&state=built/magic-men-moon2&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=1643,spell=8&t=100`.
- Тесты: `cd port && npx vitest run tests/feedback-71-spells-men.test.ts tests/feedback-71-spells-men-lab.test.ts`; против записей
  этапа 27 (кто под заклинанием): `npx vitest run tests/feedback-71-spells-men-oracle.test.ts` (без `work/27-verify-magic` — пропуск).
- Кадры до/после: из `stages/71-feedback-15/src` — `node --import ./register.mjs spells-men-after.ts [sun4 soul4 …]` →
  `~/workspace/theocracy/work/71-feedback-15/spells-men/<id>/`; против скриншотов эталона — `python3 -I stages/71-feedback-15/src/stars_oracle.py run sun4r`
  (из корня worktree), затем `node --import ./register.mjs spells-s-compare.ts sun4r 4` → `work/71-feedback-15/after/sun4r/compare.json`
  (сняты: sun4r 4, moon2r 8, moon4r 10, stars4r 16, nature5r 23, soul4r 28; заведены, не сняты: nature2r 20, soul2r 26, soul5r 29).

## Критерий 3, пачка «частицы и большие» (Sun5, Moon3, Stars2, Nature6, Nature3, Soul1, Soul3)

- Лаборатория: `cd port && npm run dev -- --port 5240`, затем (приказ в адресе; жрец 1643, враг 1644 в (126, 241)):
  - Sun5 Flash of Sun — поле вспышек у цели:
    `http://localhost:5240/?view=magic&state=built/magic-fx-sun5&modules=combat=original,magic=original&cmd=enterProvince:province=25&cmd=1@cast:tribe=0,province=25,caster=1643,spell=5,x=126,y=241&t=62`
  - Moon3 White Wind — цепочка клубов к цели: `magic-fx-moon3`, `spell=9,x=126,y=241`, `t=100`;
  - Stars2 Cloud of Sparks — облако на жреце и искра к союзнику сверху: `magic-fx-stars2`, `spell=14`, `t=80`;
  - Nature6 Yellow Death — облако частиц вокруг жреца: `magic-fx-nature6`, `spell=24`, `t=140`;
  - Nature3 Sprouting of Roots — корни вокруг клетки: `magic-fx-nature3`, `spell=21,x=126,y=241`, `t=100`;
  - Soul1 Daemon of Blood — столб из 6 духов: `magic-fx-soul1`, `spell=25,target=1644`, `t=80`;
  - Soul3 Charge of Souls — волны душ к точке и души убитых: `magic-fx-soul3`, `spell=27,x=126,y=241`, `t=130`.
- Тесты: `cd port && npx vitest run tests/feedback-71-spells-fx.test.ts tests/feedback-71-spells-fx-lab.test.ts`; поля частиц против
  записей эталона: `npx vitest run tests/feedback-71-spells-fx-oracle.test.ts` (без `work/71-feedback-15/spells/<сцена>r` — пропуск).
- Кадры до/после: из `stages/71-feedback-15/src` — `node --import ./register.mjs spells-fx-after.ts [sun5 soul3 …]` →
  `~/workspace/theocracy/work/71-feedback-15/spells-fx/<id>/`; против скриншотов эталона — `python3 -I stages/71-feedback-15/src/stars_oracle.py run sun5r`
  (из корня worktree), затем `node --import ./register.mjs spells-s-compare.ts sun5r 5` → `work/71-feedback-15/after/sun5r/compare.json`
  (сцены: sun5r 5, moon3r 9, stars2r 14, nature6r 24, nature3r 21, soul1r 25, soul3r 27).
