// Этап 24, кусок Б, критерий 3: полоса сообщений провинции (cVOProvMsgBar) с предупреждениями cWarningMsg против кадров эталона
// (stages/24-ui-tails/src/msgbar_frames.py: новая партия, провинция 25 — подсказки обучения provmsg_1…4 и отказ места лагеря
// warning_bldplace_*; каждый кадр помечен по памяти игры до и после снимка — текущее сообщение, его срок, часы, «столько кадров
// та же строка» +0x84). Сверяется вся нижняя полоса (0, 0x240, 800×24) — статичная область: 100 % при одном из значений +0x84
// между метками до и после снимка (снимок идёт ~1 с, кадры провинции идут). Записи — work/24-ui-tails/msgbar/.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { msgBarLabFrame, paintMsgBar } from '../src/app/msgbar-lab.ts';
import { msgBarFiles } from '../src/view/province/index.ts';
import { msgBarEmpty, msgBarPost, type MsgBar } from '../src/app/msgbar.ts';
import { AppSession } from '../src/app/session.ts';
import { LOCALE_SDB } from '../src/view/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const DIR = join(workDir(), '24-ui-tails/msgbar');
const RECREATE = 'python3 -I stages/24-ui-tails/src/msgbar_frames.py shoot  (из корня репозитория; эталон под блокировкой)';
const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw 800×24
interface Msg { expire: number; text: string; red: boolean }
interface Mem { pf: number; clock: number; tutor: number; cur?: number; same?: number; msgs?: Msg[] }
interface Shot { png: string; tag: string; before: Mem; after: Mem }

function shots(): Shot[] {
  const p = join(DIR, 'index.json');
  if (!existsSync(p)) throw new Error(`Нет кадров эталона ${p}. Пересоздать: ${RECREATE}`);
  return JSON.parse(readFileSync(p, 'utf8')) as Shot[];
}
const curOf = (m: Mem): Msg | null => (m.cur !== undefined && m.cur >= 0 ? m.msgs?.[m.cur] ?? null : null);

describe('полоса сообщений провинции против кадров эталона (msgbar_frames.py)', () => {
  it.skipIf(!existsSync(join(DIR, 'index.json')))('метки памяти: часы = 10 · кадр, срок = часы поста + 1000 / 6000; подсказки — на 300/900/1500/2100', () => {
    const xs = shots();
    for (const x of xs) expect(Math.abs(x.before.clock - 10 * x.before.pf), x.png).toBeLessThanOrEqual(10); // число: FUN_0818c590 — +10 за Process 0x40, Process каждый кадр провинции (метки читаются на ходу — ±1 кадр)
    const exp = (t: string) => xs.flatMap(x => x.before.msgs ?? []).find(m => m.text.startsWith(t))?.expire;
    expect(exp('Send your Slaves into the Farms')).toBe(3010 + 6000); // число: пост на счётчике 300 (часы 3010) + 6000
    expect(exp('Send your Slaves into the Lumber')).toBe(9010 + 6000); // число: 900
    expect(exp('Check the Province Info')).toBe(15010 + 6000); // число: 1500 (0x5dc)
    expect(exp('Construct buildings')).toBe(21010 + 6000); // число: 2100 (0x834)
    expect(exp('Time is not running')).toBe(27010 + 6000); // число: 2700 (0xa8c)
    for (const x of xs) for (const m of x.before.msgs ?? []) expect(m.red, x.png).toBe(true); // cWarningMsg — small_red
  });

  it.skipIf(!existsSync(join(DIR, 'index.json')))('нижняя полоса — 100 % в каждом кадре (текст, шрифт, место, сдвиг «маятника»)', async () => {
    const state = loadGame(gameFile('data/campaign/init.dat'));
    const files = diskFiles();
    const app = await AppSession.open(files);
    await app.res.load([LOCALE_SDB, ...msgBarFiles()]);
    const base = await msgBarLabFrame(files, state, {}, msgBarEmpty()), f = await msgBarLabFrame(files, state, {}, msgBarEmpty());
    const keyOf = (text: string) => app.res.sdb().entries.find(e => e.text.replace(/[ \t]+$/, '') === text)?.key;
    const out: string[] = [];
    let scrolled = 0, texts = new Set<string>();
    for (const x of shots()) {
      const b = readFileSync(join(DIR, x.png));
      const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      // кандидаты: сообщение до или после снимка; +0x84 — от метки «до» (или 0 после смены строки) до метки «после»
      const cands: { msg: Msg | null; same: number }[] = [];
      for (const m of [curOf(x.before), curOf(x.after)]) {
        const lo = Math.min(x.before.same ?? 0, x.after.same ?? 0), hi = Math.max(x.before.same ?? 0, x.after.same ?? 0);
        for (let s = 0; s <= hi; s++) if (s >= lo || (x.after.same ?? 0) < (x.before.same ?? 0)) cands.push({ msg: m, same: s });
      }
      let hit: { msg: Msg | null; same: number } | null = null;
      for (const c of cands) {
        let bar: MsgBar = msgBarEmpty();
        if (c.msg) {
          const k = keyOf(c.msg.text);
          expect(k, `${x.png}: строки «${c.msg.text}» нет в english.sdb`).toBeDefined();
          bar = msgBarPost(bar, k!, 1000); // число: срок не влияет на кадр
          bar = { ...bar, last: bar.msgs[0].id, same: c.same };
        }
        f.px.set(base.px);
        paintMsgBar(f, app.res, bar);
        if (diffArea(f, ref, BAR).residual === 0) { hit = c; dump(`msgbar-${x.png.replace('.png', '')}`, f); break; }
      }
      out.push(`${x.png}: ${hit ? `${hit.msg?.text.slice(0, 24) ?? '—'} +0x84=${hit.same}` : 'нет'}`);
      expect(hit, `${x.png}: полоса не сошлась ни при одном +0x84 из ${cands.length}`).not.toBeNull();
      if (hit!.msg) texts.add(hit!.msg.text);
      if (hit!.same > 0x14) scrolled++; // число: прокрутка после 0x14 кадров
    }
    if (process.env.THEO_MSGBAR_LOG) console.log(out.join('\n'));
    expect(texts.size, out.join('\n')).toBeGreaterThanOrEqual(2); // число: не меньше двух разных сообщений (критерий 3)
    expect(scrolled).toBeGreaterThan(0);
  }, 600_000);
});
