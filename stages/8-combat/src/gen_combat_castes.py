#!/usr/bin/env python3
"""Боевые свойства каст (виртуальные методы классов cMan_*) из псевдокода и бинарника → port/src/combat/castes.gen.ts.

Запуск: python3 stages/8-combat/src/gen_combat_castes.py  (из корня репозитория; нужны бинарник этапа 0 и псевдокод этапа 4).
Откуда (📖, этап 8, кусок Б):
  • vtable каждого класса cMan_* — шапка файла work/4-balance/readable/theocracy.real/cMan_<имя>.c («[N] +0x.. адрес»);
    тело функции слота ищется по адресу во всех файлах псевдокода. Слоты (смещение vptr+8+4N):
      [2]  +0x10 «боец» (return 0/1) — выносливость (cMan::Process 0x80a0c60), скорость от ST (Man_GetTerrainSpeed 0x8099400);
      [8]  +0x28 перезарядка ближнего удара: this->cooldown = <конст. или .data> (BloodThirst 0x809dd30, Man_Defend 0x809d3b0);
      [9]  +0x2c перезарядка выстрела (то же);
      [10] +0x30 вид снаряда: 0 стрела, 1 копьё, 2 пуля, 3 ядро/ракета, 4 нет (cMan::Process: ARROW/SPEAR/BULLET/GUNBALL_SHOOT_STAMINA);
      [12] +0x38 дальность выстрела (byte; у cMan_Archer_Hero — с HERO12_RANGE_MOD, здесь база);
      [19] +0x54 «стрелок» (Man_GetAttackRange 0x80a6d20);
      [30] +0x80 «заклинатель» (Man_GetAttackRange; у cMan_ChPriest — «convertTimer == 0», здесь 2).
  • Значения .data читаются из бинарника: cooldown — 16 бит (mov 0x84c...,%ax), дальность — байт (mov 0x84c...,%al).
  • Касты — по комментариям port/src/core/castes.gen.ts («// <каста> cMan_<имя>»).
  • Константы .data: CAP_VISION 0x84c8631 (Man_UpdateVision), флаги guard 0x84c76e2 (Man_TakeMeleeHit) и «усталость»
    0x84c76e3 (cMan::Process).
Файл адреса → смещение: .data VA 0x84c7580 ↔ файл 0x47e580.
"""

import glob, os, re

B = '/home/vscode/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real'
RD = '/home/vscode/workspace/theocracy/work/4-balance/readable/theocracy.real'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
d = open(B, 'rb').read()
DATA_VA, DATA_OFF, DATA_SZ = 0x84c7580, 0x47e580, 0xbd4c


def rd(va, n):
    assert DATA_VA <= va < DATA_VA + DATA_SZ, hex(va)
    o = va - DATA_VA + DATA_OFF
    return int.from_bytes(d[o:o + n], 'little', signed=True)


bodies = {}
for f in glob.glob(RD + '/*.c') + glob.glob(RD + '/_other/*.c'):
    t = open(f, errors='replace').read()
    for m in re.finditer(r'// @ ([0-9a-f]{8})[^\n]*\n(.*?)(?=\n// ====|\Z)', t, re.S):
        bodies[int(m.group(1), 16)] = m.group(2)

castes = {}
for line in open(os.path.join(ROOT, 'port/src/core/castes.gen.ts')):
    m = re.search(r'// (\d+) cMan_(\w+)\s*$', line)
    if m:
        castes[m.group(2)] = int(m.group(1))


def body(vt, slot):
    b = bodies[vt[slot]]
    return re.sub(r'\s+', ' ', b.split('{', 1)[1])


def ret_int(vt, slot):
    b = body(vt, slot)
    m = re.search(r'return (?:\(undefined1\))?(DAT_([0-9a-f]{8})|0x[0-9a-f]+|\d+);', b)
    if not m:
        return None
    if m.group(2):
        return rd(int(m.group(2), 16), 1)
    return int(m.group(1), 0)


def cooldown(vt, slot):
    b = body(vt, slot)
    m = re.search(r'this->cooldown = (DAT_([0-9a-f]{8})|0x[0-9a-f]+|\d+);', b)
    assert m, b
    return rd(int(m.group(2), 16), 2) if m.group(2) else int(m.group(1), 0)


rows = {}
for f in sorted(glob.glob(RD + '/cMan_*.c')):
    name = os.path.basename(f)[5:-2]
    if name not in castes:
        continue
    t = open(f, errors='replace').read()
    vt = {int(m.group(1)): int(m.group(2), 16) for m in re.finditer(r'//\s+\[\s*(\d+)\] \+0x[0-9a-f]+\s+([0-9a-f]{8})', t)}
    rng = ret_int(vt, 12)
    if rng is None:  # cMan_Archer_Hero::vslot12: heroId == 12 ? HERO12_RANGE_MOD + DAT : DAT
        m = re.search(r'else \{ cVar1 = DAT_([0-9a-f]{8})', body(vt, 12))
        rng = rd(int(m.group(1), 16), 1)
    caster = ret_int(vt, 30)
    if caster is None:
        assert 'convertTimer == 0' in body(vt, 30), name
        caster = 2
    rows[castes[name]] = dict(name=name, fighter=ret_int(vt, 2), melee=cooldown(vt, 8), shoot=cooldown(vt, 9),
                              missile=ret_int(vt, 10), range=rng, shooter=ret_int(vt, 19), caster=caster)

out = ['// СГЕНЕРИРОВАНО stages/8-combat/src/gen_combat_castes.py из псевдокода классов cMan_* и бинарника theocracy.real',
       '// (не selap: .data и константы виртуальных методов). Не править руками. Что откуда — в docstring скрипта.', '',
       '/** Боевые свойства касты — виртуальные методы класса cMan_<имя>. */',
       'export interface CasteCombat {',
       '  /** vslot2: боец (усталость, скорость от ST). */ fighter: boolean;',
       '  /** vslot8 / vslot9: базовая перезарядка ближнего удара / выстрела, кадры. */ meleeDelay: number; shootDelay: number;',
       '  /** vslot10: вид снаряда 0 стрела, 1 копьё, 2 пуля, 3 ядро/ракета, 4 нет. */ missile: number;',
       '  /** vslot12: дальность выстрела (у героя-лучника — без HERO12_RANGE_MOD). */ range: number;',
       '  /** vslot19: стрелок. */ shooter: boolean;',
       '  /** vslot30: заклинатель (0 нет, 1 да, 2 — cMan_ChPriest: «convertTimer == 0»). */ caster: number;',
       '}', '',
       '/** По касте 0…41; null — нет класса cMan_* (5 — cMitemObj; 9, 11, 12 — нет касты). */',
       'export const CASTE_COMBAT: readonly (CasteCombat | null)[] = [']
for c in range(42):
    r = rows.get(c)
    if not r:
        out.append(f'  null, // {c}')
        continue
    out.append(f"  {{ fighter: {'true' if r['fighter'] else 'false'}, meleeDelay: {r['melee']}, shootDelay: {r['shoot']}, "
               f"missile: {r['missile']}, range: {r['range']}, shooter: {'true' if r['shooter'] else 'false'}, "
               f"caster: {r['caster']} }}, // {c} cMan_{r['name']}")
out += ['];', '',
        '/** Предел обзора (.data 0x84c8631, Man_UpdateVision 0x8093cd0). */', f'export const CAP_VISION = {rd(0x84c8631, 4)};',
        '/** Флаг «ответный удар» guard (.data 0x84c76e2, консоль guard on|off; Man_TakeMeleeHit 0x8097860). */',
        f'export const GUARD_DEFAULT = {rd(0x84c76e2, 1)};',
        '/** Флаг усталости (.data 0x84c76e3, cMan::Process 0x80a0c60). */', f'export const TIRE_DEFAULT = {rd(0x84c76e3, 1)};', '']
p = os.path.join(ROOT, 'port/src/combat/castes.gen.ts')
os.makedirs(os.path.dirname(p), exist_ok=True)
open(p, 'w').write('\n'.join(out))
print('записано', p)
