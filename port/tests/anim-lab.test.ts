// Лаборатория этапа 25 «живая карта» (критерий 4): состояния anim-* (states/built/anim.ts) и виды anim-<вид>
// (src/lab/anim-lab.ts) — вода, анимации карты, птицы, анимации построек, вспышки/взрывы cAnimUFO, жрец в фазе 0. Каждый вид
// открывается на заглушках всех модулей (карта неподвижна — провинция не открыта) и по своему адресу (настоящие нужные модули);
// анимация идёт по шагу кадра (кадр меняется со временем), дальний вид стоит; снимки кадров в нескольких тактах — регрессия.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { saveGame } from '../src/core/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { ANIM_STATES } from '../states/built/anim.ts';
import { ANIM_KINDS, ANIM_VIEW_IDS, animLabFrame, animLabScreen, animProvince, animTablesHtml, animView, castingPriest, type AnimKind } from '../src/lab/anim-lab.ts';
import type { Frame } from '../src/view/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
const KINDS = Object.keys(ANIM_KINDS) as AnimKind[];
const IDS = ANIM_STATES.map(b => b.id);
const sha = (f: Frame) => createHash('sha256').update(f.px).digest('hex');
const diff = (a: Frame, b: Frame) => a.px.reduce((n, v, i) => n + (v !== b.px[i] ? 1 : 0), 0);
/** Вид `kind` по адресу по умолчанию (свои состояние и модули). */
const byDefault = (kind: AnimKind) => open(`view=anim-${kind}&${ANIM_KINDS[kind].address}`);
const tickTo = (s: Session, t: number) => { while (s.state.tick < t) s.step(); return s; };
/** Кадр вида; копия — кадр вида общий (AppSession), следующий вызов его перерисует. */
const frameOf = async (s: Session, kind: AnimKind): Promise<Frame> => { const f = await animLabFrame(s.files, s.state, kind); return { ...f, px: f.px.slice() }; };

/** Состояние → вид, провинция входа, модули, такт снимка. */
const SHOT: Record<string, { kind: AnimKind; prov: number; mods: string; t: number }> = { // число: провинции и такты снимков
  'anim-water-25': { kind: 'water', prov: 25, mods: 'combat=original', t: 12 },
  'anim-far-25': { kind: 'birds', prov: 25, mods: 'combat=original', t: 12 },
  'anim-swarm-25': { kind: 'map', prov: 25, mods: 'combat=original', t: 12 },
  'anim-swarm-15': { kind: 'map', prov: 15, mods: 'combat=original', t: 12 },
  'anim-map-22': { kind: 'map', prov: 22, mods: 'combat=original', t: 12 },
  'anim-edge-25': { kind: 'birds', prov: 25, mods: 'combat=original', t: 12 },
  'anim-build-25': { kind: 'bld', prov: 25, mods: 'economy=original,combat=original', t: 12 },
  'anim-farms-25': { kind: 'bld', prov: 25, mods: 'combat=original', t: 12 },
  'anim-barrack-25': { kind: 'bld', prov: 25, mods: 'combat=original', t: 12 },
  'anim-mine-22': { kind: 'bld', prov: 22, mods: 'combat=original', t: 12 },
  'anim-cannon': { kind: 'boom', prov: 25, mods: 'combat=original', t: 272 },
  'anim-musket': { kind: 'boom', prov: 25, mods: 'combat=original', t: 243 },
  'anim-mainmusket': { kind: 'boom', prov: 25, mods: 'combat=original', t: 243 },
  'anim-priest': { kind: 'priest', prov: 25, mods: 'combat=original,magic=original', t: 12 },
};
const shotOf = (id: string) => { const x = SHOT[id]; return open(`view=anim-${x.kind}&state=built/${id}&modules=${x.mods}&cmd=enterProvince:province=${x.prov}&t=${x.t}`); };

describe('состояния этапа 25 (anim-*)', () => {
  it('не меньше 10, в каталоге, «собрано кодом», с описанием и пометками; у каждого — снимок', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    for (const b of ANIM_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    expect(Object.keys(SHOT).sort()).toEqual([...IDS].sort());
  });
  it('детерминированы (saveGame одинаков при двух сборках)', async () => {
    for (const id of ['anim-water-25', 'anim-farms-25', 'anim-musket']) {
      const a = await open(`view=anim-water&state=built/${id}`), b = await open(`view=anim-water&state=built/${id}`);
      expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state))), id).toBe(true);
    }
  });
});

describe('виды anim-*', () => {
  it('зарегистрированы: по виду на каждую анимацию; how-to-run.md знает каждый вид и каждое состояние', () => {
    expect(ANIM_VIEW_IDS).toEqual(['anim-water', 'anim-map', 'anim-birds', 'anim-bld', 'anim-boom', 'anim-priest']);
    for (const id of ANIM_VIEW_IDS) expect(findView(id)?.title, id).toMatch(/живая карта/);
    const doc = readFileSync(join(import.meta.dirname, '../../stages/25-animations/out/how-to-run.md'), 'utf8');
    expect(ANIM_VIEW_IDS.filter(v => !doc.includes(`view=${v}`))).toEqual([]);
    expect(IDS.filter(id => !doc.includes(`state=built/${id}`))).toEqual([]);
  });

  it.each(KINDS)('anim-%s на заглушках всех модулей: открывается, провинция не открыта — кадр неподвижен', async kind => {
    const s = await open(`view=anim-${kind}&${ANIM_KINDS[kind].address.split('&modules')[0]}&t=2`);
    for (const a of ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'] as const) expect(s.modules[a].impl, a).toBe('stub');
    const f0 = await frameOf(s, kind);
    tickTo(s, 4); // число: такт
    expect(diff(f0, await frameOf(s, kind))).toBe(0);
    expect(animTablesHtml(s, kind, await animLabScreen(s.files, s.state, kind), 25)).toContain('an-closed'); // число: провинция
  }, 60_000); // число: загрузка файлов провинции

  it.each(KINDS)('anim-%s по своему адресу: анимация идёт по шагу кадра — кадр меняется', async kind => {
    const s = await byDefault(kind);
    const f0 = await frameOf(s, kind);
    tickTo(s, s.state.tick + 2); // число: 2 кадра провинции
    expect(diff(f0, await frameOf(s, kind)), kind).toBeGreaterThan(0);
    expect(animTablesHtml(s, kind, await animLabScreen(s.files, s.state, kind), animProvince(s.state, {}))).toContain('id="an-frames"');
  }, 120_000); // число: сутки Realm состояния стройки

  it('дальний вид (anim-far-25): птицы шагают, но не рисуются; вода и анимации — только в ближнем — кадр стоит', async () => {
    const s = await shotOf('anim-far-25');
    const f0 = await frameOf(s, 'birds');
    tickTo(s, s.state.tick + 3); // число: кадров
    expect(diff(f0, await frameOf(s, 'birds'))).toBe(0);
  }, 60_000); // число: загрузка

  it('таблицы: вода — счётчик = кадров − 1; рой — Alfa; птицы — 136; стройка — слои 0, 1; узлы cAnimUFO; жрец — doing 7', async () => {
    const html = async (id: string) => { const s = await shotOf(id), k = SHOT[id].kind; return animTablesHtml(s, k, await animLabScreen(s.files, s.state, k), SHOT[id].prov); };
    expect(await html('anim-water-25')).toMatch(/счётчик воды <b>11<\/b>/);
    expect(await html('anim-swarm-25')).toMatch(/raj1\.spn<\/td><td data-k="mode">Alfa/);
    expect(await html('anim-edge-25')).toMatch(/птиц всего <b>136<\/b>/);
    expect(await html('anim-build-25')).toMatch(/<td data-k="layer">0<\/td>[^]*<td data-k="layer">1<\/td>/);
    expect(await html('anim-barrack-25')).toMatch(/<td data-k="type">9<\/td><td data-k="layer">9<\/td>[^]*<td data-k="type">9<\/td><td data-k="layer">10<\/td>/);
    expect(await html('anim-mine-22')).toMatch(/<td data-k="type">15<\/td><td data-k="layer">0<\/td><td data-k="win">да/);
    expect(await html('anim-cannon')).toMatch(/gunshoot[^]*gunboom/);
    expect(await html('anim-musket')).toMatch(/musketshoot[^]*musketboom/);
    expect(await html('anim-priest')).toMatch(/doing <b>7<\/b> — колдует/);
    const s = await shotOf('anim-water-25');
    expect(animTablesHtml(s, 'water', null, 999)).toContain('an-error'); // число: нет провинции
  }, 120_000); // число: несколько сессий

  it('вспышка и взрыв видны: кадр с узлами cAnimUFO отличается от кадра без них (сложение)', async () => {
    const s = await shotOf('anim-cannon');
    const p = s.state.save.game.realm.provinces.items[25];
    expect(p.combat?.anims?.map(a => a.fx)).toEqual(['gunshoot', 'gunboom']);
    const f = await frameOf(s, 'boom');
    const saved = p.combat!.anims!;
    p.combat!.anims = [];
    const g = await frameOf(s, 'boom');
    p.combat!.anims = saved;
    expect(diff(f, g)).toBeGreaterThan(100); // число: пикселей вспышки и взрыва
  }, 60_000); // число: загрузка

  it('жрец в фазе 0: doing 7, кадр анимации *_cast идёт по кадру, объект заклинания в фазе 0 не рисуется', async () => {
    const s = await shotOf('anim-priest');
    const p = s.state.save.game.realm.provinces.items[25], m = castingPriest(p)!;
    expect(m.doing).toBe(7); // число: doing 7
    expect(p.magic?.spells.find(x => x.caster === m.index)?.phase).toBe(0);
    const a = m.combat!.mv.frame;
    tickTo(s, s.state.tick + 1);
    expect(castingPriest(p)!.combat!.mv.frame).toBe(a + 1);
  }, 60_000); // число: загрузка

  it('рендер вида в DOM-заглушку', async () => {
    const s = await shotOf('anim-water-25');
    const side = { innerHTML: '' }, frame = { innerHTML: '' }, wrap = { innerHTML: '' };
    const el = { ...wrap, querySelector: (q: string) => (q === '#an-wrap' ? (wrap.innerHTML ? {} : null) : q === '#an-side' ? side : frame) } as unknown as HTMLElement;
    let f: Frame | undefined;
    await new Promise<void>(done => { animView('water', async (_e, fr) => { f = (await fr()).f; done(); }).render(el, s); });
    expect(f!.width).toBe(800);
    expect(side.innerHTML).toContain('an-water');
  }, 60_000); // число: загрузка
});

describe('снимки (регрессия)', () => {
  it('кадры видов anim-* (sha256 пикселей) по состояниям, в двух тактах', async () => {
    const out: Record<string, string[]> = {};
    for (const id of IDS) {
      const s = await shotOf(id), k = SHOT[id].kind;
      const a = sha(await frameOf(s, k));
      tickTo(s, s.state.tick + 1);
      out[id] = [a, sha(await frameOf(s, k))];
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/anim-lab/frames.json');
  }, 300_000); // число: 14 сессий
});
