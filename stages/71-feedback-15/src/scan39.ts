// Этап 71, замечание 39, второй заход: скан «виден, но не выделяется» по тактам на сохранениях человека.
//   cd stages/71-feedback-15/src && node --import ./register.mjs scan39.ts [save:prov[:ticks[:every]]] …
// По умолчанию — все слоты/провинции с ювелирами (research-39.md), 2000 тактов, каждый 5-й такт.
// На каждом такте скана — каждый свой человек на карте (+0xe9 = 0, клетка ≠ 0xffff): рисуется ли (в матрице людей — один на
// клетку, как рисует paintPeople), где (центр клетки + сдвиг идущего, поза combatPose — та же, что у кадра игры); затем
// попадание manAtNear (FUN_081dd510) по непрозрачным пикселям его спрайта (кадр позы) и по середине рамки касты, и щелчок
// кодом страницы (provMouseDown / provMouseUpHit) по середине спрайта — выделен ли он. Вывод — сводка и случаи «виден, но
// щелчок по спрайту не выделяет его», work/71-feedback-15/scan39/<save>-<prov>.json.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { menOf, type Man, type Province } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
import { Resources } from '../../../port/src/view/index.ts';
import { cellCenter, MAN_H, MAN_W, manAnim, manAtNear, manFrame, manMatrix, manRect, manShift, menOnMap, mapWindow, peopleFiles, sceneMap, screenFiles } from '../../../port/src/view/province/index.ts';
import { combatPose } from '../../../port/src/app/combat-view.ts';
import { provInputIdle, provMouseDown, provMouseUpHit, type ProvCamLike, type ProvinceCtx } from '../../../port/src/app/province-input.ts';
import { selAdd } from '../../../port/src/app/selection.ts';

const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const OUT = join(homedir(), 'workspace/theocracy/work/71-feedback-15/scan39');
mkdirSync(OUT, { recursive: true });
const SAVES = Array.from({ length: 10 }, (_, k) => `save0${k}.tsg`).filter(n => existsSync(join(HUMAN, n)));
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (SAVES.includes(n) ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const cat = buildCatalog(readOracleDescs(), SAVES);
const DEF = ['save01:0', 'save01:6', 'save01:43', 'save02:0', 'save02:6', 'save02:43', 'save06:0', 'save06:6', 'save07:0', 'save07:6', 'save00:22'];
const JEWELER = 14;
const res = new Resources(files);

for (const arg of process.argv.slice(2).length ? process.argv.slice(2) : DEF) {
  const [sv, pv, tv, ev, act] = arg.split(':');
  const P = Number(pv), T = Number(tv ?? 2000), EVERY = Number(ev ?? 5);
  const s = await openSession(cat, src, parseAddress(`view=play&state=human/${sv}.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${P}&t=1`));
  const p: Province = s.state.save.game.realm.provinces.items[P];
  await res.load(screenFiles(p));
  const ctx: ProvinceCtx = { res, province: p, grid: sceneMap(res, p).grid, playerTribe: 0, speed: 0 };
  const stat = { samples: 0, drawn: 0, walking: 0, hidden: 0, noSpriteHit: 0, centerMiss: 0, clickFail: 0, selAddFail: 0, jewelerWalking: 0, jewelerSamples: 0 };
  const cases: unknown[] = [];
  const byState = new Map<string, { n: number; bad: number }>();
  const js = () => menOf(p.men[0]).filter(m => m.caste === JEWELER);
  for (let t = 1; t <= T; t++) {
    if (t === 5 && act) { // число: такт приказа
      const base = { tribe: 0, province: P };
      if (act === 'leave') for (const b of p.buildings.filter(b => js().some(j => j.building === b.index))) await s.send({ type: 'assignWorkers', ...base, building: b.index, caste: JEWELER, count: 0 } as never);
      if (act === 'move') for (const j of js().filter(j => j.building === 0)) await s.send({ type: 'manMove', ...base, men: [j.index], x: j.x + 6, y: j.y + 24 } as never); // число: клетка приказа
      if (act === 'work') { const gs = p.buildings.find(b => b.index === Number(process.env.GS ?? 133)); if (gs) await s.send({ type: 'manToBuilding', ...base, men: js().filter(j => j.building === 0).map(j => j.index), building: gs.index } as never); }
    }
    if (t === 400 && act === 'leave') for (const j of js().filter(j => j.building === 0)) await s.send({ type: 'manMove', tribe: 0, province: P, men: [j.index], x: j.x - 4, y: j.y + 20 } as never); // число: потом — пройтись
    s.step();
    if (t % EVERY) continue;
    await res.load(peopleFiles(p));
    const men = menOnMap(p), mm = manMatrix(men);
    for (const m of menOf(p.men[0])) {
      if (m.building !== 0 || m.x === 0xffff) continue; // число: «нет места»
      stat.samples++;
      if (m.caste === JEWELER) { stat.jewelerSamples++; if (m.doing === 1) stat.jewelerWalking++; }
      if (mm.get(m.y * 0x10000 + m.x) !== m) { stat.hidden++; continue; } // число: ключ клетки
      stat.drawn++;
      if (m.doing === 1) stat.walking++;
      const pose = combatPose(m), sh = manShift(m, pose), c0 = cellCenter(m.x, m.y, MAN_W, MAN_H), c = { x: c0.x + sh.x, y: c0.y + sh.y };
      // непрозрачные пиксели спрайта
      const a = manAnim(m), k = manFrame(res, m, pose?.step ?? 0, pose?.dir ?? m.dir);
      let px = 0, hit = 0, mid: { x: number; y: number } | null = null;
      if (a && k !== null && res.has(a.spn)) {
        const fr = res.sprite(a.spn).sprite.frames[k];
        if (fr) {
          let sx = 0, sy = 0;
          for (let y = 0; y < fr.height; y += 2) for (let x = 0; x < fr.width; x += 2) {
            if (fr.pixels[y * fr.width + x] === 0) continue;
            const w = { x: c.x + fr.x + x, y: c.y + fr.y + y };
            px++; sx += w.x; sy += w.y;
            if (manAtNear(w, p, { pose: combatPose }) === m) hit++;
          }
          if (px) mid = { x: Math.round(sx / px), y: Math.round(sy / px) };
        }
      }
      const r = manRect(m, c), rc = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
      const centerOk = manAtNear(rc, p, { pose: combatPose }) === m;
      // щелчок кодом страницы по середине спрайта
      const at = mid ?? rc;
      let cam: ProvCamLike = { view: { x: at.x - 300, y: at.y - 250 }, viewId: 0, panel: false, selectedMen: [], selectedBuilding: null, input: provInputIdle() }; // число: середина окна
      const win = mapWindow(false), sp = { x: at.x - cam.view.x + win.x, y: at.y - cam.view.y + win.y };
      cam = provMouseDown(cam, sp, 0, ctx);
      const sel = provMouseUpHit(cam, sp, 0, 0, ctx).cam.selectedMen;
      const clickOk = sel.length === 1 && sel[0] === m.index;
      const addOk = selAdd([], m, p).includes(m.index);
      const key = `c${m.caste} doing${m.doing} wb${m.workBuilding ? 1 : 0} goal${m.work?.goal ? 1 : 0} cargo${m.cargo.some(x => x) ? 1 : 0}`;
      const bs = byState.get(key) ?? { n: 0, bad: 0 }; bs.n++;
      const bad = (px > 0 && hit === 0) || !addOk || (!clickOk && sh.x === 0 && sh.y === 0 && hit > px / 2);
      if (px > 0 && hit === 0) stat.noSpriteHit++;
      if (!centerOk) stat.centerMiss++;
      if (!clickOk) stat.clickFail++;
      if (!addOk) stat.selAddFail++;
      if (bad) bs.bad++;
      byState.set(key, bs);
      if (bad || (!clickOk && m.caste === JEWELER)) {
        if (cases.length < 400) cases.push({ t, index: m.index, caste: m.caste, doing: m.doing, cell: [m.x, m.y], shift: sh, pose, px, hit, centerOk, clickOk, sel, addOk, wb: m.workBuilding, work: m.work, hp: m.cur[0] });
      }
    }
  }
  const out = { save: sv, prov: P, ticks: T, every: EVERY, stat, byState: Object.fromEntries([...byState].sort()), cases };
  writeFileSync(join(OUT, `${sv}-${P}${act ? '-' + act : ''}.json`), JSON.stringify(out, null, 1));
  console.log(sv, P, act ?? '', JSON.stringify(stat), 'плохих состояний:', [...byState].filter(([, v]) => v.bad).map(([k, v]) => `${k}: ${v.bad}/${v.n}`).join('; ') || 'нет');
}
