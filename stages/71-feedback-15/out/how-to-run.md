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
