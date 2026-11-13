# Этап 8 — допущения

Всё, что взято с пометкой ❓ или не сверено с эталоном. Перечень «❓ в коде» ниже генерируется (`npm run gen:assumptions`);
разбор и решения — менеджер этапа (журнал `STAGE.md`).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/combat/damage.ts` — `*  заклинателю (int)(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100.0) (= 0) 📖. Без заклинателя проверка «враг» не делается ❓`
- `port/src/combat/fighter.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение. Источники — stages/4-balance/out/balance/combat.md, heroes-items.md.`
- `port/src/combat/fighter.ts` — `/** Состояние магического предмета вне сохранения (cMagicItem +0xc счётчик кадров, +0x18 «каждый второй»; начальное 0 ❓). */`
- `port/src/combat/fighter.ts` — `*  0x8095690 обнуляет таймеры) 📖, tireCounter 0, vision = обзор касты ❓. */`
- `port/src/combat/fighter.ts` — `/** +0xc8 оглушение, +0xca ослепление, +0xcc «страх» ❓ смысл (кадры). */`
- `port/src/combat/fighter.ts` — `/** +0xe8 «в лесу» ❓ имя (FUN_080adb60: ставит и hideTime = 1). */`
- `port/src/combat/fighter.ts` — `/** Man_SetFear 0x8098d30: таймер +0xcc := n, если он 0 (Bone Horn) 📖; что он запрещает — ❓ (в поведение не превращаем). */`
- `port/src/combat/formulas.ts` — `// 0x80a0c60 по objdump (таблицы переходов 0x8317100, 0x8317168 из .rodata). Пометки: 📖 код, ❓ предположение.`
- `port/src/combat/formulas.ts` — `*  ST < 0 или maxSt < 0 — 10000 📖. maxSt = 0 в коде — деление на 0 (не встречается ❓, здесь — как ST = 0). */`
- `port/src/combat/formulas.ts` — `*  cMan::Process не убывают ❓ — здесь не трогаются. */`
- `port/src/combat/formulas.ts` — `*  convertTimer = 0 ❓, здесь — да) / прочих 2; без флага — глобальная 'lookRange' (0x85a5870, что пишет — ❓). Итог —`
- `port/src/combat/items.ts` — `*  строки), люди в радиусе (cLookAroundInterface FUN_08065e10; порядок обхода — как в оригинале ❓), направление от`
- `port/src/combat/items.ts` — `/** MG Mask of GOD: свой урон ×10, урон по владельцу (любой) 0 ❓ отладочный. */`
- `port/src/combat/items.ts` — `*  начальный флаг 0 ❓). */`
- `port/src/combat/items.ts` — `*  ❓ не разобрано, урон не меняет). */`
- `port/src/combat/items.ts` — `*  счётчик 0. Смысл fearTimer — ❓. */`
- `port/src/combat/items.ts` — `/** Надет (cMagicItem +2 equipped; в сохранении — MagicItem.flag ❓ соответствие). */`
<!-- ❓ в коде: конец -->
