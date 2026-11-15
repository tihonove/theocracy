# Модуль магии — как добавить заклинание

Источник поведения — `stages/9-magic/out/mechanics.md` (§1 объект `cSpell`, §2 жрец, §7 классы), формы областей —
`areas.md`, ошибки оригинала (повторять!) — `original-bugs.md`, записи эталона — `out/records/spells.json`.

## Как устроено
- **Жрец** (приказ, подход, анимация `doing 7`, событие 8 → `Spell_Finish`, охрана/автоцель кнопкой 0, смерть) — в модуле
  боя: `src/combat/cast.ts`. Магия о нём не знает.
- **Объект заклинания** — `ActiveSpell` (`base.ts`), живёт в `Province.magic.spells`; в `ufoList` боя (шаг 11 кадра,
  вперемешку со снарядами) лежит только его номер. Бой зовёт магию через шов ядра `SpellCaster` (`cast.ts spellCaster`):
  `create` (vslot29 + проверка маны) → `insert` → `finish` (Spell_Finish) → `process` каждый кадр (cSpell::Process) →
  удаление (`destroy`: деструктор класса, статистика). Магия трогает людей только через `SpellBody` (тело — у боя).
- Кадр: `process` сам делает «жрец-призрак → отмена», `startX/Y := пиксель жреца`, `frame += 1`, затем зовёт `tick` класса.

## Добавить класс
1. Файл `spells/<имя>.ts`, экспорт `const <Имя>: SpellClass`:
   - `sprite` — файл `data/spell/<имя>` без расширения (рамки кадров и `animFrames` — `sprites.gen.ts`), `null` — нет;
   - `aim` — вариант конструктора базы: `'man'` (цель-человек), `'point'` (точка: `targetX/Y`, `dirX/Y`), `'none'`;
   - `init?(sp, w)` — конструктор класса (свои поля в `sp.data`, ГСЧ — `rndScaled(w.rng, …)` в порядке оригинала,
     отмена — `sp.cancelled = true`);
   - `tick(sp, w)` — vslot8 по фазам (`PHASE.finished` — первый вызов после Spell_Finish; `sp.frame` уже +1); `true` — удалить;
   - `destroy?(sp, w)` — снять эффекты/убить призванных (зовётся при любом удалении, в т. ч. отмене и выходе из провинции).
2. Зарегистрировать в `spells/index.ts` (`SPELL_CLASSES[номер]`). Номер = сфера·6 + № + 1 (Vampire 31/32, ChPriest 33).
3. Числа — только `w.P.<Ключ>` (selap); числа кода — именованная константа с `// число: <адрес/почему>`; ❓ — в комментарии.
4. Тест `tests/magic-<сфера>.test.ts` со ссылкой на адрес и раздел mechanics.md; ошибки оригинала — отдельным тестом.

## Помощники
- `base.ts`: `PHASE`, `setPhase`, `endConc` (EndConc: start = pos = пиксель жреца, снять оглушение), `casterOf`, `liveTarget`
  (призрак → `target := 0`), `hit(sp, w, m, d)` (Man_TakeSpellHit + `totalDamage`), `hitCell(x, y, d, skipCaster)`,
  `hitNeighbours(cx, cy, d)` (8 соседей по таблице чётности), `hitFrame(px, py, frame, d, dy)` (прямоугольник рамки кадра,
  без жреца), `targetCell`, групповые `groupTargetInit` / `groupTick(end, apply)` / `applyGroup` / `removeGroup`, призыв
  `spiralStart` + `findFreeCell` (Spell_FindFreeCell), поля `num(sp, k)` / `arr(sp, k)`.
- `geometry.ts`: `cellPix`, `cellOf`, `NB` / `nb(y, d)`, `manPix(m, body)` (со сдвигом идущего), `walkOffset`, `vecLen`,
  `rectCells`, `frameCells`, `spriteFrames(name)`.
- `men.ts`: `leaderOf`, `inferiorsOf`, `alive`, `manByIndex`, `DOING_DYING` / `DOING_GHOST`.
- Тело `w.body` (`core/seams.ts SpellBody`): `man`, `at`, `spellHit`, `addBonus`, `addMeleeRes`/`addMissileRes`/`setMagicRes`,
  `blind`, `stun`, `clearStun`, `addHideTime`, `createMan`, `setDoing`, `die`, `currentSpell`, `detach`, `lookAll` (осмотр
  тип 9 — Stars5/Soul6/Nature4: маска племён, край сетки, цена в сервер осмотра; клетку центра не обходит), `vision`,
  `mapCell` (байт клетки карты под клеткой людей — Stars3).
- Тесты: `tests/lib/magic.ts` — `arena()` (поле с настоящими боем и магией), `priestAt`, `rig` + `make` + `runSpell`
  (объект без жреца, `rig.cells` — клетки, запрошенные телом по кадрам: проверка формы области), `spellHits`.
- Образцы: точка и рамка — `sun3.ts`, `sun6.ts`; ГСЧ в конструкторе — `sun5.ts`; групповое — `sun4.ts`/`moon4.ts`;
  частицы с общим таймером — `moon3.ts`; призыв — `moon6.ts`; эффект на жреце с деструктором — `moon2.ts`.
