# Этап 31 — дополнения к таблицам панелей

Те же таблицы, что `stages/14-panels/out/panels.md` (§4 — места расчётных чисел); сторож `port/tests/panels-doc.test.ts`
читает эти файлы вместе. Разделы по кускам.

## Кусок А — подсказки кнопок заклинаний и предметов

### §4 Места расчётных чисел (дополнение)
| Место | Где на экране | Что в оригинале | Наполнит | Объявлено |
|---|---|---|---|---|
| `man.spellCost.0` … `man.spellCost.5` | cVOSpellPanel: цена в подсказке кнопки заклинания i («%s - %d mana - %s») | SpellPanel_Build 0x80d14c0: *_MannaCost selap по сфере и кнопке | этап 9 (`app/magic-values.ts` `spellPanelCost`, этап 31) | `province/man-extra.ts` |
| `man.charinfoName` | портрет одного: имя в подсказке «%s - Click here…» | FUN_080c6810: общий буфер DAT_085a5c60 — имя последнего выделенного одного / наведённого | этап 6 (`app/charinfo.ts`, `app/session.ts`, этап 31) | `province/man-extra.ts` |
