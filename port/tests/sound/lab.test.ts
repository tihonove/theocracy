// Лаборатория звука (этап 21, критерий 4): вид `sound` (src/app/sound-lab.ts) для любого состояния каталога — события такта,
// журнал звуков порта по тактам, занятость 2×16 каналов; состояния этапа (states/built/sound.ts, ≥ 10) со сценарием звука
// открываются на заглушках остальных модулей; снимки вида — регрессия (__snapshots__/sound-lab/*.html).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { moduleRows, openSession, type Session } from '../../src/lab/session.ts';
import { findView, VIEWS } from '../../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { labAudio, openSoundLab, sampleLengths, scriptOf, soundLabHtml, type SoundLab } from '../../src/app/sound-lab.ts';
import { SOUND_SCRIPTS, SOUND_STATES } from '../../states/built/sound.ts';
import { formatLine } from '../../src/sound/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
const lab = async (id: string, t: number, extra = ''): Promise<{ s: Session; l: SoundLab }> => {
  const s = await open(`view=sound&state=built/${id}&t=${t}${extra}`);
  return { s, l: await openSoundLab(s) };
};
const lines = (l: SoundLab) => l.ticks.flatMap(t => t.lines);
const T = 40; // число: тактов прогона снимков (сценарии — до 41-го такта)

/** Контейнер вида с innerHTML (вид рисует HTML). */
function htmlEl() {
  const st = { html: '' };
  return { el: { set innerHTML(v: string) { st.html = v; }, get innerHTML() { return st.html; } } as unknown as HTMLElement, st };
}

describe('состояния этапа 21', () => {
  it('не меньше 10, в каталоге «собрано кодом», с названием, описанием (пометки источника) и сценарием звука', () => {
    expect(SOUND_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of SOUND_STATES) {
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.title.length, b.id).toBeGreaterThan(5);
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
      expect(SOUND_SCRIPTS[b.id], b.id).toBeTypeOf('function');
    }
    expect(Object.keys(SOUND_SCRIPTS).sort()).toEqual(SOUND_STATES.map(b => b.id).sort());
  });

  it('вид sound есть в реестре; в node — без WebAudio (немой), длины сэмплов — из wav', async () => {
    expect(VIEWS.some(v => v.id === 'sound')).toBe(true);
    const s = await open('view=sound&state=init');
    expect(labAudio(s)).toBeNull();
    const len = await sampleLengths(s.files);
    expect(len.size).toBeGreaterThanOrEqual(120); // число: wav в data/sounds (140, из них часть в подкаталогах rnd_*)
    expect(len.get('data/sounds/events/button1.wav')).toBeGreaterThan(0);
  });

  for (const b of SOUND_STATES) {
    it(`${b.id}: открывается на заглушках, вид рисует HTML, снимок`, async () => {
      const s = await open(`view=sound&state=built/${b.id}&t=${T}`);
      expect(moduleRows(s.modules).every(r => r.stub), 'модули сессии — заглушки').toBe(true);
      const f = htmlEl();
      findView('sound')!.render(f.el, s);
      const t0 = Date.now();
      while (!f.st.html && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание вида, мс
      expect(f.st.html).toContain('id="snd-channels"');
      expect(f.st.html).toContain('id="snd-ticks"');
      expect(f.st.html).not.toContain('snd-error');
      const l = await openSoundLab(s);
      expect(l.session.ticks).toBe(T);
      expect(lines(l).length, 'сценарий звучит').toBeGreaterThan(0);
      await expect(soundLabHtml(l)).toMatchFileSnapshot(`../__snapshots__/sound-lab/${b.id}.html`);
    }, 120000);
  }
});

describe('что слышно в состояниях этапа', () => {
  it('фон: камера над местностью — её петля громче всех (FUN_081d5310)', async () => {
    for (const [ter, file] of [[2, 'siksag2'], [3, 'erdo'], [4, 'opart'], [5, 'wind1'], [6, 'mocsar2']] as const) {
      const { l } = await lab(`sound-amb-${ter}`, 3);
      const amb = l.sound.playing().filter(p => p.file.includes('/ambient/'));
      const top = amb.reduce((a, p) => (p.L + p.R > a.L + a.R ? p : a));
      expect(top.file, `местность ${ter}`).toBe(`data/sounds/ambient/${file}.wav`);
      expect(top.loop).toBe(true);
    }
  });
  it('дальний вид — тише, чем ближний; карта провинции — без фона, отклик вне слышимости — button3', async () => {
    const far = await lab('sound-far', 5), near = await lab('sound-fx0', 5);
    const ack = (l: SoundLab) => lines(l).filter(x => x.ev === 'play' && /parancs/.test(x.file));
    expect(ack(far.l).length).toBe(5);
    expect(Math.max(...ack(far.l).map(x => x.L! + x.R!))).toBeLessThan(Math.min(...ack(near.l).map(x => x.L! + x.R!)));
    const map = await lab('sound-map', 8);
    expect(lines(map.l).some(x => /ambient/.test(x.file))).toBe(false);
    expect(lines(map.l).filter(x => x.ev === 'play' && /button3/.test(x.file))).toHaveLength(5);
    expect(map.l.listener()?.view).toBe(2);
  });
  it('Soundfx 0: мастер 0, журнал — как обычно; без .gamesettings — 179', async () => {
    const z = await lab('sound-fx0', 5), d = await lab('sound-far', 5);
    expect(z.l.master()).toBe(0);
    expect(lines(z.l).some(x => /parancs/.test(x.file))).toBe(true);
    expect(d.l.master()).toBe(179);
  });
  it('вытеснение: приказ 20 людям — отклики вытесняют фон, лишним нет канала; 18 звуков людей — все 16 каналов заняты', async () => {
    const o = await lab('sound-orders20', 5);
    const at4 = o.l.ticks.find(t => t.tick === 4)!.lines;
    expect(at4.some(x => /parancs/.test(x.file) && /ambient/.test(x.evict ?? ''))).toBe(true);
    expect(at4.some(x => /parancs/.test(x.file) && x.ch === -1)).toBe(true);
    const c = await lab('sound-channels-full', 4);
    expect(c.l.sound.playing().filter(p => p.srv === 1)).toHaveLength(16);
    const c5 = await lab('sound-channels-full', 5);
    expect(c5.l.ticks.find(t => t.tick === 4)!.lines.filter(x => x.ev === 'play' && /men\//.test(x.file)).every(x => x.ch === -1)).toBe(true);
  });
  it('бой, ослепление, постройки, заклинание, сообщения, интерфейс — нужные сэмплы', async () => {
    const files = async (id: string, t = T) => lines((await lab(id, t)).l).filter(x => x.ev === 'play' || x.ev === 'loop').map(x => x.file.replace('data/sounds/', ''));
    const battle = await files('sound-battle');
    expect(battle).toEqual(expect.arrayContaining(['men/archer/ijpend3.wav', 'men/spearman/darda2.wav', 'events/gbullet.wav', 'events/walldest.wav']));
    expect(battle.some(f => f.startsWith('men/death/'))).toBe(true);
    expect(await files('sound-blind')).toContain('men/para.wav');
    const build = await files('sound-build');
    expect(build.filter(f => /place|cannot|demolish/.test(f))).toEqual(['events/place.wav', 'events/cannot.wav', 'events/demolish.wav']); // чужая постройка — тихо
    const spell = lines((await lab('sound-spell', T)).l).filter(x => /spells\//.test(x.file)).map(x => `${x.ev} ${x.file.replace('data/sounds/spells/', '')}`);
    // фаза 0: громкость 0/0 сразу после запуска (позиция объекта ещё не задана) ✅ spell-moon1/spell-sun1 (scenarios.md)
    expect(spell).toEqual(['play mo0conc.wav', 'vol mo0conc.wav', 'loop mo2/mo2alive.wav', 'stop mo2/mo2alive.wav', 'loop mo2/mo2alive.wav', 'stop mo2/mo2alive.wav',
      'play mo2/mo2alive.wav', 'stop mo0conc.wav', 'stop mo2/mo2alive.wav', 'play so0conc.wav', 'vol so0conc.wav', 'play so1/so1fly.wav', 'stop so0conc.wav', 'stop so1/so1fly.wav']);
    expect((await files('sound-messages')).filter(f => f.startsWith('events/'))).toEqual(['events/message1.wav', 'events/timestop1.wav', 'events/message1.wav', 'events/tamadas.wav', 'events/tamadas.wav']);
    const ui = lines((await lab('sound-ui', T)).l).map(x => `${x.ev} ${x.srv} ${x.file.replace('data/sounds/', '')}`);
    expect(ui).toEqual(expect.arrayContaining(['play 0 events/button1.wav', 'loop 0 gadgets/slider3.wav', 'stop 0 gadgets/slider3.wav', 'play 1 events/button3.wav',
      'play 1 events/governor.wav', 'play 1 events/fopap.wav', 'loop 1 gadgets/slider3.wav', 'stop 1 gadgets/slider3.wav']));
  }, 120000);
});

describe('вид для любого состояния; прогон вида = сессия лаборатории', () => {
  it('init без сценария: Realm — тишина; с cmd=enterProvince — фон провинции 25', async () => {
    const quiet = await open('view=sound&state=init&t=5');
    expect(scriptOf(quiet)).toBeNull();
    const q = await openSoundLab(quiet);
    expect(lines(q)).toHaveLength(0);
    expect(soundLabHtml(q)).not.toContain('ev=');
    const inside = await openSoundLab(await open('view=sound&state=init&t=5&cmd=enterProvince:province=25'));
    expect(lines(inside).some(x => x.ev === 'loop' && /ambient/.test(x.file))).toBe(true);
  });
  it('сессию шагают дальше и шлют ей команды — прогон вида догоняет; тот же адрес — тот же журнал', async () => {
    const s = await open('view=sound&state=init&t=2');
    const l = await openSoundLab(s);
    await s.send({ type: 'enterProvince', province: 25 });
    for (let i = 0; i < 4; i++) s.step();
    await l.sync(s);
    expect(l.session.ticks).toBe(6);
    expect(l.session.state.screen.kind).toBe('province');
    expect(lines(l).some(x => /ambient/.test(x.file))).toBe(true);
    const again = await openSoundLab(await open('view=sound&state=init&t=6&cmd=2@enterProvince:province=25'));
    expect(lines(again).map(formatLine)).toEqual(lines(l).map(formatLine));
  });
  it('состояния эталона (если файлы есть) и прочие собранные кодом открываются в виде', async () => {
    const ids = cat.filter(e => e.origin === 'oracle').slice(0, 2).map(e => e.id).concat(['built/stores-full', 'built/magic-area']).filter(id => cat.some(e => e.id === id));
    for (const id of ids) {
      const s = await open(`view=sound&state=${id}&t=3`).catch(() => null);
      if (!s) continue; // нет файла эталона — каталог объясняет сам (lab-catalog.test.ts)
      const html = soundLabHtml(await openSoundLab(s));
      expect(html, id).toContain('id="snd-channels"');
    }
  }, 120000);
});
