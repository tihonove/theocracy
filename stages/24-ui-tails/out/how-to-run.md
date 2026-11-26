# Этап 24 — что можно запустить и посмотреть

**Коротко, в игре** (`cd port && npm run dev`, затем `/play.html` → Prophecy → войти в провинцию):
- нижняя полоса: подсказка того, что под курсором (кнопки, люди, элементы панелей), подсказки обучения, красные
  предупреждения (отказ места, наместник, «нет рабов для обучения»);
- боковая панель выезжает и уезжает (15 пикс./кадр, звук `slider3`);
- дальний вид (F2): рамка, щелчок по человеку, приказ правой кнопкой (идти, в здание, атаковать);
- L — палатка лагеря под курсором (красная над негодным местом), после отказа остаётся в руке, правая кнопка снимает;
  то же у построек из сетки;
- Province Info: полосы еды людей / лам / ягуаров; оружейная — Days left;
- выделенный один жрец в охране сам не колдует; снять выделение — колдует.

Ниже — по кускам: адреса лаборатории (`/`), состояния каталога и проверки.

## Кусок А — окно еды Province Info, Days left оружейной
Всё — из `port/` (`npm run dev`). Лаборатория `/`:
- `?view=food&state=built/food-animals&modules=economy=original` — окно еды отдельно (остальной Info чёрный) и таблица
  расчёта: едоки, потребность за месяц, выработка в «сытости», v, длина и цвет полосы. Три строки: люди и ламы — красные,
  ягуары — две точки (мяса нет).
- Состояния: `food-red` (красная полоса), `food-green` (зелёная, упёрлась в 92 пикс.), `food-animals` (люди, ламы, ягуары),
  `food-animals-only` (строки людей нет), `food-armoury-days` (оружейная, 5 рабов, Days left 200 — смотреть
  `?view=armoury&state=built/food-armoury-days&modules=economy=original`).
- Весь Province Info с полосами: `?view=panel-info&state=built/food-green&modules=economy=original`.
- Без `modules=economy=original` — полосы пусты (заглушка экономики), строки — по едокам.
- В игре (`/play.html`): кнопка Province Info — полосы еды под «Food» справа.
- Проверки: `npx vitest run tests/economy-food-window.test.ts tests/food-window-lab.test.ts tests/food-window-frames.test.ts tests/armoury-daysleft-frames.test.ts tests/economy-panels-frames.test.ts`.

## Кусок Б — предупреждения в полосе сообщений провинции, «понизить»
Всё — из `port/` (`npm run dev`).
- Игра (`/play.html`): новая партия → Ok → провинция 25; через ~25 с (300 кадров) внизу красным бежит «Send your Slaves into
  the Farms…», через ~75 с — следующая подсказка (до 6 штук). Поставить лагерь (L) на воду/камни — «You can only build on
  grassed plain» на ~8 с. С наместником (купить во дворце) назначить раба стрелкой «+» постройки — «The Governor divides the
  work…». Province Info в чужой провинции — «No information available…» вместо окна. «Понизить» — окно Are you sure… (этап 16).
- Лаборатория, вид `msgbar` (строка состояния — сообщения, часы, что показано, кадров показа):
  - `?view=msgbar&state=init&msgs=provmsg_1&ticks=60` — подсказка уехала «маятником» (60 кадров);
  - `?view=msgbar&state=init&msgs=provmsg_4,warning_bldplace_nonpassable&ticks=101` — предупреждение истекло, снова provmsg_4;
  - `?view=msgbar&state=built/msgbar-governor` (`msgbar-ecenter`, `msgbar-noslave`) — без msgs: предупреждение, которое дают
    условия состояния (наместник, Education Centre, пирамида).
- Окно «понизить» (cConfirmVO, этап 16) отдельно — вид окна выхода провинции с `confirm=demote|demote2`:
  - `?view=win-exit-prov&state=init&confirm=demote` — «Are you sure…» для одного человека (BLDTEXT_DemoteConfirm);
  - `?view=win-exit-prov&state=init&confirm=demote2` — для группы (BLDTEXT_DemoteConfirm2).
  Проверка: `npx vitest run tests/windows-lab.test.ts -t "понизить"` — непрозрачные точки окна вида = кадры эталона
  этапа 16 `v1-new/demote-win`, `demote2-win` (100 %).
- Тесты: `cd port && npx vitest run tests/msgbar.test.ts tests/msgbar-lab.test.ts tests/msgbar-session.test.ts tests/msgbar-frames.test.ts`.
- Кадры эталона: `python3 -I stages/24-ui-tails/src/msgbar_frames.py shoot` (под блокировкой этапа 0, ~4 мин), манифест — `manifest`;
  наместник и «нет рабов» — `python3 -I stages/24-ui-tails/src/warn_frames.py shoot [noslave governor]` (~2 прогона по ~2 мин),
  тест — `npx vitest run tests/warn-frames.test.ts`.

## Кусок Д — выезд боковой панели

- Игра (`/play.html`, провинция): пробел, кнопка sp или b при скрытой панели — панель въезжает справа ~1 с (12 кадров провинции,
  по 15 пикс.), окно карты сужается 800 → 640; слышно `slider3` петлёй, пока едет. Повторное нажатие посреди выезда —
  едет назад с того же места. Смена вида (F1–F3, кнопки вида) ставит панель на место сразу.
- Лаборатория, вид `panel-slide` (строка состояния — кадр, сдвиг, окно, звук кадра):
  - `?view=panel-slide&state=built/slide-hidden&phase=5` — панель на полпути (сдвиг 85, окно 725);
  - `?view=panel-slide&state=built/slide-shown&phase=3&child=build` — сетка построек уезжает (сдвиг 45);
  - `?view=panel-slide&state=built/slide-far&phase=1` — как в записи build-1 (дальний вид, окно 785);
  - `slide=N` — сдвиг напрямую, `dir=open|close` — направление.
- Тесты: `cd port && npx vitest run tests/side-slide.test.ts tests/side-slide-lab.test.ts tests/side-slide-frames.test.ts tests/sound/scenarios.test.ts -t "build-1|выезд|panel-slide"`.
- Кадры эталона: `python3 -I stages/24-ui-tails/src/slide_frames.py shoot` (под блокировкой этапа 0), манифест — `manifest`.

## Кусок Е — приказы и выделение в дальнем виде, `manSelect`

- Игра (`/play.html`, провинция): F2 — дальний вид; рамка левой кнопкой выделяет своих (подсвечены), щелчок — одного,
  правая кнопка — приказ: по постройке — «в здание» (рабы на стройку), по чужому — атака, по месту — идти; слышны отклики
  `parancs` в порядке выделения. Выделите жреца одного — охраной он сам не колдует; снимите выделение — колдует. Выход из
  провинции снимает выделение.
- Лаборатория, вид `far-orders` (строка — выделенные по порядку набора, manSelect, команды приказа):
  - `?view=far-orders&state=built/far-select&sel=436,256,512,302&order=92,292` — рамка и приказ, как в записи build-1;
  - `sel=x0,y0,x1,y1` — рамка (меньше 4×4 — щелчок), `add=1` — с Shift, `order=x,y` — правая кнопка, `v=0` — ближний вид.
- Охрана жреца: `?view=province&state=built/guard-priest&modules=combat=original,magic=original&cmd=enterProvince:province=25`
  (шаги — колдует); `state=built/guard-priest-selected` — не колдует; добавить `&cmd=1@manSelect:tribe=0,province=25,men=0.` —
  выделение снято, колдует.
- Тесты: `cd port && npx vitest run tests/far-select.test.ts tests/far-orders-lab.test.ts tests/sound/scenarios.test.ts -t "order-1|build-1|far|manSelect|жрец|выделен"`.
- Кусок Е2: трасса эталона по кадрам (рабы и стройка) — `python3 -I stages/24-ui-tails/src/build_trace.py record` (под блокировкой
  этапа 0, ~1 мин), результат — `work/24-ui-tails/build-trace/<имя>/trace.jsonl` и `build.sound.log`; тесты —
  `cd port && npx vitest run tests/far-order-e2.test.ts tests/sound/scenarios.test.ts -t "build-1|назнач|очеред|стройк"`.

## Кусок В — подсказка под курсором в полосе сообщений провинции

- Игра (`/play.html`, провинция): наведите курсор на кнопку верхней полосы — внизу чёрным «Province Info Panel (I)», «Game
  Settings (O)»…; на кувшин маны — «0 mana of Sun sphere»; на дату, драгоценности; на человека — имя касты («Slave»,
  «Commander», «Jarakhi»); на Circle of Birth — длинная строка едет «маятником». При сообщении в полосе подсказка видна ~1 с
  после движения мыши (10 кадров), потом снова сообщение. Кнопки −/+ касты в панели постройки, Ceremony пирамиды, «назад» cVOBldMen —
  свои строки.
- Лаборатория, вид `msgbar` (`at=x,y` — курсор, `bld=N` — панель постройки N, `ticks` — кадров после наведения; строка
  состояния — подсказка и +0x7c):
  - `?view=msgbar&state=init&at=250,10` — «Province Info Panel (I)»;
  - `?view=msgbar&state=built/help-birth&at=320,300&ticks=60` — Circle of Birth, строка едет;
  - `?view=msgbar&state=built/help-pyramid-nopriest&bld=481&at=708,473&modules=magic=original` — Ceremony: NoPriest;
    `help-pyramid-noxp`, `help-pyramid-nojewel` — то же место, NoXP / «You need 200 jewels for the ceremony».
- Тесты: `cd port && npx vitest run tests/hover-help.test.ts tests/help-frames.test.ts tests/msgbar.test.ts`.
- Кадры эталона: `python3 -I stages/24-ui-tails/src/help_frames.py shoot` (под блокировкой этапа 0, ~3 мин, два сеанса),
  манифест — `manifest`.

## Кусок Г — палатка лагеря «в руке»

- Игра (`/play.html`, провинция): l — палатка под курсором, полупрозрачная: цвет племени — место годно, красная — нельзя.
  Щелчок по негодному — сообщение в нижней полосе, звук «нельзя», палатка остаётся в руке; по годному — палатка встаёт.
  Правая кнопка или l ещё раз — убрать. То же с постройкой из сетки (кнопка build). В дальнем виде (F2) — так же, мельче.
- Лаборатория, вид `tent-hand` (строка — клетка, место, что сделает щелчок):
  - `?view=tent-hand&state=built/tent-near&at=350,480` — годное место;
  - `?view=tent-hand&state=built/tent-near&at=200,480` — «Cannot close down areas» (красная);
  - `?view=tent-hand&state=built/tent-far&at=300,480` — дальний вид; `type=N` — другая постройка в руке.
- Тесты: `cd port && npx vitest run tests/tent-hand.test.ts tests/tent-frames.test.ts tests/tent-lab.test.ts tests/camp.test.ts`.
- Кадры эталона: `python3 -I stages/24-ui-tails/src/tent_frames.py shoot` (под блокировкой этапа 0, ~1 мин), манифест — `manifest`.

## Кусок В2 — подсказки элементов панелей

- Игра (`/play.html`, провинция): выделите постройку — курсор на счётчиках шапки («Number of workers in the building»…), на
  блоке людей («People in the building»), на числах («Resources per month», «Corn», «Number of people needed to build a
  Wonderbow»…), на кнопках сноса/выхода; выделите людей — портрет касты и «−» («Right click to select people…»), полосы группы
  («Health status of selected people»), GROUP / UNGROUP, у одного — полосы «HP: 80/100», promote/demote («Promote this man»);
  сетка построек — переключатель страниц «Other buildings». Escape при людях Кортеса в провинции — на серой Emulate «You must
  complete the mission!».
- Лаборатория, вид `msgbar` (`bld=`, `men=`, `at=`):
  - `?view=msgbar&state=init&bld=463&at=720,250` — ферма, блок людей: «People in the Building»;
  - `?view=msgbar&state=init&bld=477&at=670,462` — дворец, кнопка наместника: «Appointing a Governor: Costs 150 jewels»;
  - `?view=msgbar&state=init&men=<индекс раба>&at=710,220` — один раб, полоса HP: «HP: …/…».
- Тесты: `cd port && npx vitest run tests/help-panels-keys.test.ts tests/help-panels.test.ts tests/hover-help.test.ts`.
- Память эталона: `python3 -I stages/24-ui-tails/src/help_panels.py scan [bld-a4-s6 bld-a4-s3 a5-new provexit]` (~1,5 ч),
  кадры — `… frames`, манифест — `… manifest`.
