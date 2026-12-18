// Этап 71, замечание 39, второй заход: путь человека без браузера — AppSession (тот же код, что /play.html), веб-режим или
// классика: главное меню → Load → слот с сохранением человека → Realm → правый щелчок по провинции → ближний вид → щелчок
// левой кнопкой по КАЖДОМУ своему стоящему на земле ювелиру (середина его спрайта на кадре, затем середина рамки касты) и
// рамкой вокруг него. Камера ставится на ювелира (прыжок камеры), щелчок — события мыши AppSession.input (как main.ts).
//   cd stages/71-feedback-15/src && node --import ./register.mjs scan39-app.ts <web|classic> <ширина> save01:43 save01:6 …
// Вывод — сводка по слоту/провинции и случаи «не выделен»; work/71-feedback-15/scan39/app-<режим>-<save>-<prov>.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { camWindow } from '../../../port/src/app/province-input.ts';
import { centerShift } from '../../../port/src/app/web-mode.ts';
import { combatPose } from '../../../port/src/app/combat-view.ts';
import { menOf, type Man } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { cellCenter, MAN_H, MAN_W, manAnim, manFrame, manRect, manRectFar, manShift } from '../../../port/src/view/province/index.ts';

const [mode, widthArg, ...targets] = process.argv.slice(2);
const WEB = mode === 'web', WIDTH = Number(widthArg ?? 1422);
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const OUT = join(homedir(), 'workspace/theocracy/work/71-feedback-15/scan39');
mkdirSync(OUT, { recursive: true });
const JEWELER = 14, FRAME = 83_334; // число: каста Kezmuves; мкс кадра провинции
const files = diskFiles();
type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

async function open(save: string, prov: number): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(HUMAN, `${save}.tsg`)))]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: WEB ? 'web' : 'classic' });
  if (WEB) app.resize(WIDTH);
  const cx = () => centerShift(app.frameWidth());
  const press = (p: Pt, button = 0) => { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0); };
  const at = (r: { x: number; y: number; w: number; h: number }) => { const c = center(r); press({ x: c.x + cx(), y: c.y }); };
  at(app.lay.menu.buttons.find(b => b.id === 'load')!.rect); await app.settled();
  at(app.lay.saveLoad.slots[0]!); await app.settled(); app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error(`${save}: не Realm (${app.shell.screen})`);
  // точка провинции на карте Realm: середина её точек сетки (provinceAt — та же функция, что у правого щелчка)
  const rc = app.realmPanelCtx()!;
  const pts: Pt[] = [];
  for (let y = 40; y < 560; y += 4) for (let x = 0; x < 800; x += 4) if (rc.provinceAt(x, y) === prov) pts.push({ x, y }); // число: шаг сетки
  if (!pts.length) throw new Error(`${save}: провинции ${prov} нет на карте`);
  const m = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
  const p = pts.reduce((b, q) => (Math.hypot(q.x - m.x, q.y - m.y) < Math.hypot(b.x - m.x, b.y - m.y) ? q : b));
  press({ x: p.x + cx(), y: p.y }, 2); await app.settled(); app.tick(0);
  for (let i = 0; i < 30 && !(app.shell.screen === 'game' && app.shell.province === prov && app.game?.state.save.game.realm.provinces.items[prov]); i++) { await app.settled(); app.tick(0); }
  if (app.shell.screen !== 'game' || app.shell.province !== prov) throw new Error(`${save}: не вошли в ${prov} (${app.shell.screen} ${app.shell.province})`);
  for (let i = 0; i < 12; i++) { app.tick(FRAME); await app.settled(); } // число: кадры после входа (панель выехала, вход расставил людей)
  if (!process.env.FAR && app.shell.prov!.viewId !== 0) { app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.input({ kind: 'key', code: 0x26, qualifier: 0 }); app.input({ kind: 'keyup', code: 0x26 }); app.tick(0); } // число: F1 (eKeyCode 0x26)
  return app;
}

for (const t of targets) {
  const [save, pv] = t.split(':'), P = Number(pv);
  const app = await open(save, P);
  const g = app.game!, p = g.state.save.game.realm.provinces.items[P];
  const js = (process.env.ALL ? p.men.flatMap(l => (l ? menOf(l) : [])) : menOf(p.men[0]).filter(m => m.caste === JEWELER)).filter(m => m.building === 0 && m.x !== 0xffff); // число: «нет места»
  const stat = { save, prov: P, mode, width: app.frameWidth(), viewId: app.shell.prov!.viewId, onGround: js.length, inside: menOf(p.men[0]).filter(m => m.caste === JEWELER && m.building !== 0).length,
    spriteClick: 0, spriteOk: 0, rectClick: 0, rectOk: 0, box: 0, boxOk: 0, otherPicked: 0 };
  const bad: unknown[] = [];
  if (process.env.FAR) { // дальний вид: щелчок по середине квадрата человека (FUN_080992d0) и рамка вокруг
    for (const j of js) {
      const rf = manRectFar(j, manShift(j, combatPose(j))), win0 = camWindow(app.shell.prov!);
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: rf.x - (win0.w >> 1), y: rf.y - (win0.h >> 1) } } };
      app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.tick(0);
      const cam = app.shell.prov!, win = camWindow(cam), q = { x: rf.x + 2 - cam.view.x + win.x, y: rf.y + 2 - cam.view.y + win.y };
      app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button: 0 }); app.tick(0); app.input({ kind: 'up', ...q, button: 0 }); app.tick(0);
      const sel = [...cam.selectedMen, ...app.shell.prov!.selectedMen].length ? [...app.shell.prov!.selectedMen] : [];
      stat.rectClick++; if (sel.length === 1 && sel[0] === j.index) stat.rectOk++; else bad.push({ kind: 'far', index: j.index, cell: [j.x, j.y], q, sel, viewId: app.shell.prov!.viewId });
    }
    console.log(JSON.stringify(stat), bad.length ? `не выделен: ${bad.length}` : '', JSON.stringify(bad.slice(0, 3)));
    continue;
  }
  for (const j of js) {
    // камера: ювелир посреди окна карты
    const c0 = cellCenter(j.x, j.y, MAN_W, MAN_H);
    const win0 = camWindow(app.shell.prov!);
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: c0.x - (win0.w >> 1), y: c0.y - (win0.h >> 1) } } };
    app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.tick(0); // число: мышь посреди кадра
    const cam = app.shell.prov!, win = camWindow(cam);
    const sh = manShift(j, combatPose(j)), c = { x: c0.x + sh.x - cam.view.x + win.x, y: c0.y + sh.y - cam.view.y + win.y };
    // середина непрозрачных пикселей спрайта на экране
    const a = manAnim(j), k = manFrame(app.res, j, combatPose(j)?.step ?? 0, combatPose(j)?.dir ?? j.dir);
    let mid: Pt | null = null;
    if (a && k !== null && app.res.has(a.spn)) {
      const fr = app.res.sprite(a.spn).sprite.frames[k];
      let n = 0, sx = 0, sy = 0;
      if (fr) for (let y = 0; y < fr.height; y++) for (let x = 0; x < fr.width; x++) if (fr.pixels[y * fr.width + x]) { n++; sx += c.x + fr.x + x; sy += c.y + fr.y + y; }
      if (n) mid = { x: Math.round(sx / n), y: Math.round(sy / n) };
    }
    const r = manRect(j, c), rc = center(r);
    const click = (q: Pt) => {
      app.input({ kind: 'move', ...q }); app.tick(0); app.input({ kind: 'down', ...q, button: 0 }); app.tick(0); app.input({ kind: 'up', ...q, button: 0 }); app.tick(0);
      return [...app.shell.prov!.selectedMen];
    };
    const tryAt = (q: Pt, kind: 'sprite' | 'rect') => {
      const sel = click(q), ok = sel.length === 1 && sel[0] === j.index;
      if (kind === 'sprite') { stat.spriteClick++; if (ok) stat.spriteOk++; } else { stat.rectClick++; if (ok) stat.rectOk++; }
      if (!ok) { if (sel.length) stat.otherPicked++; bad.push({ kind, index: j.index, caste: j.caste, tribe: j.tribe, help: app.hoverHelp?.(), cell: [j.x, j.y], doing: j.doing, wb: j.workBuilding, q, sel, bld: app.shell.prov!.selectedBuilding }); }
      click({ x: win.x + 2, y: win.y + win.h - 3 }); // число: снять выделение щелчком в угол окна
    };
    if (mid) tryAt(mid, 'sprite');
    tryAt(rc, 'rect');
    // рамка вокруг (±6 пикс.)
    const a0 = { x: r.x - 6, y: r.y - 6 }, b0 = { x: r.x + r.w + 6, y: r.y + r.h + 6 }; // число: запас рамки
    app.input({ kind: 'move', ...a0 }); app.tick(0); app.input({ kind: 'down', ...a0, button: 0 }); app.tick(0);
    app.input({ kind: 'move', ...b0 }); app.tick(0); app.input({ kind: 'up', ...b0, button: 0 }); app.tick(0);
    stat.box++; if (app.shell.prov!.selectedMen.includes(j.index)) stat.boxOk++; else bad.push({ kind: 'box', index: j.index, cell: [j.x, j.y], sel: [...app.shell.prov!.selectedMen] });
  }
  writeFileSync(join(OUT, `app-${mode}-${save}-${P}.json`), JSON.stringify({ stat, bad }, null, 1));
  console.log(JSON.stringify(stat), bad.length ? `не выделен: ${bad.length}` : '');
}
