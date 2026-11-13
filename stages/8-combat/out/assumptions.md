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
- `port/src/combat/frame.ts` — `// осмотр) — точки расширения куска Д (хуки MoveHooks и пометки «кусок Д» ниже). Пометки: ✅ / 📖 / ❓.`
- `port/src/combat/frame.ts` — `quality: i => t[i]?.unkRect ?? [100, 100, 100, 100], // число: качество по умолчанию 100 % ❓ (племя без записи)`
- `port/src/combat/frame.ts` — `*  задан ключ цели goalKey) ❓ — у оригинала один автомат cMan, экономика — vslot52 в нём; приказ игрока работнику,`
- `port/src/combat/frame.ts` — `/** Подчинённый в Rest/0xd (cMan::Process 0x80a3c86…0x80a3fb3) 📖 — нестроевой вариант (строй — кусок Д ❓):`
- `port/src/combat/frame.ts` — `/** Rest 0x10 — точка у командира: trunc(Rnd·(2k+1) − k) по x и y, k = ⌊2√n⌋ ❓ (у оригинала 2√n в x87 без округления),`
- `port/src/combat/frame.ts` — `if (m.building) return; // в здании: режимы не идут (vslot51, FUN_081b4140 ❓) — кроме приказа «выйти»`
- `port/src/combat/frame.ts` — `const frame = s.screen.kind === 'province' ? s.screen.frames : 0; // VM_GetFrameCounter ❓ — кадры с входа`
- `port/src/combat/frame.ts` — `serviceQueue(g, c.p, c.building); // шаг 18: очередь путей (вся, ❓ решено без человека)`
- `port/src/combat/grid.ts` — `// порт строит их заново (кэш на кадр, занятость — по запросу). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/grid.ts` — `*  флаг 0x40 ставится по той же маске, поэтому совпадает, если в прямоугольник не заходит след соседней постройки ❓. */`
- `port/src/combat/items.ts` — `*  строки), люди в радиусе (cLookAroundInterface FUN_08065e10; порядок обхода — как в оригинале ❓), направление от`
- `port/src/combat/items.ts` — `/** MG Mask of GOD: свой урон ×10, урон по владельцу (любой) 0 ❓ отладочный. */`
- `port/src/combat/items.ts` — `*  начальный флаг 0 ❓). */`
- `port/src/combat/items.ts` — `*  ❓ не разобрано, урон не меняет). */`
- `port/src/combat/items.ts` — `*  счётчик 0. Смысл fearTimer — ❓. */`
- `port/src/combat/items.ts` — `/** Надет (cMagicItem +2 equipped; в сохранении — MagicItem.flag ❓ соответствие). */`
- `port/src/combat/move.ts` — `// FUN_0809c340. Скорость — Man_UpdateSpeed куска Б (formulas.ts). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/move.ts` — `/** Что движению нужно от кадра провинции (шов к бою, куску Д): «надо охранять» (FUN_080a0400 — в провинции враги ❓),`
- `port/src/combat/move.ts` — `/** Анимация касты по (shape, doing) — таблица anims.gen.ts; нет такого doing у касты — анимация стояния ❓. */`
- `port/src/combat/move.ts` — `*  не проверяются ❓. */`
- `port/src/combat/orders.ts` — `*  подчинённым тот же приказ в ту же клетку (ветка «нестроевой», 5.4; места строя — кусок Д ❓). */`
- `port/src/combat/orders.ts` — `for (const x of group) order(x, { ...u }); // нестроевой командир: тот же MoveTo подчинённым (5.4) ❓ строй — кусок Д`
- `port/src/combat/orders.ts` — `*  входа (x, y не обнуляются), FUN_08151160 (need 1, через постройки) ❓ — у оригинала FUN_081b4360 (места выхода типа;`
- `port/src/combat/orders.ts` — `*  trunc(21·Rnd) кадров (приказ остаётся ❓). */`
- `port/src/combat/orders.ts` — `if (m.building) mv.userCmd = { cmd: CMD.leave, flag: true }; // из здания — сначала выйти ❓ (оригинал: UI шлёт «выйти»)`
- `port/src/combat/requests.ts` — `// FUN_081534f0 в конце cProvince::Do. Порт: очередь обслуживается целиком каждый кадр ❓ — у оригинала квота 40000 и добор`
- `port/src/combat/requests.ts` — `/** FUN_081534f0: обслужить очередь (фаза 1 — жадные, фаза 2 — волна) 📖. Бюджет не учитывается ❓ (см. шапку). */`
- `port/src/combat/route.ts` — `// читается с конца: шаг = path[i] ^ 4 (как у оригинала). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/route.ts` — `const RING_MAX = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓`
- `port/src/combat/route.ts` — `dist[i] = passable(g.map[i]) ? FREE : BARRIER; // барьер — из текущего байта карты (FUN_08154340) ❓ см. §3.2`
- `port/src/combat/route.ts` — `const d = DIRS[py & 1][b & 7]; // число: & 7 — b = 8 у оригинала читает за таблицей ❓ (не встречается: b задан при py ≠ t.y)`
- `port/src/combat/route.ts` — `/** FUN_0814ffa0: точный поиск к постройке — блок 3w×3h с углом (3·bx + (~by&1), 3·by − 2) по следу 📖 (след — по флагам ❓). */`
<!-- ❓ в коде: конец -->
