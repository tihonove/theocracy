// Лаборатория музыки (этап 22, критерий 4): вид `music` (src/app/music-lab.ts) для любого состояния каталога — режим cCDPlayer,
// дорожка, CD Tracks, громкость, журнал CD порта по тактам; состояния этапа (states/built/music.ts, ≥ 10) со сценарием музыки
// открываются на заглушках остальных модулей и без файлов музыки (node — без звука); снимки вида — регрессия
// (__snapshots__/music-lab/*.html).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { moduleRows, openSession, type Session } from '../../src/lab/session.ts';
import { findView, VIEWS } from '../../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { musicLabHtml, musicScriptOf, openMusicLab, scriptScreen, type LabMusicOut, type MusicLab } from '../../src/app/music-lab.ts';
import { labMusicOut } from '../../src/app/music-page.ts';
import { MUSIC_SCRIPTS, MUSIC_STATES } from '../../states/built/music.ts';
import { recordingMusicPlayer, TRACK_LISTS } from '../../src/sound/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
const lab = async (id: string, t: number, extra = ''): Promise<{ s: Session; l: MusicLab }> => {
  const s = await open(`view=music&state=built/${id}&t=${t}${extra}`);
  return { s, l: await openMusicLab(s) };
};
const plays = (l: MusicLab) => l.ticks.flatMap(t => t.lines).filter(x => x.ev === 'play').map(x => x.track!);
const T = 80; // число: тактов прогона снимков (сценарии — до 48-го такта; 80 × 83 мс ≈ 6,7 с — один опрос)

function htmlEl() {
  const st = { html: '' };
  return { el: { set innerHTML(v: string) { st.html = v; }, get innerHTML() { return st.html; } } as unknown as HTMLElement, st };
}

describe('состояния этапа 22', () => {
  it('не меньше 10, в каталоге «собрано кодом», с описанием (пометки источника) и сценарием музыки', () => {
    expect(MUSIC_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of MUSIC_STATES) {
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
      expect(MUSIC_SCRIPTS[b.id], b.id).toBeTypeOf('function');
    }
    expect(Object.keys(MUSIC_SCRIPTS).sort()).toEqual(MUSIC_STATES.map(b => b.id).sort());
  });

  it('вид music в реестре; в node — без звука (звучащей части нет)', async () => {
    expect(VIEWS.some(v => v.id === 'music')).toBe(true);
    expect(await labMusicOut('server', '/')).toBeNull();
  });

  for (const b of MUSIC_STATES) {
    it(`${b.id}: открывается на заглушках без файлов музыки, вид рисует HTML, снимок`, async () => {
      const s = await open(`view=music&state=built/${b.id}&t=${T}`);
      expect(moduleRows(s.modules).every(r => r.stub), 'модули сессии — заглушки').toBe(true);
      const f = htmlEl();
      findView('music')!.render(f.el, s);
      const t0 = Date.now();
      while (!f.st.html && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание вида, мс
      expect(f.st.html).toContain('id="mus-head"');
      expect(f.st.html).toContain('id="mus-ticks"');
      expect(f.st.html).not.toContain('mus-error');
      const l = await openMusicLab(s);
      expect(l.session.ticks).toBe(T);
      await expect(musicLabHtml(l)).toMatchFileSnapshot(`../__snapshots__/music-lab/${b.id}.html`);
    }, 120000);
  }
});

describe('что играет в состояниях этапа (music-code.md)', () => {
  it('меню 3; Realm 8; провинция 2/5; бой 6/7; заставка: 3 → 7 → 5 (как records/prophecy)', async () => {
    expect(plays((await lab('music-menu', 3)).l)).toEqual([3]);
    expect(plays((await lab('music-realm', 3)).l)).toEqual([8]);
    expect(TRACK_LISTS[3]).toContain(plays((await lab('music-province', 3)).l)[0]);
    const b = await lab('music-battle', 3);
    expect(b.l.screen).toBe('battle');
    expect(TRACK_LISTS[2]).toContain(plays(b.l)[0]);
    expect(plays((await lab('music-intro', 40)).l)).toEqual([3, 7, 5]);
  }, 120000);

  it('CD Tracks выкл. — тишина, вкл. — 8; выкл./вкл. в провинции — стоп и выбор', async () => {
    const off = await lab('music-cd-off', 30);
    const ls = off.l.ticks.flatMap(t => t.lines);
    expect(ls[0].ev).toBe('stop');
    expect(ls.find(x => x.ev === 'play')!.track).toBe(8);
    expect(off.l.ticks.find(t => t.lines.some(x => x.ev === 'play'))!.tick).toBe(24); // число: такт сценария
    const tg = await lab('music-cd-toggle', 30);
    const t12 = tg.l.ticks.find(t => t.tick === 12)!.lines; // число: такт сценария
    expect(t12.map(x => `${x.ev} ${x.cat}`)).toEqual(['cat 4', 'stop 4', 'cat 3']); // число: выкл. — режим 4 и стоп; кадр провинции — режим 3 без музыки
    expect(plays(tg.l)).toHaveLength(2);
  }, 120000);

  it('конец дорожки → перевыбор на опросе (60 тактов = 5 с); вход/выход — 2/5 и 8', async () => {
    const e = await lab('music-track-end', 130);
    expect(plays(e.l)).toEqual([8, 8, 8]);
    const bf = await lab('music-back-forth', 50);
    const p = plays(bf.l);
    expect(p.filter(t => t === 8)).toHaveLength(2); // число: два выхода (вход — в первом такте, кадра Realm до него нет)
    expect(p.filter(t => TRACK_LISTS[3].includes(t))).toHaveLength(3); // число: три входа
  }, 120000);

  it('окна: mission03_info — не меняет, брифинг — 6/7; громкость 0 — журнал тот же', async () => {
    const w = await lab('music-window', 45);
    expect(w.l.ticks.find(t => t.tick === 10)!.screen).toBe('— (не трогает)'); // число: такт сценария
    const p = plays(w.l);
    expect(p[0]).toBe(8);
    expect(TRACK_LISTS[2]).toContain(p[1]);
    expect(p[2]).toBe(8);
    const v = await lab('music-volume0', 3);
    expect(v.l.volume).toBe(0);
    expect(musicLabHtml(v.l)).toContain('<b id="mus-volume">0</b>');
    expect(plays(v.l)).toEqual([8]);
  }, 120000);
});

describe('вид для любого состояния; звучащая часть', () => {
  it('init без сценария: экран по состоянию; cmd=enterProvince — провинция', async () => {
    const s = await open('view=music&state=init&t=3');
    expect(musicScriptOf(s)).toBeNull();
    const l = await openMusicLab(s);
    expect(plays(l)).toEqual([8]);
    expect(musicLabHtml(l)).toContain('сценария нет');
    const p = await openMusicLab(await open('view=music&state=init&t=3&cmd=enterProvince:province=25'));
    expect(TRACK_LISTS[3]).toContain(plays(p)[0]);
    expect(scriptScreen({ note: '', screens: [{ tick: 0, screen: 'menu' }] }, 5, s.state)).toBe('menu'); // число: такт
  }, 120000);

  it('догоняет сессию: шаги и команды после открытия; звук — в проигрыватель страницы, длины — из её манифеста', async () => {
    const s = await open('view=music&state=built/music-realm&t=2');
    const rec = recordingMusicPlayer();
    const out: LabMusicOut = { player: rec, origin: () => 'тест', tracks: () => [3, 8], lengthUs: t => (t === 8 ? 1e6 : null), status: () => 'тест' }; // число: 1 с
    const l = await openMusicLab(s, out);
    expect(rec.calls.some(c => c.op === 'play' && c.track === 8)).toBe(true);
    await s.send({ type: 'enterProvince', province: 25 });
    for (let i = 0; i < 70; i++) s.step(); // число: такты — больше опроса
    await l.sync(s);
    expect(l.session.ticks).toBe(s.ticks);
    expect(TRACK_LISTS[3]).toContain(plays(l).at(-1));
    expect(musicLabHtml(l)).toContain('источник музыки: тест; дорожки: 3, 8');
  }, 120000);
});
