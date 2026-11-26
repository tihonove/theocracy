// Вспышки и взрывы cAnimUFO (этап 25): по коду — stages/25-animations/out/anim-ufo.md §2 (cBullet::vslot2 0x8257fc0,
// cAnimUFO::cAnimUFO 0x814ca00, vslot2 0x814ca70, vslot3 0x814cae0). Модуль боя: src/combat/animufo.ts; вид:
// src/view/province/ufoanim.ts.
import { describe, expect, it } from 'vitest';
import {
  ANIM_UFO_FRAMES, addAnim, animFrame, cellPx, holdNew, launch, provLive, ufoFrame, moveCtx, gridFor,
  type AnimUfo, type Missile, type ProvinceCombat,
} from '../src/combat/index.ts';
import { Resources } from '../src/view/resources.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { ANIM_UFO_FX, animUfoFiles, animUfoSprite, animUfoSprites, paintMissiles } from '../src/view/province/index.ts';
import { createFrame } from '../src/view/frame.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const anims = (f: Field): AnimUfo[] => provLive(f.s.save.game.realm.provinces.items[f.province]).anims ?? [];

describe('cAnimUFO: таблицы (anim-ufo.md §2)', () => {
  it('число кадров узла = кадрам файла (+0x38): gunshoot 512 (8 × 64), musketshoot 136 (8 × 17), gunboom 28, musketboom 9', async () => {
    const r = new Resources(diskFiles());
    await r.load(animUfoFiles());
    for (const fx of ANIM_UFO_FX) expect(r.sprite(animUfoFiles()[ANIM_UFO_FX.indexOf(fx)]).sprite.frames.length, fx).toBe(ANIM_UFO_FRAMES[fx]);
    expect(animUfoFiles()).toEqual(['data/bullet/gunshoot.spn', 'data/bullet/musketshoot.spn', 'data/bullet/gunboom.spn', 'data/bullet/musketboom.spn']);
  });
  it('вид: режим +0x18 0/1/2/3 → ключ/Add/Sub/Alfa, иначе не рисуется; точка и кадр — как в узле', () => {
    const n = { fx: 'gunboom', frame: 3, mode: 1, x: 100, y: 200 };
    expect(animUfoSprite(n)).toEqual({ file: 'data/bullet/gunboom.spn', frame: 3, x: 100, y: 200, mode: 'add' });
    expect([0, 1, 2, 3].map(m => animUfoSprite({ ...n, mode: m })?.mode)).toEqual(['key', 'add', 'sub', 'alfa']);
    expect(animUfoSprite({ ...n, mode: 4 })).toBeNull(); // число: режим вне таблицы
    expect(animUfoSprites([n, { ...n, mode: 9 }])).toHaveLength(1); // число: режим вне таблицы
    expect(animUfoSprites(undefined)).toEqual([]);
  });
  it('рисование: сложение (Add) поверх чёрного — непусто, поверх белого — без изменений (насыщение)', async () => {
    const r = new Resources(diskFiles());
    await r.load(animUfoFiles());
    const win = { x: 0, y: 0, w: 800, h: 546 }; // число: окно карты ближнего вида
    const f = createFrame();
    paintMissiles(f, r, animUfoSprites([{ fx: 'gunboom', frame: 5, mode: 1, x: 400, y: 300 }]), { x: 0, y: 0 }, win);
    expect(f.px.some(v => v !== 0)).toBe(true);
    const w = createFrame(); w.px.fill(0xffff);
    paintMissiles(w, r, animUfoSprites([{ fx: 'gunboom', frame: 5, mode: 1, x: 400, y: 300 }]), { x: 0, y: 0 }, win);
    expect(w.px.every(v => v === 0xffff)).toBe(true);
  });
});

describe('cAnimUFO: шаг и порядок ufoList (vslot2 0x814ca70, cProvince::Do)', () => {
  it('кадр += шаг; кадр ≥ кадров — удалить в том же кадре; ждущий кадра создания — без шага', () => {
    const pc: ProvinceCombat = { queue: [] };
    const a = addAnim(pc, 'musketboom', 0, 0, 0, 1);
    const seen: number[] = [];
    for (let i = 0; i < 20 && pc.anims!.length; i++) { animFrame(pc); if (pc.anims!.length) seen.push(pc.anims![0].frame); }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); // число: 9 кадров musketboom — рисуются 0 (создание) … 8
    const b = addAnim(pc, 'gunshoot', 0, 0, 7, 8); // число: dir 7, шаг 8
    b.hold = true;
    animFrame(pc);
    expect([b.frame, b.hold]).toEqual([7, undefined]);
    let n = 0; while (pc.anims!.length) { animFrame(pc); n++; }
    expect(n).toBe(64); // число: 512 / 8 — вспышка пушки живёт 64 кадра
    void a;
  });
  it('создатель — последний в обходе и за ним нет вспышек → ждёт; иначе шагает в этом же кадре', () => {
    const pc: ProvinceCombat = { queue: [] };
    const u = { seq: 5 } as Missile; // число: номер вставки снаряда
    pc.seq = 5;
    addAnim(pc, 'gunboom', 0, 0, 0, 1);
    holdNew(pc, u, 0, true);
    expect(pc.anims![0].hold).toBe(true);
    const q: ProvinceCombat = { queue: [], seq: 5 };
    addAnim(q, 'gunboom', 0, 0, 0, 1);
    holdNew(q, u, 0, false); // за снарядом в списке есть узел
    expect(q.anims![0].hold).toBeUndefined();
    const w: ProvinceCombat = { queue: [], seq: 5 };
    addAnim(w, 'musketboom', 0, 0, 0, 1); // вспышка, вставленная после снаряда (seq 6), стоит за ним
    addAnim(w, 'gunboom', 0, 0, 0, 1);
    holdNew(w, u, 1, true);
    expect(w.anims![1].hold).toBeUndefined();
    const z: ProvinceCombat = { queue: [], seq: 5 };
    holdNew(z, u, 0, true); // новых нет
    expect(z.anims).toBeUndefined();
  });
});

describe('cBullet::vslot2 создаёт cAnimUFO (без ГСЧ, ufoList снарядов не меняется)', () => {
  it('пушка: вспышка gunshoot (Add, кадр0 = dir, шаг 8) в точке клетки стрелка + DAT_0866f420; взрыв gunboom в точке клетки цели', () => {
    const f = field();
    const g = put(f, 'Agyus', 50, 60, 0, 2); // число: клетка, племя 0, dir 2
    const t = put(f, 'Swordsman', 60, 60, 1);
    const c = cOf(f);
    const rng = { ...f.s.rng.main };
    launch(c, g, t);
    const pc = provLive(c.p);
    expect(pc.anims ?? []).toEqual([]);
    ufoFrame(c); // первый кадр полёта: вспышка; снаряд последний в списке — вспышка ждёт кадра
    const [px, py] = cellPx(50, 60); // число: клетка стрелка
    expect(anims(f)).toEqual([{ fx: 'gunshoot', frame: 2, step: 8, mode: 1, x: px + 16, y: py - 1, seq: 2 }]); // число: DAT_0866f420[2] = (16, −1); seq: снаряд 1, вспышка 2
    ufoFrame(c);
    expect(anims(f)[0].frame).toBe(10); // число: 2 + 8
    let boom: AnimUfo | undefined;
    for (let i = 0; i < 100 && !boom; i++) { ufoFrame(c); boom = anims(f).find(a => a.fx === 'gunboom'); }
    const [tx, ty] = cellPx(60, 60); // число: клетка цели
    expect(boom).toMatchObject({ fx: 'gunboom', step: 1, mode: 1, x: tx, y: ty });
    expect(boom!.frame).toBeLessThanOrEqual(1); // 0 — снаряд был последним (ждёт), 1 — шагнул в кадре создания
    expect(pc.ufos).toEqual([]);
    expect(f.s.rng.main).toEqual(rng); // ГСЧ не тратится
    for (let i = 0; i < 100 && anims(f).length; i++) ufoFrame(c);
    expect(anims(f)).toEqual([]);
  });
  it('мушкетёр: вспышка musketshoot (DAT_0866f3e0), взрыв musketboom — только по живой цели; ведущий мушкетёр — DAT_0866f3a0', () => {
    for (const [caste, off] of [['Musketas', [17, -20]], ['MainMusketeer', [15, -20]]] as const) { // число: смещения dir 1
      const f = field();
      const m = put(f, caste, 50, 60, 0, 1); // число: dir 1
      const t = put(f, 'Swordsman', 56, 60, 1);
      const c = cOf(f);
      launch(c, m, t);
      ufoFrame(c);
      const [px, py] = cellPx(50, 60); // число: клетка стрелка
      expect(anims(f)[0], caste).toMatchObject({ fx: 'musketshoot', frame: 1, step: 8, x: px + off[0], y: py + off[1] });
      let boom: AnimUfo | undefined;
      for (let i = 0; i < 100 && !boom; i++) { ufoFrame(c); boom = anims(f).find(a => a.fx === 'musketboom'); }
      expect(boom, caste).toBeDefined();
    }
    const f = field();
    const m = put(f, 'Musketas', 50, 60, 0, 1), t = put(f, 'Swordsman', 56, 60, 1); // число: клетки
    const c = cOf(f);
    launch(c, m, t);
    t.doing = 10; // число: призрак — цели нет
    for (let i = 0; i < 100 && provLive(c.p).ufos!.length; i++) ufoFrame(c);
    expect(anims(f).some(a => a.fx === 'musketboom')).toBe(false);
  });
  it('лучник — не cBullet: вспышек нет; стрелок мёртв к первому кадру — снаряд удалён, вспышки нет', () => {
    const f = field();
    const a = put(f, 'Archer', 50, 60, 0, 2), t = put(f, 'Swordsman', 56, 60, 1); // число: клетки
    const c = cOf(f);
    launch(c, a, t);
    for (let i = 0; i < 100 && provLive(c.p).ufos!.length; i++) ufoFrame(c);
    expect(anims(f)).toEqual([]);
    const g = put(f, 'Agyus', 50, 62, 0, 2); // число: клетка
    launch(c, g, t);
    g.cur[0] = 0;
    ufoFrame(c);
    expect(provLive(c.p).ufos).toEqual([]);
    expect(anims(f)).toEqual([]);
  });
});
