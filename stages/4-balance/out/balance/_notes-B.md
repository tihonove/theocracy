# Заметки куска B

## cMan 0x80a0c60

`cMan::Process` (по строкам «cMan::Process : …»). Вызывается каждый кадр для человека. Тело — 0x80a0c60..0x80a6cbf
(с 0x80a6cc0 начинается следующая функция). Разобрано по objdump (`work/4-balance/theocracy.real.objdump`), таблицы
переходов прочитаны из `.rodata` самого бинарника. Всё ниже — 📖, если не помечено иначе.

**Что потеряла Ghidra.** В функции 15 таблиц переходов. Первую (статус → изменение ST) Ghidra склеила: case идут друг в друга
без аргументов, например `FUN_08098920(param_1)` для покоя без `REST_STAMINA`. Остальные таблицы восстановлены частично
(метки `switchD_…_caseD_…`), но по декомпиляции не видно, какому режиму какая таблица соответствует. Параметры баланса, которые
читает функция: `TIRE_SPEED`, `WALK/HIT/ARROW_SHOOT/SPEAR_SHOOT/BULLET_SHOOT/GUNBALL_SHOOT/CAST/REST_STAMINA`,
`MIN_WALK/HIT/SHOOT/CAST_STAMINA_PERCENT`, `ATTACK_DELAY_PERCENT_NULLSTAMINA` (5 мест), `POISONDAMAGE`,
`PRIEST/VAMPIRE/VAMPIREKING_GUARD_DELAY`. Всего 18 параметров, все из машинного кода.

### Порядок работы (поля — имена из `names/fields.Bman.tsv`)
1. `realMode == 0` → `puts("Man is in emu mode")`. Мёртвый (`doing == 10`) в одиночной игре возвращает «на него ещё ссылаются»
   (`manRefs[index] != 0`).
2. Живой: если `itemCount ≠ 0` и человек не лама (0x1c), не ягуар (2) и не боец (vslot 0x10), он роняет предметы (0x80a83b0).
3. **Выносливость.** Работает, если включён флаг `0x84c76e3` (консоль: «Men (don't) tire while do something», в `.data` = 1),
   человек — боец (vslot 0x10) и `tireCounter == 0`. Иначе `tireCounter−−`. После пересчёта `tireCounter := TIRE_SPEED`,
   поэтому ST меняется раз в `TIRE_SPEED+1` кадров. Таблица 0x8317100 по `status` (0..0x19):

   | status | что | изменение ST (через Man_AddStamina 0x8098920) |
   |---|---|---|
   | 0, 2, 0xe, 0xf, 0x12 | ходьба | если ST > T = maxSt·MIN_WALK_STAMINA_PERCENT/100: `(ST−T)·WALK_STAMINA/(maxSt−T)` |
   | 4 | ходьба в AttackPerson | то же × `(100 + runBonus)/100` |
   | 1, 3, 0xd, 0x10 | стоит / отдыхает | `+REST_STAMINA` |
   | 6, 0xb, 0x14 | удар | `HIT_STAMINA`, если ST > maxSt·MIN_HIT_STAMINA_PERCENT/100 |
   | 8, 0x16 | выстрел | по виду снаряда (vslot 0x30: 0 стрела, 1 копьё, 2 пуля, 3 ядро → `*_SHOOT_STAMINA`; 4 — Fatal «Void missile type for %s!»), если ST > MIN_SHOOT % |
   | 0x17, 0x19 | заклинание | `CAST_STAMINA`, если ST > MIN_CAST % |
   | 5, 7, 9, 0xa, 0xc, 0x11, 0x13, 0x15, 0x18 | — | без изменения |

   Таблица совпадает с `balance/combat.md` (разбор combat, сделанный независимо).
4. `hideTime−−`. Яд: `poisoned` — раз в 10 кадров `hp −= POISONDAMAGE` (бит 3 в `stateFlags` снят), иначе бит 3 стоит.
   Убывают `findRouteCounter`, `cooldown`, `unk_17f`; `attackers−−` раз в 100 кадров. `unk_122 := 0x14` при `doing == 1`,
   иначе убывает. `blindTimer−−` со звуком и блужданием (Man_BlindWander 0x80a7fa0).
5. Fatal «cMan : appeared after death», если `doing == 10 && appeared`. Обработка предметов (`items[0..1]`, vslot +0x14).
6. Анимация: при `doing == 1` `stepAcc += endFrame·speed/8` (×2 по `dir & 1`), каждые 100 — следующий кадр (`frame`,
   0x80a04b0), иначе кадр на каждом вызове. Пока кадр не последний, дальше не идём (выход 0x80a6b79).
7. Смерть: `doing == 2` или HP ≤ 0 → 0x809bf60 / Man_Vaporize. Живой: 0x809bf60(…, 0), vslot 0xd8, отложенная команда
   (Man_ProcessUserCommand 0x80a9260), блуждание при слепоте.
8. `attackTarget` и `target` сбрасываются (`manRefs−−`), если цель мертва (`doing == 10`) или не враг (своё племя,
   отношение 5 — союз, или племя 9). У `attackTarget` проверка пропускается в режиме 0xb (Cast): цель заклинания может быть
   своей.
9. **Режим** — таблица 0x8317190 по `mode` (0..0xb). Режим узнаётся по строке Fatal «Illegal man status in mode X» в конце
   его ветки:

   | mode | ветка | режим | допустимые status (таблица) |
   |---|---|---|---|
   | 0 | 0x80a1886 | Move | 0, 1, 9–0xb, 0xd, 0x11–0x18 (0x83171c0) |
   | 1 | 0x80a1a61 | MoveToBuilding | 2, 3, 9–0xb, 0xd, 0x11–0x18 (0x8317224) |
   | 2, 5 | — | нет обработки | — |
   | 3 | 0x80a1cb1 | PickUpMagicItem | 0, 1, 9–0xb, 0xd, 0x11–0x18 (0x8317280) |
   | 4 | 0x80a1fc7 | AttackPerson | 4–9, 0xa, 0xb, 0xd, 0x11–0x18 (0x83172e4) |
   | 6 | 0x80a3be7 | Rest | 9–0xb, 0xd, 0xf, 0x10, 0x11–0x18 (0x831738c) |
   | 7 | 0x80a49a4 | Guard | 4–9, 0xa, 0xb, 0xd, 0x11–0x18, 0x19 (0x83173cc) |
   | 8 | 0x80a5eb4 | Patrol | 0, 9–0xb, 0xd, 0x11–0x18 (0x83174c4) |
   | 9 | 0x80a62b0 | ❓ телепорт (строка «Teleport is unsuccessful», своей Fatal нет) | — |
   | 10 | 0x80a2851 | Follow | 4–0xb, 0xd, 0xe, 0xf, 0x10, 0x11–0x18 (0x8317338) |
   | 11 | 0x80a65c7 | Cast | 4, 9–0xb, 0xd, 0x19 (0x8317528) |

   Общие ветки статусов:
   - 9, 0xa, 0xb → `Man_Defend` (0x809d3b0). Если он вернул 0, `status := 1`.
   - 0x11–0x18 → vslot14 BloodThirst (0x809dd30). Если вернул 0, `status := 1`.
   - 0xd в Move/PickUp → Man_UpdateSpeed (0x80995f0); при `speed ≠ 0` `status := 0` (пошёл).
   - 0x19 (Guard, Cast) — конец заклинания: если нет флага 8 в `unk_123` и есть `spell`, вызывается 0x8157ce0(spell),
     затем `status := 0xd`. В Guard `cooldown` получает задержку по касте (таблица 0x8317424 по `caste`): жрецы
     (0, 0x15–0x18) — `PRIEST_GUARD_DELAY`, 0x26 — `VAMPIRE_GUARD_DELAY`, 0x27 — `VAMPIREKING_GUARD_DELAY`.
   - Перезарядка после удара (AttackPerson 0x80a25f7/0x80a27f6, Follow 0x80a3833/0x80a3ba6, Guard 0x80a5dbe):
     `cooldown += (ATTACK_DELAY_PERCENT_NULLSTAMINA − 100)·(100 − 100·ST/maxSt)·cooldown/10000`, при нулевом `cooldown` — 10000
     (0x80a5df0) ❓ условие.
10. Таблица 0x8317628 (0x80a6da1) относится уже к следующей функции 0x80a6d20 (Man_GetAttackRange): дальность по касте.

Что не разобрано: подробные ветки каждого статуса внутри режимов (ходьба по `route`, вход в здание, подбор предмета).
Ghidra их показывает; по меткам `switchD_080a1895_caseD_*` и таблице выше их можно сопоставить со статусами.
