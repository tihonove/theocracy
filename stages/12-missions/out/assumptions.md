# Этап 12 — допущения

Черновик куска В1 (ядро модуля миссий) — подробно в [`assumptions-V1.md`](assumptions-V1.md); итоговый документ этапа
собирает кусок Д. Ниже — перечень ❓ в коде (генерируется: `npm run gen:assumptions` в `port/`).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/missions/daily.ts` — `// TODO(В2): здания провинции 43 без флага bld+0xc & 2 → bld vslot +0xf4 (cBuilding::vslot59 0x81b8600 — руины ❓);`
- `port/src/missions/descr/base.ts` — `/** Province_ChangeOwner(prov, племя, флаг) — командой Realm (третий аргумент — флаг Province_TransferTribe ❓, не передаётся). */`
- `port/src/missions/descr/m01.ts` — `const LLAMA_LAIR = 0xc; // число: байт 0x865a76c = таблица[0xc] (Llama Lair ❓ по тексту)`
- `port/src/missions/descr/m02.ts` — `const JAGUAR_LAIR = 8; // число: байт 0x865a768 = таблица[8] (Jaguar Lair ❓)`
- `port/src/missions/descr/m07.ts` — `const ARMOURY = 6; // число: байт 0x865a766 = таблица[6] (Armoury ❓)`
- `port/src/missions/descr/m10.ts` — `// игрока сразу переносит в 38 ❓ (вход по требованию миссии, formulas §8 п. 12).`
- `port/src/missions/descr/m10.ts` — `setFlag(c.m, COMPLETE, RESULT.fail); // Finish не выполнится — текста нет ❓`
- `port/src/missions/descr/targets.ts` — `// TODO(В2): построить список в Start (поле флага карты у Building ❓ — unkC?) и снимать захваченные в Check. Пока списка`
- `port/src/missions/events.ts` — `*  data/mission/text/english/…), фон и накладка — data/mission/<имя>.raw ('' — не найдено ❓). mission 0 — не миссия`
- `port/src/missions/handler.ts` — `// stages/12-missions/out/formulas.md §1 (поля, номера), §3 (раскладка .tsg). Пометки: ✅ эталон / 📖 код / ❓ догадка.`
- `port/src/missions/people.ts` — `const DOING_DYING = 2, DOING_GHOST = 10; // число: значения doing +0x11c (2 — умирает ❓, 10 — призрак)`
- `port/src/missions/spain.ts` — `// TODO(В2/Г): FUN_081ed050(p) — лодка cPunt в провинции 15/25/32 (картинка провинции; puntChecked ❓)`
- `port/src/missions/windows.ts` — `// Имена — файлы data/mission/<имя>.raw. Ветки *_e1/*_f1 у М1, М2, М7 — тем же вызовом, что e0/f0 ❓. Текст —`
- `port/src/missions/windows.ts` — `mission05_text_s: ['n1', 'vs'], mission05_text_e: ['', ''], mission05_text_f: ['t1', 'vlb'], // e0 — фон не разобран ❓`
<!-- ❓ в коде: конец -->
