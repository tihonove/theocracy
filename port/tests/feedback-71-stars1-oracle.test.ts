// Этап 71, замечание 40: Stars1 Charge of the Stars против записей эталона (stages/71-feedback-15/out/research-40.md §4). Записи —
// stages/71-feedback-15/src/stars_oracle.py → work/71-feedback-15/spells/<сцена>/ (start.tsg, rnd.jsonl, trace.jsonl с полями звёзд
// Stars1, meta.json, shots.jsonl + shots/v*.png; манифест out/manifest-40.txt). Без записей тесты пропускаются.
//   1. Траектории: порт ведёт сцену кадр в кадр (как magicRun этапа 27) и на каждом снимке сравнивает звёзды объектов Stars1
//      фазы 3 — px, py, vx, vy, delay каждой из 50 и общий счётчик урона (пары объектов — по жрецу и кадру фазы).
//   2. Кадры: на кадрах окна f1…f2 каждого скриншота эталона порт рисует экран провинции с камерой эталона (вид 0, без панели) —
//      «после» (как рисует теперь: stars1Sprites) и «до» (правка выключена: один spellSprite в posX/posY, как до этапа 71); лучший
//      кадр окна — доля пикселей окна карты, отличных от скриншота (|ΔR|+|ΔG|+|ΔB| > 24).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadScene, menDiff, spellsDiff, type MRow } from './lib/magic-exact.ts';
import { countAfter, portEnter, portFrame, portFrameNo } from './lib/rng-battles.ts';
import { ctxOf } from './lib/economy.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { workDir } from './lib/data.ts';
import { applySpawn } from '../src/lab/magic-exact.ts';
import { stepInPlace, PROVINCE_FRAME_US } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { spellSprite } from '../src/app/magic-view.ts';
import { paintProvinceScreen } from '../src/view/province/index.ts';
import { createFrame, frameToRgba } from '../src/view/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { decodePng } from '@loaders/node/pngread.ts';

const STARS1 = 13; // число: номер cSpell_Stars1
const KEYS = ['px', 'py', 'vx', 'vy', 'delay'] as const;
const SUN5 = 'data/spell/sun5.sp0';
const dirOf = (n: string) => join(workDir(), '71-feedback-15/spells', n);
const has = (n: string) => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(dirOf(n), f)));
const SCENES = ['stars1r', 'stars1x3'].filter(has);
type OStars = { px: number[]; py: number[]; vx: number[]; vy: number[]; delay: number[]; wound: number };
type Row = Omit<MRow, 'ufo'> & { ufo: (MRow['ufo'][number] & { stars?: OStars })[]; prov?: { viewX: number; viewY: number } };

describe.skipIf(!SCENES.length)('Stars1: звёзды порта против записи эталона кадр в кадр', () => {
  it.each(SCENES)('%s: ГСЧ, люди, заклинания и все 50 звёзд каждого объекта — до конца записи', async name => {
    const sc = loadScene(name, {}, dirOf(name));
    const ca = countAfter(sc.calls);
    const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
    const byF = new Map(sc.trace.map(r => [r.f, r as Row]));
    const last = sc.trace.at(-1)!.f - 1;
    let starFrames = 0, starsCompared = 0;
    const why: string[] = [];
    for (;;) {
      const f = portFrameNo(p.s);
      if (f < 0 || f > last) break;
      for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
      const o = ca.get(f);
      if (o !== undefined && o !== p.s.rng.main.count + 1) why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`);
      const r = byF.get(f);
      if (r) {
        const d = menDiff(p.s, sc.prov, r as MRow); if (d.length) why.push(`люди @${f}: ${d[0]}`);
        const sd = spellsDiff(p.s, sc.prov, r as MRow); if (sd) why.push(`заклинания @${f}: ${sd}`);
        // пары — по жрецу и кадру фазы (порядок одновременных объектов в ufoList у порта и эталона разный ❓ — на сложение не влияет)
        const os = r.ufo.filter(u => u.no === STARS1 && u.phase === 3).sort((a, b) => a.caster - b.caster || a.pf - b.pf); // число: фаза 3
        const ps = (p.s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? []).filter(x => x.no === STARS1 && x.phase === 3)
          .sort((a, b) => a.caster - b.caster || a.frame - b.frame);
        if (os.length) starFrames++;
        if (os.length !== ps.length) why.push(`звёзды @${f}: объектов эталон ${os.length}, порт ${ps.length}`);
        else for (let k = 0; k < os.length; k++) {
          const S = os[k].stars!;
          for (const key of KEYS) {
            const b = ps[k].data[key] as number[], i = S[key].findIndex((v, j) => v !== b[j]);
            if (i >= 0) why.push(`звёзды @${f}: объект ${k} ${key}[${i}] эталон ${S[key][i]}, порт ${b[i]}`);
          }
          if (S.wound !== ps[k].data.wound) why.push(`звёзды @${f}: wound эталон ${S.wound}, порт ${String(ps[k].data.wound)}`);
          starsCompared += S.px.length;
        }
      }
      if (why.length) break;
      if (f === last) break;
      const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd);
      if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
      else portFrame(p);
    }
    console.log(`${name}: кадров до ${last}; снимков со звёздами ${starFrames}, звёздо-снимков ${starsCompared}; ${why.join('; ') || 'расхождений нет'}`);
    expect(why).toEqual([]);
    expect(starFrames).toBeGreaterThan(100); // число: в записи есть звёзды (stars1r — 222 снимка, stars1x3 — 237)
  }, 600_000);
});

const TOL = 24, Y0 = 30, Y1 = 570; // число: допуск суммы |ΔRGB| (своё); окно карты без верхней и нижней полос
const SHOTS = SCENES.filter(n => existsSync(join(dirOf(n), 'shots.jsonl')));

describe.skipIf(!SHOTS.length)('Stars1: кадры порта против скриншотов эталона', () => {
  it.each(SHOTS)('%s: «после» — у фона эталона, «до» — заметно дальше', async name => {
    const dir = dirOf(name), sc = loadScene(name, {}, dir);
    const shots = readFileSync(join(dir, 'shots.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { f1: number; f2: number; file?: string });
    const want = new Map<number, string>();
    for (const s of shots) if (s.file && s.f1 < s.f2) for (let f = s.f1; f <= s.f2; f++) want.set(f, s.file);
    const cams = new Map(sc.trace.map(r => [r.f, (r as Row).prov!]));
    const ref = new Map<string, ArrayLike<number>>();
    const app = await AppSession.open(diskFiles());
    const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
    const last = sc.trace.at(-1)!.f - 1;
    const best = new Map<string, { before: number; after: number }>();
    const diff = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
      let n = 0;
      for (let i = Y0 * 800 * 4; i < Y1 * 800 * 4; i += 4) // число: ширина кадра, RGBA
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > TOL) n++;
      return n / ((Y1 - Y0) * 800); // число: ширина кадра
    };
    for (;;) {
      const f = portFrameNo(p.s);
      if (f < 0 || f > last) break;
      for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
      const v = want.get(f), cam = cams.get(f) ?? [...cams.values()].at(-1)!;
      const spells = (p.s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? []).filter(x => x.no === STARS1);
      if (v && spells.some(x => x.phase >= 2)) { // число: фаза 2 — звёзды заданы
        if (!ref.has(v)) ref.set(v, decodePng(new Uint8Array(readFileSync(join(dir, v)))).rgba);
        const base = await provinceLabScreen(app, p.s, { prov: sc.prov, v: 0, panel: 0, x: cam.viewX, y: cam.viewY });
        const after = createFrame(); paintProvinceScreen(after, app.res, base, app.params);
        const old = [...(base.missiles ?? []).filter(m => !(m.file === SUN5 && m.onCell)), ...spells.map(x => spellSprite(x)).filter(x => x !== null)];
        const before = createFrame(); paintProvinceScreen(before, app.res, { ...base, missiles: old }, app.params);
        const o = ref.get(v)!, b = diff(frameToRgba(before), o), a = diff(frameToRgba(after), o);
        const cur = best.get(v);
        best.set(v, { before: Math.min(b, cur?.before ?? 1), after: Math.min(a, cur?.after ?? 1) });
      }
      if (f === last) break;
      portFrame(p);
    }
    const rows = [...best].sort(([x], [y]) => x.localeCompare(y));
    console.log(`${name}: ${rows.map(([v, r]) => `${v.replace(/^shots\/|\.png$/g, '')} до ${(r.before * 100).toFixed(2)} % / после ${(r.after * 100).toFixed(2)} %`).join('; ')}`);
    expect(rows.length).toBeGreaterThan(10); // число: скриншотов со звёздами (stars1r — 16, stars1x3 — 18)
    const sum = (k: 'before' | 'after') => rows.reduce((s, [, r]) => s + r[k], 0);
    for (const [v, r] of rows) {
      expect(r.after, v).toBeLessThanOrEqual(r.before + 1e-4); // число: «после» не хуже «до» (кадры без видимых звёзд — равны)
      expect(r.after, v).toBeLessThan(0.012); // число: фон без звёзд ≈ 0,35 %, один кадр без звёзд — 1,08 % (research-40.md §4)
    }
    expect(sum('after')).toBeLessThan(sum('before') / 2); // число: в сумме «после» вдвое ближе к эталону
    expect(rows.filter(([, r]) => r.after <= 0.005).length).toBeGreaterThanOrEqual(rows.length - 2); // число: 0,5 % — у фона эталона
  }, 900_000);
});
