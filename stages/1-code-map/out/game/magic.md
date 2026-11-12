# Магия: мана, заклинания, магические предметы

Подсистема `game.magic`.

Источники: выгрузка `decomp/theocracy.real/<Класс>.c`; числа — `data/selap.txt` (зашифрован, читает
`FUN_080b3e70` из `cApplication.c`, ключи раскладываются по `DAT_084c…` через `FUN_080b3de0`); тексты —
`data/locale/english.sdb`. Пометки: ✅ эталон, 📖 код/данные, ❓ предположение.

## Мана
- Пять сфер, порядок в коде: 0 Sun, 1 Moon, 2 Stars, 3 Nature, 4 Soul; 5 — «нет сферы» (не жрец) 📖 (имена `PTR_DAT_084ca164` = `sun moon stars nature soul`; `cProvinceShell.c`, команда `mannaking`).
- В провинции наверху пять кувшинов маны, в начале все 0 ✅ (`stages/0-oracle/out/prophecy.md`, п. 3); `START_MANA=0` в `data/selap.txt` 📖.
- Мана — общая на племя (не на жреца): массив `int[5]` по смещению +0x34 объекта племени (cTribe, класса без RTTI; функции `_other/08150000-0815ffff.c`) 📖.
  - `FUN_0815a100` — прибавить с потолком `MAX_MANA=70000`; `FUN_0815a180` — установить (так делает `mannaking`); `FUN_0815a140` — списать, если хватает, иначе отказ; для сферы ≥5 списание всегда «успешно» (бесплатно) 📖.
  - `mannaking N [сфера]` ставит N (обрезка по MAX_MANA) одной или всем сферам ✅ (`stages/0-oracle/out/console.md`: `Mana of sun sphere : 100.` …).
- **Откуда мана — пирамиды** 📖 (`cPyramidBuilding::vslot14` @ 081b9ba0): каждая пирамида копит время и раз в
  `*_DAYS_TO_ONE_MANA` дней даёт +1 ману своей сферы (`SMALLPYRAMID_DAYS_TO_ONE_MANA=2` для `cBld_PyramidA1/b1/c1/d1/e1`,
  `BIGPYRAMID_DAYS_TO_ONE_MANA=1` для `cBld_Pyrama2/b2/c2/d2/e2`; vslot67 этих классов). Сфера пирамиды — vslot49 (`cBld_Pyrama2` → 4 Soul).
  Проверки числа жрецов внутри в этой функции нет ❓ (может быть в вызывающем `FUN_081b6590` @ cBuilding.c через флаги +0xb8/+0xb9).
- Пирамиды (sdb `building_pyramida1..e2`): a — Soul, b — Nature, c — Sun, d — Moon, e — Star; «1» малая, «2» High 📖. Стоимость, напр. `PYRAMIDA1_WOOD/STONE/JEWEL=720/720/360`, `…A2…=720/1000/540`; вместимость 80/95 (`*_ROOM_FOR_PEOPLE`) 📖.
- **Жертвоприношение** 📖 (`FUN_081b9e40`, `cPyramidBuilding::vslot14`): людей в пирамиде можно принести в жертву (sdb `HTLE_GT_Bld_Kill` «Begin sacrifice»);
  раз в `SACRIFICE_MINUTES=480` (игровых минут ❓) уходит один человек, давая ману сферы пирамиды. Цена жертвы — среднее по типу человека, считается из его характеристик (`FUN_08093c80/90/b0`, делитель `DAT_084c8639`) ❓ какие именно.
- Расход: стоимость заклинания `<Spell>_MannaCost` (таблица ниже) списывается в **конце** концентрации (`FUN_08157ce0` @ cSpell.c); не хватает — заклинание отменяется (sdb `warning_castmana`) 📖.
- Опыт жрецу: `MANA_TO_EXPERIENCE_PERCENT=33` % от потраченной маны (`FUN_08157ce0` → `FUN_08098d70`) 📖. Порог High Priest — `HIGHPRIEST_MINXP=1000` 📖; назначение — церемония за драгоценности (sdb `HTLE_GT_Bld_CeremonyB`) 📖.
- Кувшин рисует заполненность `1 − G/(G+мана)`, `MANA_GRADIENT G=1000` (`FUN_0815a0a0`, вызывается из `cVOSpellPanel::Process` @ 080d1a10) 📖.
- Автобой (бой без входа в провинцию, «Battle turn started…», `FUN_081ea290` @ cProvince.c): каждый жрец списывает до 20 маны (+120 к силе) или до 40 (+300), если vslot `+0x8c` истинен (❓ High Priest); числа зашиты в `.data` `DAT_084c820c…8218` 📖.
- `cManaSlider` — ползунок маны в настройке **сетевой** игры (`cVOSetMultiGame.c`; `ONE_JEWEL_EQUALS_HOW_MANY_MANAS=3`, `FUN_082b1130`) — в Prophecy не нужен 📖.

## Заклинание: как устроено
- `cSpell` (база `cUFO`, т.е. объект на карте) 📖: поля — жрец-заклинатель (+0x354), сфера (+0x350), стоимость (+0x3a0), номер заклинания (+0x3cc, 1..33 = сфера·6+индекс+1; Vampire 31–32, ChPriest 33), цель — человек (+0x357) или точка.
- Шесть конструкторов `cSpell::cSpell` (cSpell.c:272–887): без цели (на себя / «Press the icon»), на человека, на точку 📖.
- Фазы: концентрация («StartConc», искры вокруг жреца, `FUN_081575f0`) → полёт/действие (vslot8 класса) → конец. Жреца ранили сильно / убили — отмена (`FUN_08157a00`) 📖.
- Время концентрации `<Spell>_ConcTime`, дальность `<Spell>_Range`, параметры эффекта — секция `[Spell_Others]` (`Wound`, `EndTime`, …) 📖.
- Анимации: `data/spell/<имя>.sp0` + палитра `.raw`, звуки `data/sounds/spells/<сф><n>/…` 📖.
- `cSpellStat` (база `cSaveObj`, пишется в сохранение, 0xbb0 байт) — **статистика**: на каждое заклинание×племя (34×11) число применений и сумма маны 📖.
  Консоль `allspell` / `myspell` печатает эту статистику для всех племён / своего (`FUN_081592a0`: `Spell:%s Cnt All Avrg`) — это **не** открытие заклинаний 📖.

## Кто колдует
- Жрецы сфер: `cMan_JudasPriest` (Sun), `cMan_JudasPriest2` (Moon), `…3` (Stars), `…4` (Nature), `…5` (Soul) 📖 (sdb `manname_*priest`; классы создают свои `cSpell_*`).
- Обычный жрец — 4 заклинания сферы (индексы 0–3), High Priest — все 6; один High Priest на сферу; жрецов учат в пирамидах, High — только в High Pyramid 📖 (sdb `mandesc_sunpriest`; проверка в `cVOSpellPanel::Process`: индексы 4–5 только при vslot `+0x8c`).
- Выбор: `cVOSpellPanel` — 6 кнопок на сферу + горячие клавиши; выбор пишется в человека (+0x1b4) командой в сетевую трубу (тип 4/0x20), применение — приказом на цель 📖.
- `cMan_Vampire` → `cSpell_Vampire1`, `cMan_BigVampire` → `cSpell_Vampire2` (сфера 5 — маны не тратят) 📖.
- `cMan_ChPriest` («Jesuita») → `cSpell_ChPriest`: снимает действующее заклинание с цели, со случайным шансом («Cancel is successfull/unsuccessfull») 📖.
- Открытия/изучения заклинаний по племени в коде не нашёл: набор задаётся сферой и рангом жреца 📖. `TRIBE<n>_CAST_TIME=800–1000` — ❓ интервал колдовства ИИ.

## Все заклинания (стоимость / дальность — `data/selap.txt`)
Цель: Е — вражеский юнит, С — сам жрец, Св — свой юнит, О — область, И — «нажать иконку», Т — точка назначения (sdb `*_desc`).
Эффект — по ключам `[Spell_Others]` и sdb; общий смысл 📖, точная механика ❓, если не сказано иное.

| Класс | Имя (sdb) | Ц | Мана | Что делает |
|---|---|---|---|---|
| `cSpell_Sun1` | Sacred Fire (`sun1`) | Е | 30 | снаряд, урон `Sun1_Wound=7` 📖 |
| `cSpell_Sun2` | Arms of the Father | С | 30 | защита жреца: летящие огни, `Sun2_Wound=20` 📖 |
| `cSpell_Sun3` | Daemon Ball | О | 300 | шар, урон 12 в радиусе `Sun3_Dist=10` 📖 |
| `cSpell_Sun4` | Cloud of the Dragon | Св | 300 | +25 атаки на 360 📖 |
| `cSpell_Sun5` | Flash of Sun | О | 160 | ослепление `BlindTime=240`, `Radius=100` 📖 |
| `cSpell_Sun6` | Ring of Flame | О | 500 | огненное кольцо, урон 36 📖 |
| `cSpell_Moon1` | Anger of the Moon (`moon1`) | Е | 25 | урон 90 📖 |
| `cSpell_Moon2` | Shield of the Sky | С | 25 | щит 80 % на 80 📖 |
| `cSpell_Moon3` | White Wind | О | 300 | урон 8 каждые 10 кадров 📖 |
| `cSpell_Moon4` | Skin of Stone | Св | 300 | +20 защиты на 540 📖 |
| `cSpell_Moon5` | Shroud of the Moon | Св | 150 | +240 к счётчику +0xe0 юнита (`FUN_08099140`) ❓ (отладочное имя «Moonshield») |
| `cSpell_Moon6` | Grey Death | И | 500 | призыв 8 каменных воинов на 2880 📖 |
| `cSpell_Stars1` | Charge of the Stars (`star1`) | О | 60 | урон 10 каждые 150 кадров 📖 |
| `cSpell_Stars2` | Cloud of Sparks | С | 50 | искры вокруг жреца, урон 20, на 720 📖 |
| `cSpell_Stars3` | Night Vortex | О | 150 | вихрь, урон 38 / 10 кадров, на 240 📖 |
| `cSpell_Stars4` | Dark Flower | Е | 300 | проклятие −10 атаки и −10 защиты на 540 📖 |
| `cSpell_Stars5` | Eyes of the Snake | О | 300 | действие на 360 ❓ (отладочное «Cold Heart») |
| `cSpell_Stars6` | Black Death | И | 500 | 5 тварей; вампиризм `HitHealPercent=10` ❓ |
| `cSpell_Nature1` | Winged Eye (`natural1`) | Т | 5 | разведка: «глаз» с обзором 15 на 260 📖 |
| `cSpell_Nature2` | Ring of Love | С | 20 | лечение 20 и 70 % защиты от магии на 240 📖 |
| `cSpell_Nature3` | Sprouting of Roots | О | 300 | корни, урон 40, радиус 10, на 430 📖 |
| `cSpell_Nature4` | White Collar | И | 300 | на каждого врага шанс 33 % (`Nature4_Percent`), на 720 ❓ (отладочное «Tranquility») |
| `cSpell_Nature5` | Help from Nature | Св | 400 | лечение 2 каждые 6 кадров на 240 📖 |
| `cSpell_Nature6` | Yellow Death | И | 600 | 12 зверей (+20 атаки, HP 120) на 720 📖 |
| `cSpell_Soul1` | Daemon of Blood (`soul1`) | Е | 25 | демон, урон 30 📖 |
| `cSpell_Soul2` | Protecting Veil | С | 30 | 80 % защиты от магии и стрел на 480 📖 |
| `cSpell_Soul3` | Charge of Souls | О | 300 | урон 5 / 40 кадров 📖 |
| `cSpell_Soul4` | Spirit of Braveness | Св | 250 | +10 атаки, +10 защиты на 480 📖 |
| `cSpell_Soul5` | Mouth of the Void | Т | 180 | перенос своих в точку, `Range=18000` ❓ |
| `cSpell_Soul6` | Souls of Betrayal | И | 600 | на каждого врага шанс 33 %, на 200 ❓ (вероятно, переход на вашу сторону) |
| `cSpell_Vampire1` | Daemon Touch (`vampire1`) | Е | 0 | урон 30 / 10 кадров; конц. 48 📖 |
| `cSpell_Vampire2` | Advanced Daemon Touch | Е | 0 | урон 60 / 10 кадров 📖 |
| `cSpell_ChPriest` | — | Е | 0 | снятие заклинания (см. выше) 📖 |

Отладочные имена заклинаний в бинарнике (`PTR_s_Void_…_084c94e0`) — старые («Touch of the Sun», «Stone Warriors»…), в игре показываются имена из sdb 📖.

## Магические предметы
- 50 предметов (`cMI_*`, id 1–50 в `+8`) + `cMI_Default` (id 0); фабрика по id — `FUN_0820d1f0` (`_other/08200000-0820ffff.c`) 📖. Параметры — секция `[Mitem]` `data/selap.txt`; описания — sdb `MI_<код>` / `DESC_MI_<код>` 📖.
- Примеры 📖: `cMI_Axe_of_Nature` (`MI_AN`, +20 атаки, +50 HP); `cMI_Shield_of_Four_Wind` (`MI_SFW`, от копий и стрел, не от мечей и магии — sdb); `cMI_Earring_of_Life` (`MI_ERL`, медленное лечение `ERL_HP=1`); `cMI_Jade_Bow` (`MI_BJ`, ×150 % по жрецам Nature и ягуарам); `cMI_Heavens_Blade` = sdb `MI_SWHB` «Daemon Blade», вампиризм `SWHB_HIT_PERCENT=30` (имя класса ≠ имени в игре).
- Носитель — человек, до 2 предметов (+0xd0[2], `FUN_080a8120` @ cMan.c); ограничения по типу человека (маска битов предмета), «не для животных», «только военным», «один предмет данного типа» (sdb `warning_*mitem`) 📖.
- Как получить 📖: (1) лежит на карте — `cMitemObj` (наследник `cMan`, «племя» Magic Item), подбирается, когда юнит наступает на клетку (cProvince.c ~650); (2) при сборке мира (редактор, `FUN_081fb5b0`) `data/mitem.cfg` раскладывает предметы по картам (строки `<id> <x> <y> <провинция>`, 8 строк), (3) `data/hero.cfg` даёт героям по 2 предмета — в Prophecy всё это уже лежит в `init.dat` (✅ strace: файлы не открываются, `0-oracle/out/prophecy-files.txt`); (4) миссии (`cMission_Scroll`, `cMission_TwoRings`, `cMission_TheWall`) и `cBld_Ring`; (5) консоль `mitem <id>` создаёт предмет по `FUN_0820d1f0` в точке, вычисленной от смещения вида (`cProvinceShell.c`, ❓ у курсора / в центре экрана). Ювелир (`cJewelryBuilding`/`cBld_Goldsmith1`) предметы **не** делает — только драгоценности 📖.
- `cMI_RingPiece1/2`, `cMI_RingTogether` — сюжетные (кольцо из двух частей) 📖. `cVOMagicItemPanel` (из `cVOManPanel`) и `cVOMagicItemButton` — слоты предметов на панели человека 📖.

## Драгоценности
- Обычный ресурс, не магия 📖: делаются в ювелирной из золота/нефрита (`JEWEL_FROM_JADEANDGOLD=6`, `…ONLYGOLD=1`, `…ONLYJADE=1`), идут на постройки (пирамиды, школы…), церемонию High Priest, губернатора. На старте 450 ✅ (`prophecy.md`, п. 3).
- `cVOJewel`, `cVOJewelAmount` — счётчики на экране; `cDipJewelBox` — драгоценности в дипломатии (`cVODiplomacy.c`) 📖.

## Правка карты подсистем (game.magic)
По этому разбору перенесены из game.magic в `src/subsystems.py` (`GAME_EXPLICIT`) — не магия 📖: `cDipJewelBox` (дипломатия), `cVOJewel`, `cVOJewelAmount` (интерфейс ресурсов), `cRocket` (оружие `cMan_Dragonkiller`),
`cDragonBall`, `cDragonSplash` (атака юнита `cDragon`), `cAnimUFO` (используется `cBullet`), `cAsylum` (узел списка людей, `FUN_0805d1e0`; ❓ укрытие),
`cMagicPosition` (сценарий 6 Chronicles, `cMission_S6_1`, ключи `SCN_6M1_MAGIC*`), `cManaSlider` (сетевая игра).
`cLightningUFO` — общий эффект молнии (`cMI_Spears_of_Lightning`, `cMan`). `cUFO` — база всех «летающих» объектов, шире магии. `cPaletteSpell` — палитра эффекта, пользователь не найден ❓.

## Не разобрано
- Точная механика `Moon5`, `Stars5`, `Nature4`, `Soul5`, `Soul6`, `Stars6` (что делает «шанс 33 %», счётчик +0xe0).
- Нужны ли жрецы в пирамиде для маны; формула цены жертвы; единица времени `DAT_085a5884`/`DAT_085a588c`.
- Пирамида и автобой обращаются к племени игрока (`DAT_084c9610 + 0x2d`), а не к владельцу ❓ — как копят ману враги.
- Как предмет падает с убитого (создание `cMitemObj` через фабрику `FUN_08241fe0`).

## Что проверить в эталоне
1. 📖 Цена заклинания: `mannaking 100 moon`, выбрать Moon-жреца, применить Anger of the Moon на врага → в кувшине Moon 75 (−25 после концентрации). При `mannaking 10 moon` — сообщение «You do not have enough mana…», заклинание отменено.
2. 📖 Приток маны: поставить малую пирамиду (`building …`), подождать 2 игровых дня (High — 1) → +1 к мане её сферы.
3. 📖 Статистика: применить два заклинания, `myspell` → строки `Spell:… Cnt:2 All:<сумма маны>`.
4. 📖 Предметы: `mitem 15` → у курсора Axe of Nature; провести на него воина → предмет в слоте панели, атака +20, HP +50 (`maninfo`).
