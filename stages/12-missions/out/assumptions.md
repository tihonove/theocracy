# Этап 12 — допущения

Черновик куска В1 (ядро модуля миссий) — подробно в [`assumptions-V1.md`](assumptions-V1.md); итоговый документ этапа
собирает кусок Д. Ниже — перечень ❓ в коде (генерируется: `npm run gen:assumptions` в `port/`).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/missions/windows.ts` — `//     модальное (+0x6e) — провинция под ним стоит ❓ (у окна свой цикл не разобран; как у cVOBattleStat — стоит).`
- `port/src/app/missions/windows.ts` — `//     таймер запирает, а отпирает ли — по коду ❓ (formulas.md §7.1) — порт не запирает (окно и так останавливает кадры).`
- `port/src/missions/body.ts` — `// провинции (World.terrain); нет карты — сырая точка файла. Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/missions/body.ts` — `/** Точка карты → клетка людей: поиск свободной у точки (prov vslot +0x1c(…, 0xf) ❓ — тот же поиск, что у людей без места);`
- `port/src/missions/body.ts` — `*  людей при входе (FUN_081cd500) — порт разводит сразу (его расстановка при входе людей с местом не двигает) ❓. */`
- `port/src/missions/body.ts` — `*  модуля боя (combat/pickup.ts takeItem); миссия кладёт предмет НЕ надетым (flag 0) ❓ (assumptions-V1.md, раздел В2). */`
- `port/src/missions/body.ts` — `/** prov vslot +0xd8: предмет на землю у точки карты — cMitemObj (каста 5, племя 9) с предметом ❓ (как выпадение`
- `port/src/missions/daily.ts` — `*  70 % полной цены +0x15c) — полной цены в .tsg нет, needLeft не трогается ❓; люди внутри выходят); пещера (флаг 2)`
- `port/src/missions/daily.ts` — `if (!isOpen(s, PROV.dragon)) { // закрытая провинция: призраки без ссылок исчезают (Man_Vaporize) ❓ когда`
- `port/src/missions/descr/base.ts` — `/** Province_ChangeOwner(prov, племя, флаг) — командой Realm (третий аргумент — флаг Province_TransferTribe ❓, не передаётся). */`
- `port/src/missions/descr/m02.ts` — `const JAGUAR_LAIR = 8; // число: байт 0x865a768 = таблица[8] (Jaguar Lair ❓)`
- `port/src/missions/descr/m02.ts` — `// Man_Die + Man_Vaporize: живые одиночки касты 2 (ягуары ❓) племён 0…10, кроме 9 (списки одиночек +0x40bb0)`
- `port/src/missions/descr/m03.ts` — `const VISION_RANGE = 3; // число: дальность осмотра = 3·обзор (как cSpell::GetRange — база 3·обзор) ❓ замена тумана`
- `port/src/missions/descr/m03.ts` — `/** Видит ли игрок человека (Man_IsVisibleToPlayer == 2 — не видит). Тумана войны в порте нет ❓: «видим» — в пределах`
- `port/src/missions/descr/m04.ts` — `*  пустеет (люди — в точку входа) ❓. Возврат — число людей. */`
- `port/src/missions/descr/m06.ts` — `// Дракона (cDragon / cDragonBall: ИИ, урон, ГСЧ) в порте нет ❓ — миссия создаёт событие; цель (кольцо в пещеру), успех и`
- `port/src/missions/descr/m06.ts` — `*  забирается. Порт смотрит каждый Check, есть ли такой человек в здании (Man.building) ❓ (у оригинала — в момент входа). */`
- `port/src/missions/descr/m07.ts` — `const ARMOURY = 6; // число: байт 0x865a766 = таблица[6] (Armoury ❓)`
- `port/src/missions/descr/m08.ts` — `*  людей в здании (Man.building) ❓ (у оригинала — в момент входа). */`
- `port/src/missions/descr/m09.ts` — `// в порте (бой этапа 8 их не держит) ❓: событие`
- `port/src/missions/descr/m10.ts` — `// переносит в 38 ❓ (как автовход М3 ✅ С2)`
- `port/src/missions/descr/m10.ts` — `setFlag(c.m, COMPLETE, RESULT.fail); // Finish не выполнится — текста нет ❓`
- `port/src/missions/descr/m11.ts` — `*  (таблица prov+0x400bc ❓ — порт берёт клетки людей ±1 от центра; центр тайла (x, y) — (3x + (~y & 1), 3y), как особая`
- `port/src/missions/descr/m11.ts` — `*  клетка placemen.ts ❓). Тайл «открыт игроку» (tile+6 >> 4·игрок) — тумана в порте нет, считаются открытыми ❓. */`
- `port/src/missions/descr/m11.ts` — `*  М12 (живое поле 'tiles') и событием для вида ❓. */`
- `port/src/missions/descr/m11.ts` — `const a = c.live.sub.wallAnim; // cWallDestruct: тайлы — на 10-м кадре (порт считает кадры проверками ❓)`
- `port/src/missions/events.ts` — `*  data/mission/text/english/…), фон и накладка — data/mission/<имя>.raw ('' — не найдено ❓). mission 0 — не миссия`
- `port/src/missions/events.ts` — `*  в порте; событие для модуля боя/вида ❓. */`
- `port/src/missions/events.ts` — `*  в порте нет ❓ (assumptions-V1.md, раздел В2). */`
- `port/src/missions/events.ts` — `*  (walldestruct.sp0) после ключа, иначе сразу (Start М12). Карта провинции в порте статическая — тайлы меняет вид ❓. */`
- `port/src/missions/handler.ts` — `// stages/12-missions/out/formulas.md §1 (поля, номера), §3 (раскладка .tsg). Пометки: ✅ эталон / 📖 код / ❓ догадка.`
- `port/src/missions/mancfg.ts` — `/** Путь файла миссии N (sprintf «misi%03d.man» ❓ формат — по именам файлов игры). */`
- `port/src/missions/people.ts` — `const DOING_DYING = 2, DOING_GHOST = 10; // число: значения doing +0x11c (2 — умирает ❓, 10 — призрак)`
- `port/src/missions/spain.ts` — `// TODO(В2/Г): FUN_081ed050(p) — лодка cPunt в провинции 15/25/32 (картинка провинции; puntChecked ❓)`
- `port/src/missions/windows.ts` — `// Имена — файлы data/mission/<имя>.raw. Ветки *_e1/*_f1 у М1, М2, М7 — тем же вызовом, что e0/f0 ❓. Текст —`
- `port/src/view/missions/info.ts` — `/** Путь картинки по имени из события ('' — нет картинки ❓: не разобрано в коде). */`
- `port/src/view/missions/info.ts` — `/** Кадр окна миссии (cVOMissionInfo::vslot1). Нет картинки ('') — чёрный фон / без накладки ❓. */`
- `port/src/view/missions/info.ts` — `fill(f, 0); // нет фона — чёрный экран ❓`
<!-- ❓ в коде: конец -->
