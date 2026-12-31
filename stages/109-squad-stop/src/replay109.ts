// Этап 109: порт против записи эталона (oracle109.py) кадр в кадр и таблицы по кадрам.
//   node --import ./stages/109-squad-stop/src/alias.ts stages/109-squad-stop/src/replay109.ts <сцена> [table|men]
// Порт: Load start.tsg → вход в 25 → консоль (spawnConsole) → manMove → menOrder stop/holdpos в кадры прихода приказа из записи
// (первый кадр, где у отряда виден userCmd приказа). Сверка: число вызовов ГСЧ, все люди провинции, сервер шага 18.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROVINCE_FRAME_US, stepInPlace, type Command } from '../../../port/src/core/index.ts';
import { liveOf } from '../../../port/src/combat/index.ts';
import { countAfter, loadBattle, menDiff, portEnter, portFrameNo, portMen, spawnConsole, srvDiff } from '../../../port/tests/lib/rng-battles.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { workDir } from '../../../port/tests/lib/data.ts';

const [name, what = ''] = process.argv.slice(2);
const PROV = 25, COMM = 280;
interface Row { mode: number; status: number; userCmd: number; x: number; y: number; hp: number; doing: number; leader: number; tribe: number; destX: number; destY: number; atkTarget: number }
const dir = join(workDir(), '109-squad-stop/oracle', name);
const b = loadBattle(dir, PROV);
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { spawns: { ids: number[]; frames: [number, number] }[]; orders: { cmd: 'move' | 'stop' | 'hold'; frames: [number, number]; dest?: [number, number] }[] };
const rows = b.trace.map(r => ({ f: r.f, men: r.men as unknown as Record<string, Row> }));
const ctor = b.calls.filter(c => c.at.some(a => a?.startsWith('FUN_081beb80')) && !c.at.some(a => a?.startsWith('FUN_081da420')));
const spawns = meta.spawns.map(sp => ({ frame: [...new Set(ctor.filter(c => c.pf >= sp.frames[0] && c.pf <= sp.frames[1]).map(c => c.pf))][0], ids: [...sp.ids].sort((x, y) => x - y) }));
const inSquad = (id: string, m: Row) => +id === COMM || m.leader === COMM;
/** Приказ виден у человека: «идти» — командир перешёл в mode 0; Stop / Hold — идущий встал (6 или 7 / 0xd) либо приказ ждёт конца шага (ucmd, +0x98). */
const CODE = { move: 1, stop: 0xd, hold: 0xf };
const taken = (cmd: 'move' | 'stop' | 'hold', i: string, m: Row, q?: Row): boolean => {
  if (!q) return false;
  if (cmd === 'move') return +i === COMM && m.mode === 0 && q.mode !== 0;
  const c = (m as unknown as { ucmd?: number }).ucmd, c0 = (q as unknown as { ucmd?: number }).ucmd;
  return (c === CODE[cmd] && c0 !== CODE[cmd]) || ((q.mode === 0 || q.mode === 10) && (m.mode === 6 || m.mode === 7) && m.status === 0xd);
};
/** Кадры прихода приказов. Повторные нажатия — отдельный приказ, если снова виден ucmd. */
const orders: { frame: number; cmd: Command }[] = [];
for (const o of meta.orders) {
  let prev: Record<string, Row> | null = null, lastF = 0;
  for (const r of rows) {
    if (r.f > o.frames[1] + 40) break;
    if (r.f >= o.frames[0] && prev && (o.cmd !== 'move' || !lastF)) {
      const n = Object.entries(r.men).filter(([i, m]) => inSquad(i, m) && taken(o.cmd, i, m, prev![i]));
      const first = !lastF && n.length >= (o.cmd === 'move' ? 1 : 2); // один подчинённый встаёт и сам (дошёл, Follow → Rest)
      // повторное нажатие: у большинства отряда разом снова ждёт приказ (Stop 0xd или его следствие «сесть» 0x12)
      const wait = (q: Record<string, Row>) => Object.entries(q).filter(([i, m]) => inSquad(i, m) && [CODE[o.cmd], 0x12].includes((m as unknown as { ucmd?: number }).ucmd ?? 0)).length;
      const again = lastF && wait(r.men) - wait(prev) >= 6;
      if (first || again) {
        orders.push({ frame: r.f, cmd: (o.cmd === 'move' ? { type: 'manMove', tribe: 0, province: PROV, men: [COMM], x: o.dest![0], y: o.dest![1] }
          : { type: 'menOrder', tribe: 0, province: PROV, men: [COMM], order: o.cmd === 'stop' ? 'stop' : 'holdpos', code: 0 }) as Command });
        lastF = r.f;
      }
    }
    prev = r.men;
  }
}
// held=<кадров>: сверх записи Stop / Hold ещё <кадров> кадров подряд (худший случай автоповтора) — только порт, сверки с эталоном нет
if (what === 'nostop') for (let k = orders.length - 1; k >= 0; k--) if ((orders[k].cmd as { order?: string }).order) orders[k].frame = 1e9; // без Stop / Hold — марш дальше (только порт)
const held = Number(what.match(/^held=(\d+)$/)?.[1] ?? 0);
if (held) { const o = orders.at(-1)!; for (let k = 1; k < held; k++) orders.push({ ...o, frame: o.frame + k }); }
console.log(name, 'консоль', JSON.stringify(spawns), 'приказы', orders.slice(0, 14).map(o => `${(o.cmd as { order?: string }).order ?? 'move'}@${o.frame}`).join(', '), 'клавиша', JSON.stringify(meta.orders.map(o => o.frames)));

const ca = countAfter(b.calls), byF = new Map(b.trace.map(r => [r.f, r]));
const last = b.trace.at(-1)!.f - 1;
const p = await portEnter(b);
let rng = 0, men = 0, srv = 0, rngBad = 0;
const port = new Map<number, Record<string, Row>>();
for (;;) {
  const f = portFrameNo(p.s);
  for (const sp of spawns) if (sp.frame === f) spawnConsole(p, { ...b, spawn: sp });
  if (f < 0) break;
  const o = ca.get(f), r = byF.get(f);
  if (o !== undefined && o !== p.s.rng.main.count + 1) rngBad++;
  if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; console.log(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
  if (r && !men) { const d = menDiff(p.s, PROV, r); if (d.length) { men = f; console.log(`люди @${f}: ${d.slice(0, 6).join(' | ')}`); } }
  if (r && !srv) { const d = srvDiff(p.s, PROV, r as never); if (d) { srv = f; console.log(`сервер @${f}: ${d}`); } }
  const snap: Record<string, Row> = {};
  for (const [i, m] of portMen(p.s, PROV)) { const lv = liveOf(m); snap[i] = { mode: lv.rt.mode, status: lv.rt.status, userCmd: lv.mv.userCmd?.cmd ?? 0, x: m.x, y: m.y, hp: m.cur[0], doing: m.doing, leader: 0, tribe: m.tribe, destX: lv.mv.destX, destY: lv.mv.destY, atkTarget: lv.ft?.attackTarget ?? 0 }; }
  port.set(f, snap);
  if (f >= last) break;
  p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: orders.filter(x => x.frame === f + 1).map(x => x.cmd) }, p.mods, selapParams(), p.world));
}
console.log(`${name}: ГСЧ ${rng ? `@${rng} (кадров с расхождением ${rngBad})` : 'до конца'}, люди ${men || 'до конца'}, сервер ${srv || 'до конца'}; последний кадр ${last}`);

// ---- таблицы: первый удар после приказа, пути подчинённых
const at = orders.at(-1)!.frame;
const stop0 = what === 'nostop' ? Number(process.argv[4]) : orders.find(o => (o.cmd as { order?: string }).order)?.frame ?? at;
const squad = Object.entries(rows.find(r => r.f >= stop0 - 1)!.men).filter(([i, m]) => inSquad(i, m)).map(([i]) => i);
const show = (m?: Row) => (m ? `(${m.x},${m.y}) ${m.mode}/${m.status}${m.userCmd ? ' u' + m.userCmd : ''} d${m.doing}${m.destX >= 0 ? ` →(${m.destX},${m.destY})` : ''}${m.atkTarget ? ' ⚔' + m.atkTarget : ''} hp${m.hp}` : '—');
for (const [who, get] of [['эталон', new Map(rows.map(r => [r.f, r.men]))], ['порт', port]] as const) {
  const hits: Record<string, number> = {}, foeHit: number[] = [], own: number[] = [];
  let prev: Record<string, Row> | undefined;
  for (const [f, m] of [...get].sort((x, y) => x[0] - y[0])) {
    if (f >= stop0) for (const [i, v] of Object.entries(m)) {
      if (squad.includes(i) && (v.doing === 4 || v.doing === 5) && !hits[i]) hits[i] = f;
      if (prev?.[i] && v.hp < prev[i].hp) (squad.includes(i) ? own : v.tribe === 1 ? foeHit : []).push(f);
    }
    prev = m;
  }
  console.log(`${who}: стоп @${stop0}; первый замах отряда ${Math.min(...Object.values(hits))}; урон врагу ${foeHit.slice(0, 4)}; урон отряду ${own.slice(0, 4)}; замахи ${JSON.stringify(hits)}`);
}
if (what === 'men') for (const i of squad) {
  console.log('--', i);
  let pk = '';
  for (const r of rows) { if (r.f < stop0 - 2) continue; const m = r.men[i]; const k = m && `${m.mode}/${m.status} ${m.destX},${m.destY} ${m.atkTarget}`; if (k !== pk) { console.log(r.f, show(m)); pk = k; } }
}
if (what === 'table') for (const df of [-1, 0, 1, 2, 5, 10, 20, 30, 45, 60, 90, 120, 200]) {
  const m = byF.get(stop0 + df)?.men as unknown as Record<string, Row> | undefined;
  console.log(`== +${df} (${stop0 + df})`);
  for (const i of squad) console.log(' ', i, 'эталон', show(m?.[i]), '| порт', show(port.get(stop0 + df)?.[i]));
}
