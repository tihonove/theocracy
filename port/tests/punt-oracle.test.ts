// Лодка испанцев cPunt против эталона (этап 23, stages/23-mechanics/out/scenarios.md, раздел «Лодка»).
// Записи — work/23-mechanics/punt/<сценарий>/ (stages/23-mechanics/src/punt/punt_oracle.py): «до» — сохранения эталона этапа 12
// с правкой кодеком порта; ufoList и поля провинции — из памяти игры (meta.json, снимки snap); кадры — экран эталона.
// Порт: то же «до» → те же команды (вход/выход, сутки Realm) на настоящем модуле миссий (остальное — заглушки) → сверка
// puntChecked (.tsg), лодок ufoList (точка, кадр, число) и кадра (пиксели корпуса — точно; тень и окно карты — счёт).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '@loaders/node/pngread.ts';
import { parseSprite } from '@loaders/formats/sprite.ts';
import { createRunner, loadGame, resolveModules, saveGame, type GameState, type ModuleSet, type Runner } from '../src/core/index.ts';
import { originalMissions, T } from '../src/missions/index.ts';
import { provinceLabFrame } from '../src/app/lab-views.ts';
import { PUNT_ANIM, PUNT_SHADOW } from '../src/app/punt-view.ts';
import { WIN_FULL, WIN_PANEL } from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { gameFile, workDir } from './lib/data.ts';
import { selap } from './lib/missions.ts';

const DIR = join(workDir(), '23-mechanics/punt');
const rec = (id: string, f: string) => join(DIR, id, f);
const have = (id: string) => existsSync(rec(id, 'meta.json'));
interface Snap { kind: string; tag?: string; prov?: { puntChecked: number; viewX: number; viewY: number; realMode: number } | null; ufo?: { vptr: string; punt?: { frame: number; x: number; y: number; alive: number } }[] | null; animFrames?: number }
const meta = (id: string): { events: Snap[]; puntLog: string[] } => JSON.parse(readFileSync(rec(id, 'meta.json'), 'utf8'));
const snap = (id: string, tag: string): Snap => meta(id).events.find(e => e.kind === 'snap' && e.tag === tag)!;
/** Лодки эталона в ufoList (cPunt — vptr 0x8361fe0). */
const oraclePunts = (sn: Snap) => (sn.ufo ?? []).filter(u => u.punt).map(u => ({ x: u.punt!.x, y: u.punt!.y, frame: u.punt!.frame }));
const load = (id: string, f: string): GameState => loadGame(new Uint8Array(readFileSync(rec(id, f))));
const checked = (s: GameState) => s.save.game.realm.provinces.items.flatMap((p, i) => (p.puntChecked ? [i] : []));
const P = selap();
const mods = (): ModuleSet => ({ ...resolveModules(), missions: originalMissions() });
const go = (r: Runner, ...cs: Parameters<Runner['send']>[0][]) => { for (const c of cs) r.send(c); return r.stepBy(0); };

const to565 = (rgba: Uint8Array, i: number) => // RGB888 кадра эталона → RGB565 (как tests/lib/province-frames.ts)
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: каналы RGBA

/** Сверка кадра порта с кадром эталона: корпус (непрозрачные пиксели punt_anim.spn в окне карты), тень (непрозрачные
 *  punt_shadow.spn вне корпуса), всё окно карты. [не совпало, всего]. */
async function compareFrame(s: GameState, prov: number, png: string) {
  const f = await provinceLabFrame(diskFiles(), 'province', s, { prov });
  const ref = decodePng(new Uint8Array(readFileSync(png)));
  const p = s.save.game.realm.provinces.items[prov], u = p.punts![0];
  const win = p.panelToggle ? WIN_PANEL : WIN_FULL;
  const anim = parseSprite(gameFile(PUNT_ANIM)).frames[0], shadow = parseSprite(gameFile(PUNT_SHADOW)).frames[0];
  const inWin = (x: number, y: number) => x >= win.x && x < win.x + win.w && y >= win.y && y < win.y + win.h;
  const bad = (x: number, y: number) => f.px[y * f.width + x] !== to565(ref.rgba, y * f.width + x);
  const hull = new Set<number>(), out = { hull: [0, 0], shadow: [0, 0], map: [0, 0], hullBad: new Set<number>() };
  for (let j = 0; j < anim.height; j++) for (let i = 0; i < anim.width; i++) {
    if (!anim.pixels[j * anim.width + i]) continue;
    const x = u.x - p.viewX + win.x + anim.x + i, y = u.y - p.viewY + win.y + anim.y + j;
    if (!inWin(x, y)) continue;
    hull.add(y * f.width + x); out.hull[1]++; if (bad(x, y)) { out.hull[0]++; out.hullBad.add(y * f.width + x); }
  }
  for (let j = 0; j < shadow.height; j++) for (let i = 0; i < shadow.width; i++) {
    if (!shadow.pixels[j * shadow.width + i]) continue;
    const x = u.x - p.viewX + win.x + shadow.x + i, y = u.y - p.viewY + win.y + shadow.y + j;
    if (!inWin(x, y) || hull.has(y * f.width + x)) continue;
    out.shadow[1]++; if (bad(x, y)) out.shadow[0]++;
  }
  for (let y = win.y; y < win.y + win.h; y++) for (let x = win.x; x < win.x + win.w; x++) { out.map[1]++; if (bad(x, y)) out.map[0]++; }
  return out;
}

describe.skipIf(!have('p25'))('p25: puntChecked[25] = 1 → вход, выход, снова вход', () => {
  it('ufoList при входе = эталон (одна лодка, точка, кадр 0); выход — сохранение с флагом; снова вход — одна, не две', async () => {
    const s = load('p25', 'before.tsg'), r = createRunner(s, mods(), P), p = s.save.game.realm.provinces.items[25];
    go(r, { type: 'enterProvince', province: 25 });
    expect(p.punts).toEqual(oraclePunts(snap('p25', 'in25-a')));
    expect(snap('p25', 'in25-a').animFrames).toBe(1); // DAT_08645098 = PUNT_FRAMES ✅
    r.stepBy(3_000_000); // число: 3 с — как пауза эталона между кадрами a и b
    expect(p.punts).toEqual(oraclePunts(snap('p25', 'in25-b')));
    go(r, { type: 'leaveProvince' });
    expect(p.punts).toBeUndefined();
    expect(checked(loadGame(saveGame(s)))).toEqual(checked(load('p25', 'after-exit.tsg')));
    go(r, { type: 'enterProvince', province: 25 });
    expect(p.punts).toEqual(oraclePunts(snap('p25', 'in25-c')));
    expect(meta('p25').puntLog).toEqual(['Punt added to province pixel(3556,712)', 'Punt added to province pixel(3556,712)']);
  });
  it('кадр: корпус лодки = эталон, кроме птиц cBird (пересечение расхождений кадров a, b, c и landing/in25 пусто)', { timeout: 120_000 }, async () => {
    // в 25 над лодкой летают птицы cBird (их у порта нет — анимации окружения, этап 25), вода анимирована (mapanim) —
    // поэтому корпус сверяется по пересечению: пиксель «не совпал», если не совпал на всех четырёх кадрах эталона
    const s = load('p25', 'before.tsg'), r = createRunner(s, mods(), P);
    go(r, { type: 'enterProvince', province: 25 });
    const shots = [rec('p25', 'in25-a.png'), rec('p25', 'in25-b.png'), rec('p25', 'in25-c.png'), ...(have('landing') ? [rec('landing', 'in25.png')] : [])];
    let common = null as Set<number> | null;
    for (const shot of shots) {
      const c = await compareFrame(s, 25, shot);
      console.log(`p25 ${shot.split('/').slice(-2).join('/')}: корпус ${c.hull.join('/')}, тень ${c.shadow.join('/')}, окно карты ${c.map.join('/')}`);
      expect(c.hull[1]).toBeGreaterThan(0);
      expect(c.hull[0] / c.hull[1]).toBeLessThan(0.01); // число: птица — меньше 1 % корпуса
      common = common ? new Set([...common].filter(i => c.hullBad.has(i))) : c.hullBad;
    }
    expect(common!.size).toBe(0);
  });
});

describe.skipIf(!have('p15-32-5'))('p15-32-5: лодка в 15 и 32, в 5 — нет', () => {
  it('ufoList и кадр в каждой: точки таблицы, в 5 — пусто при puntChecked = 1', { timeout: 120_000 }, async () => {
    const s = load('p15-32-5', 'before.tsg'), r = createRunner(s, mods(), P);
    for (const prov of [15, 32, 5]) { // число: провинции по порядку записи
      go(r, { type: 'enterProvince', province: prov });
      const p = s.save.game.realm.provinces.items[prov], sn = snap('p15-32-5', `in${prov}`);
      expect(p.punts ?? [], `${prov}`).toEqual(oraclePunts(sn));
      expect(p.puntChecked).toBe(sn.prov!.puntChecked);
      if (prov !== 5) expect([p.viewX, p.viewY]).toEqual([sn.prov!.viewX, sn.prov!.viewY]); // 5 — камера не правлена: эталон ограничил y 24 → 120 (BoundCoord1 при входе), порт — нет
      if (p.punts) {
        const c = await compareFrame(s, prov, rec('p15-32-5', `in${prov}.png`));
        console.log(`p15-32-5 in${prov}: корпус ${c.hull.join('/')}, тень ${c.shadow.join('/')}, окно карты ${c.map.join('/')}`);
        expect(c.hull[1]).toBeGreaterThan(0);
        expect(c.hull[0]).toBe(0);
      }
      if (prov !== 5) go(r, { type: 'leaveProvince' }); // число: последняя — без выхода (как запись)
    }
    expect(meta('p15-32-5').puntLog).toEqual(['Punt added to province pixel(5719,1486)', 'Punt added to province pixel(2432,913)']);
  });
});

describe.skipIf(!have('landing'))('landing: первая высадка испанцев → puntChecked[25], вход → лодка', () => {
  it('после высадки puntChecked = эталон (post.tsg), Spain0 +90 и осталось 2; вход в 25 → лодка = ufoList эталона; корпус = кадр', { timeout: 120_000 }, async () => {
    const s = load('landing', 'before.tsg'), post = load('landing', 'post.tsg'), r = createRunner(s, mods(), P);
    go(r, { type: 'resume' });
    const ev = [];
    for (let k = 0; k < 20 && s.save.game.realm.day < post.save.game.realm.day; k++) ev.push(...r.stepBy(s.save.game.realm.msPerDay * 1000)); // число: мкс в мс; предел суток
    go(r, { type: 'pause' });
    expect(s.save.game.realm.day).toBe(post.save.game.realm.day);
    expect(ev.filter(e => e.type === 'spainLanding').map(e => (e as { province: number }).province)).toEqual([25]); // число: высадка в 25
    expect(checked(s)).toEqual(checked(post));
    expect(checked(post)).toEqual([25]); // число: эталон — только 25
    const [a, b] = [s, post].map(x => x.save.game.missions.timers[T.spain0]);
    expect([a.day, a.extra]).toEqual([b.day, b.extra]);
    go(r, { type: 'enterProvince', province: 25 });
    const p = s.save.game.realm.provinces.items[25];
    expect(p.punts).toEqual(oraclePunts(snap('landing', 'in25')));
    const c = await compareFrame(s, 25, rec('landing', 'in25.png'));
    console.log(`landing in25: корпус ${c.hull.join('/')}, тень ${c.shadow.join('/')}, окно карты ${c.map.join('/')}`);
    expect(c.hull[0] / c.hull[1]).toBeLessThan(0.01); // число: птица cBird над корпусом (см. p25: пересечение пусто)
  });
});

describe('манифест записей (stages/23-mechanics/out/manifest-punt.sha256)', () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), '../../stages/23-mechanics/out/manifest-punt.sha256');
  it.skipIf(!have('p25'))('каждый файл на месте и с тем sha256', () => {
    const lines = readFileSync(file, 'utf8').split('\n').filter(l => l && !l.startsWith('#'));
    expect(lines.length).toBeGreaterThan(0);
    const bad = lines.filter(l => {
      const [h, path] = l.split(/\s+/);
      return createHash('sha256').update(readFileSync(join(workDir(), path))).digest('hex') !== h;
    });
    expect(bad).toEqual([]);
  });
});
