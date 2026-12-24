// Критерий 9 этапа 8: смена владельца провинции (Province_ChangeOwner 0x81d6570, вызов из FUN_081c94c0 в конце боя) в
// порте против записи эталона owner/rep1 (кусок З2, stages/8-combat/src/owner.py; старт — owner/start.tsg из
// battles/B1/start.tsg + игроку отдана провинция 32, stages/8-combat/src/owner_save.ts). Эталон: Load → провинция 25 →
// консолью враг-мечник (кадр первого появления в трассе) → `killtribe 0` (свой мечник №280 — HP 0 в кадре трассы) →
// 50 кадров без людей игрока → конец боя → бойцы только у племени 1 → провинция племени 1 → Realm → after.tsg.
// Порт: тот же старт → вход → враг в кадр трассы с полями трассы (и Man_GoToWork(1), как консоль) → в кадр «HP 0» —
// Man_Die всем людям игрока (консоль killtribe) → кадры до выхода в Realm. Сверяется: кадр смены владельца (blds.jsonl),
// флаги боя по кадрам, и после выхода — с after.tsg эталона: владелец, племя 20 зданий, драгоценности племён (доля
// jewel/число провинций старого владельца), племя и каста людей провинции, emptyDays.
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadGame, menOf, readSave, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type GameState, type Man, type World,
} from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { createMan } from '../src/economy/index.ts';
import { goToWork, gridFor, isAlive, kill, moveCtx, provLive } from '../src/combat/index.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { ctxOf } from './lib/economy.ts';
import { provRes } from './lib/province-frames.ts';
import { workDir } from './lib/data.ts';

const D = join(workDir(), '8-combat/owner');
const REP = join(D, 'rep1');
const HOME = 25; // число: провинция 25 — owner.py
const have = ['meta.json', 'trace.jsonl', 'blds.jsonl', 'after.tsg'].every(f => existsSync(join(REP, f))) && existsSync(join(D, 'start.tsg'));

interface TMan { x: number; y: number; hp: number; st: number; xp: number; tribe: number; caste: number; mode: number; status: number; doing: number }
interface BRow { f: number; tribe: Record<string, number>; prov: { owner: number; battleSituation: number; battleStatFrames: number; hostilesPresent: number } }

const menOfProv = (s: GameState): Man[] => s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? [...menOf(l)] : []));
const pick = (m: Man) => `${m.index}:${m.tribe}/${m.caste}`;

describe.skipIf(!have)('смена владельца провинции против эталона owner/rep1 (Province_ChangeOwner)', () => {
  it('враг остался один → конец боя → провинция племени 1: кадр, здания, драгоценности, люди = эталону', async () => {
    const meta = JSON.parse(readFileSync(join(REP, 'meta.json'), 'utf8')) as { foe: number[]; own: number };
    const trace = readFileSync(join(REP, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { f: number; men: Record<string, TMan> });
    const blds = readFileSync(join(REP, 'blds.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as BRow);
    const after = readSave(new Uint8Array(readFileSync(join(REP, 'after.tsg'))));
    const foe = meta.foe[0];
    const fFoe = trace.find(r => r.men[String(foe)])!.f;
    const fKill = trace.find(r => r.men[String(meta.own)]?.hp === 0)!.f;
    const fOwner = blds.find(r => r.prov.owner !== 0)!.f;

    const s: GameState = loadGame(new Uint8Array(readFileSync(join(D, 'start.tsg'))));
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
    const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
    const P = selapParams();
    const events: GameEvent[] = [];
    const g = s.save.game, p = g.realm.provinces.items[HOME];
    const jewel0 = [g.tribes[0].jewel, g.tribes[1].jewel], n0 = g.realm.provinces.items.filter(x => x.owner === 0).length;
    events.push(...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world));
    const frame = () => (s.screen.kind === 'province' ? s.screen.frames : Number.POSITIVE_INFINITY);
    const ctx = () => moveCtx(s, HOME, gridFor(s, HOME, world.terrain)!, { ...ctxOf(s, P), terrain: world.terrain, dispatch: () => {} });
    const flags: string[] = [];
    let ownerAt: number | null = null, last = 0;
    while (frame() < 2000) { // число: предел кадров
      events.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world));
      const f = frame();
      if (f === fFoe) { // консоль: man swordsman 1 1 — поля из трассы, Man_GoToWork(1)
        const t = trace.find(r => r.f === f)!.men[String(foe)];
        const m = createMan(s, p, t.caste, t.tribe, 3, ctxOf(s, P)); // число: причина 3 — стоит
        Object.assign(m, { index: foe, x: t.x, y: t.y, xp: t.xp });
        m.cur[0] = t.hp; m.cur[1] = t.st;
        goToWork(ctx(), m, true);
      }
      // консоль killtribe 0 — между кадрами: в кадр трассы fKill у эталона HP уже 0, а флаги боя этого кадра ещё «враги есть»
      // (трасса читает поля посреди кадра) — порт убивает после кадра fKill
      if (f === fKill) { const c = ctx(); for (const m of menOfProv(s)) if (m.tribe === 0 && isAlive(m)) kill(c, m); }
      if (ownerAt == null && p.owner !== 0) ownerAt = Number.isFinite(f) ? f : last + 1; // смена владельца — в кадре выхода
      if (!Number.isFinite(f)) break;
      last = f;
      const br = blds.find(r => r.f === f), b = provLive(p).battle;
      if (br && b && f < fOwner && (br.prov.battleSituation !== +b.situation || br.prov.battleStatFrames !== b.statFrames || br.prov.hostilesPresent !== +b.hostiles))
        flags.push(`${f}: ${JSON.stringify(br.prov)} / порт ${+b.situation},${b.statFrames},${+b.hostiles}`);
    }
    const pa = after.game.realm.provinces.items[HOME];
    // живые (и cMitemObj) — сверка; призраки (doing 10) из start.tsg эталон держит в списках и переводит новому владельцу,
    // порт убирает их в первом же кадре (ссылок нет) — расхождение жизни призраков, не смены владельца (assumptions.md §7)
    const refAll = pa.men.flatMap(l => (l ? [...menOf(l)] : []));
    const portMen = menOfProv(s).filter(m => m.cur[0] > 0).map(pick).sort(), refMen = refAll.filter(m => m.cur[0] > 0).map(pick).sort();
    const ghosts = refAll.filter(m => m.cur[0] <= 0), portGhosts = menOfProv(s).filter(m => m.cur[0] <= 0);
    console.log(`owner/rep1: враг @${fFoe}, killtribe @${fKill}; смена владельца — эталон @${fOwner}, порт @${ownerAt}; ` +
      `драгоценности 0/1: было ${jewel0.join('/')} (провинций у игрока ${n0}), эталон ${after.game.tribes[0].jewel}/${after.game.tribes[1].jewel}, ` +
      `порт ${g.tribes[0].jewel}/${g.tribes[1].jewel}; флаги боя: ${flags.length ? flags.slice(0, 3).join('; ') : 'как у эталона'}; ` +
      `призраки: эталон ${ghosts.length} (все — племени ${[...new Set(ghosts.map(m => m.tribe))].join(',')}), порт ${portGhosts.length}; ` +
      `живые люди провинции (номер:племя/каста): эталон ${JSON.stringify(refMen)}, порт ${portMen.length}` +
      (JSON.stringify(portMen) === JSON.stringify(refMen) ? ' — те же' : `\n  только эталон ${JSON.stringify(refMen.filter(x => !portMen.includes(x)))}\n  только порт ${JSON.stringify(portMen.filter(x => !refMen.includes(x)))}`));
    expect(showBld(bldDiffs(s.save, after))).toBe(''); /* все поля построек — этап 95 */
    expect(ownerAt).toBe(fOwner);
    expect(flags).toEqual([]);
    expect(s.screen.kind).toBe('realm');
    expect(p.owner).toBe(pa.owner);
    expect(p.buildings.map(b => [b.index, b.tribe])).toEqual(pa.buildings.map(b => [b.index, b.tribe]));
    expect([g.tribes[0].jewel, g.tribes[1].jewel]).toEqual([after.game.tribes[0].jewel, after.game.tribes[1].jewel]);
    expect(p.emptyDays).toBe(pa.emptyDays);
    expect(portMen).toEqual(refMen);
    for (const m of portGhosts) expect(m.tribe, `призрак ${m.index}`).toBe(refAll.find(x => x.index === m.index)?.tribe);
    expect(events).toContainEqual(expect.objectContaining({ type: 'provinceOwner', province: HOME, from: 0, to: 1 }));
  }, 600_000);
});
