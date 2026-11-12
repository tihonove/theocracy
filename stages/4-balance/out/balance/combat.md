# Бой

Пометки: ✅ эталон / 📖 по коду / ❓ догадка. Код — читаемый псевдокод `work/4-balance/readable/theocracy.real/`
(`cMan.c`, `_other/08090000-0809ffff.c`, `cHero.c`, `cFormationLeader.c`, `cProvince.c`); тело `cMan::Process` 0x80a0c60
Ghidra обрезала — эта часть прочитана по objdump (`work/4-balance/theocracy.real.objdump`). Имена функций —
`names/functions.combat.tsv`, полей — `names/fields.combat.tsv`, смысл параметров — `balance/meaning.combat.tsv`.
Числа — `selap.txt` (колонка `effective` в `params.tsv`); константы без ключа — из `.data` (адрес указан).
Уже проверено этапом 1 и здесь не повторяется: урон без разброса (28 за удар), опыт = урон, рост максимумов от опыта
(`stages/1-code-map/out/verified.md`, п. 5–6).

## Коротко
- Бой — целиком в `cMan`; **случайности в уроне нет**: `урон = ATT·(100−DEF)/100`, дальше — поправки предметов, героя,
  командира и сопротивлений 📖 (✅ 28 за удар, этап 1).
- Время боя — **кадры провинции** (≈30 кадр/с при `--speed 1`, ≈12 при `--speed 0.4` ✅ этап 1). Все длительности
  в бою и заклинаниях ниже — в кадрах.
- Выносливость (ST) **не снижает** ATT и DEF (`ST_ATTACK_PERCENT = ST_DEFENSE_PERCENT = 100`) — она удлиняет перезарядку
  (до ×4 при ST=0) и ограничивает бег 📖.
- Опыт 0…1000: `+урон·XP_PER_HIT_HP(1)` за удар, `+XP_FOR_KILL(100)` за убийство, `+33 %` потраченной маны жрецу;
  урон заклинанием опыта не даёт (`SPELLHIT_TO_EXPERIENCE_PERCENT=0`) 📖. Уровней нет — максимумы растут линейно.
- **Броска на попадание нет**: удар и снаряд попадают всегда (снаряд — если цель жива при прилёте); в `Man_TakeMeleeHit`,
  `Man_TakeMissileHit`, `Man_TakeSpellHit`, `cMan::BloodThirst` 0x809dd30 и `Man_AttackStep` случайных чисел (`cRandom::Rnd`) нет;
  `Rnd` в `Man_TakeMeleeHit` — только случайный шаг ±4 клетки жертвы в Rest/Guard при ответе на удар 📖 (поиск `Rnd(` по `cMan.c`).
- Бегства и морали в тактическом бою нет 📖 (не найдено ни поля, ни параметра); есть «сдача» ИИ (`ai.md` этапа 1)
  и ответный удар (флаг `guard`).

## 1. Характеристики человека (`cMan`)
| поле | смысл | источник |
|---|---|---|
| `+0x40..+0x4c` int×4 `bonusHp`, `bonusSt`, `bonusAtt`, `bonusDef` | прибавка к максимумам HP, ST, ATT, DEF (предметы, герой, заклинания) | `Man_AddBonusHP/ATT/DEF` 0x8098dc0/e40/e80 📖 |
| `+0x50..+0x5c` int×4 `leadPctHp`, `leadPctSt`, `leadPctAtt`, `leadPctDef` | у командира: % для подчинённых (HP 100, ST 150, ATT 125, DEF 135) | `cFormationLeader` ctor 0x80ae850 📖 |
| `+0x60..+0x6c` int×4 `hp`, `st`, `att`, `def` | текущие HP, ST, ATT, DEF | `Man_RecalcStats` 0x80937f0 📖, `maninfo` ✅ |
| `+0x70..+0x7c` int×4 `maxHp`, `maxSt`, `maxAtt`, `maxDef` | максимумы HP, ST, ATT, DEF | там же |
| `+0x80` int `xp` | опыт 0…1000 | `Man_AddXP` 0x8098d70 📖, `maninfo` ✅ |
| `+0x86` byte `visionBase` | обзор касты (+ герой 12, предметы) | `Man_UpdateVision` 0x8093cd0 📖 |
| `+0x88` short[5] `magicRes` | сопротивление сферам Sun, Moon, Stars, Nature, Soul, % | `Man_TakeSpellHit` 0x8098180 📖 |
| `+0x92` byte `meleeRes` | защита от ближнего удара, % (Moon2) | `Man_TakeMeleeHit` 0x8097860 📖 |
| `+0x93` byte `missileRes` | защита от снарядов, % (Soul2) | `Man_TakeMissileHit` 0x8097c90 📖 |
| `+0xb0` byte `vision` | текущий обзор (в лесу × `VRADIUS_PERCENT_IN_FOREST`) | 0x8093cd0 📖 |
| `+0xb2` byte `tribe`, `+0xb3` byte `caste` | племя, каста (0…41, как в консоли `man`) | сверка с кастами 📖 |
| `+0xc` `leader`, `+0x10` список подчинённых | командир / отряд | `Hero` vslot53 📖 |
| `+0xc8` short `stunTimer`, `+0xca` `blindTimer`, `+0xcc` `fearTimer` ❓ | оглушение, ослепление, «страх» (кадры) | `Man_Stun` 0x8098bf0, `Man_Blind` 0x8098b70, `Man_SetFear` 0x8098d30 📖 |
| `+0xd0` ptr[2], `+0xd8` short | магические предметы (до 2), их число | `Man_TakeMeleeHit` 📖 |
| `+0xde` byte `poisoned`, `+0xdf` byte `poisonImmune` | яд | `Man_SetPoison` 0x8098c80 📖 |
| `+0xe0` int `hideTime`, `+0xe4` int `revealTime` | невидимость (Moon5, лес) и «засвет» после атаки (20 кадров) | `Man_IsHidden` 0x80adba0 📖 |
| `+0x104` int `mode` | режим (приказ): 0 Move, 1 MoveToBuilding, 3 PickUpMagicItem, 4 AttackPerson, 6 Rest, 7 Guard, 8 Patrol, 10 Follow, 11 Cast | отладочная печать «Mode», Fatal `cMan::Process` 📖 |
| `+0x108` int `status` | подсостояние режима (0xd стоит, 0x11…0x18 — атака BloodThirst) | «Status», `cMan::BloodThirst` 0x809dd30 📖 |
| `+0x11c` int `doing` | действие/анимация (1 идёт, 2 умирает, 10 призрак = мёртв; 9 — у призванных ❓) | «Doing»; везде «жив = hp>0 && doing∉{2,10}» 📖 |
| `+0x16a` byte | счётчик кадров до пересчёта ST (`TIRE_SPEED`) | objdump 0x80a1051 📖 |
| `+0x16b` byte `runBonus` | +50 % скорости при беге в атаку | `Man_UpdateSpeed` 0x80995f0 📖 |
| `+0x1a8` short `cooldown` | перезарядка атаки/заклинания (кадры) | 0x809dd30 📖 |
| `+0x1b8` byte `sphere` | сфера жреца (5 — не жрец) | `SpellPanel_Build` 0x80d14c0 📖 |

Запись касты (`cCasteProperties`, конструктор 0x80ae470, статический инициализатор каждого `cMan_*`) 📖:
`+0` каста, `+1` вектор «новичок» (HP, ST, ATT, DEF), `+0x11` «ветеран», `+0x28` мана за жертву, `+0x2c` мана за жертву
на 1000 опыта, `+0x30` обзор, `+0x34` скорость (≤250), `+0x35` byte[5] сопротивление магии. Два «неизвестных» поля
таблицы этапа 1 после «обзор/сопр.» — это мана жертвоприношения (`mana.md`).

## 2. Максимумы и рост от опыта — `Man_RecalcStats` 0x80937f0
Для каждой из 4 характеристик `i` (HP, ST, ATT, DEF) 📖 (✅ этап 1, п. 6):
```
maxX = (novice[X]·tribe.quality[X]/100 + (veteran[X]−novice[X])·xp/MAX_XP) · leader.leadPctX/100 + bonusX
maxX = min(maxX, CAP_X),   CAP_HP 300, CAP_ST 25000, CAP_ATT 200, CAP_DEF 90   (.data 0x84c861d…29)
        X ∈ {Hp, St, Att, Def};  novice/veteran — векторы свойств касты (+1 / +0x11), MAX_XP = 1000
```
- `tribe.quality` — вектор державы `cTribe+0x4c`, только если `gameInfo->isMultiplayer == 0` (одиночная игра); у игрока 100 % ✅.
- `leader.leadPctX` — `+0x50..+0x5c` командира (`Man_GetLeaderPct`; без командира — 100) (если человек в отряде и его каста не «лидер», `IS_LEADER_CASTE[caste]` 0x84c7740:
  лидеры — касты 10, 13, 29, 30, 33–37, 39) 📖.
- Текущие HP и ST при пересчёте сохраняют долю: `HP = HP_старое·max_новый/max_старый` (то же для ST) 📖.
- Текущие ATT/DEF: `att = maxAtt·(100−ST_ATTACK_PERCENT)·st/maxSt/100 + ST_ATTACK_PERCENT·maxAtt/100` (DEF так же с
  `ST_DEFENSE_PERCENT`); при `selap` 100/100 → `att = maxAtt`, `def = maxDef` 📖. Значение по умолчанию в `.data` — 0
  (без `selap.txt` ATT падал бы до 0 при ST=0).
- HP ≤ 0 → `Man_Die` (кроме касты 5 — заглушка: ей HP возвращается до максимума) 📖.

## 3. Удар, урон, защита
### Ближний бой — `Man_TakeMeleeHit(жертва, атакующий)` 0x8097860
```
d = ATT_атак·(100 − DEF_жертвы)/100                      (целочисленно)
d = item.ModifyDamageDealt(жертва, 0, d)   — по предметам атакующего (vslot4)
d = атакующий.vslot23(жертва, 0, d)        — у героя бонусы против каст (heroes-items.md)
d = командир_атакующего.vslot25(…)         — если атакующий не лидер (по умолчанию без изменений ❓)
d = item.ModifyDamageTaken(атак., 0, d)    — по предметам жертвы (vslot5)
d = жертва.vslot24(…); d = командир_жертвы.vslot26(…)
d = max(d,0) · (100 − meleeRes)/100;   HP −= d
```
затем атакующий `vslot27(d)` (вампиризм теней Stars6), опыт атакующему `d·XP_PER_HIT_HP`, при смерти жертвы
`+XP_FOR_KILL` 📖. Ответный удар — при флаге `guard` (0x84c76e2, консоль `guard on|off`, по умолчанию 1): жертва вне отряда
с командиром разворачивается к обидчику (`Man_CanRetaliate` 0x809d2b0) 📖.

### Снаряд — `Man_TakeMissileHit(жертва, снаряд, процент)` 0x8097c90
- Снаряд при пуске запоминает ATT стрелка с поправками (`+0x49`); если там −1, берётся живой ATT стрелка 📖.
- `d = ATT·(100−DEF)·процент/10000`, затем те же поправки (вид удара 1 = снаряд), `× (100 − missileRes)/100` 📖;
  ✅ `verified.md` K1: лучник (ATT 25) по мечнику (DEF 30) — 17, опыт лучника +17.
- Прямое попадание — процент 100; ядро пушки (`cBullet`, вид 0x10) бьёт по площади: 100 % / 50 % / 25 % по кольцам 0/1/2,
  только врагов (этап 1) 📖.
- Снаряд не промахивается, если цель жива при прилёте (этап 1) 📖. Скорости: `ARROW_SPEED=140`, `SPEAR_SPEED=110`,
  `BULLET_SPEED=180`, `ROCKET_SPEED=140` (единица ❓ — px/кадр·k) — пишутся в конструкторы `cArrow`/`cHeroArrow`,
  `cSpear`/`cHeroSpear`, `cBullet`, `cRocket` 📖.
- Дальность выстрела = `min(vslot12 касты, 3·vision)` (`Man_GetAttackRange` 0x80a6d20); у героя-лучника Turmoth
  (12) `+HERO12_RANGE_MOD=4` (`cMan_Archer_Hero::GetRange` 0x8255900) 📖.

### Заклинание — `Man_TakeSpellHit(жертва, заклинание, d)` 0x8098180
- Бьёт только врагов заклинателя (не своё племя, не союз 5, не племя 9 — предметы на карте, `cMitemObj`) 📖.
- `d = d·(100 − magicRes[сфера])/100` (сфера 5 — вампиры, без сопротивления), затем предметы/герой/командир
  (вид удара 2), `HP −= d` 📖. Опыт заклинателю `round(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100) = 0` 📖.
- Отрицательное `magicRes` считается 0 (это важно: Nature2/Soul2 по окончании пишут −70/−80, см. `spells.md`) 📖.

## 4. Перезарядка и выносливость
- После удара/выстрела: `cooldown += (ATTACK_DELAY_PERCENT_NULLSTAMINA − 100)·(100 − 100·ST/STmax)·cooldown/10000`
  (`cMan::BloodThirst` 0x809dd30, `Man_Defend` 0x809d3b0, `Man_AttackStep` 0x80a04b0, 0x80b1570) 📖. С `selap` 400:
  при полной ST — базовая перезарядка касты, при ST=0 — ×4. Базовые (`vslot8/9` касты): мечник 12, лучник 3,
  мушкетёр 20, пушка 40 кадров (этап 1) 📖.
- После заклинания перезарядка = `PRIEST_GUARD_DELAY=24` (жрецы, касты 0, 21–24), `VAMPIRE_GUARD_DELAY=40` (38),
  `VAMPIREKING_GUARD_DELAY=36` (39) (0x809dd30, 0x80a0c60) 📖.
- **Выносливость** (`cMan::Process` 0x80a0c60, разбор по objdump) — меняется раз в `TIRE_SPEED+1 = 2` кадра, только у бойцов
  (vslot2 «боец») и при флаге 0x84c76e3 📖. По `status` (`+0x108`, таблица переходов 0x8317100):

| состояние | изменение ST за шаг | нижняя граница |
|---|---|---|
| ходьба (0, 2, 14, 15, 18) | `WALK_STAMINA·(ST−T)/(STmax−T)` = −13 при полной ST, линейно до 0 | `T = STmax·MIN_WALK_STAMINA_PERCENT/100` (80 %) |
| бег к цели (4) | то же ×`(100+runBonus)/100` = ×1,5 | 80 % |
| покой (1, 3, 13, 16) | `+REST_STAMINA = +47` | — (до максимума) |
| удар (6, 11, 20) | `HIT_STAMINA = −33` | пока ST > `MIN_HIT_STAMINA_PERCENT` (50 %) |
| выстрел (8, 22) | `ARROW/SPEAR/BULLET/GUNBALL_SHOOT_STAMINA` = −8/−12/−10/−10 (по виду снаряда vslot10) | 50 % (`MIN_SHOOT_STAMINA_PERCENT`) |
| заклинание (23, 25) | `CAST_STAMINA = −22` | 25 % (`MIN_CAST_STAMINA_PERCENT`) |

  Значит, ходьбой ST не опускается ниже 80 %, ударами — ниже 50 %, заклинаниями — ниже 25 %; перезарядка при
  этом максимум ×(1 + 3·0,5) = ×2,5 у бойца, ×3,25 у жреца 📖. При выходе из здания/каравана ST ставится в 80 %
  (`Man_PlaceOnMap` 0x8095860) ❓.
- Бег: в атаку (`mode` +0x104 = 4 AttackPerson, `status` +0x108 = 4), если цель жива, ближе 11 клеток и `ST ≥ RUN_STAMINA_PERCENT(70)%` — скорость
  +50 % (`Man_UpdateSpeed` 0x80995f0) 📖.

## 5. Опыт и рост
- `Man_AddXP` 0x8098d70: `xp = min(xp + n, 1000)` (0x84c8639), затем `Man_RecalcStats` 📖.
- Источники: удар `d·XP_PER_HIT_HP(1)` (✅ этап 1), убийство `+XP_FOR_KILL(100)`, заклинание `+⌊MANA_TO_EXPERIENCE_PERCENT(33)·цена/100⌋`
  (`Spell_Finish` 0x8157ce0), попадание заклинанием `+0` 📖.
- Новичок → ветеран за 1000 опыта: мечник за ~36 ударов по 28 без убийств или ~10 убийств 📖.
- Верховный жрец: опыт ≥ `HIGHPRIEST_MINXP=1000` + церемония в High Pyramid (`mana.md`) 📖.

## 6. Командир и строй
- Командир (`cFormationLeader`: `cMan_Comm1`, `cMan_Cortes`, `cMan_MainKnight`, `cMan_MainMusketeer`, `cHero`) пишет в
  `leadPctHp/St/Att/Def` (+0x50…0x5c) проценты (100, `STAMINA_MUL_IN_FORMATION=150`, `ATTACK_MUL_IN_FORMATION=125`, `DEFENSE_MUL_IN_FORMATION=135`) 📖.
  У подчинённого (не лидера) `max = (…)·%/100`, затем потолки (DEF ≤ 90) 📖.
- Мечник-новичок в отряде: HP 120, ST 18000, ATT 50, DEF 40 (40,5 → 40) 📖.

## 7. Скорость, местность, обзор
- Скорость касты (≤250, «единиц за кадр») × местность: лес `SPEED_PERCENT_IN_FOREST=60`, болото `…SWAMP=40`, пустыня
  `…DESERT=75` (`Man_GetTerrainSpeed` 0x8099400; типы клеток 3/6/7); у героя Skalaki (17) в лесу
  `HERO17_SPEEDPERCENT_IN_FOREST=250` (`cHero::GetTerrainSpeed` 0x80b2ad0) 📖.
- Обзор `vision = min(visionBase, 20)` (0x84c8631), в лесу `×VRADIUS_PERCENT_IN_FOREST/100 = 40 %` (не меньше 1) 📖.
- Невидимость: `hideTime` (+0xe0) убывает на 1 за кадр; стоящий в лесу (клетка 3) не теряет её (держится на 1) —
  «засада» 📖. После атаки `revealTime = 20` кадров — виден 📖. Враг виден игроку, если не `Man_IsHidden` или его
  видит разведчик/свой рядом ❓ (`Man_IsVisibleToPlayer` 0x8099a30).

## 8. Яд, оглушение, ослепление
- Яд (`poisoned`, Snake Bow / Axitars Blade): каждые 10 кадров (по счётчику кадров) `HP −= POISONDAMAGE(10)`; лечит
  Nature5 📖. `poisonImmune` (+0xdf) снимает яд сразу — у героев/верховных жрецов/демонов ❓ (по описанию предметов).
- Оглушение (`stunTimer`): Stunning Mace `ASM_TIME_MIN…MAX = 100…150`, Moonstone Spears `SM_TIME=500`, Mask of
  Hypnosis 100…150, Stars5 — 15 кадров (повторно); человек останавливается (`Man_CmdStop` 0x80a8dd0) 📖.
- Ослепление (`blindTimer`): Sun5 `Sun5_BlindTime=240` 📖, что именно запрещает ❓.

## 9. Лечение в бою
- Своей регенерации у людей нет; лечат больница и еда (`economy`, `FUN_081db7e0`), Nature2/Nature5, предметы
  (Earring of Life, Lizard Ring) и герои Shibiri/Kukurbuki/Koloth (`heroes-items.md`) 📖.

## 10. Особые юниты
- Пушка (`cMan_Agyus`, ATT 170→210): ядро по площади (выше) 📖. Wonderbow (`cMan_Dragonkiller`) — ракета `cRocket` 📖.
- Урона по зданиям нет — `Man_Take*Hit` бьют только `cMan` (этап 1) 📖.
- Призванные (тени, каменные воины, ягуары) — `spells.md`. Ягуар без хозяина (`+0x20c`) или в другой провинции дичает:
  племя 8 (`cMan_Jaguar::FollowMaster` 0x823f5c0); держится не дальше `JAGUARMAXDISTANCE=15` от хозяина 📖.
- Хозяин ягуаров водит до `MOJAGUAR_INFERIORS=5`, погонщик лам — до `LAMADRIVER_INFERIORS=10` (остальные — 120)
  (`Man_MaxInferiors` 0x80acf90) 📖; лама несёт `LAMA_LOAD=20` (`cMan_Lama` vslot4/5) 📖.

## 11. Интерфейс
- Цвет числа на панели человека меняется при значении ниже `CRITICAL_*_PERCENT = 25 %` максимума
  (`cVOManInfo` ctor 0x80c5770) ❓ (по имени ключа и месту чтения).

## Не разобрано
- Единица скорости снарядов и людей (`*_SPEED` — пикселей за кадр ×k?) — не сверено.
- `vslot25/26` командира — по умолчанию пустые, переопределения у героев/капитанов не проверены.
- Точное действие `blindTimer`, `fearTimer` (Bone Horn) и режима 9.
- `Man_PlaceOnMap` 0x8095860 — когда именно ST ставится в 80 %.

## Что проверить в эталоне
Консоль: `man`, `maninfo`, `killtribe`, `guard on|off` (`stages/0-oracle/out/console.md`).
1. **Удар лучника.** `man archer 1 1` рядом со своим мечником (DEF 30): урон стрелы `25·70/100 = 17` (17,5 → 17), опыт
   лучника +17 за попадание.
2. **Опыт за убийство.** Свой мечник добивает врага: прибавка XP = урон последнего удара + 100 (например, 28 + 100).
3. **Ходьба и ST.** Мечник 12000 ST долго идёт (без боя): `maninfo` ST не ниже 9600 (80 %); стоит — растёт на 47 за 2 кадра.
4. **Удары и ST.** Затяжная рубка: ST мечника не ниже 6000 (50 %).
5. **Строй.** Мечник-новичок под командиром: `maninfo` ST 18000, ATT 50, DEF 40.
6. **Яд.** Предмет Snake Bow (`mitem` с id предмета) лучнику, выстрел по мечнику: HP падает на 10 каждые 10 кадров
   (≈30 HP/с при `--speed 1`).
