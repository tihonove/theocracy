# Герои и магические предметы

Пометки: ✅ эталон / 📖 по коду / ❓ догадка. Код — `cHero.c`, `cMI_*.c`, `cMagicItem.c`, `_other/081f0000-081fffff.c`,
фабрика предметов `MagicItem_Create` 0x820d1f0. Имена — `english.sdb` (`manname_hero<N>`, `mandesc_hero<N>`, `MI_<код>`,
`DESC_MI_<код>`). Числа — `selap.txt` (`effective`). Общая механика урона — `combat.md`.

## Коротко
- Герой = один из трёх классов (`cMan_Swordsman_Hero` 33, `cMan_Spearman_Hero` 34, `cMan_Archer_Hero` 35) + номер героя
  1…19 (`cHero+0x27c`). Номер задаёт **прибавки** `HERO<N>_MOD_HP/ST/ATT/DEF` (в `bonusHp/St/Att/Def`, к максимуму), иммунитет к
  одной сфере и особое свойство (`cHero::SetHeroId` 0x80b23d0) 📖.
- Предмет — до 2 на человека. 5 «крючков» предмета 📖: `Equip`/`Unequip` (прибавки к характеристикам), `Tick` (каждый кадр
  в `cMan::Process`), `ModifyDamageDealt(цель, вид, d)` (свой удар), `ModifyDamageTaken(атакующий, вид, d)` (по владельцу);
  вид удара: 0 ближний, 1 снаряд, 2 заклинание.
- Сокращения `[Mitem]` в `selap.txt` = код предмета из `english.sdb` (`MI_<код>`) + `_ATT/_DEF/_HP/_TIME/_RANGE/…`:
  `MH` Mask of the Snake, `SWMB` Stark Blade и т. д. (таблица ниже). Имя класса в коде часто старое (`cMI_Moon_Blade` = Stark Blade).

## 1. Герои (`cHero`)
Базовые записи классов (новичок = ветеран, этап 1): мечник-герой HP 250 / ST 20000 / ATT 77 / DEF 61, копейщик 230/18000/60/53,
лучник 210/17000/50/43. Прибавки ниже складываются с этим (потолки HP 300, ATT 200, DEF 90). Свойства — `cHero::SetHeroId`
0x80b23d0 (прибавки, иммунитеты), `cHero::ModifyDamageDealt` 0x80b27d0 (бонусы урона), `cHero::Regenerate` 0x80b2970,
`cHero::GetTerrainSpeed` 0x80b2ad0, `cMan_Archer_Hero::GetRange` 0x8255900 📖.

| № | имя | HP | ST | ATT | DEF | особое (код) | описание (sdb) |
|---|---|---|---|---|---|---|---|
| 1 | Shibiri | −50 | −1500 | +10 | +10 | Soul 100 %; отряд +`HERO1_TEAMREG_HP=2` HP каждому подчинённому раз в `HERO1_TEAMREG_FRAME=10` кадров; ×115 % по Jarakhi (общая ветка с № 2) | демон, лечит друзей |
| 2 | Kathapi | +25 | +1500 | +20 | +2 | удар по Jarakhi (№ 11) ×`HERO2_JARAKHI_HIT_PERCENT=115` % | враг Jarakhi |
| 3 | Toomoo | +25 | +3000 | +20 | +2 | Moon 100 %; ×120 % по жрецам Луны (`HERO3_MOONPRIEST_HIT_PERCENT`), каменным воинам (`…STONEW…`), Wonderbow (`…DRAGONK…`) | ранит жрецов и тварей |
| 4 | Shaloc | +25 | +3000 | −10 | +6 | — | «держит удар» |
| 5 | Kukurbuki | 0 | +3000 | +10 | +2 | Nature 100 %; +`HERO5_REG_HP=1` HP раз в `HERO5_REG_FRAME=1` кадр | лечит себя |
| 6 | Chimoki | +25 | 0 | −10 | +2 | сопротивление всем сферам `HERO6_MAGICRESISTANCE=90` % | частичный иммунитет к магии |
| 7 | Koloth | +50 | +4000 | +40 | −5 | +`HERO7_REG_HP=1` HP раз в `HERO7_REG_FRAME=1` кадр | |
| 8 | Akrisi | −25 | +1500 | +20 | +2 | Soul 100 % | |
| 9 | Umochi | 0 | −2000 | +10 | +6 | — | (описания нет) |
| 10 | Garkuna | +50 | +2000 | +25 | 0 | Nature 100 % | «ягуары его не ранят» — в коде не найдено ❓ |
| 11 | Jarakhi | 0 | +3000 | +10 | +6 | удар по Kathapi (№ 2) ×`HERO11_KATHAPI_HIT_PERCENT=115` % | ваш побратим |
| 12 | Turmoth | +50 | +2000 | +10 | +5 | обзор +`HERO12_VIS_MOD=4`, дальность +`HERO12_RANGE_MOD=4` | лучник |
| 13 | Vatlar | +50 | −4000 | +25 | +12 | Stars 100 % | |
| 14 | Pocotli | −25 | +4000 | +25 | +8 | Nature 100 %; ×150 % по ягуарам и жрецам Природы (`HERO14_*_HIT_PERCENT`) | |
| 15 | Fakhuma | +50 | +2000 | +25 | 0 | ×`HERO15_SWORDSMAN_ATT_PERCENT=200` % по мечникам; +`HERO15_REG_ST=8` ST раз в `HERO15_REG_FRAME=1` кадр | ненавидит мечников |
| 16 | HuorMuah | +50 | −4000 | +40 | 0 | — | |
| 17 | Skalaki | +50 | +1000 | +30 | +5 | скорость в лесу `HERO17_SPEEDPERCENT_IN_FOREST=250` % (вместо 60 %) | лесной лучник |
| 18 | Morhamum | +50 | 0 | +30 | −2 | Sun 100 %; ×`HERO18_PRIEST_HIT_PERCENT=250` % по любым жрецам (сфера ≠ 5) | охотник на жрецов |
| 19 | Tlechlal | +25 | 0 | +40 | +8 | — | |

- Бонус урона героя умножает урон после брони: `d = d·P/100` (вид удара любой — и удар, и снаряд, и заклинание) 📖.
- Иммунитет — `magicRes[сфера] = 100` (присвоение в `SetHeroId`) 📖. Пример: Shibiri (мечник) HP `250−50 = 200`, ATT `77+10 = 87` 📖.

## 2. Магические предметы (`cMagicItem`, id 1…50)
Классы: `Equip` = vslot1, `Unequip` = vslot2, `Tick` = vslot3, `ModifyDamageDealt` = vslot4, `ModifyDamageTaken` = vslot5 📖.
Прибавки идут в `bonusHp/St/Att/Def` (`Man_AddBonusHP/ATT/DEF`) или в обзор (`Man_AddVisionBonus`); ✅ `verified.md` I1, BI1
(Desert Lion Mask + Axe of Nature: HP/ATT/DEF мечника 170/60/45, с изменёнными ключами — 180/70/55). Длительности — кадры.

| id | код | имя (sdb) | класс | параметры (`selap`) | эффект (📖, если не сказано иное) |
|---|---|---|---|---|---|
| 1 | ML | Mask of the Brave | `cMI_Mask_of_Loyality` | — | эффекта в коде нет |
| 2 | MH | Mask of the Snake | `cMI_Mask_of_Hypnosis` | `MH_TIME_MIN/MAX=100/150`, `MH_RANGE=4` | раз в 10 кадров всем **не игрока** в радиусе 4: оглушение на 100…150 кадров (сравнение с племенем игрока, а не владельца ❓ ошибка) |
| 3 | MD | Mask of Death | `cMI_Mask_of_Death` | `MD_HP=4` | каждый кадр врагу в клетке перед владельцем −4 HP |
| 4 | ME | Mask of Eagle | `cMI_Mask_of_Eagle` | `ME_VRAD=4` | обзор +4 |
| 5 | MDL | Desert Lion Mask | `cMI_Mask_of_Desert_Lion` | `MDL_DEF=15` | DEF +15 |
| 6 | MP | Mask of Protection | `cMI_Mask_of_Protection` | — | ближний урон по владельцу = 0 |
| 7 | MG | Mask of GOD | `cMI_Mask_of_God` | — | свой урон ×10, урон по владельцу 0 (отладочный ❓) |
| 8 | SPT | Moon Shield | `cMI_Shield_of_Protection` | — | каждый второй ближний удар по владельцу = 0 |
| 9 | SI | Immortal Shield | `cMI_Shield_of_Immortal` | `SI_HP=300` | HP +300 (потолок HP 300) |
| 10 | SFW | Shield of Four Winds | `cMI_Shield_of_Four_Wind` | — | снаряды по владельцу = 0 |
| 11 | SFI | Shield of Reflection | `cMI_Shield_of_Fire` | `SF_HP_PERCENT=100` | ближний удар: атакующий теряет `d·100 %` HP (урон владельцу не снижается) |
| 12 | SLS | Shield of Lonely Star | `cMI_Shield_of_Lonely_Star` | `SLS_DEF=10` | DEF +10 |
| 13 | SGH | Ghost Shield | `cMI_Ghost_Shield` | `GS_ATT=10`, `GS_DEF=7` | ATT +10, DEF +7 |
| 14 | AF | Axe of Flame | `cMI_Axe_of_Flame` | `AF_ATT=60` | ATT +60 |
| 15 | AN | Axe of Nature | `cMI_Axe_of_Nature` | `AN_ATT=20`, `AN_HP=50` | ATT +20, HP +50 |
| 16 | AS | Shark Axe | `cMI_Shark_Axe` | `AS_ATT=20`, `AS_DEF=10` | ATT +20, DEF +10 |
| 17 | AD | Ray Axe | `cMI_Draxins_Axe` | `AD_ATT=20`, `AD_DEF=5` | ATT +20, DEF +5 |
| 18 | AW | Warrior's Axe | `cMI_Warriors_Axe` | `AW_ATT=25` | ATT +25 |
| 19 | AHC | Headcutter's Axe | `cMI_Head_Cutter_Axe` | `AHC_ATT=80`, `AHC_DEF=5` | ATT +80, DEF +5 |
| 20 | ASM | Stinning Mace | `cMI_Stunning_Mace` | `ASM_TIME_MIN/MAX=100/150` | при попадании цель оглушена на 100…150 кадров (случайно) |
| 21 | RD | Dragon Ring | `cMI_Dragon_Ring` | `DR_ATT=80` | ATT +80 |
| 22 | RR | Lizard Ring | `cMI_Ring_of_Revenge` | `RR_ATT=10`, `RR_HP=1` | ATT +10; +1 HP за кадр |
| 23 | RF | Salamander Ring | `cMI_Ring_of_Fire` | — | заклинания Солнца по владельцу = 0 |
| 24, 25 | RP1, RP2 | Ring Piece 1, 2 | `cMI_RingPiece1/2` | — | сюжетные, без боевого эффекта |
| 26 | RPT | Ring of Concordance | `cMI_RingTogether` | `RT_DEF=0` (в `.data` 500) | DEF +0 — в `selap` выключен |
| 27 | SL | Spears of Lightning | `cMI_Spears_of_Lightning` | `SL_ATT=50` | ATT +50 |
| 28 | SP | Spears of Thunder | `cMI_Spears_of_Piercing` | `SP_ATT=35` | ATT +35 |
| 29 | SM | Moonstone Spears | `cMI_Moonstone_Spears` | `SM_TIME=500` | при попадании оглушение 500 кадров |
| 30 | SJK | Jaguar Killer | `cMI_Jaguar_Killer` | `SJK_ATT=80` | ATT +80 |
| 31 | SF | Flame Spears | `cMI_Flame_Spears` | `SF_ATT=30` | ATT +30 |
| 32 | SG | Grappling Spears | `cMI_Grappling_Spears` | `SG_ATT=20`, `SG_DEF=8` | ATT +20, DEF +8 |
| 33 | BJ | Jade Bow | `cMI_Jade_Bow` | `BJ_ATT=25`, `BJ_JAGUAR_PERCENT=150`, `BJ_NATUREPRIEST_PERCENT=150` | ATT +25; снаряд по ягуару / жрецу Природы ×150 % |
| 34 | BS | Snake Bow | `cMI_Snake_Bow` | `BS_POISON=110` (≠0 — флаг) | при попадании — яд (−10 HP / 10 кадров) |
| 35 | BA | Vulture Bow | `cMI_Archers_Bow` | `BA_ATT=40` | ATT +40 |
| 36 | SWM | Sword of Might | `cMI_Sword_of_Might` | `SWM_ATT=30` | ATT +30 |
| 37 | SWHB | Daemon Blade | `cMI_Heavens_Blade` | `SWHB_HIT_PERCENT=30` | владелец лечится на `round(d·30 %)` своего урона |
| 38 | SWAB | Axitars Blade | `cMI_Axitars_Blade` | `SWAB_POISON=1` | при попадании — яд |
| 39 | SWMB | Stark Blade | `cMI_Moon_Blade` | `SWMB_ATT=20`, `SWMB_DEF=20` | ATT +20, DEF +20 |
| 40 | SWFB | Falcon Blade | `cMI_Falcon_Blade` | `SWFB_VRAD=4` | обзор +4 |
| 41 | SWNB | Night Blade | `cMI_Night_Blade` | `SWNB_ATT=20` | ATT +20 |
| 42 | SWDB | Blade of Death | `cMI_Blade_of_Death` | `SWDB_ATT=35`, `SWDB_DEF=15` | ATT +35, DEF +15 |
| 43 | ERL | Earring of Life | `cMI_Earring_of_Life` | `ERL_HP=1` | +1 HP за кадр |
| 44 | ERB | Earring of Balance | `cMI_Earring_of_Balance` | — | ближний урон по владельцу = 0 |
| 45 | ERS | Earring of Shielding | `cMI_Earring_of_Shielding` | `ERS_ATT=15`, `ERS_DEF=10` | ATT +15, DEF +10 |
| 46 | MEA | Warp Medallion | `cMI_Medalion_of_Antimagic` | — | сопротивление всем сферам := 100; при снятии := −100 (≡0, родное сопротивление касты теряется) |
| 47 | MSP | Symbol of Power | `cMI_Symbol_of_Power` | `MSYP_DEF=30` | DEF +30 |
| 48 | MSM | Symbol of Magic | `cMI_Symbol_of_Magic` | — | урон своими заклинаниями 0, заклинания по владельцу ½ |
| 49 | MPI | Polearm of Ice | `cMI_Polearm_of_Ice` | `MPI_ATT=25` | ATT +25 |
| 50 | MBH | Bone Horn | `cMI_Bone_Horn` | `MBH_TIME=500`, `MBH_RANGE=5` | раз в `min(MBH_TIME,10)=10` кадров всем не игрока в радиусе 5 в той же «области» `fearTimer := 500` (если 0) ❓ смысл |

- Расхождения `selap` с `.data` большие (`MDL_DEF` 250→15, `GS_DEF` 500→7, `RT_DEF` 500→0, `MH_TIME_*` 10/15→100/150):
  в `.data` — заглушки, работают значения файла 📖.
- Ограничения ношения (маска типов, «не для животных», «один предмет данного типа») — этап 1 (`magic.md`) 📖.
- `Tick` вызывается каждый кадр из `cMan::Process` (objdump 0x80a12f0) — `+1 HP за кадр` ≈ 30 HP/с при `--speed 1` ❓ (частота
  вызова `Process` для людей вне экрана не проверена).

## Не разобрано
- Как предмет падает с убитого (`cMitemObj`, фабрика 0x8241fe0) — не смотрел.
- `vslot6` предметов возвращает статическую запись (иконка/описание) — не разбирал.
- Смысл `fearTimer` (Bone Horn) и почему Mask of the Snake/Bone Horn сравнивают с племенем игрока, а не владельца.

## Что проверить в эталоне
1. **Герой.** Выделить героя Shibiri (если есть в Prophecy; иначе любого) — `maninfo`: HP max = 250 − 50 = 200, ATT 87, DEF 71
   (77+10, 61+10) для мечника-героя.
2. **Axe of Nature.** `mitem 15` у курсора, подобрать мечником: `maninfo` ATT 40→60, HP max 120→170.
3. **Immortal Shield.** `mitem 9` мечнику: HP max 120→300 (потолок 300).
4. **Shield of Four Winds.** `mitem 10` мечнику, по нему стреляет вражеский лучник — HP не падает.
5. **Earring of Life.** `mitem 43` раненому: HP растёт на ~1 за кадр (≈30/с при `--speed 1`).
