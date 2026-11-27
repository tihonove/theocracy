// Этап 30, К6: падение браузерного автопрогона К5 (soak.md) — вход в провинцию 11 новой партии правым кликом по карте Realm.
// В 11 (владелец 7) живые люди двух чужих племён — 6 и 7 (init.dat); если войти, SetupBattleAI (0x8060ec0) — Fatal «More than
// one tribe on the province» (у оригинала тоже 📖). Но оригинал туда правым кликом не пускает: FUN_081a9500(…, 1) входит только в
// свою провинцию без осад (realm+0x5c0 = 0) или в провинцию «под атакой» (+0x40a31), иначе в режиме карты 0 — ничего 📖;
// ✅ эталон: новая партия и снимок падения порта (Load) — правый клик по 11 и 22: остаёмся в Realm, Fatal нет; по 25 — вход
// (work/0-oracle/runs/k6-new-11, k6-crash-11). Исправлено в оболочке (app/realm-enter.ts, shell.ts) — проверяется здесь.
// Вход «походом» (провинция под атакой) в 11: со вторых суток в списке 11 — миссия 8 (TwoRings, Initialize с первых суток),
// обработчик миссий запрещает боевой ИИ (cMissionHandler::vslot5 0x8217cd0) — падения нет; проверяется ниже.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { mapEnterAllowed } from '../../src/app/realm-enter.ts';
import { loadGame, menOf, newGame as coreNewGame, saveGame, stepInPlace, type GameState } from '../../src/core/index.ts';
import { battleAiAllowed, provinceList } from '../../src/missions/machine.ts';
import { realmProvinceAt } from '../../src/view/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { gameFile, workDir } from '../lib/data.ts';
import { selap } from '../lib/realm.ts';
import { click, newGame, toRealm } from '../lib/port-saves.ts';
import { apply, playMods, playWorld, realmWorld } from './lib/play.ts';

const PROV = 11; // число: провинция падения (browser-crash.json)
const OWN = 25; // число: своя провинция новой партии (Halls of Freedom)
const RIGHT = 2; // число: правая кнопка
const CRASH = join(workDir(), '30-playthrough-2/soak/browser-crash-before.tsg');
/** Чужие племена 0…7 с живыми (FUN_08147e70: hp > 0, doing ∉ {2, 10}). */
const aliens = (s: GameState, prov: number): number[] => {
  const p = s.save.game.realm.provinces.items[prov];
  return p.men.map((l, t) => (l && t < 8 && t !== s.save.game.playerTribe && menOf(l).some(m => m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10) ? t : -1)).filter(t => t >= 0); // число: племена 0…7; doing 2, 10
};

/** Точка экрана в каждой провинции (пиксель маски, ближайший к центру области) — по виду Realm сеанса. */
function pointsOf(app: AppSession): Map<number, { x: number; y: number }> {
  const v = app.realmView()!, acc = new Map<number, { n: number; x: number; y: number; px: { x: number; y: number }[] }>();
  for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: экран 800×600
    const p = realmProvinceAt(app.res, v, x, y);
    if (p === null) continue;
    const a = acc.get(p) ?? { n: 0, x: 0, y: 0, px: [] };
    a.n++; a.x += x; a.y += y; a.px.push({ x, y }); acc.set(p, a);
  }
  const out = new Map<number, { x: number; y: number }>();
  for (const [p, a] of acc) {
    const cx = a.x / a.n, cy = a.y / a.n, d = (q: { x: number; y: number }) => (q.x - cx) ** 2 + (q.y - cy) ** 2;
    out.set(p, a.px.reduce((b, q) => (d(q) < d(b) ? q : b)));
  }
  return out;
}

/** Правый клик по каждой провинции карты: ни одного исключения; вход — только куда пускает FUN_081a9500. */
async function clickAll(app: AppSession): Promise<{ entered: number[]; refused: number[] }> {
  const pts = pointsOf(app), entered: number[] = [], refused: number[] = [];
  expect(pts.size).toBe(app.game!.state.save.game.realm.provinces.items.length);
  for (const [p, at] of [...pts].sort((a, b) => a[0] - b[0])) {
    const allowed = mapEnterAllowed(app.game!.state.save, p);
    const day = app.game!.state.save.game.realm.day;
    click(app, at, RIGHT); await app.settled(); app.tick(0); await app.settled();
    if (allowed) {
      expect(app.shell, `провинция ${p}`).toMatchObject({ screen: 'game', province: p });
      entered.push(p);
      await toRealm(app);
    } else {
      refused.push(p);
      expect(app.game!.state.screen.kind, `провинция ${p}`).toBe('realm');
      expect(app.game!.state.save.game.realm.day).toBe(day);
    }
    expect(app.shell.screen, `провинция ${p}`).toBe('realm');
  }
  return { entered, refused };
}

describe('вход в 11 новой партии — два чужих племени (падение К5, исправлено)', () => {
  it('init.dat: в 11 живые люди племён 6 и 7; других провинций с ≥ 2 чужими племенами нет', () => {
    const s = coreNewGame(gameFile('data/campaign/init.dat'));
    expect(aliens(s, PROV)).toEqual([6, 7]); // число: племена
    const many = s.save.game.realm.provinces.items.map((_, i) => i).filter(i => aliens(s, i).length >= 2);
    expect(many).toEqual([PROV]);
  });

  it('mapEnterAllowed (FUN_081a9500): своя без осад — да; чужая — нет; «под атакой» — да; своя при осаде — нет', () => {
    const s = coreNewGame(gameFile('data/campaign/init.dat'));
    const g = s.save.game, own = g.realm.provinces.items.map((p, i) => (p.owner === g.playerTribe ? i : -1)).filter(i => i >= 0);
    expect(own).toEqual([OWN]);
    g.realm.provinces.items.forEach((_, i) => expect(mapEnterAllowed(s.save, i), `провинция ${i}`).toBe(i === OWN));
    g.realm.provinces.items[PROV].underAttack = 1;
    expect(mapEnterAllowed(s.save, PROV)).toBe(true);
    g.realm.unk5c0 = 1;
    expect(mapEnterAllowed(s.save, OWN)).toBe(false);
    expect(mapEnterAllowed(s.save, PROV)).toBe(true);
    expect(mapEnterAllowed(s.save, 999)).toBe(false); // число: нет такой провинции
  });

  it('страница игры, новая партия: правый клик по каждой провинции Realm — исключений нет, вход только в свою 25', { timeout: 300_000 }, async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    expect(app.shell).toMatchObject({ screen: 'game', province: OWN });
    await toRealm(app);
    expect(app.shell.screen).toBe('realm');
    const r = await clickAll(app);
    expect(r.entered).toEqual([OWN]);
    expect(r.refused).toContain(PROV);
    expect(app.log.some(e => (e as { type: string }).type === 'unhandled')).toBe(false);
  });

  it.skipIf(!existsSync(CRASH))('страница игры, снимок падения (browser-crash-before.tsg) → Load → правый клик по каждой провинции', { timeout: 300_000 }, async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(CRASH))]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const load = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: load.x + 5, y: load.y + 5 }); // число: внутри кнопки
    await app.settled();
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
    await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    expect(aliens(app.game!.state, PROV)).toEqual([6, 7]); // число: племена
    const r = await clickAll(app);
    expect(r.refused).toContain(PROV);
    const g = app.game!.state.save.game;
    expect(r.entered.every(p => g.realm.provinces.items[p].owner === g.playerTribe)).toBe(true);
  });

  it('ядро: вход в 11 в первые сутки — Fatal (как у оригинала, если бы вошёл); со вторых суток миссия 8 запрещает боевой ИИ', async () => {
    const s = coreNewGame(gameFile('data/campaign/init.dat'));
    expect(provinceList(s, PROV)).toEqual([]);
    expect(battleAiAllowed(s, PROV)).toBe(true);
    const w = await playWorld(s, [PROV]);
    const s0 = loadGame(saveGame(s));
    expect(() => apply(s0, [{ type: 'enterProvince', province: PROV }], w)).toThrow(/More than one tribe on the province/);
    // сутки Realm: миссия 8 (TwoRings, провинция 11) — Initialize с первых суток (stages/12-missions/out/formulas.md §2.8)
    const mods = playMods(), day = s.save.game.realm.day;
    s.timer.locks = 0;
    for (let i = 0; i < 4 && s.save.game.realm.day < day + 2; i++) stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, selap(), realmWorld()); // число: до 2 суток; мс → мкс
    expect(s.save.game.realm.day).toBeGreaterThan(day);
    expect(provinceList(s, PROV).length).toBeGreaterThan(0);
    expect(battleAiAllowed(s, PROV)).toBe(false);
    expect(aliens(s, PROV)).toEqual([6, 7]); // число: племена
    apply(s, [{ type: 'enterProvince', province: PROV }], w);
    expect(s.screen).toMatchObject({ kind: 'province', province: PROV });
    expect(s.battleAi ?? null).toBeNull();
  }, 120_000);
});
