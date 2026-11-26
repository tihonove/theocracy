# Этап 31 — что запустить и увидеть

## Кусок А — подсказки кнопок заклинаний и предметов

Лаборатория (`cd port && npm run dev -- --port 5189`, страница `/lab.html`), вид `msgbar`, курсор `at=x,y`:

| Адрес | Что видно в нижней полосе |
|---|---|
| `?view=msgbar&state=built/help-spell-moon&men=794&at=709,447&modules=magic=original` | «White Wind - 300 mana - Attack spell - Select a region to cast this spell» (жрец Луны, кнопка 2) |
| `?view=msgbar&state=built/help-spell-sun-high&men=794&at=756,489&modules=magic=original` | «Ring of Flame - 500 mana - …» (верховный жрец Солнца, кнопка 5) |
| `?view=msgbar&state=built/help-spell-nature-high&men=794&at=709,489&modules=magic=original` | «Help from Nature - 400 mana - …» (Природа: кнопка 3 — natural5) |
| `?view=msgbar&state=built/help-item-hero&men=768&at=680,390` | «Immortal Shield» (кнопка первого предмета героя); `at=750,390` — «Axe of Flame» |
| то же без `modules=magic=original` | у кнопки заклинания строки нет (магия — заглушка, цены нет) — полоса пустая |

В игре: выделить жреца — подсказка кнопки заклинания с ценой; выделить человека с предметами — имя предмета на кнопке; навести
курсор на другого человека на карте и вернуться на портрет выделенного — портрет назван последним наведённым (как у оригинала).

Тесты: `cd port && npx vitest run tests/help-spells.test.ts tests/help-panels.test.ts`.

## Кусок Б — полоса подсказок экрана Province Info

Лаборатория (`cd port && npm run dev -- --port 5189`, страница `/lab.html`), вид `info-help` (Province Info со своей полосой,
курсор `at=x,y`, `ticks` — кадров после наведения, `gov=0|1` — подменить governorOn):

| Адрес | Что видно в нижней полосе |
|---|---|
| `?view=info-help&state=init&at=100,70` | «Health status of your villagers and army» |
| `?view=info-help&state=init&at=720,290` | «Number of Farmers being educated» |
| `?view=info-help&state=init&at=600,320&ticks=60` | строка людей окна еды — длинная, «маятник» |
| `?view=info-help&state=built/panels-info-governor&at=55,257` | «Disable governor»; `at=60,330` — «Setting production rates» |
| `?view=info-help&state=built/msgbar-governor&at=55,257` | «Enable governor» |
| `?view=info-help&state=built/panels-man-squads&at=456,123` | «Slave» (первое место списка людей) |

В игре: в провинции клавиша i (или кнопка Province Info), либо в Realm — кнопка Info и щелчок по провинции; водить курсором по
экрану — внизу строка объекта под курсором.

Тесты: `cd port && npx vitest run tests/info-help.test.ts tests/info-help-frames.test.ts tests/realm-trade-frames.test.ts`.
Эталон: `ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/provinfo_help.py shoot new a5 scan`.

## Кусок В — кадры эталона для сверенного по коду

Лаборатория (`cd port && npm run dev -- --port 5189`, страница `/lab.html`):

| Адрес | Что видно |
|---|---|
| `?view=msgbar&state=built/msgbar-ecenter&msgs=warning_governor2` | «The Governor sends your slaves to work if you do not start to educate…» (длиннее окна — `ticks=60` — «маятник») |
| `?view=msgbar&state=built/help-pyramid-noxp&bld=481&at=708,473&modules=magic=original` | « Inadequate experience of your priest» |
| `?view=msgbar&state=built/help-pyramid-nojewel&bld=481&at=708,473&modules=magic=original` | «You need 200 jewels for the ceremony» |
| `?view=food&state=built/food-meat&modules=economy=original` | окно еды: люди с мясом (ранчо) |
| `?view=food&state=built/food-meat-animals&modules=economy=original` | окно еды: люди, ламы, ягуары; мясо есть |
| `?view=food&state=built/food-animals&modules=economy=original` | три строки, ягуарам 0 |

В игре: в провинции щелчок по постройке — в блоке людей верхняя стрелка касты добавляет, нижняя убирает (исправлено).

Тесты: `cd port && npx vitest run tests/warn-session.test.ts tests/ceremony-help-frames.test.ts tests/food-window-frames.test.ts
tests/side-slide-frames.test.ts tests/tails-saves.test.ts tests/food-window-lab.test.ts`.
Эталон: `python3 -I stages/31-ui-tails-2/src/tails_frames.py shoot` и `python3 -I stages/31-ui-tails-2/src/food_frames.py f31-meat f31-jag`,
затем `cd port && THEO_WRITE_SAVES=1 npx vitest run tests/tails-saves.test.ts` и `food_frames.py f31-jagmeat f31-all` (каждый набор —
под блокировкой этапа 0, `ORACLE_LOCK_TIMEOUT=10800`).

## Кусок Г — окна и ввод, которых не было в порте (критерий 9)

### Г1 — выбор людей по касте клавишами

В игре (провинция): Alt + буква — выделить своих по касте: y — шпионы, s — рабы, u — рабы без работы, w — работники, p — жрецы,
f — солдаты без командира, h — герои, l — командиры, m — все бойцы, n — раненые бойцы, j — ягуары-командиры, d — Wonderbow,
t — погонщики лам и торговцы, a — все. С Shift — добавить/снять (переключить). Никого — в нижней полосе красным «You do not have
this type of man». Панель людей (если боковая панель показана — пробел) показывает выделенных.

Лаборатория (`/lab.html`), вид `msgbar` с `keysel=<буквы через запятую>` (Alt + буква по порядку от пустого выделения, `shift+y` — с
Shift): выделенные — на панели людей, «никого» — `warning_nomantype` в полосе.

| Адрес | Что видно |
|---|---|
| `?view=msgbar&state=init&keysel=y` | два шпиона на панели людей |
| `?view=msgbar&state=built/keysel-nospy&keysel=y` | шпионов нет — «You do not have this type of man» |
| `?view=msgbar&state=built/keysel-priests&keysel=p` | три жреца |
| `?view=msgbar&state=built/keysel-wounded&keysel=n` | раненые бойцы (подчинённый Comm1 и лучник) |
| `?view=msgbar&state=built/keysel-rare&keysel=t` | погонщик лам (командир) и торговец; `keysel=j` — ягуар, `keysel=d` — Wonderbow |

Тесты: `cd port && npx vitest run tests/keysel.test.ts tests/keysel-oracle.test.ts`.
Эталон: `ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/keysel_oracle.py shoot`.

### Г2 — выбор касты для ставящейся постройки

В игре: b (сетка) → щелчок по School1 / School2 / казарме — вместо сетки панель «Select train type» с портретами каст; щелчок по
портрету — каста выбрана, снова сетка, постройка «в руке»; поставленная постройка учит выбранную касту. Лучник казармы без
кузницы — бледный, не нажимается.

Лаборатория (`/lab.html`): `?view=panel-bldsel&state=init&place=19` (School1), `place=23` (School2), `place=9` (Barrack1 — лучник
бледный); состояния каталога: `state=built/bldsel-blacksmith&place=9` — готовая кузница, лучник обычный; `state=built/bldsel-blacksmith-building&place=31` — кузница строится, лучник бледный.

Тесты: `cd port && npx vitest run tests/bldsel.test.ts tests/bldsel-oracle.test.ts`.
Эталон: `ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/bldsel_oracle.py shoot`.

### Г3 — окно построений TeamHandler

Не сделано (окна в порте нет). Кадры эталона: `ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I
stages/31-ui-tails-2/src/teamhandler_oracle.py shoot` → `~/workspace/theocracy/work/31-ui-tails-2/teamhandler/*.png`.
