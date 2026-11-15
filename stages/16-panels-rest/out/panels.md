# Этап 16 — дополнения к перечню панелей этапа 14

Те же таблицы, что `stages/14-panels/out/panels.md` (§2 — панели, §3 — команды, §4 — места чисел); сторож
`port/tests/panels-doc.test.ts` читает оба файла вместе. Разделы по кускам.

## А. Особые постройки и пирамиды (критерий 3)

### §2.4 Подпанели (дополнение)
| Класс (подпанель) | Постройки | Источник | Что рисуется | Кнопки → команда |
|---|---|---|---|---|
| cVOBldPyramid (дополнено) | пирамиды | 0x80efe60, vslot6 0x80f0660, vslot2 0x80f1320, Notify 0x80f1270 | + число рабов cVOAdjustableNumber (0x62, 0x18c; FUN_080ffa80: mker1, «%d» в x + 0x1d, kk31 / kk32) — место `bld.pyramid.slaves`; подсказка Ceremony — место `bld.pyramid.ceremonyHelp` (`button.help`) | kk31 / kk32 (сообщения 0 / 1) → `educationCount` |
| cVOBldMen — панель людей постройки | emp пирамиды (0xd9); палатка Tent — сама | FUN_080f5020, FUN_080f6200, FUN_080f5ef0, vslot1 0x80f57f0, Notify 0x80f64d0, cVOBldPanel::Notify 0x80fab50 | bembk, фоны рядов sz<племя>, значки каст 3×3 в порядке +0x70, числа | epm (0xc6 + место) → `manLeave`; emv (0xea) — назад; next (0xda) — страница; tkhg (0xdb) → `leaveBuilding` и назад |
| cVOBldScroll, cVOBldMonsta | Scroll (0x2e), Monsta (0x2d) | 0x80f4f80, 0x80f4fd0 (vslot1/vslot2 пустые, vslot6 = cVOBldSuper::vslot6) | ничего своего — кнопки базы рисует cVOBldSuper | как у cVOBldSuper |
| cVOBldSacrifice | — | FUN_080f6890, FUN_080f8060 | в дерево cVOBldPanel не вставляется — у оригинала не видна; у порта нет | — |

### §3 Команды (дополнение)
| Команда | Поля | Кто шлёт (кнопка) | Исполнит | Тест (щелчок → команда в такте) |
|---|---|---|---|---|
| `educationCount` | tribe, province, building, delta (±1) | пирамида: стрелки числа рабов kk31 / kk32 (cVOAdjustableNumber, сообщения 0 / 1 → Inc/DecEducationCount FUN_081b92d0 / FUN_081b93c0) | экономика, этап 7 (исполнитель добавлен этапом 16: `stepEducationCount`) | `tests/panels-special.test.ts` «стрелки числа рабов → educationCount» |
| `manLeave` | tribe, province, men, flag | cVOBldMen: «выгнать» epm (0xc6 + место; труба 8 + 0x1b → FUN_080a8b60(man, 1)) — первый внутри с кастой места | бой, этап 8 (`port/src/combat/orders.ts`) | `tests/panels-special.test.ts` «стрелки числа рабов → educationCount; emp → cVOBldMen; «выгнать» → manLeave» |

### §4 Места расчётных чисел (дополнение)
| Место | Где на экране | Что в оригинале | Наполнит | Объявлено |
|---|---|---|---|---|
| `bld.pyramid.slaves` | cVOBldPyramid: число рабов «Educate» | School_SlavesNeeded 0x81b9420 (vslot2 0x80f1320) | этап 7 (`app/economy-values.ts`, этап 16) | `province/bld-other.ts` |
| `bld.pyramid.ceremonyHelp` | cVOBldPyramid: подсказка кнопки Ceremony | vslot6 0x80f0660: HTLE_GT_Bld_CeremonyB / _NoPriest / _NoXP / _NoJewel | этап 9 (`app/magic-values.ts`, этап 16) | `province/bld-other.ts` |
