// Этап 69, замечание 36 (stages/69-hotkeys/out/research-g.md): клавиши g / u — горячие клавиши кнопок GROUP / UNGROUP панели
// группы (cVOAButton +0xbc: FUN_080cdb10 `+0xac0 = 0x12`, `+0xc44 = 0x20`) и UNGROUP панели одного (FUN_080c7f40, 0x20).
// До этапа у кнопки GROUP/UNGROUP группы клавиши не было — g молчала. Цепочка — страница игры (AppSession, модули игры):
// состояние каталога g69-* → Load → вход в 25 → клавиша 1 / 2 (набор) → g / u → отряды в партии.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { saveGame, startNewGame, type GameState, type Man } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { panelRegions } from '../src/view/panels/index.ts';
import { KEY_GROUP, KEY_UNGROUP } from '../src/view/panels/province/men.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { G69_COMM_A, G69_HERO, G69_STATES, g69Limit, g69Members, g69Singles } from '../states/built/group-g.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: мкс кадра провинции (команды панели — трубой, в начале кадра)
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
const fresh = async (): Promise<GameState> => startNewGame(await initEntry.load(src));
const build = async (id: string): Promise<GameState> => G69_STATES.find(b => b.id === id)!.build(await initEntry.load(src));

/** Load слота 1 с состоянием → Realm → правой кнопкой в 25. */
async function enter(st: GameState): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // правая кнопка — вход в 25
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  return app;
}
/** Боковая панель после входа скрыта (как у оригинала); пробел — показать (кнопка sp, +0xbc = 0x51). */
async function showPanel(app: AppSession) {
  if (!app.shell.prov!.panels?.side.open) await press(app, keyCodeOf(' ', 'Space'));
  expect(app.shell.prov!.panels!.side.open).toBe(true);
}
const press = async (app: AppSession, code: number, qualifier = 0) => { key(app, code, qualifier); await app.settled(); app.tick(FRAME); };
const own = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[HOME]!.men[0]!;
/** Отряды: командир → подчинённые (по возрастанию). */
const squads = (app: AppSession): Record<number, number[]> =>
  Object.fromEntries(own(app).groups.map(g => [g.leader.index, g.members.map((m: Man) => m.index).sort((a, b) => a - b)]));
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const ids = (app: AppSession) => panelRegions(app.panels[app.shell.prov!.panels!.side.child], app.panelCtx()!).map(r => r.id);
const K = (k: string) => keyCodeOf(k, `Key${k.toUpperCase()}`);
const D = (d: string) => keyCodeOf(d, `Digit${d}`);

describe('клавиши g / u: кнопки панелей (FUN_080cdb10, FUN_080c7f40)', () => {
  it('eKeyCode g = 0x12, u = 0x20 (KeyboardEvent по месту клавиши, и в русской раскладке)', () => {
    expect([KEY_GROUP, KEY_UNGROUP]).toEqual([0x12, 0x20]); // число: FUN_080cdb10 +0xac0 / +0xc44
    expect([K('g'), K('u'), keyCodeOf('п', 'KeyG'), keyCodeOf('г', 'KeyU')]).toEqual([KEY_GROUP, KEY_UNGROUP, KEY_GROUP, KEY_UNGROUP]);
  });
  it('состояния g69-* — в каталоге', () => { for (const b of G69_STATES) expect(BUILT_STATES).toContain(b); });
});

describe('страница игры: состояние → Load → 25 → набор → g / u', () => {
  it('g69-singles: 1 → GROUP → g — бойцы в отряде героя; 2 → UNGROUP одного → u — отряд распущен', async () => {
    const { set1 } = g69Singles(await fresh());
    const app = await enter(await build('g69-singles'));
    expect(squads(app)[G69_HERO]).toEqual([]);
    await showPanel(app);
    await press(app, D('1'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted(set1));
    expect(ids(app)).toContain('men-group');
    await press(app, K('g'));
    expect(squads(app)[G69_HERO]).toEqual(sorted(set1.filter(i => i !== G69_HERO)));
    expect(own(app).singles.some(m => set1.includes(m.index))).toBe(false);
    await press(app, K('g')); // повторно: тот же отряд (свои подчинённые годны, CanFormSquad)
    expect(squads(app)[G69_HERO]).toEqual(sorted(set1.filter(i => i !== G69_HERO)));
    await press(app, D('2'));
    expect(app.shell.prov!.selectedMen).toEqual([G69_HERO]);
    expect(ids(app)).toContain('man-ungroup');
    await press(app, K('u'));
    expect(squads(app)[G69_HERO]).toEqual([]);
  }, 120_000);

  it('g69-singles: Shift + g, Alt + g, Ctrl + g — не GROUP (модификатор кнопки +0xc0 = 0)', async () => {
    const app = await enter(await build('g69-singles'));
    await showPanel(app);
    await press(app, D('1'));
    for (const q of [{ shiftKey: true }, { altKey: true }, { ctrlKey: true }]) await press(app, K('g'), qualifierOf(q));
    expect(squads(app)[G69_HERO]).toEqual([]);
  }, 120_000);

  it('g69-members: g — копейщик уходит из чужого отряда к герою, мечник вступает; 2 (два командира) → UNGROUP → u — оба распущены', async () => {
    const g = g69Members(await fresh());
    const app = await enter(await build('g69-members'));
    expect(squads(app)[G69_HERO]).toEqual(sorted(g.archers));
    expect(squads(app)[G69_COMM_A]).toEqual(sorted(g.spears));
    await showPanel(app);
    await press(app, D('1'));
    // выделенный командир заменяет своих подчинённых (Add FUN_081c03f0, app/selection.ts: командир снимает своих) — лучников в выделении нет
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted([G69_HERO, g.spears[0]!, g.sword]));
    expect(ids(app)).toContain('men-group');
    await press(app, K('g'));
    expect(squads(app)[G69_HERO]).toEqual(sorted([...g.archers, g.spears[0]!, g.sword]));
    expect(squads(app)[G69_COMM_A]).toEqual([g.spears[1]!]);
    await press(app, D('2'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted([G69_HERO, G69_COMM_A]));
    expect(ids(app)).toContain('men-ungroup');
    expect(ids(app)).not.toContain('men-group');
    await press(app, K('g')); // GROUP нет — g ничего не делает
    expect(squads(app)[G69_COMM_A]).toEqual([g.spears[1]!]);
    await press(app, K('u'));
    expect([squads(app)[G69_HERO], squads(app)[G69_COMM_A]]).toEqual([[], []]);
  }, 120_000);

  it('g69-limit: в отряде 10 = LAMADRIVER_INFERIORS — GROUP есть, g: лишняя лама не вступает (отряд полон)', async () => {
    const app = await enter(await build('g69-limit'));
    const limit = app.params!.LAMADRIVER_INFERIORS;
    const g = g69Limit(await fresh(), limit);
    expect(squads(app)[g.driver]).toHaveLength(limit);
    await showPanel(app);
    await press(app, D('1'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted([g.driver, g.extra])); // ламы отряда — за погонщиком
    expect(ids(app)).toContain('men-group');
    await press(app, K('g'));
    expect(squads(app)[g.driver]).toHaveLength(limit);
    expect(squads(app)[g.driver]).not.toContain(g.extra);
    expect(own(app).singles.map(m => m.index)).toContain(g.extra);
    await press(app, D('2'));
    await press(app, K('u'));
    expect(squads(app)[g.driver]).toEqual([]);
  }, 120_000);

  it('панель скрыта: g и u действуют — клавиши кнопок скрытой панели работают (ProcessTree без проверки видимости, этап 69)', async () => {
    const { set1 } = g69Singles(await fresh());
    const app = await enter(await build('g69-singles'));
    expect(app.shell.prov!.panels!.side.open).toBe(false); // после входа панель скрыта
    await press(app, D('1'));
    expect(app.shell.prov!.panels!.side.open).toBe(false);
    await press(app, K('g'));
    expect(squads(app)[G69_HERO]).toEqual(sorted(set1.filter(i => i !== G69_HERO)));
    await press(app, D('2'));
    await press(app, K('u'));
    expect(squads(app)[G69_HERO]).toEqual([]);
    expect(app.shell.prov!.panels!.side.open).toBe(false); // панель так и не показалась
  }, 120_000);
});
