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
| Scroll (Sanctuary) | a-pyr / `scroll`, `scroll-after` | 100 % |
| Monsta (Dragon Cave) | a-pyr / `monsta`, `monsta-after` | 100 % |
| Палатка Tent (cVOBldMen сама, без emv; мест 500) | a-tent / `tent-empty` (люди вышли при входе), `tent-in` (5 мечников вошли), `tent-out1` (4), `tent-all-out` (tkhg) | 100 % |
| cVOBldSacrifice | все кадры пирамид: её нет (в дерево не вставляется) | ✅ по кадрам |
| подсказка NoXP | живой сеанс `s16a-explore1` (`p6.png`: жрец без опыта внутри) — глазами, не попиксельно | ✅ текст |

**Остатки (тест требует ровно это число).** Все — один человек: в сохранении `a-pyr` лунный жрец №320 стоит в списке постройки
(`building = 714`), но не назначен; эталон при входе в провинцию его выпускает (на кадрах MIB «0» жрецов, в cVOBldMen только
рабы) — движение людей (правила этапов 7–8; то же явление, что «n(m)» этапа 15). Порт рисует сохранение как есть. Тест
проверяет объяснение: без неназначенного в списке — 100 % (и подсказка — NoPriest, как у эталона).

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
