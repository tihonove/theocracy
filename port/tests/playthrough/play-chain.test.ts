// Сквозная партия ЦЕЛИКОМ в порте (критерий 7): одна партия своим состоянием, без подмены вехами эталона — от c1/before
// (1419/07/04, после действий c0) до 1424/07/08 (5 лет 4 суток), теми же командами, что эталон; на границах кусков — то
// же «сохранение → загрузка», что у эталона (saveGame → loadGame: ГСЧ (0, 42), члены отрядов в обратном порядке, Д-1).
// На каждой вехе эталона — control() против среза. Ожидаемые расхождения (каждое объяснено в тестах кусков и
// stages/13-playthrough/out/scenarios.md): состав людей 32 после боя (другой ГСЧ боя, c2) и всё, что из него следует в 32
// (номера, роды, запасы), «призраки» 32. Всё прочее — побитово (мана Звёзд после `date` — исправлена этапом 20, Р-2).
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, type GameEvent, type GameState } from '../../src/core/index.ts';
import { menOf } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playSave, playState, playWorld, runChunk, type RunResult } from './lib/play.ts';

const PROV = 32, HOME = 25, PRIEST = 275, SUN2 = 2; // число: провинции, жрец c3, Sun2
const reload = (s: GameState): GameState => loadGame(saveGame(s)); // Load эталона на границе куска

describe.skipIf(!hasPlay('c6', 'before.tsg'))('партия целиком: порт своим состоянием 5 лет', () => {
  it('c1 → c6: вехи против эталона — расхождения только известные', async () => {
    const runs: { chunk: string; r: RunResult }[] = [];
    const ev: GameEvent[] = [];
    let s = playState('c1', 'before.tsg');
    const w = await playWorld(s, [PROV, HOME]);
    // c1: поход
    runs.push({ chunk: 'c1', r: runChunk('c1', s, chunkRecord('c1').marks.at(-1)!.day, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: PROV }] } }) });
    // c2: подмостки эталона (армия 32 = 6) → вход → бой → выход; 3 суток
    s = reload(s);
    s.save.game.empireAI[1]!.provinces[PROV].army = 6; // число: та же правка, что у эталона (meta.json c2 edited)
    ev.push(...apply(s, [{ type: 'enterProvince', province: PROV }], w));
    ev.push(...frames(s, 6000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')).ev); // число: предел кадров
    ev.push(...frames(s, 60, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадры окна итогов
    runs.push({ chunk: 'c2', r: runChunk('c2', s, chunkRecord('c2').marks.at(-1)!.day, { from: 'before.tsg' }) });
    // c3: подмостки эталона (консоль: жрец Солнца, мана 100) → Realm; вход → Sun2 → выход
    s = reload(s);
    const priest = playSave('c3', 'prespell.tsg').game.realm.provinces.items[HOME].men.flatMap(l => menOf(l)).find(m => m.index === PRIEST)!;
    s.save.game.realm.provinces.items[HOME].men[0].singles.push(structuredClone(priest));
    s.save.game.tribes[0].mana = [100, 100, 100, 100, 100]; // число: `mannaking 100`
    ev.push(...apply(s, [{ type: 'enterProvince', province: HOME }], w), ...apply(s, [{ type: 'cast', tribe: 0, spell: SUN2, caster: PRIEST }], w));
    ev.push(...frames(s, 300, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадров заклинания
    expect(s.save.game.tribes[0].mana[0]).toBe(70); // число: 100 − 30
    // c4: год
    s = reload(s);
    runs.push({ chunk: 'c4', r: runChunk('c4', s, chunkRecord('c4').marks.at(-1)!.day, { from: 'before.tsg' }) });
    // c6: прыжки date
    s = reload(s);
    for (const m of chunkRecord('c6').marks.slice(1)) {
      if (/^j\d+\.tsg$/.test(m.file)) { s.save.game.realm.day = m.day; continue; }
      runs.push({ chunk: 'c6', r: runChunk('c6', s, m.day, { from: 'x' }) });
    }
    const all = runs.flatMap(({ chunk, r }) => r.marks.map(m => ({ at: `${chunk}/${m.file}`, diff: m.diff })));
    // известные: (1) провинция 32 — другой состав победителей боя (ГСЧ боя, c2) и призраки; (2) номера новорождённых в 25 —
    // следствие (1): новый человек берёт наименьший свободный номер (у эталона свободны №276, 284, 285 — призраки и Comm1
    // боя после Load, у порта №280, 281, 284 — сдавшиеся, умершие в его бою), число людей и касты 25 при этом равны.
    // Мана Звёзд после `date` (Р-2) — исправлена этапом 20 (magic/pyramid.ts: Δt без ограничения сутками кадра): не маскируется
    const known = (p: string) => /^player\.32\./.test(p) || /^player\.25\.indices\./.test(p);
    const unknown = all.flatMap(m => m.diff.filter(d => !known(d)).map(d => `${m.at} ${d}`));
    console.log(all.map(m => `${m.at}: ${m.diff.length} ${m.diff.slice(0, 4).join('; ')}`).join('\n'));
    expect(unknown).toEqual([]);
    expect(all.length).toBe(5 + 1 + 8 + 4); // число: вех: c1 t1…t4, arr; c2 won2; c4 m01…m07, y1; c6 4 отрезка
    expect(s.save.game.realm.day).toBe(519887); // число: 1424/07/08 — конец партии эталона
    expect(s.flow).toBe('playing');
    expect(s.save.game.missions.missions[0].flags.slice(0, 3)).toEqual([0, 1, 1]); // миссия 1 стартовала 1424/07/04
  }, 600000);
});
