// Этап 109: правила Stop / Hold у отряда строевого командира — юниты к таблице «Почему так» stages/109-squad-stop/out/research.md 📖
// (псевдокод cMan.c, cFormationLeader.c); против эталона — tests/squad-stop-109-oracle.test.ts. Уже есть и здесь не повторено:
// «достаёт» FUN_080afc30 при guardFlag 1 и 0 — tests/formation-assign-88.test.ts; guardFlag 1 от holdpos — tests/combat-squad.test.ts.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { addInferior, fightOf, formPos, gridFor, liveOf, moveCtx, needGuard, provLive, takeMeleeHit, MODE } from '../src/combat/index.ts';
import { formationAttack, formReset } from '../src/combat/formation-fight.ts';
import { dropFormLook } from '../src/combat/look.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const WALK = 1, STAND = 0xd, GATHER = 0x10, CMD_MOVE = 1, CMD_STOP = 0xd, CMD_ATTACK = 7; // число: doing 1; status 0xd, 0x10; userCmd 1, 0xd, 7
const DEST = { x: 60, y: 30 }; // число: цель марша командира

/** Comm1 (30, 30) и мечники на местах строя вокруг; приказы «стоп» от addInferior сняты. */
function squadAt(f: Field, cells: readonly (readonly [number, number])[]): { c: ReturnType<typeof cOf>; L: Man; men: Man[] } {
  const L = put(f, 'Comm1', 30, 30);
  L.formationLeading = 1;
  const men = cells.map(([x, y]) => put(f, 'Swordsman', x, y));
  const c = cOf(f);
  for (const m of men) expect(addInferior(c, L, m)).toBe(true);
  for (const m of [L, ...men]) liveOf(m).mv.userCmd = null;
  return { c, L, men };
}
/** Командир посреди шага марша: приказ (Stop) будет ждать конца шага. */
function midStep(L: Man): void {
  const { rt, mv } = liveOf(L);
  rt.mode = MODE.move; rt.status = 0; L.doing = WALK; mv.frame = 1; mv.endFrame = 8; mv.stepAcc = 0; // число: status 0 — идёт; анимация шага 8 кадров
  mv.destX = DEST.x; mv.destY = DEST.y; mv.userCmd = { cmd: CMD_STOP, flag: true };
}

describe('Rest / 0x10 — куда собираться (cMan::Process 0x80a4062…0x80a522c)', () => {
  const gathering = (f: Field) => {
    const { L, men: [m] } = squadAt(f, [[32, 32]]); // число: клетка в стороне от командира
    m.x = 32; m.y = 40; // число: сбит со своего места
    const { rt, mv } = liveOf(m);
    rt.mode = MODE.rest; rt.status = GATHER; mv.frame = 19; mv.endFrame = 20; // число: стойка кончается — логика в этом кадре
    return { L, m };
  };
  it('командир ещё в «идти» (доделывает шаг) → приказ «идти» с флагом к месту строя у ЦЕЛИ МАРША (FUN_080a85d0)', () => {
    const f = field(), { L, m } = gathering(f);
    midStep(L);
    frame(f);
    const c = cOf(f), at = formPos(c, m, DEST);
    expect(at).not.toEqual(formPos(c, m));
    expect(liveOf(L).rt.mode).toBe(MODE.move); // Stop командира ещё ждёт
    expect(liveOf(m).mv.userCmd).toEqual({ cmd: CMD_MOVE, x: at.x, y: at.y, flag: true });
  });
  it('командир стоит → собираться к месту строя у его клетки, приказа «идти» нет (GetFormPosOnMap FUN_080a79b0)', () => {
    const f = field(), { L, m } = gathering(f);
    liveOf(L).rt.mode = MODE.rest; liveOf(L).rt.status = STAND;
    frame(f);
    const { rt, mv } = liveOf(m);
    expect([mv.userCmd, rt.mode, mv.destX, mv.destY]).toEqual([null, MODE.rest, formPos(cOf(f), m).x, formPos(cOf(f), m).y]);
  });
});

describe('раздача врагов после Stop — командир при осмотре строя (vslot17 0x80aef30, FUN_080b0880)', () => {
  it('один осмотр — один новый ближний на врага; следующий осмотр: сразу после сброса строя (vslot16), потом через 20 кадров', () => {
    const f = field(), { L, men } = squadAt(f, [[28, 28], [30, 28], [32, 28], [28, 32], [30, 32]]); // число: места строя
    const foe = put(f, 'Swordsman', 38, 30, 1); // число: клетка врага
    fightOf(foe).visible = true;
    const c = cOf(f), pc = provLive(c.p); // контекст — уже с врагом
    liveOf(L).rt.mode = MODE.guard; liveOf(L).rt.status = STAND;
    const sent = () => men.filter(m => liveOf(m).mv.userCmd?.cmd === CMD_ATTACK).length;
    const look = () => { dropFormLook(pc, L); Object.assign(fightOf(L).lookF!, { ready: true, set: [foe.index] }); formationAttack(c, L); }; // сервер осмотра исполнил запрос
    formReset(c, L);
    formationAttack(c, L);
    expect([sent(), fightOf(L).lookF!.delay]).toEqual([0, 0]);
    look();
    expect([sent(), fightOf(L).lookF!.delay]).toEqual([1, 20]); // число: DAT осмотра 0x14
    for (const m of men) { const { rt, mv } = liveOf(m); if (mv.userCmd) { rt.mode = MODE.attack; rt.status = 4; fightOf(m).attackTarget = foe.index; } } // число: status 4 — погоня
    look();
    expect(sent()).toBe(2);
  });
});

describe('подчинённый строевого командира сам не дерётся', () => {
  const hostile = (f: Field) => { provLive(f.s.save.game.realm.provinces.items[f.province]).battle = { hostiles: true, situation: true, ending: false, statFrames: 50, endFlag: false, before: null, losses: { player: 0, enemy: 0 } }; };
  it('«надо охранять» FUN_080a0400: командир и одиночка — да, подчинённый — нет', () => {
    const f = field(), { c, L, men: [m] } = squadAt(f, [[32, 32]]), lone = put(f, 'Swordsman', 10, 10);
    hostile(f);
    expect([needGuard(c, L), needGuard(c, lone), needGuard(c, m)]).toEqual([true, true, false]);
  });
  it('удар по идущему (Man_TakeMeleeHit 0x8097860): одиночка — status 9 «отвечать», подчинённый идёт дальше', () => {
    const DEFEND = 9; // число: status 9 — Man_Defend
    const f = field(), { c, men: [m] } = squadAt(f, [[32, 32]]), lone = put(f, 'Swordsman', 10, 10);
    const status = (v: Man) => {
      const foe = put(f, 'Swordsman', v.x - 1, v.y, 1, 2); // число: слева, лицом вправо
      const g = cOf(f);
      v.doing = WALK; liveOf(v).rt.mode = MODE.rest; liveOf(v).rt.status = 0xf; // число: 0xf — идёт к месту строя
      const hp = v.cur[0];
      takeMeleeHit(g, v, foe);
      expect(v.cur[0]).toBeLessThan(hp);
      return liveOf(v).rt.status;
    };
    expect(status(lone)).toBe(DEFEND);
    expect(status(m)).toBe(0xf);
    expect(c.leaderOf(m)).toBeTruthy();
  });
});
