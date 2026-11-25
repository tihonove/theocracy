# Этап 23 — что можно запустить и посмотреть

По механике — свой раздел.

## Wonderbow — оружейная в цикле
Всё — из `port/` (`npm run dev`, порт дев-сервера — как у менеджера). Лаборатория `/`:
- `?view=armoury&state=built/wb-armoury-start&modules=economy=original` — панель Hall of Wonders и таблица цикла: рабы,
  дерево 0/50, рабы 0/5, workTime, шаг (2 суток при 10 рабах), Days left 100. Пуск/шаг суток — время идёт, дерево
  тратится по единице, в журнале цикла — гибель рабов и «Wonderbow №…».
- Состояния: `wb-armoury-start` (начало цикла), `wb-armoury-middle` (25/50, Days left 50), `wb-armoury-done` (Wonderbow в
  провинции, 5 рабов погибли, второй цикл — Days left 200), `wb-armoury-nowood` (нет дерева — «----», цикл стоит),
  `wb-armoury-short` (3 раба погибли, изделия нет — цикл стоит, «не хватает рабов 2»).
- Та же панель отдельно: `?view=panel-bld&state=built/wb-armoury-middle&modules=economy=original&bld=629`.
- Без `modules=economy=original` (заглушка) — числа видны, но время цикл не двигает.
- В игре (`/play.html`): поставить Hall of Wonders, назначить рабов, пустить время Realm — через ~100 суток (10 рабов) в
  провинции появится Wonderbow. Звука у цикла нет (у оригинала тоже — только звук работы здания, этап 21).
- Проверки: `npx vitest run tests/economy-armoury.test.ts tests/wonderbow-oracle.test.ts tests/wonderbow-lab.test.ts`.
