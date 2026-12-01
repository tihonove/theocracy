// Этап 40, кусок А (критерий 4): состояния каталога states/built/sound-40.ts открываются в виде «звук» лаборатории на заглушках
// остальных модулей, сценарий звучит; что слышно — по пунктам З-4, З-7, З-9 (разбор — stages/40-shell-tails-3/out/part-a-sound.md).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { moduleRows, openSession } from '../../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { openSoundLab, type SoundLab } from '../../src/app/sound-lab.ts';
import { SOUND40_SCRIPTS, SOUND40_STATES } from '../../states/built/sound-40.ts';
import { formatLine } from '../../src/sound/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const T = 40; // число: тактов прогона (сценарии — до 31-го такта)
const lab = async (id: string): Promise<SoundLab> => {
  const s = await openSession(cat, src, parseAddress(`view=sound&state=built/${id}&t=${T}`));
  expect(moduleRows(s.modules).every(r => r.stub), 'модули сессии — заглушки').toBe(true);
  return openSoundLab(s);
};
const lines = (l: SoundLab) => l.ticks.flatMap(t => t.lines.map(x => formatLine(x)));

describe('состояния этапа 40, кусок А', () => {
  it('4 состояния в каталоге «собрано кодом», с описанием (пометки) и сценарием', () => {
    expect(SOUND40_STATES.length).toBeGreaterThanOrEqual(4);
    for (const b of SOUND40_STATES) {
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
      expect(SOUND40_SCRIPTS[b.id], b.id).toBeTypeOf('function');
    }
  });
  it('t40-snd-barracks: петля barmuk2 после входа (школа — раб внутри, educateForever = 1)', async () => {
    expect(lines(await lab('t40-snd-barracks')).some(x => /ev=loop .*barmuk2/.test(x))).toBe(true);
  }, 120_000);
  it('t40-snd-sun2: su2fly — петля; фаза 4 её не глушит; выход — стоп su2fly раньше стопа фона', async () => {
    const ls = lines(await lab('t40-snd-sun2'));
    const loop = ls.findIndex(x => /ev=loop .*su2fly/.test(x)), stop = ls.findIndex(x => /ev=stop .*su2fly/.test(x));
    expect(loop).toBeGreaterThanOrEqual(0);
    expect(stop).toBeGreaterThan(loop);
    const ambStop = ls.findIndex((x, i) => i > loop && /ev=stop .*ambient/.test(x));
    expect(ambStop).toBeGreaterThan(stop);
  }, 120_000);
  it('t40-snd-attacked: tamadas один раз (сообщение с племенем отряда), без племени — тихо', async () => {
    expect(lines(await lab('t40-snd-attacked')).filter(x => /ev=play .*tamadas/.test(x))).toHaveLength(1);
  }, 120_000);
  it('t40-snd-shell: кнопки сервера интерфейса и button1 выбора на сервере игры', async () => {
    const ls = lines(await lab('t40-snd-shell'));
    expect(ls.filter(x => /ev=play srv=0 .*button1/.test(x)).length).toBeGreaterThanOrEqual(3);
    expect(ls.filter(x => /ev=play srv=1 .*button1/.test(x)).length).toBeGreaterThanOrEqual(1);
  }, 120_000);
});
