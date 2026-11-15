# Этап 16 — сценарии против эталона

Разделы по кускам: **Б** — торговля целиком (критерий 4). Раздел куска А — его исполнитель допишет ниже/выше.

## А. Особые постройки и пирамиды (критерий 3)

**Как сверяем.** Скрипт `stages/16-panels-rest/src/frames_special.py` (эталон через `out/run`, блокировка этапа 0): `create a-pyr`
— сохранение с High Moon Pyramid (6 рабов и неназначенный лунный жрец внутри), Sanctuary (Scroll) и Dragon Cave (Monsta),
поставленными консолью на травяной равнине; `shoot` — три набора кадров (`a-pyr-empty` — пустые пирамиды этапа 9
`mana/start.tsg`; `a-pyr`; `a-tent` — палатка отряда этапа 10 `after-enter.tsg`, провинция 22). Тест
`port/tests/panels-special-frames.test.ts` рисует боковую панель порта (640, 30, 160×546) по сохранению (после команд набора —
`after.tsg` прогона или правка, названная в тесте) с настоящими числами экономики и магии и сравнивает **всю** область
попиксельно; маска — только курсор 40×40 на кадрах с наведением. Манифест — `out/manifest-frames-a.sha256` (37 файлов в
`~/workspace/theocracy/work/16-panels-rest/a/`, входы этапов 9 и 10 — тоже под ним).

| Панель | Набор / кадр (состояние) | Результат |
|---|---|---|
| Пирамида: Ceremony серая, Educate, без людей | a-pyr-empty / `pyr-empty` (High Moon), `sun-empty` (малая Солнца, Ceremony нет) | 100 % |
| Пирамида: подсказка Ceremony NoPriest | a-pyr-empty / `pyr-empty-hint`, a-pyr / `pyr-in-hint` (курсор на кнопке; текст полосы = `button.help`) | 100 % вне курсора; `pyr-in-hint` — остаток 50 (ниже) |
| Пирамида с людьми: Sacrifice, tkhg / dem / emp, MIB | a-pyr / `pyr-in` | остаток **50** (ниже) |
| Число рабов cVOAdjustableNumber: стрелка вверх ×2, вниз | a-pyr / `pyr-edu2` (Educate 2, Days left 320), `pyr-edu1` | остаток **50** каждый (ниже) |
| Пирамида после «выгнать» и назад (emv) | a-pyr / `pyr-back` (after.tsg: 5 рабов, Educate 1) | 100 % |
| cVOBldMen пирамиды (emp) | a-pyr / `men-open`, `men-back-hint` (фокус emv: Add (8, 8, 8)), `men-out1` (место 1 пусто — ничего) | остаток **1979** каждый (ниже) |
| cVOBldMen после «выгнать» раба | a-pyr / `men-out0` (after.tsg: 5 рабов) | 100 % |
| Scroll (Sanctuary) | a-pyr / `scroll`, `scroll-after` (панель та же — различимое состояние одно, ниже) | 100 % |
| Monsta (Dragon Cave) | a-pyr / `monsta`, `monsta-after` (то же) | 100 % |
| Scroll / Monsta с человеком внутри (кнопка tkhg) — у оригинала не держится (ниже) | составной: a-pyr / `scroll`, `monsta` вне tkhg + a-tent / `tent-in` в tkhg (40×29) | 100 % (составной кадр) |
| Палатка Tent (cVOBldMen сама, без emv; мест 500) | a-tent / `tent-empty` (люди вышли при входе), `tent-in` (5 мечников вошли), `tent-out1` (4), `tent-all-out` (tkhg) | 100 % |
| cVOBldSacrifice | все кадры пирамид: её нет (в дерево не вставляется) | ✅ по кадрам |
| подсказка NoXP | живой сеанс `s16a-explore1` (`p6.png`: жрец без опыта внутри) — глазами, не попиксельно | ✅ текст |

**Остатки (тест требует ровно это число).** Все — один человек: в сохранении `a-pyr` лунный жрец №320 стоит в списке постройки
(`building = 714`), но не назначен; эталон при входе в провинцию его выпускает (на кадрах MIB «0» жрецов, в cVOBldMen только
рабы) — движение людей (правила этапов 7–8; то же явление, что «n(m)» этапа 15). Порт рисует сохранение как есть. Тест
проверяет объяснение: без неназначенного в списке — 100 % (и подсказка — NoPriest, как у эталона).

**Scroll и Monsta — от чего зависит панель (по коду 📖).** cVOBldScroll (0x80f4f80) и cVOBldMonsta (0x80f4fd0): vslot1 и
vslot2 пустые, vslot6 — общий cVOBldSuper::vslot6 0x80e41e0. Он смотрит только: (1) непустые слоты +0x94 постройки — есть
люди → tkhg (+0x258), и emp (+0x168), если vtable+0xb8 (пирамида; у обеих — cBuilding::vslot44, нет); (2) снос dem (+0x78) —
если не vtable+0x7c, не vtable+0xc8 и в провинции нет чужих: у cBld_Scroll::vslot48 0x82e7bc0 и cBld_Monsta::vslot48
0x82940e0 (+0xc8) — 1, сноса нет никогда. Шапка cVOBuildingInfo / cVOBldPanel::vslot1 у готовой своей постройки одна:
имя и картинка по типу, полоса готовности — cBuilding::vslot21 (не переопределён) = 100, цвет — племя-владелец (панель
только своих построек), счётчиков нет (FUN_080c2ea0: типы 0x2d, 0x2e — без мест, без ресурса). Стройка — другая панель
(cVOBldConstr; цен Scroll / Monsta в selap нет — игрок их не строит). Значит, второе различимое состояние — только «люди
внутри» (tkhg).

**Почему человек в Scroll / Monsta не держится (📖, опыт эталона ✅).** Вход пускает: TryStep FUN_0809c890 у следа
целевой постройки → cProvince::vslot35 EnterBuilding 0x81d2b70 (отказ — только при чужих в провинции + vtable+0x90 или если
cBuilding::vslot7 0x81b40d0 не нашёл места: мест +0xaa — `MONSTA/SCROLLHOUSE_ROOM_FOR_PEOPLE` = 1). Но каждый такт логики
cMan::Process (0x80a1838…0x80a1863) у человека в здании зовёт FUN_081b4140(здание, человек): своя готовая постройка
(+0xb8 = 0, +0xb9 = 0) → vtable+0x34 (vslot11) здания; у cBuilding 0x81be720 — 1, у cBld_Scroll 0x82e7b50 и
cBld_Monsta 0x82943f0 (и cBld_Oracle 0x8295c50) — **0**, и тогда FUN_080a8b60(человек, 1) — userCmd 5 «выйти»
(+0x98 := 5). Человек выходит через такт-другой логики — кадра с tkhg эталоном не снять; правка сохранения (человек в списке +0x94)
по коду не поможет: тот же Process идёт сразу после входа в провинцию, до щелчка по постройке (не проверял в эталоне ❓). Эталон: раб и мечник (s16v2-live) и 5 мечников (s16a-explore4) по
правому щелчку подходят и стоят, `menInside` = 0. Поэтому tkhg с людьми сверена составным кадром: кнопка — общая
cVOBldSuper::vslot6, место (7, 0x1f5) то же, что у палатки (`tent-in`, 100 %); тест `panels-special-frames.test.ts`
«Scroll / Monsta с человеком внутри» — порт с человеком и без отличается только в прямоугольнике tkhg, а с человеком =
кадру эталона пустой постройки вне tkhg и кадру `tent-in` в нём — 0 пикс. Порт (бой, `combat/frame.ts`) человека из
Scroll / Monsta не выгоняет — во «Входящие» этапа 8.

**Досъёмка (кусок В2)** — подробности в § В2:

| Панель | Набор / кадр | Результат |
|---|---|---|
| cVOBldMen, 11 каст: страница 0 (next, tkhg при людях), 9 (2 касты), снова 0 | v2-tent / `tent-castes-p0`, `-p9`, `-wrap` | 100 % |
| Пирамида: Ceremony **доступна** (жрец Луны с опытом 1000, 450 драгоценностей), подсказка — цена | этап 9 `ceremony/panel-before` | 100 %; текст `button.help` = HTLE_GT_Bld_CeremonyB с 200 |
| Пирамида после церемонии (верховный есть — Ceremony нет) | этап 9 `ceremony/panel-after` | остаток **4445** = жрец вышел у порта, у эталона внутри (❓ этапа 9); с жрецом внутри — 100 % |
| Scroll / Monsta с людьми | — | недостижимо у оригинала: человек выходит на следующем такте логики (cMan::Process → FUN_081b4140 → vslot11 = 0, § А); раб и мечник подходят к Dragon Cave и встают, `menInside` 0; панель с tkhg — составной кадр § А |

**Кнопки → команды** (`port/tests/panels-special.test.ts`, `AppSession`): стрелки kk31 / kk32 → `educationCount` ±1; с экономикой
оригинала — Educate 2 после двух щелчков (как кадр `pyr-edu2`); emp → панель людей (состояние оболочки `bldMenPage`); «выгнать»
→ `manLeave` (с боем оригинала человек выходит из постройки); emv — назад. На заглушках — `unhandled`, партия та же.

**Пересоздать:** `python3 -I stages/16-panels-rest/src/frames_special.py create && python3 -I stages/16-panels-rest/src/frames_special.py shoot`
(из корня; затем `cd port && npx vitest run tests/panels-special-frames.test.ts`). При пересъёмке `a-pyr` после «выгнать»
выходит первый раб живого списка — `after.tsg` прогона это отражает.

## Б. Торговля целиком (критерий 4)

**Как сверяем.** Живой сеанс эталона (`stages/16-panels-rest/src/trade_frames.py`, блокировка этапа 0) с сохранений этапа 10
`work/10-realm/scenarios/_setup/trade/C0.tsg` (набор `trade-c0`: в городе 25 отряды L — погонщик + 10 лам, груз дерево 20;
S — раб; W — 5 мечников; T — торговец + погонщик + 3 ламы; 31 и 19 — свои) и `…/routes/R0.tsg` (`trade-r0`: L, S, W).
Каждая команда ввода пишется в `run.json`; тест `port/tests/realm-trade-frames.test.ts` прогоняет те же строки на `AppSession`
порта (`/play.html`, `PLAY_MODULES`) с того же старта (Load слота 0) и в каждой точке `shot` сравнивает кадр порта с кадром
эталона **в прямоугольнике окна** (карта под окном — вид этапов 6/10). Курсор и там, и там в (760, 300) — вне окон.
Манифест кадров и сохранений — `out/manifest-trade.sha256` (41 файл в `~/workspace/theocracy/work/16-panels-rest/frames/`).

| Панель | Состояние (набор / кадр) | Сверяется | Результат |
|---|---|---|---|
| Список отрядов cUnitReq | C0: 4 отряда (`list4`, `list-after-t1` — под закрытым Tharm1) | окно 290×179 | 100 % |
| | R0: 3 отряда (`list3`, `list-after-t0`) | окно | 100 % |
| | собранное `built/trade-four` (вид `realm-unitreq`) против `list4` | окно | 100 % (`realm-trade-lab.test.ts`) |
| Caravan Command Panel cUnitCMDReq | T → 31 своя (`cmd-T-31`: Wait, Enter, exchange; Attack серая) | окно 266×116 | 100 % |
| | W → 32 Axocopan (`cmd-W-32`: только Attack) | окно | 100 % |
| | T → 19 (`cmd-T-19`), L → 31 без торговца (`cmd-L-31`, R0: exchange серая) | окно | 100 % |
| | собранное `built/trade-four` (вид `realm-unitcmd`, canOrder) против `cmd-T-31` | окно | 100 % |
| Transportation Panel Tharm0 | S (R0, `t0-S`) | окно 656×509 | 100 % (+ 2 состояния этапа 14) |
| Tharm1 (ящики, c2NumberVO Sum1/Sum2, дни корма) | L: `t1-L`, `t1-L-corn3` (▲ ×3), `t1-L-wood15` (▼ ×5), `t1-L-dump`, `t1-L-again` | окно | 100 % |
| | T: `t1-T`, `t1-T-meat2` (▲ мясо ×2) | окно | 100 % |
| Tharm2 (переключатели, Sum1, pinfo2, price) | T → 31: `t2-T-31`, `t2-T-31-flags` (здесь дерево, там кукуруза, кормить в 25); T → 19: `t2-T-19`, после окон `t2-price1-ok`, `t2-pinfo2-ok` | окно | 100 % |
| Storage Limit поверх Tharm2 (кнопки price1 0x2f5c / price2 0x2beb) | 25 (`t2-price1`), 19 (`t2-price2`) | окно торговли + окно Storage (317, 165) | 100 % |
| Province Info поверх (pinfo 0x2bcc / pinfo2 0x2bcd) | 25 из Tharm2 (`t2-pinfo`), 19 из Tharm2 (`t2-pinfo2`), 25 из Tharm1 (`t1-pinfo`), после закрытия `t1-pinfo-ok` | весь экран | 100 % вне масок: строка подсказки под курсором в нижней полосе (help-текст наведения — в порте нет, оболочка) и поля чисел правил Province Info (`infoValueRects`: Births, Monthly, полосы еды — полоса еды эталона на 1–2 пикс. шире, известный остаток этапов 14/15) |

Итого 27 кадров (trade-c0 — 23, trade-r0 — 4), все — 0 пикселей расхождения в сверяемых прямоугольниках.

### Сценарии погрузки и выгрузки (окно груза Tharm1: `caravanCargo` / `caravanDump`)

Сверка исполнителя Realm (`port/src/realm/trade.ts`, cTradeVOTharm1::Process 0x82d67b0) с эталоном — в том же прогоне:
1. **После каждого нажатия** стрелки ящика эталон отдаёт склад отряда из памяти (`mark cargo k …` в `run.json`; нажатие —
   `down`+`up` без удержания, иначе автоповтор cVOValueBox прибавляет по кадрам: в первом прогоне 3 щелчка дали +32).
   Порт после того же нажатия: склад отряда (+0xa4, 7 × u32) = эталону — 11 точек: L кукуруза 0→1→2→3, дерево 20→19…15,
   «выбросить» дерево → 0; T мясо 0→1→2. ✅
2. **Состояние «после» = сохранение эталона** в тот же момент: `cargo.tsg` (после Tharm1 L и T), `trade.tsg` (после Exit Tharm2
   T → 31 = `caravanTrade`), `trade19.tsg` (Tharm2 T → 19, Storage Limit Ok ×2, Province Info 19 и 25). Сверяются все отряды
   (команды и цели, текущая команда, склад и его предел +0xc4, флаги «грузить здесь/там», хвост маршрута) и провинции 19, 25,
   31 (запас готовых складов по 6 ресурсам, Storage Limit) — равны. ✅
3. Числа на кадрах подтверждают формулы: Sum1 = занято / вместимость (`20/200` → `52/200`), Sum2 = запас складов /
   (запас + свободно) (`1950/2300` → `1918/2300`), пределы ящика (кукуруза L — до 180 = 200 − 20).

Юнит-тесты исполнителя (пределы, полные склады, отряд в пути, отказ чужому) — `port/tests/realm-cargo.test.ts`; путь
игрока на `AppSession` — `port/tests/realm-trade-flow.test.ts`; браузер — `port/tests/e2e/trade-realm.spec.ts`.

### Пересъёмка
```
python3 -I stages/16-panels-rest/src/trade_frames.py shoot            # trade-c0, trade-r0 (~5 мин, эталон под блокировкой)
python3 -I stages/16-panels-rest/src/trade_frames.py manifest         # → out/manifest-trade.sha256
cd port && npx vitest run tests/realm-trade-frames.test.ts             # сверка (THEO_PANEL_DUMP=<каталог> — кадры порта и вырезки)
```

## В1. Хвосты ввода провинции (критерий 7, часть)

**Как сверяем.** Скрипт `stages/16-panels-rest/src/v1_frames.py` (эталон через `out/run`, блокировка этапа 0), четыре набора в
`~/workspace/theocracy/work/16-panels-rest/v1/frames/` (манифест — `out/manifest-frames-v1.sha256`, 71 файл):
- `v1-new` — новая партия, провинция 25, ближний вид при входе (камера не трогается): люди консолью в точках A5 этапа 14,
  затем сцены; в конце сохранение `after.tsg` — состояние порта для сверки;
- `v1-hp` — `after.tsg` с правкой кодом порта (`port/tests/panels-v1-frames.test.ts`, `THEO_WRITE_V1=1`): жрец 311 —
  верховный, груз у трёх лам; точки щелчков людей считает порт (попадание проверено тем же тестом) → `in/v1-hp.tsg`,
  `in/v1-hp-targets.json`;
- `v1-cur` — вход v1-hp: attack (20 чужих консолью), lens; `v1-menu` — окно выхода меню.
Тест `port/tests/panels-v1-frames.test.ts`: окна и Province Info — весь экран (маски: поля чисел правил `infoValueRects`,
бегущая строка, курсор) или прямоугольник окна; боковая панель — `SIDE_AREA` целиком; указатели — непрозрачные пиксели спрайта
в точке мыши. Кадры провинции недетерминированы (люди ходят) — поэтому не весь экран.

| Пункт | Набор / кадры (состояния) | Результат |
|---|---|---|
| 1. Замок работы | v1-new: `gov-on`, `lock-0`, `lock-1`, `lock-2`, `lock-auto` (на 4-м незапертой осталась одна — работа 8 заперта сама), `lock-undo` (снова 3 — отперты 3 и 8), `lock-drag` (запертый бегунок не тянется) | 7 × 100 %; Job.flag после сцены = `after.tsg` |
| 2. Окно «понизить» | v1-new: `demote-win` (один лучник), `demote2-win` (группа), после No — `demote-no`, `demote2-no` (окна нет) | 2 окна × 100 % |
| 4. Limit Province Info | v1-new: `limit` (Storage Limit поверх Info), `limit-up` (▲ строки 0) | 2 × 100 % (весь экран) |
| 5. «Только каста» | v1-new: `only-caste` (пять каст → правая на портрете лучника → один лучник) | 100 % |
| 5. Ползунок блока значков | v1-new: `ms-a` (Comm1 + лучники + мечники после одиночки), `ms-b` (погонщик + ламы после одиночки) — ползунка нет | 2 × 100 % (с ползунком — > 500 пикс. мимо) |
| 3. patrol, указатель | v1-new: `cur-patrol`, `cur-patrol2` — на снимках patrol.spn кадр анимации 3; вывод порта (`paintProvincePointer` с анимацией таймера, ниже) при 18…23 тиках таймера — 0 пикс.; без анимации (кадр 0) — остаток 163 из 625, при номинальных 0,8 с (24 тика, кадр 4) — 155 из 659; `cur-patrol3` — после приказа mouseState 0 (no) | 100 % при 18…23 тиках / остатки числом |
| 6. Указатели (второе состояние) | no: `cur-no2`, `cur-patrol3`; move2: `cur-after-patrol`; attack: v1-cur `cur-attack2`; lens: v1-cur `cur-lens2`, `cur-lens3`; меню: v1-menu `menu-exit-yes` (фокус Yes), `menu-exit-2` | 100 % |
| 6. spellcast (второе состояние) | v1-hp: `cur-hp-spell2` (верховный жрец, Moon3) — на снимке кадр 3 из 17; вывод порта с анимацией таймера при 18…23 тиках — 0 пикс. (из 373; вторая картинка spellcast_add — сложением с фоном, её пиксели не сверяются); без анимации (кадр 0) — остаток 109 из 240, номинал 24 тика (кадр 4) — 241 из 379 | 100 % при 18…23 тиках / остатки числом |
| 7. Верховный жрец | v1-hp: `hp`, `hp-spell5` (6 кнопок, имя и портрет верховного); знак на карте — `hp` против `v1-new/priest`: своей палитрой 870 из 1209 пикс. знака (остальные — под телами людей, Д-39), палитрой экрана — 3 | 2 × 100 % / объяснённый остаток знака |
| 7. Груз ламы | v1-new `driver` (Σ 0), v1-hp `drv-cargo` (Σ двух лам), `lama-cargo` (одна лама cVOLamaPanel2) | 3 × 100 % |
| 7. Строй ≠ 0 | v1-new `lead-sq` (строй 0), `form-2` (щелчок 3gombk), v1-hp `form-saved` (строй 2 из сохранения) | 3 × 100 % |

**Анимация указателей patrol и spellcast (📖, `app/panels/cursors.ts`, тесты `pointer-anim.test.ts`, `panels-v1-frames.test.ts`).**
Process текущего указателя зовёт cIntuition::TimerProc (libmvos 0x8d640) по таймеру `setitimer` с периодом 0x21 мс
(конструктор cIntuition: +0xc = 0x21; cTimerSystem_Linux::_ActivateTimer → cLinuxTimer::SetTimer 0x92380), а не кадр игры.
cSprABitmap::Process 0x82d2670 / cSprABitmapAdd::Process 0x8c2f0: общий на класс счётчик +1, если > 5 — кадр +1 по кругу,
счётчик 0; Init (cSprite::Init 0x82d1a90) пустой — при смене указателя кадр не сбрасывается; cSprABitmapAdd::Paint 0x8bf60
рисует обе картинки одним кадром. Порт так и делает (`pointerAnimTick` в `shellFrame`). **Чего запись не даёт:** сколько тиков
прошло до снимка — настоящее время (задержка цикла игры до смены указателя, начальный счётчик класса 0…5, момент снимка).
На снимках с первым показом указателя (cur-patrol, cur-hp-spell2: `sleep 0.8` после `move`) — кадр 3 = 18…23 тика
(0,59…0,79 с), номинальные 0,8 с дали бы 24 тика (кадр 4). Проверка правила: от cur-patrol до cur-patrol2 ≈ 1 с (снимок +
move + sleep 0.8) = 30 тиков = 5 шагов — полный круг 5 кадров patrol, на обоих снимках кадр 3 ✅; тест: 18…23 тика, затем
+30 — оба снимка 0 пикс. Остатки при «кадр 0» и при номинале — числом (таблица выше).

**Не сведено (объяснено).** `grp5`, `ms-d` (пять каст): раб и строитель к концу прогона ушли в постройки и в `after.tsg` под
другими номерами — выделение не восстановить (ползунок на кадрах есть). `lama1`, `priest` набора v1-new: рамка выделила
не того (priest — двоих) — их состояния сняты в v1-hp щелчком по точке порта. `v1-hp/cur-hp-spell` (кнопка 5 без маны —
выбора нет, указатель move), `v1-hp/cur-attack2`, `cur-lens2/3` (щелчок по Comm1 промахнулся, w1 после консоли) — пересняты
набором v1-cur.

**Клик → команда в такте** (`port/tests/panels-v1.test.ts`, `AppSession`, `PLAY_MODULES`): правая по ползунку → `jobLock` →
экономика переключает Job.flag (не своя провинция — отказ); выключить наместника — вид замков снят; закрыть Info — окно
работ забыто; demote → окно → Escape (No) / Return (Yes) → `menOrder demote` (unhandled — исполнителя нет); Limit → ▲ (+1,
удержание — автоповтор) → p (Ok) → `setStoreLimit` исполнен Realm (лимит в провинции); patrol → указатель patrol → правая —
`manPatrol` (unhandled, этап 17), mouseState 0; левая — сброс; правая на портрете — выделение только этой касты.
Логика замка — все ветви cVOJobWindow::Notify — таблицей там же.

**Пересоздать:**
```
python3 -I stages/16-panels-rest/src/v1_frames.py shoot v1-new v1-menu        # ~4 мин
cd port && THEO_WRITE_V1=1 npx vitest run tests/panels-v1-frames.test.ts -t 'v1-hp'   # вход v1-hp и точки щелчков
cd .. && python3 -I stages/16-panels-rest/src/v1_frames.py shoot v1-hp v1-cur  # → out/manifest-frames-v1.sha256
cd port && npx vitest run tests/panels-v1-frames.test.ts tests/panels-v1.test.ts
```
Номера людей консоли (`V1_MEN`) берутся из `after.tsg`; при пересъёмке v1-new их надо сверить (тест упадёт на точках).

## В2. Settings из провинции, модальность, записи этапа 15 (критерии 7, 8; досъёмка А — критерий 3)

**Как сверяем.** Скрипт `stages/16-panels-rest/src/v2_frames.py` (живой сеанс эталона под блокировкой этапа 0, каждая команда
пишется в `run.json`); тесты прогоняют те же строки на `AppSession` порта (`tests/lib/trade-replay.ts`, модули `/play.html`) и
сравнивают кадр в прямоугольнике окна. Манифест — `out/manifest-frames-v2.sha256` (`work/16-panels-rest/frames/v2-*`).

| Что | Набор / кадры | Сверяется | Результат |
|---|---|---|---|
| Settings в Realm и под ним: кнопка Info, правый клик вне окна / под окном, клавиша p | v2-modal / `r-set`, `r-set-info`, `r-set-rclick-out`, `r-set-rclick-in`, `r-set-p` | окно 563×397 + оболочка (режим карты 0, провинция не открыта) | 100 %; у эталона кадры равны до пикселя |
| Storage Limit и под ним: клавиша o, кнопка Info, правые клики | v2-modal / `r-sto`, `-o`, `-info`, `-rclick-out`, `-rclick-town` | окно 311×362 + оболочка (Settings не открыт) | 100 % |
| Settings из провинции (sound / o): открыт, курсор у края, правый клик, клавиша i, CD выкл, снова o | v2-modal / `p-set`, `p-set-edge-back`, `p-set-rclick`, `p-set-key-i`, `p-set-cd`, `p-set-key-o` | окно без прозрачных пикселей options.raw (под ними люди ходят) + камера не сдвинулась, Info не открыт | 100 % (6 кадров, 2 состояния) |
| Прокрутка у края: без окна / под Settings | `p-base` → `p-edge-free`; `p-set` → `p-set-edge` | разница кадров эталона | 395 507 / 566 пикс. (люди) |
| «n» в «n(m)» после входа в провинцию | кадры этапа 15 `econ-*` (7) и этапа 14 `bld-s1/s2` (2) | боковая панель целиком, числа экономики настоящие | 7 — 100 %; 2 стройки — остаток 1297 (носильщики стройки, этап 7) |
| Trash Province Info: + ×3, − ×4, + ×3, OK, снова Info | v2-trash / `trash-open`, `-3`, `-minus4`, `-3b`, `trash-reopen` | весь экран вне масок (строка подсказки, поля чисел правил) + Trash и Stored; склады после = `save/trash.tsg` | 100 %; 780 → 777 |
| cVOBldMen, 11 каст в палатке | v2-tent / 3 кадра | боковая панель | 100 % |

**Кнопки → команды:** sound / o → окно (`windows.settings`); OK / o / Escape / Return → действие `settings` (write) — настройки и
`.gamesettings`; флажок → `settings` сразу; Trash ± → только окно, OK → `trashResource {resource, amount}` в такт → экономика
(Province_SubResource); Info / p / правый клик под модальным окном → ничего (тесты `panels-v2-settings`, `panels-v2-trash`).
Записи этапа 15: (а) — `panels-v2-nm.test.ts`; (б) — e2e `economy-panels-game.spec.ts` читает Stored через `__theo.stored`
(storedInStores — то, что рисует панель); (в) — Trash сделан, Storage Limit Ok → `setStoreLimit` (Realm, кусок Б), полосы еды
и Days left — `assumptions.md`.

### Пересъёмка
```
python3 -I stages/16-panels-rest/src/v2_frames.py shoot            # v2-trash, v2-modal, v2-tent (~10 мин, эталон под блокировкой)
cd port && npx vitest run tests/panels-v2-settings.test.ts tests/panels-v2-trash.test.ts tests/panels-v2-tent.test.ts tests/panels-v2-nm.test.ts tests/panels-v2-ceremony.test.ts
```
Номера людей консоли в палатке (inside.json) при пересъёмке могут смениться — тест берёт касты из inside.json.
