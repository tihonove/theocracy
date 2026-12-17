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
