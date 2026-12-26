// Лаборатория дракона М6 (этап 23): состояния dragon-m6* (states/built/dragon.ts) — дракон появился, атакует (толпа),
// убит кольцом, никого на карте; вид `dragon` (src/app/dragon-lab.ts): таблица дракона, шары/взрывы, журнал и кадр провинции
// с камерой на драконе — на настоящих бое и миссиях (остальные модули — заглушки) и на заглушках (дракона нет); снимки.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { saveGame } from '../src/core/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { DRAGON_STATES } from '../states/built/dragon.ts';
import { dragonCamera, dragonLabFrame, dragonOf, dragonTablesHtml, dragonView } from '../src/app/dragon-lab.ts';
import { dragonFiles, dragonSprite, hasDragon } from '../src/app/dragon-view.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { DSTATE } from '../src/combat/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV = 43; // число: провинция М6
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Вход в 43 и t кадров провинции; бой и миссии — оригинала, остальное — заглушки. */
const real = (id: string, t: number) => open(`view=dragon&state=built/${id}&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=${t}`);
const stub = (id: string) => open(`view=dragon&state=built/${id}&cmd=enterProvince:province=43&t=3`);
const prov = (s: Session) => s.state.save.game.realm.provinces.items[PROV];
const IDS = DRAGON_STATES.map(b => b.id);

describe('состояния этапа 23 (dragon-m6*)', () => {
  it('не меньше 3, в каталоге, «собрано кодом», с описанием и пометками; детерминированы', async () => {
    expect(IDS.length).toBeGreaterThanOrEqual(3);
    for (const b of DRAGON_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const a = await stub('dragon-m6'), b = await stub('dragon-m6');
    expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state)))).toBe(true);
  });
  it('дракон появился (заход), атакует (шар/взрыв), убит (кольцо) — как в описаниях', async () => {
    const show = await real('dragon-m6', 2);
    expect(dragonOf(prov(show))!.state).toBe(DSTATE.show);
    const crowd = await real('dragon-m6-crowd', 160);
    expect(crowd.log.some(r => r.events.some(e => e.type === 'dragon' && e.action === 'burn'))).toBe(true);
    const ring = await open('view=dragon&state=built/dragon-m6-ring&modules=combat=original,missions=original&cmd=enterProvince:province=43&cmd=1@manToBuilding:tribe=0,province=43,building=777,men=1653.&t=16'); // число: адрес описания состояния
    expect(dragonOf(prov(ring))!.state).toBe(DSTATE.die);
    expect(ring.state.save.game.missions.missions[5].flags[0]).toBe(1); // число: М6 complete = 1
    const alone = await real('dragon-m6-alone', 300);
    expect(dragonOf(prov(alone))!.found).toBe(false);
  });
  it('дракон в своей провинции командой адреса (как консоль `dragon` эталона, how-to-run.md)', async () => {
    const s = await open('view=dragon&state=init&modules=combat=original&prov=25&cmd=enterProvince:province=25&cmd=dragonSpawn:province=25,x=30,y=60&t=2'); // число: адрес how-to-run
    const d = dragonOf(s.state.save.game.realm.provinces.items[25])!; // число: провинция игрока
    expect(d.state).toBe(DSTATE.show);
    expect(dragonTablesHtml(s, 25)).toContain('dr-dragon'); // число: провинция
  });
});

describe('вид dragon', () => {
  it('зарегистрирован; таблица дракона, журнал; на заглушках — дракона нет; нет провинции — ошибка', async () => {
    expect(findView('dragon')?.title).toMatch(/дракон/);
    const s = await real('dragon-m6', 60);
    const html = dragonTablesHtml(s, PROV);
    expect(html).toContain('id="dr-dragon"');
    expect(html).toMatch(/такт \d+: dragon province=43 action=show/);
    const st = await stub('dragon-m6');
    expect(dragonTablesHtml(st, PROV)).toContain('dr-none');
    expect(dragonTablesHtml(st, 999)).toContain('dr-error'); // число: нет такой провинции
    expect(dragonCamera(prov(st))).toBeNull();
  });
  it('спрайты (наложение — сложение, этап 103): дракон «нет» невидим; шар — кадр по модулю; файлы дракона — только когда он есть', async () => {
    const s = await real('dragon-m6-crowd', 120);
    const p = prov(s);
    expect(hasDragon(p)).toBe(true);
    expect(combatFiles(p)).toEqual(expect.arrayContaining(dragonFiles()));
    const d = dragonOf(p)!;
    expect(dragonSprite({ ...d, state: DSTATE.none })).toBeNull();
    expect(dragonSprite({ ...d, state: DSTATE.fly, dir: 2, frame: 3 })).toEqual({ file: 'data/8/dragon/fly_up.spn', frame: 3, x: d.x, y: d.y, mode: 'add' }); // число: направление up, кадр
    expect(dragonSprite({ kind: 'ball', sx: 0, sy: 0, tx: 0, ty: 0, x: 5, y: 6, frame: 23, wait: 0, steps: 0 })).toEqual({ file: 'data/8/dragon/ball.spn', frame: 3, x: 5, y: 6, mode: 'add' }); // число: 23 % 20
    expect(dragonSprite({ kind: 'splash', x: 1, y: 2, frame: 7, wait: 0 })).toEqual({ file: 'data/8/dragon/splash.spn', frame: 7, x: 1, y: 2, mode: 'add' }); // число: кадр
    expect(ufoSprites(p).length).toBeGreaterThan(0);
  });
  it('кадр с драконом и рендер вида в DOM-заглушку', async () => {
    const s = await real('dragon-m6', 60);
    const f = await dragonLabFrame(s.files, s.state, PROV);
    expect(f.width).toBe(800);
    const side = { innerHTML: '' }, frame = { innerHTML: '' }, wrap = { innerHTML: '' };
    const el = { ...wrap, querySelector: (q: string) => (q === '#dr-wrap' ? (wrap.innerHTML ? {} : null) : q === '#dr-side' ? side : frame) } as unknown as HTMLElement;
    let called = 0;
    dragonView(async (_e, fr) => { called++; await fr(); }).render(el, s);
    expect(side.innerHTML).toContain('dr-dragon');
    expect(called).toBe(1);
  });
});

describe('снимки (регрессия)', () => {
  it('кадры вида dragon (sha256 пикселей): появился, летит, атака, взрыв, смерть', async () => {
    const out: Record<string, string> = {};
    for (const [id, t] of [['dragon-m6', 1], ['dragon-m6', 40], ['dragon-m6-crowd', 100], ['dragon-m6-crowd', 125], ['dragon-m6-over', 158], ['dragon-m6-ring', 28]] as const) { // число: такты
      const s = id === 'dragon-m6-ring' ? await open(`view=dragon&state=built/${id}&modules=combat=original,missions=original&cmd=enterProvince:province=43&cmd=1@manToBuilding:tribe=0,province=43,building=777,men=1653.&t=${t}`) : await real(id, t); // число: адрес описания состояния
      const f = await dragonLabFrame(s.files, s.state, PROV);
      out[`${id}@${t}`] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/dragon-lab/frames.json');
  });
  it('таблицы вида dragon по состояниям', async () => {
    for (const id of IDS) await expect(dragonTablesHtml(await real(id, 120), PROV)).toMatchFileSnapshot(`./__snapshots__/dragon-lab/${id}.html`); // число: тактов
  });
});
