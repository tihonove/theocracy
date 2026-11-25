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

## Дракон миссии 6
Всё — из `port/` (`npm run dev`). Лаборатория `/`, вид `dragon` (кадр провинции с камерой на драконе, таблица автомата,
журнал; бой и миссии — оригинала, остальное — заглушки):
- `?view=dragon&state=built/dragon-m6&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=60` —
  дракон появился (клетка карты 35,35) и летит к людям; `t=100…130` — атака: огненный шар и взрыв (люди в радиусе 11 клеток
  гибнут). Пуск/шаг — следующий заход через 30…160 кадров.
- `built/dragon-m6-crowd` (30 мечников кучей — взрыв выжигает всех, М6 провалена); `built/dragon-m6-ring` — мечник №1653 с
  Dragon Ring у пещеры, приказ войти — в адресе:
  `?view=dragon&state=built/dragon-m6-ring&modules=combat=original,missions=original&cmd=enterProvince:province=43&cmd=1@manToBuilding:tribe=0,province=43,building=777,men=1653.&t=30`
  — вошёл (≈12 кадров) → дракон умирает у пещеры (26 кадров), М6 засчитана; `t=60` — окно e0, 5 предметов. Без приказа —
  дракон его сожжёт. `built/dragon-m6-alone` — на карте никого (единственный мечник в пещере): дракон улетает наугад и висит.
- Дракон в своей провинции (как консоль `dragon` эталона): `?view=dragon&state=init&modules=combat=original&prov=25&cmd=enterProvince:province=25&cmd=dragonSpawn:province=25,x=30,y=60&t=200`.
- В игре (`/play.html`): М6 начинается через 10 лет 1 мес. 10 сут. после взятия провинции 43; при входе в 43 — дракон.
  Убить его — только внести Dragon Ring в пещеру (так в оригинале: у дракона нет HP). Звуки (dattack, dragon, ddeath) — событие
  `dragon` с полем `sound`, играет этап 21.
- Проверки: `npx vitest run tests/combat-dragon.test.ts tests/missions-dragon.test.ts tests/dragon-lab.test.ts tests/combat-dragon-oracle.test.ts`.

## Лодка испанцев
Всё — из `port/` (`npm run dev`). Лаборатория `/`, вид `punt` (кадр провинции, таблица провинций высадки 15/25/32/5 с
`puntChecked`, лодки открытой провинции, журнал; миссии — оригинала, остальное — заглушки):
- `?view=punt&state=built/punt-25&modules=missions=original&cmd=enterProvince:province=25&t=2` — Halls of Freedom: у верхнего
  края карты каравелла (корпус и тень) в точке (3556, 712); стоит, пока игрок в провинции.
- `built/punt-15` (`province=15`), `built/punt-32` (`province=32`) — лодка у берега этих провинций (видна целиком);
  `built/punt-5` (`province=5`) — флаг есть, лодки нет (5 — не из списка лодки).
- Высадка: `?view=punt&state=built/punt-landing-eve&modules=missions=original&t=24&cmd=20@enterProvince:province=25` — сутки
  Realm → первая высадка испанцев в 25 (окно брифинга, в таблице puntChecked[25] = 1), затем вход — лодка и испанцы у входа.
- Без `modules=missions=original` (заглушка миссий) лодки нет.
- В игре (`/play.html`): после первой высадки испанцев (1519/04/08 или раньше) войти в провинцию высадки — у берега лодка;
  она будет там при каждом входе. Звука у лодки нет (у оригинала тоже).
- Проверки: `npx vitest run tests/punt.test.ts tests/punt-lab.test.ts tests/punt-oracle.test.ts`.

## Молния Spears of Lightning
Всё — из `port/` (`npm run dev`). Лаборатория `/`, вид `lightning` (кадр провинции 25 с камерой на последней молнии, таблицы
владельцев предмета 27 и молний ufoList — кадр, точка, клетка; журнал ударов; бой — оригинала, остальное — заглушки):
- `?view=lightning&state=built/lightning-duel&modules=combat=original&cmd=enterProvince:province=25&t=35` — копейщик с
  Spears of Lightning бросил копьё: в клетке мечника вспышка (18 кадров, `t=35…52`); `t≈60…120` — ближний бой, вспышка на
  каждом ударе. Пуск/шаг — по кадру.
- `built/lightning-crowd` (против трёх мечников, копейщик гибнет), `built/lightning-melee` (вплотную — молнии только от ударов).
- Без `modules=combat=original` (заглушка боя) — никто не дерётся, молний нет.
- В игре (`/play.html`): Spears of Lightning носит герой-копейщик племени 1 в провинции 31; убить его, подобрать копья своим
  копейщиком — и при каждом его ударе и броске в цели вспыхивает молния. Урон тот же (ATT +50 от предмета). Звука у молнии
  нет (у оригинала тоже).
- Проверки: `npx vitest run tests/combat-lightning.test.ts tests/combat-lightning-oracle.test.ts tests/lightning-lab.test.ts`.
