// Этап 71, замечание 40: Stars1 Charge of the Stars в лаборатории (вид magic) на состояниях states/built/feedback-71.ts
// (magic-stars1-fan — три жреца звёзд и враги, magic-stars1-near — враг вплотную) и на сохранении человека save02 (провинция 25,
// четыре жреца звёзд; в git нет — тест пропускается). Приказ — адресом лаборатории (`cmd=1@cast:…`), как ссылка в
// stages/71-feedback-15/out/how-to-run.md. Проверки: звёзды рисуются в своих точках (не у жреца), летят от жреца к цели и дальше,
// вспыхивают по очереди (delay); снимок кадров вида — регрессия.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { magicLabFrame, magicSelection } from '../src/app/magic-lab.ts';
import { stars1Sprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB71_STARS1_STATES } from '../states/built/feedback-71.ts';
import { addMan } from '../states/built/magic.ts';

const PROV = 25, STARS1 = 13; // число: провинция 25, номер cSpell_Stars1
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const HUMAN_SAVE = 'save02.tsg';
const HAS_HUMAN = existsSync(`${HUMAN}/${HUMAN_SAVE}`);
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === HUMAN_SAVE && HAS_HUMAN ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null),
};
const cat = buildCatalog(readOracleDescs(), HAS_HUMAN ? [HUMAN_SAVE] : []);
const REAL = `modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}`;
/** Жрецы и враг состояний (номера людей при сборке — детерминированы: stages/71-feedback-15/src/stars1-after.ts). */
const CASTS: Record<string, { priests: number[]; foe: number }> = {
  'magic-stars1-fan': { priests: [1643, 1644, 1645], foe: 1646 }, // число: номера людей состояния
  'magic-stars1-near': { priests: [1643], foe: 1644 }, // число: номера людей состояния
};
const castCmds = (c: { priests: number[]; foe: number }) =>
  c.priests.map(i => `cmd=1@cast:tribe=0,province=${PROV},caster=${i},spell=${STARS1},target=${c.foe}`).join('&');
const address = (id: string, t: number) => `view=magic&state=built/${id}&${REAL}&${castCmds(CASTS[id]!)}&t=${t}`;
const stars = (s: GameState): ActiveSpell[] => (s.save.game.realm.provinces.items[PROV]!.magic?.spells ?? []).filter(x => x.no === STARS1);
const shown = (sp: ActiveSpell) => (sp.data.delay as number[]).filter(d => d >= 0).length;
const sha = (px: Uint16Array) => createHash('sha256').update(px).digest('hex');

/** Видимые звёзды — на лучах «жрец → своя точка у цели»: проекция смещения на направление к цели ≥ 0 (0 — ещё у жреца). */
function towardTarget(sp: ActiveSpell): { ahead: number; beyond: number; n: number } {
  const dx = sp.targetX - sp.startX, dy = sp.targetY - sp.startY, L = Math.hypot(dx, dy);
  let ahead = 0, beyond = 0, n = 0;
  for (const s of stars1Sprites(sp)) {
    const pr = ((s.x - sp.startX) * dx + (s.y - sp.startY) * dy) / L;
    n++; if (pr >= 0) ahead++; if (pr > L) beyond++;
  }
  return { ahead, beyond, n };
}

describe('состояния и вид magic', () => {
  it('в каталоге, жрецы звёзд и враг на местах', async () => {
    for (const b of FB71_STARS1_STATES) {
      expect(BUILT_STATES).toContain(b);
      const s = await openSession(cat, src, parseAddress(`view=magic&state=built/${b.id}&${REAL}&t=1`));
      const men = s.state.save.game.realm.provinces.items[PROV]!.men.flatMap(l => (l ? menOf(l) : []));
      const c = CASTS[b.id]!;
      expect(men.filter(m => m.sphere === 2 && m.tribe === 0).map(m => m.index).sort()).toEqual(c.priests); // число: сфера Stars
      expect(men.find(m => m.index === c.foe)?.tribe).toBe(1); // число: племя врага
    }
  }, 120_000);

  it.each(Object.keys(CASTS))('%s: приказ адресом — звёзды в своих точках, от жреца к цели и дальше, вспыхивают по очереди', async id => {
    const seen: number[] = [];
    let beyond = 0;
    const s = await openSession(cat, src, parseAddress(address(id, 1)));
    for (let t = 1; t < 140; t++) { // число: тактов — каст ≈ 70 и полёт 80 кадров
      s.step();
      const sp = stars(s.state).filter(x => x.phase === PHASE.act2 && x.frame < 80); // число: первые объекты (до охраны)
      if (!sp.length) continue;
      const list = ufoSprites(s.state.save.game.realm.provinces.items[PROV]!).filter(m => m.file === 'data/spell/sun5.sp0');
      expect(list.length).toBe(stars(s.state).filter(x => x.phase === PHASE.act2).reduce((a, x) => a + stars1Sprites(x).length, 0));
      for (const x of sp) {
        // кадр фазы 1: звёзды ещё в точке жреца (фаза 2 поставила их туда и в том же такте сменилась на 3 — у оригинала так же),
        // дальше — ни одной в точке объекта (до правки там стояла единственная вспышка)
        if (x.frame > 1) expect(list.some(m => m.x === x.posX && m.y === x.posY)).toBe(false);
        const r = towardTarget(x);
        expect(r.ahead, `t${t}`).toBe(r.n); // все видимые — впереди жреца по направлению к цели
        beyond = Math.max(beyond, r.beyond);
      }
      seen.push(shown(sp[0]));
    }
    expect(seen[0]).toBeLessThan(10); // число: в первом кадре фазы 3 видны немногие (delay −50…0)
    expect(seen.at(-1)).toBe(50); // число: к концу — все 50
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]!); // по очереди, не гаснут
    expect(beyond).toBeGreaterThan(25); // число: больше половины звёзд пролетают дальше цели
  }, 120_000);
});

describe('снимки (регрессия): кадры вида magic с летящими звёздами', () => {
  it('magic-stars1-fan / magic-stars1-near: такты 80, 96, 110', async () => {
    const frames: Record<string, string> = {};
    for (const id of Object.keys(CASTS)) for (const t of [80, 96, 110]) { // число: такты полёта
      const s: Session = await openSession(cat, src, parseAddress(address(id, t)));
      frames[`${id}@${t}`] = sha((await magicLabFrame(s, PROV, magicSelection(s.state, PROV), new Map())).px);
    }
    await expect(JSON.stringify(frames, null, 1)).toMatchFileSnapshot('./__snapshots__/feedback-71-stars1/frames.json');
  }, 300_000);
});

describe.skipIf(!HAS_HUMAN)('сохранение человека save02: провинция 25, жрецы звёзд у (110…111, 318…320)', () => {
  it('три всадника испанцев правее, приказ Charge of the Stars — звёзды летят к врагу и дальше, а не стоят на жрецах', async () => {
    const s = await openSession(cat, src, parseAddress(`view=magic&state=human/${HUMAN_SAVE}&${REAL}&t=0`));
    const p = s.state.save.game.realm.provinces.items[PROV]!;
    const priests = p.men.flatMap(l => (l ? menOf(l) : [])).filter((m: Man) => m.caste === 22 && m.y >= 318 && m.y <= 320); // число: каста JudasPriest3, ряд жрецов
    expect(priests.map(m => m.index).sort((a, b) => a - b)).toEqual([789, 904, 1685, 1734]); // число: жрецы звёзд save02 (stars1-human-scan.ts)
    const [foe] = [[119, 319], [119, 321], [120, 320]].map(([x, y]) => addMan(s.state, s.params, p, 'Lovas', 6, x, y, 6)); // число: клетки, племя испанцев, влево
    s.step();
    for (const m of priests) await s.send({ type: 'cast', tribe: 0, province: PROV, caster: m.index, spell: STARS1, target: foe!.index });
    let frames = 0, beyond = 0;
    for (let t = 1; t < 140; t++) { // число: тактов
      s.step();
      for (const x of stars(s.state).filter(y => y.phase === PHASE.act2 && y.frame < 80)) { // число: первые объекты
        const r = towardTarget(x);
        expect(r.ahead).toBe(r.n);
        beyond = Math.max(beyond, r.beyond);
        frames++;
      }
    }
    expect(frames).toBeGreaterThan(50); // число: кадров полёта
    expect(beyond).toBeGreaterThan(25); // число: больше половины звёзд — за целью
  }, 120_000);
});
