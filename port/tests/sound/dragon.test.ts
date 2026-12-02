// Звуки дракона М6 (этап 21, вход — этап 23: stages/23-mechanics/out/dragon.md §6). cDragon::vslot2 0x8178810 📖:
// Play с громкостью по месту (FUN_081a3030 → FUN_08178d80 → FUN_081a2900, делитель DAT_084c975a = 1) — 0x1d dattack.wav в начале
// захода (none → show, 0x081789a1) и ухода (fly → hide, 0x08178bc8), 0x1e dragon.wav в начале атаки (0x08178b64), 0x1f ddeath.wav
// при смерти (0x08178875); громкость каждый кадр (FUN_081a30e0, 0x08178d3c): show — 0x1d (ветка 0x08178acd), hide и die — 0x1f
// (0x08178d35); в кадре смены состояния громкость не ставится, в кадре смерти — ставится (vslot2 после Play проходит в case 4).
// Сверка с эталоном — С14 (`dragon-1`, tests/sound/scenarios.test.ts): строки дракона строка в строку.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { GameEvent, SoundListener } from '../../src/core/index.ts';
import { buildCatalog, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { openSession, type Session } from '../../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { REGISTRY } from '../../src/registry.ts';
import { openSoundLab } from '../../src/app/sound-lab.ts';
import { originalSound, type Sound, type SoundLogLine } from '../../src/sound/index.ts';
import { positional } from '../../src/sound/formulas.ts';
import { CALLS, EVENT_FILES, POSITIONAL } from '../../src/sound/table.gen.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV = 43; // число: провинция М6
/** Камера ближнего вида над путём дракона dragon-m6 (своё для показа): заход из (2483,1573), атака у (2923,1847). До этапа 51
 * путь был другой — заход (3565,2247), атака (3125,1973), камера (2950,1827): в провинции 0x2b при нерешённых миссиях
 * FUN_081d7e40 считает врага (FUN_0820f240 == 0) → бой с первого кадра → Man_GoToWork, люди идут иначе, и дракон заходит
 * на них с другой стороны (stages/51-verify-tails-2/out/part-r-frame.md, «Доработка: звук дракона»). */
const CAM: SoundListener = { view: 0, x: 2303, y: 1437, w: 800, h: 546 }; // число: камера и окно 800×546 (центр (2703,1710) — между заходом и атакой)
const DATTACK = 'data/sounds/events/dattack.wav', DRAGON = 'data/sounds/events/dragon.wav', DDEATH = 'data/sounds/events/ddeath.wav';
const vol = (x: number, y: number) => positional(x, y, POSITIONAL.dragon, CAM);

interface Step { tick: number; events: GameEvent[]; lines: SoundLogLine[]; dragon: { x: number; y: number; state: number } | null }

/** Партия адреса (бой и миссии — оригинала), звук — модуль этапа с камерой CAM; n тактов: события, строки журнала, дракон. */
async function run(q: string, n: number): Promise<{ s: Session; snd: Sound; steps: Step[] }> {
  const snd = originalSound({ keepLog: Number.MAX_SAFE_INTEGER });
  const s = await openSession(cat, src, parseAddress(`${q}&t=0`), { ...REGISTRY, sound: { original: () => snd } });
  s.runner.listener = () => CAM;
  const steps: Step[] = [];
  for (let i = 0; i < n; i++) {
    const at = snd.log.length;
    const events = s.step();
    const u = s.state.save.game.realm.provinces.items[PROV].combat?.ufos?.find(x => 'kind' in x && x.kind === 'dragon');
    steps.push({ tick: i, events, lines: snd.log.slice(at), dragon: u && 'state' in u ? { x: u.x, y: u.y, state: u.state } : null });
  }
  return { s, snd, steps };
}
const M6 = (id: string) => `view=sound&state=built/${id}&modules=combat=original,missions=original,sound=original&cmd=enterProvince:province=43`;
const dragonEv = (st: Step, a: string) => st.events.find((e): e is Extract<GameEvent, { type: 'dragon' }> => e.type === 'dragon' && e.action === a);

describe('таблица: дракон (annotations.tsv → sound-table.json → table.gen.ts)', () => {
  const files = (k: string) => (CALLS[k] ?? []).map(c => `${c.op} ${EVENT_FILES[c.index]}`);
  it('Play по месту: show/hide — dattack (0x081789a1, 0x08178bc8), attack — dragon (0x08178b64), die — ddeath (0x08178875)', () => {
    expect(files('dragon:show')).toEqual([`playVolume ${DATTACK}`]);
    expect(files('dragon:hide')).toEqual([`playVolume ${DATTACK}`]);
    expect(files('dragon:attack')).toEqual([`playVolume ${DRAGON}`]);
    expect(files('dragon:die')).toEqual([`playVolume ${DDEATH}`]);
  });
  it('громкость каждый кадр (0x08178d3c): ветка show — 0x1d dattack (push 0x08178acd), hide|die — 0x1f ddeath (push 0x08178d35)', () => {
    expect(files('dragon:vol:show')).toEqual([`setVolume ${DATTACK}`]);
    expect(files('dragon:vol:hide|die')).toEqual([`setVolume ${DDEATH}`]);
  });
  it('делитель дракона — 1 (DAT_084c975a, FUN_08178d80)', () => expect(POSITIONAL.dragon).toBe(1));
  it('сэмпл события порта (поле sound этапа 23) = сэмпл таблицы', () => {
    for (const [a, f] of [['show', 'dattack'], ['hide', 'dattack'], ['attack', 'dragon'], ['die', 'ddeath']] as const)
      expect(EVENT_FILES[CALLS[`dragon:${a}`]![0].index]).toBe(`data/sounds/events/${f}.wav`);
  });
});

describe('дракон на настоящем бое (dragon-m6, камера над путём)', () => {
  it('заход: play dattack по месту события; каждый кадр show — громкость по месту дракона; в кадрах смены — нет', async () => {
    const { steps } = await run(M6('dragon-m6'), 60); // число: тактов — заход и начало полёта
    const iShow = steps.findIndex(st => dragonEv(st, 'show'));
    const iFly = steps.findIndex(st => dragonEv(st, 'fly'));
    expect(iShow).toBeGreaterThanOrEqual(0);
    expect(iFly).toBeGreaterThan(iShow + 5); // число: show длится кадры анимации
    const e = dragonEv(steps[iShow], 'show')!;
    expect(e.sound).toBe('dattack');
    const play = steps[iShow].lines.filter(l => l.ev === 'play' && l.file === DATTACK);
    expect(play).toHaveLength(1);
    expect({ L: play[0].L, R: play[0].R }).toEqual(vol(e.x, e.y));
    expect(play[0]!.L! + play[0]!.R!).toBeGreaterThan(0);
    expect(steps[iShow].lines.some(l => l.ev === 'vol')).toBe(false); // кадр смены: громкость не ставится
    let prev = vol(e.x, e.y), n = 0;
    for (let i = iShow + 1; i < iFly; i++) { // кадры show: громкость = по месту дракона после шага (журнал — только при смене)
      const d = steps[i].dragon!, v = vol(d.x, d.y), got = steps[i].lines.filter(l => l.ev === 'vol' && l.file === DATTACK);
      if (v.L !== prev.L || v.R !== prev.R) { expect(got.map(l => ({ L: l.L, R: l.R }))).toEqual([v]); n++; } else expect(got).toEqual([]);
      prev = v;
    }
    expect(n).toBeGreaterThan(0);
    for (let i = iFly; i < steps.length; i++) expect(steps[i].lines.filter(l => l.ev === 'vol' && l.file === DATTACK)).toEqual([]); // fly — без громкости
  }, 120_000);

  it('атака — play dragon.wav по месту события, громкости dragon.wav по кадрам нет', async () => {
    const { steps } = await run(M6('dragon-m6'), 160); // число: тактов — атака и взрыв (все 10 мечников гибнут — ухода нет)
    const iAtk = steps.findIndex(st => dragonEv(st, 'attack'));
    expect(iAtk).toBeGreaterThan(0);
    const a = dragonEv(steps[iAtk], 'attack')!, pa = steps[iAtk].lines.filter(l => l.ev === 'play' && l.file === DRAGON);
    expect(a.sound).toBe('dragon');
    expect(pa.map(l => ({ L: l.L, R: l.R }))).toEqual([vol(a.x, a.y)]);
    expect(pa[0]!.L! + pa[0]!.R!).toBeGreaterThan(0);
    expect(steps.flatMap(st => st.lines).filter(l => l.ev === 'vol' && l.file === DRAGON)).toEqual([]);
  }, 120_000);

  it('ветки громкости: die — ddeath в кадре смерти и далее; hide — play dattack, громкость идёт на ddeath (0x1f), dattack не трогается', async () => {
    // прямой вызов модуля на состоянии партии с драконом: место дракона двигаем руками (уход у порта в этих состояниях не
    // наступает — люди гибнут все), кадры провинции — счётчиком экрана
    const { s } = await run(M6('dragon-m6'), 2);
    const st = s.state, sc = st.screen as { kind: 'province'; province: number; frames: number };
    const d = st.save.game.realm.provinces.items[PROV].combat!.ufos!.find(x => 'kind' in x && x.kind === 'dragon') as { x: number; y: number };
    const snd = originalSound({ keepLog: Number.MAX_SAFE_INTEGER });
    const f = { listener: CAM, terrain: () => null };
    const frame = (events: GameEvent[], x: number, y: number) => { d.x = x; d.y = y; sc.frames++; snd.play(events, st); snd.frame!(st, 0, f); };
    const ev = (action: 'hide' | 'die', x: number, y: number, sound: 'dattack' | 'ddeath'): GameEvent => ({ type: 'dragon', province: PROV, action, x, y, sound });
    const cx = CAM.x + (CAM.w >> 1), cy = CAM.y + (CAM.h >> 1); // места — от центра камеры, как до этапа 51 (3300,2100 … при центре 3350,2100)
    const P = [[cx - 50, cy], [cx - 30, cy + 10], [cx - 10, cy + 20], [cx + 10, cy + 30], [cx + 30, cy + 40]] as const; // число: места, пикс. (своё)
    frame([ev('die', P[0][0], P[0][1], 'ddeath')], P[0][0], P[0][1]);
    frame([], P[1][0], P[1][1]);
    frame([ev('hide', P[2][0], P[2][1], 'dattack')], P[2][0], P[2][1]);
    frame([], P[3][0], P[3][1]);
    frame([], P[4][0], P[4][1]);
    const L = snd.log.filter(l => /dattack|ddeath/.test(l.file)).map(l => `${l.ev} ${l.file.split('/').pop()} ${l.L}/${l.R}`);
    const v = (i: number) => { const x = vol(P[i][0], P[i][1]); return `${x.L}/${x.R}`; };
    expect(L).toEqual([`play ddeath.wav ${v(0)}`, `vol ddeath.wav ${v(1)}`, `play dattack.wav ${v(2)}`, `vol ddeath.wav ${v(3)}`, `vol ddeath.wav ${v(4)}`]);
  }, 120_000);

  it('смерть (кольцо в пещере): play ddeath по месту и громкость в том же кадре и в каждом кадре die', async () => {
    const q = 'view=sound&state=built/dragon-m6-ring&modules=combat=original,missions=original,sound=original&cmd=enterProvince:province=43&cmd=1@manToBuilding:tribe=0,province=43,building=777,men=1653.'; // число: адрес описания состояния dragon-m6-ring
    const { steps } = await run(q, 60); // число: тактов — до конца анимации смерти
    const iDie = steps.findIndex(st => dragonEv(st, 'die'));
    const iGone = steps.findIndex(st => dragonEv(st, 'gone'));
    expect(iDie).toBeGreaterThan(0);
    const e = dragonEv(steps[iDie], 'die')!;
    expect(e.sound).toBe('ddeath');
    const p = steps[iDie].lines.filter(l => l.file === DDEATH);
    expect(p[0]).toMatchObject({ ev: 'play', ...vol(e.x, e.y) });
    // место смерти не меняется: громкость та же — журнала vol нет, но и стопа нет до конца сэмпла
    for (let i = iDie; i < (iGone < 0 ? steps.length : iGone); i++) expect(steps[i].dragon?.state).toBe(4); // число: DSTATE.die
  }, 120_000);
});

describe('дракон без боя (состояние sound-dragon — события сценария, заглушки)', () => {
  it('Play по событиям сценария с громкостью по месту; дракона в ufoList нет — покадровой громкости нет', async () => {
    const s = await openSession(cat, src, parseAddress('view=sound&state=built/sound-dragon&t=40')); // число: тактов сценария
    const l = await openSoundLab(s);
    const L = l.ticks.flatMap(t => t.lines);
    const cam = l.listener()!;
    const want = l.ticks.flatMap(t => t.scripted).filter((e): e is Extract<GameEvent, { type: 'dragon' }> => e.type === 'dragon' && !!e.sound)
      .map(e => ({ file: `data/sounds/events/${e.sound}.wav`, ...positional(e.x, e.y, POSITIONAL.dragon, cam) }));
    expect(want).toHaveLength(4); // число: show, attack, hide, die
    expect(L.filter(x => x.ev === 'play' && /dattack|dragon\.wav|ddeath/.test(x.file)).map(x => ({ file: x.file, L: x.L, R: x.R }))).toEqual(want);
    expect(L.filter(x => x.ev === 'vol' && /dattack|dragon\.wav|ddeath/.test(x.file))).toEqual([]);
  }, 60_000);
});
