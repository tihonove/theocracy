// Этап 100 (замечание 60) против эталона: запись stages/100-battle-reenter/src/oracle100.sh (прогоны —
// work/100-battle-reenter/<набор>-{a,b}/, sha256 — stages/100-battle-reenter/out/manifest-oracle100.sha256).
//   A: бой в своей 25 до конца → окно итогов → Ok → Realm → сохранение;  B: Load → правый клик по 25 → 10 с → Escape → сохранение.
// Наборы: d — сохранение «до» собрано портом (сцена e-win этапа 51 без не-бойцов врага: 15 мечников против 4, боевой ИИ);
// s1 / s5 — новая партия, враг консолью (`man swordsman 1 N`) в своей 25.
// Сверяется: (1) эталон грузил ровно сцену порта; (2) бой порта от той же сцены — люди игрока на тех же местах, что в
// сохранении A эталона, в списке врага — призраки (у эталона тоже); (3) повторный вход от сохранения A эталона тем же
// вводом в порте (AppSession): музыка — мир (эталон cd.log: cat=3), окна выхода нет (эталон: Escape → сразу Realm Shell),
// люди после выхода — как в сохранении B эталона.
// Пересоздать сцену d: THEO_WRITE_D=1 npx vitest run tests/battle-reenter-100-oracle.test.ts; запись — oracle100.sh (под блокировкой).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, type ManList, type Province, type SaveData } from '../src/core/index.ts';
import { readSave } from '../src/core/save/index.ts';
import { hostilesPresent } from '../src/view/panels/province/hostiles.ts';
import { workDir } from './lib/data.ts';
import { apply, frames, playWorld } from './playthrough/lib/play.ts';
import { ENEMY, ev, GHOST, hasScene, loadAndEnter, PLAYER, reenterPeaceful, S, sceneBytes, ticks } from './lib/reenter100.ts';

const W = join(workDir(), '100-battle-reenter');
const PROV = 25, ESC = 1; // число: своя провинция Halls of Freedom; eKeyCode Escape
const SETS = ['d', 's1', 's5'] as const;
const has = (set: string) => ['a', 'b'].every(r => existsSync(join(W, `${set}-${r}`, 'save/save00.tsg')) && existsSync(join(W, `${set}-${r}`, 'cd.log')));
const bytesOf = (f: string) => { const b = readFileSync(f); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };
const saveOf = (set: string, r: 'a' | 'b'): SaveData => readSave(bytesOf(join(W, `${set}-${r}`, 'save/save00.tsg')));
const pos = (p: Province) => menOf(p.men[PLAYER]).filter(m => m.cur[0] > 0 && m.doing !== GHOST).map(m => `${m.index}:${m.x},${m.y}`).sort();
const ghosts = (l: ManList | undefined) => (l ? menOf(l) : []).filter(m => m.doing === GHOST).map(m => m.index).sort((a, b) => a - b);
/** Правило до этапа: «чужие» — непустой список другого племени (≠ 9) при непустом списке игрока. */
const oldRule = (p: Province) => p.men[PLAYER].groups.length + p.men[PLAYER].singles.length > 0 &&
  p.men.some((l, t) => t !== PLAYER && t !== 9 && l && l.groups.length + l.singles.length > 0); // число: племя 9 — предметы

/** cd.log эталона: смены режима cCDPlayer (cat) в провинции и дорожки (ev=play) — по кадрам провинции. */
function cdLog(set: string, r: 'a' | 'b') {
  const lines = readFileSync(join(W, `${set}-${r}`, 'cd.log'), 'utf8').split('\n').filter(l => l.includes('ev=play'));
  return lines.map(l => Object.fromEntries(l.split(' ').map(kv => kv.split('=')))).map(o => ({ pf: +o.pf, cat: +o.cat, track: +o.t0 }));
}
const gameLog = (set: string, r: 'a' | 'b') => readFileSync(join(W, `${set}-${r}`, 'game.log'), 'utf8');

if (process.env.THEO_WRITE_D && hasScene()) {
  mkdirSync(join(W, 'd-save'), { recursive: true });
  writeFileSync(join(W, 'd-save/save00.tsg'), sceneBytes());
}

describe.skipIf(!SETS.every(has))('эталон этапа 100: повторный вход после победы', () => {
  it('эталон, прогоны A: бой в своей 25 и победа (режим 2), после — Realm; в сохранении набора d в списке врага два призрака', () => {
    for (const set of SETS) {
      const log = gameLog(set, 'a');
      expect(log).toContain('Battle situation begin');
      expect(log).toContain('Battle situation end.');
      expect(cdLog(set, 'a').some(x => x.cat === 2)).toBe(true); // число: режим 2 — бой
      const p = saveOf(set, 'a').game.realm.provinces.items[PROV];
      expect([p.owner, p.underAttack]).toEqual([PLAYER, 0]);
    }
    const p = saveOf('d', 'a').game.realm.provinces.items[PROV];
    expect(ghosts(p.men[ENEMY])).toEqual([326, 348]); // число: призраки мечников Axocopan (d-a/save00.tsg)
    expect(menOf(p.men[ENEMY]).length).toBe(2);
    expect(oldRule(p)).toBe(true); // правило порта до этапа: «бой» — отсюда музыка боя и окно выхода
    expect(hostilesPresent(p, PLAYER)).toBe(false); // FUN_081d7e40 — только живые
  });

  it('эталон, прогоны B: повторный вход — мир (режим 3, дорожка 5 — без боевой 6/7), Escape — сразу Realm Shell (окна выхода нет)', () => {
    for (const set of SETS) {
      const cd = cdLog(set, 'b').filter(x => x.pf > 0);
      expect(cd.length).toBeGreaterThan(0);
      expect(cd[0].cat).toBe(3); // число: режим 3 — провинция без боя
      expect(cd.every(x => x.cat !== 2)).toBe(true); // число: режим 2 (бой) — ни разу
      const log = gameLog(set, 'b'), enter = log.lastIndexOf('Shell Changed to Province Shell'), back = log.indexOf('Shell Restored to Realm Shell', enter);
      expect(enter).toBeGreaterThan(0);
      expect(back).toBeGreaterThan(enter);
      expect(log.slice(enter, back)).not.toMatch(/Battle situation begin/);
      expect(pos(saveOf(set, 'b').game.realm.provinces.items[PROV])).toEqual(pos(saveOf(set, 'a').game.realm.provinces.items[PROV])); // люди на местах
    }
  });

  it.skipIf(!hasScene())('набор d: эталон грузил сцену порта; бой порта от неё — люди игрока на тех же местах, в списке врага призраки', async () => {
    const scene = sceneBytes();
    expect(Buffer.from(bytesOf(join(W, 'd-save/save00.tsg'))).equals(Buffer.from(scene))).toBe(true);
    const s = loadGame(scene), w = await playWorld(s, [PROV]);
    s.timer.locks = 0;
    apply(s, [{ type: 'enterProvince', province: PROV }], w);
    const f = frames(s, 8000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')); // число: предел кадров
    frames(s, 60, w); // число: окно итогов (50 кадров) и выход
    expect(s.screen.kind).toBe('realm');
    const pc = s.save.game.realm.provinces.items[PROV], o = saveOf('d', 'a').game.realm.provinces.items[PROV];
    expect(pos(pc)).toEqual(pos(o));
    const pf = cdLog('d', 'a').find(x => x.cat === 1 && x.pf > 0)!.pf; // кадр провинции, на котором эталон вышел в Realm
    expect(Math.abs(f.n - pf)).toBeLessThanOrEqual(5); // число: порт 220 кадров до конца боя, эталон 221 до выхода
    // призраки врага: у эталона 326 и 348, у порта — они и ещё три (учёт ссылок cManREF — известное расхождение, этап 26)
    expect(ghosts(pc.men[ENEMY])).toEqual(expect.arrayContaining([326, 348]));
    expect(menOf(pc.men[ENEMY]).every(m => m.doing === GHOST)).toBe(true);
    expect(hostilesPresent(pc, PLAYER)).toBe(false);
  }, 600_000);

  for (const set of SETS) {
    for (const mode of ['classic', 'web'] as const) {
      it(`набор ${set}, ${mode}: от сохранения A эталона тем же вводом — мир, Escape сразу в Realm, люди как в сохранении B`, async () => {
        const app = await loadAndEnter(bytesOf(join(W, `${set}-a`, 'save/save00.tsg')), mode); // прогон B: Load → правый клик по 25
        expect(app.musicScreen()).toBe('province'); // эталон: cat=3
        ticks(app, 10 * S); await app.settled(); // эталон: 10 с без ввода
        expect(app.musicScreen()).toBe('province');
        expect(app.provExitInfo()?.hostiles).toBe(false);
        ev(app, { kind: 'key', code: ESC, qualifier: 0 }); await app.settled(); app.tick(0);
        expect(app.shell.windows?.provExit ?? null).toBeNull(); // эталон: Escape → сразу Realm Shell
        expect(app.shell.screen).toBe('realm');
        const want = pos(saveOf(set, 'b').game.realm.provinces.items[PROV]);
        expect(pos(app.game!.state.save.game.realm.provinces.items[PROV])).toEqual(want); // люди — как в сохранении B
        await reenterPeaceful(app); // и ещё раз — то же
        expect(pos(app.game!.state.save.game.realm.provinces.items[PROV])).toEqual(want);
      }, 600_000);
    }
  }
});

