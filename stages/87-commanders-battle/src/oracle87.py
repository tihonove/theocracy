#!/usr/bin/env python3
"""Этап 87 (А): бой с приказом «атаковать врага» командиру с отрядом — запись эталона кадр в кадр (ГСЧ + люди).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/87-commanders-battle/src/oracle87.py run <сцена> [<сцена>…]
  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/87-commanders-battle/src/oracle87.py explore     # разведка: FIFO-сервер
  python3 -I stages/87-commanders-battle/src/oracle87.py analyse <каталог>
  python3 -I stages/87-commanders-battle/src/oracle87.py manifest   # → stages/87-commanders-battle/out/manifest-oracle.sha256

Основа — бой отряда SQ этапа 26 (stages/26-battle-exact/out/scenarios.md): сохранение work/8-combat/squad/start.tsg — своя
провинция 25, командир Comm1 №280 и 5 мечников отряда (281, 284…287) у (119, 240). Load → правый щелчок по 25 на Realm →
вход; враги и свои — консолью разработчика (`man <каста> <племя> <n>` в клетке под курсором, как SQ); приказ — **честным вводом**:
щелчок по 280 (набор выделения = [280]) → курсор на цель → ждём, пока игра под курсором видит цель (+0x40e44 = цель, это
человек, которого берёт правый щелчок FUN_081e0510) → правый щелчок → проверка: у 280 +0x10f = цель, mode 4.
Запись: rndshim этапа 17 (каждый cRandom::Rnd с кадром и местом) + люди провинции каждый кадр (ProvTracer — копия
stages/26-battle-exact/src/rng_oracle.py, поля + невидимость +0xe0/+0xe4/+0xe8, приказ +0x10c/+0x17f/+0x1ac).
Камера провинции — подмостки (запись viewX/viewY, как в этапе 77), в meta.json `pokes`; на симуляцию не влияет.
Прогоны — work/87-commanders-battle/oracle/<сцена>/: start.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl, meta.json, game.log.
"""
import bisect, glob, hashlib, json, os, re, shutil, struct, subprocess, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib87 import *  # noqa
import olib87 as L

SQUAD_START = MAIN / 'work/8-combat/squad/start.tsg'
MANIFEST = REPO / 'stages/87-commanders-battle/out/manifest-oracle.sha256'
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
RNG_SERVER = 0x8598718
REC_SIZE = 48
AI_PTR = 0x84c75b4
COMM = 280
SQUAD = [281, 284, 285, 286, 287]
LOOK_OFF, LOOK_SIZE, LOOK_SERVER = 0x19c, 0x44, 0x859ae40
MANREFS = 0x8601108
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}
MAN_FIELDS.update(tgtX=(0x111, '<i'), tgtY=(0x115, '<i'), tmask=(0x1a0, '<I'), speed=(0x166, '<H'), stepAcc=(0x168, '<h'),
                  shooter=(0x187, '<H'), fgrid=(0x1bc, '<B'), forient=(0x1bd, '<B'), places=(0x1be, '<8i'),
                  hideT=(0xe0, '<i'), reveal=(0xe4, '<i'), forest=(0xe8, '<B'), cmdFlag=(0x10c, '<B'), u17f=(0x17f, '<B'),
                  userCmd=(0x1ac, '<i'), bw=(0x164, '<i'), rs=(0x14c, '<i'),
                  attackState=(0x274, '<i'))
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'att', 'def', 'xp', 'tribe', 'caste', 'target',
           'atkTarget', 'leader', 'building', 'dir', 'frame', 'endFrame', 'destX', 'destY', 'routeLen', 'prov', 'food',
           'tgtX', 'tgtY', 'tmask', 'speed', 'stepAcc', 'routePos', 'shooter', 'fgrid', 'forient', 'places', 'bonus', 'lead',
           'mst', 'matt', 'mdef', 'hideT', 'reveal', 'forest', 'cmdFlag', 'u17f', 'userCmd', 'bw', 'rs'}
L.MAN_SIZE = 0x280   # attackState +0x274 (cFormationLeader)


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                ready=b[0x38], found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0])


class ProvTracer:
    """По кадрам провинции: люди с prov = текущая провинция, ГСЧ, cBattleAI, сервер шага 18 (копия rng_oracle.py этапа 26)."""

    def __init__(self, mem, fields=TFIELDS):
        self.mem, self.fields = mem, fields
        self.frames = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _snap(self):
        P = self.mem.u32(CURPROV_ADDR)
        if not P:
            return None
        ptrs = self.mem.man_ptrs()
        p2i = {p: i for i, p in enumerate(ptrs) if p}
        men = {}
        for i, p in enumerate(ptrs):
            if not p:
                continue
            pp = struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0]
            if pp != P:
                continue
            d = self.mem.man(p, self.fields)
            d['leader'] = p2i.get(d['leader'], -1) if d['leader'] else 0
            if d.get('caste') not in LEADER_CASTES:
                d.pop('attackState', None)
            men[i] = d
            men[i]['refs'] = struct.unpack('<i', self.mem.read(MANREFS + 4 * i, 4))[0]
            if d.get('caste') in LEADER_CASTES:
                men[i]['lookF'] = look_fields(self.mem.read(p + 0x22c, LOOK_SIZE))
            lp = struct.unpack('<I', self.mem.read(p + LOOK_OFF, 4))[0]
            if lp:
                men[i]['look'] = look_fields(self.mem.read(lp, LOOK_SIZE))
                men[i]['lookPtr'] = lp
        ai = self.mem.u32(AI_PTR)
        st = self.mem.read(ai + 0x14, 5) if ai else None
        rs, la = struct.unpack('<ii', self.mem.read(0x865aa84, 8))
        srv = self.mem.read(LOOK_SERVER, 0x28)
        queue, node, n = [], struct.unpack_from('<I', srv, 0)[0], 0
        req2man = {v['lookPtr']: k for k, v in men.items() if v.get('lookPtr')}
        while node and n < 4096:
            nxt = struct.unpack('<I', self.mem.read(node, 4))[0]
            if not nxt:
                break
            queue.append(req2man.get(node, f'0x{node:x}'))
            node, n = nxt, n + 1
        for v in men.values():
            v.pop('lookPtr', None)
        return dict(prov=P, ai=[ai, st[0], struct.unpack('<i', st[1:5])[0]] if ai else None, men=men, rs=rs, la=la, queue=queue,
                    sel=sel(self.mem, P), hover=hover(self.mem, P))

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                f1, g1 = self.mem.frame(), self.mem.glob()
                s = self._snap()
                f2, g2 = self.mem.frame(), self.mem.glob()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if s and f1 == f2 and g1['rng'] == g2['rng']:
                self.frames[f1] = (round(time.time(), 3), g1, s)
            time.sleep(0.001)

    def last(self):
        return self.frames[max(self.frames)] if self.frames else None

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, **{k: s[k] for k in ('ai', 'rs', 'la', 'queue', 'sel', 'hover')}, 'men': s['men']},
                                    separators=(',', ':')) + '\n')
        return len(self.frames)


# ---------------------------------------------------------------- шаги сцены
def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def cam(s, cx, cy, sx=320, sy=300, meta=None):
    """Камера (подмостки): клетка (cx, cy) — в точке экрана (sx, sy)."""
    P = s.mem.u32(CURPROV_ADDR)
    vx, vy = cx * 32 + 16 - sx, cy * 10 + 30 - sy
    poke(s.mem, P + PROV_VIEW[0], '<i', vx)
    poke(s.mem, P + PROV_VIEW[1], '<i', vy)
    s.live('sleep 0.4')
    meta['pokes'].append({'frame': s.mem.frame(), 'view': [vx, vy]})


def men_now(m, P):
    out = {}
    for i, p in enumerate(m.man_ptrs()):
        if not p:
            continue
        try:
            if struct.unpack('<I', m.read(p + 0xc4, 4))[0] == P:
                out[i] = m.man(p, {'x', 'y', 'hp', 'tribe', 'caste', 'mode', 'status', 'atkTarget', 'target', 'leader', 'building', 'doing'})
        except OSError:
            pass
    return out


def select_one(s, meta, who):
    m = s.mem
    P = m.u32(CURPROV_ADDR)
    for dy in (-10, -14, -6, -18, 0, -22):
        d = m.man(m.u32(MANS_ADDR + 4 * who), {'x', 'y'})
        x, y = screen_of(m, d['x'], d['y'])
        s.live(f'move {x} {y + dy}', 'sleep 0.2', f'click {x} {y + dy}', 'sleep 0.4')
        cur = sel(m, P)
        if cur == [who]:
            ev(meta, s, 'select', man=who, at=[x, y + dy])
            return True
        ev(meta, s, 'select-try', at=[x, y + dy], sel=cur[:8])
    raise RuntimeError(f'{who} не выделился')


def spawn(s, meta, cmd, cell):
    return spawn_many(s, meta, [(cmd, cell)])[0]


def spawn_many(s, meta, items, view=None):
    """Консоль одним заходом: для каждого (`man …`, клетка[, камера]) — курсор в центр клетки, команда, Return (человек — в клетке
    под курсором, как SQ этапа 26); окно консоли 10…470 × 40…390 точку закрывать не должно. Камера (cx, cy, sx, sy) — подмостки
    перед курсором; view — камера после консоли. Повторное открытие консоли подряд не закрывалось Alt+C (other, заход 1)."""
    m = s.mem
    P = m.u32(CURPROV_ADDR)
    pts = []
    for it in items:
        if len(it) > 2:
            cam(s, *it[2], meta=meta)
        x, y = screen_of(m, *it[1])
        if 10 <= x < 470 and 40 <= y < 390 or not (0 <= x < 640 and 30 <= y < 600):
            raise RuntimeError(f'точка {x},{y} под окном консоли или вне окна карты')
        pts.append((x, y, it[2] if len(it) > 2 else None))
    if items and len(items[0]) > 2:
        cam(s, *items[0][2], meta=meta)
    for _ in range(3):
        s.mark()
        s.live(f'move {pts[0][0]} {pts[0][1]}', 'sleep 0.3', 'console')
        if s.live('wait_log "Show console for editing" 4'):
            break
    else:
        raise RuntimeError('консоль не открылась')
    out = []
    for (cmd, cell, *rest), (x, y, cm) in zip(items, pts):
        if cm:
            cam(s, *cm, meta=meta)
        known = set(men_now(m, P))
        f0 = m.frame()
        s.mark()
        s.live(f'move {x} {y}', 'sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return', 'wait_log "created" 5')
        f1 = m.frame()
        now = men_now(m, P)
        new = sorted(set(now) - known)
        ev(meta, s, 'spawn', cmd=cmd, cell=list(cell), at=[x, y], ids=new, frames=[f0, f1],
           cells=[[now[i]['x'], now[i]['y'], now[i]['leader'], now[i]['tribe']] for i in new])
        meta['spawns'].append({'cmd': cmd, 'cell': list(cell), 'ids': new, 'frames': [f0, f1]})
        if not new:
            raise RuntimeError(f'консоль: {cmd} — никого')
        out.append(new)
    for _ in range(6):
        s.mark()
        s.live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
        if s.live('wait_log "Hide console" 3'):
            break
    else:
        raise RuntimeError('консоль не закрылась (Alt+C)')
    if view:
        cam(s, *view, meta=meta)
    s.live('sleep 0.2')
    return out


def attack(s, meta, who, target, tries=35, standing=False, limit=40):
    """Курсор на цель; как только игра поставит +0x40e44 = цель (человек под курсором — FUN_081dd510, каждый кадр вида), сразу
    правый щелчок (идущий человек уходит из-под курсора за 3…5 кадров: щелчок через 0.12 с после проверки давал «идти» — far,
    other, заход 2); проверка — у `who` +0x10f = цель. standing — ждать, пока цель не идёт (doing ≠ 1)."""
    m = s.mem
    P = m.u32(CURPROV_ADDR)
    pts = [(dx, dy) for dy in (-12, -8, -16, -4, -20) for dx in (0, -4, 4, -8, 8)]
    t0 = time.time()
    k = 0
    hit = None
    while hit is None and time.time() - t0 < limit:
        stop_check()
        dx, dy = pts[k % len(pts)]
        k += 1
        t = m.man(m.u32(MANS_ADDR + 4 * target), {'x', 'y', 'hp', 'doing'})
        if t['hp'] <= 0:
            raise RuntimeError('цель погибла до приказа')
        if standing and t['doing'] == 1:
            time.sleep(0.02)
            continue
        x, y = screen_of(m, t['x'], t['y'])
        s.live(f'move {x + dx} {y + dy}')
        t1 = time.time()
        while time.time() - t1 < 0.25:
            if hover(m, P) == target:
                t2 = m.man(m.u32(MANS_ADDR + 4 * target), {'x', 'y'})
                if (t2['x'], t2['y']) == (t['x'], t['y']):
                    hit = (x + dx, y + dy)
                break
            time.sleep(0.004)
        if hit is None and k <= 6:
            ev(meta, s, 'hover-miss', at=[x + dx, y + dy], hover=hover(m, P), cell=[t['x'], t['y']], hide=L.hide(m, target))
    if not hit:
        raise RuntimeError(f'цель {target} не под курсором; hide={L.hide(m, target)}')
    fh = m.frame()
    s.live(f'rclick {hit[0]} {hit[1]}')
    fs = m.frame()
    ok = False
    for _ in range(40):
        c = m.man(m.u32(MANS_ADDR + 4 * who), {'mode', 'atkTarget', 'userCmd'})
        if c['atkTarget'] == target and c['mode'] == 4:
            ok = True
            break
        if c['mode'] == 0:
            break
        time.sleep(0.05)
    ev(meta, s, 'order', who=who, target=target, at=list(hit), hoverAt=fh, sentAt=fs, ok=ok, comm=c)
    if not ok:
        raise RuntimeError('приказ «атаковать» не дошёл (под курсором в миг щелчка не цель — «идти»)')
    meta['order'] = {'who': who, 'target': target, 'sentAt': fs, 'seenAt': m.frame()}


def wait_until(s, meta, cond, limit, tag):
    t0 = time.time()
    while time.time() - t0 < limit:
        stop_check()
        if cond():
            ev(meta, s, tag)
            return True
        time.sleep(0.1)
    ev(meta, s, tag + '-timeout')
    return False


def alive(m, i):
    p = m.u32(MANS_ADDR + 4 * i)
    if not p:
        return False
    d = m.man(p, {'hp', 'doing'})
    return d['hp'] > 0 and d['doing'] not in (2, 10)


# Сцены. Клетки — от командира 280 у (119, 240) в SQ start.tsg; камера ставит его в левую часть окна (враги справа, вне окна
# консоли). Ряд людей — 10 точек экрана, клетка по x — 32: «+2 ряда» ≈ на клетку ниже.
C = (119, 240)
VIEW = (119, 240, 60, 420)          # камера: 280 в точке (60, 420)


def after(s, meta, T, n=300, limit=90):
    m = s.mem
    wait_until(s, meta, lambda: not alive(m, T), limit, 'target-dead')
    f = m.frame()
    wait_until(s, meta, lambda: m.frame() >= f + n, 40, 'after')


def scene_kill(s, meta):
    """(а) цель гибнет от отряда: 2 вражеских мечника в 9 клетках (сразу видят отряд); приказ «атаковать» одного (заход 1)."""
    cam(s, 119, 240, sx=160, sy=420, meta=meta)
    select_one(s, meta, COMM)
    foe = spawn(s, meta, 'man swordsman 1 2', (131, 240))
    attack(s, meta, COMM, foe[0])
    after(s, meta, foe[0])


def scene_far(s, meta):
    """(а') цель гибнет от отряда, приказ до сшибки: вражеский мечник в 20 клетках (за обзором: в 15 — сразу видит отряд, far
    заход 2) стоит в охране; приказ «атаковать» — отряд идёт и бьёт."""
    cam(s, *VIEW, meta=meta)
    select_one(s, meta, COMM)
    far = (C[0] + 12, C[1], 320, 420)
    foe = spawn_many(s, meta, [('man swordsman 1 1', (C[0] + 20, C[1] + 4), far)], view=far)[0]
    meta['roles'] = {'target': foe}
    attack(s, meta, COMM, foe[0], standing=True)
    after(s, meta, foe[0])


def scene_other(s, meta):
    """(б) цель убивает другой: далеко (≈ 30 клеток) — враг-«тревога» (держит hostilesPresent); у цели — свои мечники вне отряда;
    приказ 280 «атаковать» цель, когда она уже дерётся с ними (стоит) — цель гибнет от чужих рук, 280 — охрана (📖 cMan::Process
    mode 4 → Man_GoToWork)."""
    cam(s, *VIEW, meta=meta)
    select_one(s, meta, COMM)
    far, own, foe = spawn_many(s, meta, [
        ('man swordsman 1 1', (C[0] + 30, C[1] + 8), (C[0] + 30, C[1] + 8, 560, 500)),
        ('man swordsman 0 3', (C[0] + 15, C[1] + 4), VIEW),
        ('man swordsman 1 1', (C[0] + 13, C[1] + 4), VIEW),
    ], view=VIEW)
    meta['roles'] = {'alarm': far, 'killers': own, 'target': foe}
    if sel(s.mem, s.mem.u32(CURPROV_ADDR)) != [COMM]:
        select_one(s, meta, COMM)
    attack(s, meta, COMM, foe[0], standing=True)
    after(s, meta, foe[0])


def scene_leave(s, meta):
    """(в) цель уходит: свои мечники-«приманка» вне отряда в 17 клетках, цель — в 11 клетках от 280 и в 6 от приманки, сразу идёт
    к приманке (прочь от отряда); приказ 280 «атаковать» — как можно раньше, пока она идёт; отряд догоняет. В заходе 2 приказ
    опоздал (цель уже дралась) и цель сдалась (капитуляция: стала своей — 280 в покой) — запись leave-surr."""
    cam(s, *VIEW, meta=meta)
    select_one(s, meta, COMM)
    bait, foe = spawn_many(s, meta, [
        ('man swordsman 0 2', (C[0] + 17, C[1] + 8), VIEW),
        ('man swordsman 1 1', (C[0] + 11, C[1] + 2), VIEW),
    ], view=VIEW)
    meta['roles'] = {'bait': bait, 'target': foe}
    if sel(s.mem, s.mem.u32(CURPROV_ADDR)) != [COMM]:
        select_one(s, meta, COMM)
    attack(s, meta, COMM, foe[0])
    after(s, meta, foe[0])


def weakest(s, ids, hp, limit=90):
    """Ждать, пока у кого-то из `ids` HP не станет < hp; вернуть самого слабого живого."""
    m = s.mem
    t0 = time.time()
    while time.time() - t0 < limit:
        stop_check()
        live = [(m.man(m.u32(MANS_ADDR + 4 * i), {'hp'})['hp'], i) for i in ids if alive(m, i)]
        if not live:
            raise RuntimeError('враги кончились до приказа')
        h, i = min(live)
        if h < hp:
            return i
        time.sleep(0.05)
    raise RuntimeError('враги не ранены')


def look_at(s, meta, i):
    m = s.mem
    t = m.man(m.u32(MANS_ADDR + 4 * i), {'x', 'y'})
    cam(s, t['x'], t['y'], 320, 300, meta=meta)


FAR = (C[0] + 26, C[1] + 8)


def scene_other2(s, meta):
    """(б) цель убивает другой, без капитуляции: 4 вражеских мечника в 26 клетках от отряда (вне обзора), рядом 6 своих мечников
    вне отряда (заход 4 — 6: цель гибла раньше приказа; заход 5 — 4) — сшибка; приказ 280 «атаковать» самого раненого (HP < 100) — его добивают свои, пока отряд идёт (≈ 26 клеток).
    Врагов 4 (ΣHP ≈ 480): перевес R капитуляции < 10, враг не сдаётся сразу (other и leave заход 3 — сдались)."""
    cam(s, *VIEW, meta=meta)
    select_one(s, meta, COMM)
    foe, own = spawn_many(s, meta, [
        ('man swordsman 1 4', FAR, (*FAR, 560, 500)),
        ('man swordsman 0 4', (FAR[0] + 3, FAR[1]), (FAR[0] + 3, FAR[1], 560, 500)),
    ], view=VIEW)
    meta['roles'] = {'foes': foe, 'killers': own}
    if sel(s.mem, s.mem.u32(CURPROV_ADDR)) != [COMM]:
        select_one(s, meta, COMM)
    for _ in range(4):   # цель погибла, пока курсор её искал (щелчка не было) — следующий раненый (заход 4: погибла до приказа)
        t = weakest(s, foe, 100)
        look_at(s, meta, t)
        try:
            attack(s, meta, COMM, t, limit=6, standing=True)
            break
        except RuntimeError as e:
            if 'погибла' not in str(e) and 'не под курсором' not in str(e):
                raise
            ev(meta, s, 'retarget', was=t, why=str(e))
    else:
        raise RuntimeError('не успели отдать приказ ни на одного раненого')
    meta['roles']['target'] = [t]
    after(s, meta, t)


def scene_run(s, meta):
    """(в) цель уходит: 3 вражеских мечника в 26 клетках от отряда (вне обзора), в 9 клетках за ними — 3 своих мечника-приманки;
    враги идут к приманке (прочь от отряда); приказ 280 «атаковать» одного из идущих — отряд догоняет (цель меняет клетку, +0x111)."""
    cam(s, *VIEW, meta=meta)
    select_one(s, meta, COMM)
    bait_at = (FAR[0] + 9, FAR[1] + 2)
    foe, bait = spawn_many(s, meta, [
        ('man swordsman 1 3', FAR, (*FAR, 560, 500)),
        ('man swordsman 0 3', bait_at, (*bait_at, 560, 500)),
    ], view=VIEW)
    meta['roles'] = {'foes': foe, 'bait': bait}
    if sel(s.mem, s.mem.u32(CURPROV_ADDR)) != [COMM]:
        select_one(s, meta, COMM)
    t = foe[0]
    meta['roles']['target'] = [t]
    look_at(s, meta, t)
    attack(s, meta, COMM, t)
    after(s, meta, t, limit=150)


SCENES = {'kill': scene_kill, 'far': scene_far, 'other': scene_other, 'leave': scene_leave, 'other2': scene_other2, 'run': scene_run}


def run(name, fn=None):
    D = WORK / name
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    put(SQUAD_START, D / 'start.tsg')
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's87-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, start=str(SQUAD_START.relative_to(MAIN)), prov=25, events=[], pokes=[], spawns=[], _t0=time.time())
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        s.to_province()
        meta['view0'] = list(view_xy(s.mem))
        ev(meta, s, 'entered')
        (fn or SCENES[name])(s, meta)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        log('ОШИБКА', repr(e))
    finally:
        if tr:
            meta['frames'] = tr.stop(D / 'trace.jsonl')
        s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
    meta['run'] = str(s.dir.relative_to(MAIN))
    meta.pop('_t0', None)
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    analyse(D)


HUMAN_SAVE = MAIN / 'work/human-saves/save07.tsg'
TOWN35 = (647, 372 + 23)          # oracle77.py этапа 77: крест города 35 на карте Realm + 23


def probe_enemies(s, meta, P, tag, own_cells, limit=12):
    """Курсор на врагов (камера — на каждого, подмостки) — +0x40e44 по 12 точкам вокруг центра клетки; hideTime/revealTime/лес."""
    m = s.mem
    foes = []
    for i, p in enumerate(m.man_ptrs(0x10000)):
        if not p:
            continue
        try:
            d = m.man(p, {'x', 'y', 'hp', 'tribe', 'prov', 'building', 'doing'})
        except OSError:
            continue
        if d['prov'] != P or d['building'] or d['tribe'] in (0, 9) or d['hp'] <= 0 or d['doing'] in (2, 10):
            continue
        near = min(((d['x'] - x) ** 2 + ((d['y'] - y) / 2) ** 2) ** 0.5 for x, y in own_cells)
        foes.append((near, i, d))
    foes.sort()
    pick = foes[:limit // 2] + foes[-(limit // 2):] if len(foes) > limit else foes
    res = []
    for near, i, d in pick:
        cam(s, d['x'], d['y'], meta=meta)
        hit = None
        for dx, dy in [(0, -12), (0, -8), (0, -16), (-4, -12), (4, -12), (0, -4), (0, -20), (-8, -10), (8, -10), (0, 0), (0, -24), (0, -6)]:
            d2 = m.man(m.u32(MANS_ADDR + 4 * i), {'x', 'y'})
            x, y = screen_of(m, d2['x'], d2['y'])
            s.live(f'move {x + dx} {y + dy}', 'sleep 0.12')
            if hover(m, P) == i:
                hit = [dx, dy]
                break
        r = {'id': i, 'cell': [d['x'], d['y']], 'nearOwn': round(near, 1), 'hide': L.hide(m, i), 'hit': hit, 'frame': m.frame()}
        res.append(r)
        log('   ', tag, r)
    meta.setdefault('probes', {})[tag] = res


def why77():
    """Этап 77, atk/boxatk: правый щелчок по врагу давал «идти». Проба: save07 → 35 (как oracle77), курсор на врагов, ближних и
    дальних к войску игрока, — берёт ли игра их под курсор (+0x40e44) и их невидимость. Приказов нет."""
    D = WORK / 'why77'
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    put(HUMAN_SAVE, D / 'in' / 'save00.tsg')
    s = Session('s87-why77', scen=('menu',), saves=D / 'in', idle=900)
    meta = dict(id='why77', events=[], pokes=[], spawns=[], _t0=time.time())
    try:
        m = s.mem
        s.load(0)
        s.mark()
        s.live(f'move {TOWN35[0]} {TOWN35[1]}', 'sleep 0.3', f'rclick {TOWN35[0]} {TOWN35[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 35')
        P = m.u32(CURPROV_ADDR)
        for tag, fmin in (('f140', 140), ('f1900', 1900)):
            while m.frame() < fmin:
                stop_check()
                time.sleep(0.3)
            own = [(d['x'], d['y']) for d in men_now(m, P).values() if d['tribe'] == 0 and not d['building'] and d['hp'] > 0]
            probe_enemies(s, meta, P, tag, own)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        log('ОШИБКА', repr(e))
    finally:
        s.quit()
    meta.pop('_t0', None)
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))


def explore():
    """Живой сеанс разведки: Load SQ → вход в 25 → трасса; дальше — python из FIFO work/…/oracle/_x.fifo (ответы — _x.out)."""
    D = WORK / '_explore'
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    put(SQUAD_START, D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session('s87-explore', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=1800)
    meta = dict(id='explore', events=[], pokes=[], spawns=[], _t0=time.time())
    tr = None
    try:
        s.load(0)
        tr = ProvTracer(s.mem)
        s.to_province()
        log('в провинции; FIFO', D / 'x.fifo')
        serve(s, str(D / 'x.fifo'), str(D / 'x.out'), dict(meta=meta, tr=tr, L=L, ev=ev, cam=cam, select_one=select_one,
                                                           spawn=spawn, attack=attack, men_now=men_now, alive=alive))
    finally:
        if tr:
            tr.stop(D / 'trace.jsonl')
        s.quit()
        meta.pop('_t0', None)
        (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))


# ---------------------------------------------------------------- разбор rnd.bin (копия rng_oracle.py этапа 26)
_FUNCS = None


def funcs():
    global _FUNCS
    if _FUNCS:
        return _FUNCS
    d = {}
    for f in glob.glob(str(READABLE / '*.c')) + glob.glob(str(READABLE / '_other/*.c')):
        txt = open(f, errors='replace').read()
        for part in re.split(r'\n// =+\n', txt):
            mm = re.search(r'// @ ([0-9a-f]{8})', part)
            if not mm:
                continue
            first = part.strip().split('\n')[0]
            name = first[3:].strip() if first.startswith('// ') else 'FUN_' + mm.group(1)
            d[int(mm.group(1), 16)] = re.sub(r'\(.*', '', name)
    for t in glob.glob(str(NAMES / 'functions*.tsv')):
        for line in open(t):
            c = line.rstrip('\n').split('\t')
            if len(c) > 1 and re.fullmatch(r'[0-9a-f]{8}', c[0]):
                a = int(c[0], 16)
                if a in d and d[a].startswith('FUN_') and c[1].strip():
                    d[a] = c[1]
    keys = sorted(d)
    _FUNCS = (keys, [d[k] for k in keys])
    return _FUNCS


def fname(a):
    if not a:
        return None
    if not (0x8048000 <= a < 0x8400000):
        return f'lib:{a:08x}'
    keys, names = funcs()
    i = bisect.bisect_right(keys, a) - 1
    return f'{names[i]}+0x{a - keys[i]:x}' if i >= 0 else f'{a:08x}'


def read_bin(p):
    b = Path(p).read_bytes()
    out = []
    for k in range(len(b) // REC_SIZE):
        r = struct.unpack_from('<12I', b, k * REC_SIZE)
        if r[11] != 0x524e4431:
            raise ValueError(f'запись {k}: нет метки')
        out.append(r)
    return out


def lcg(x):
    return (x * 0xfffffff1 + 0x7fffffff) & 0xffffffff


def analyse(D):
    D = Path(D)
    if not (D / 'rnd.bin').exists():
        log('нет rnd.bin', D)
        return
    recs = read_bin(D / 'rnd.bin')
    gaps, prev, states = [], None, set()
    with open(D / 'rnd.jsonl', 'w') as fo:
        for r in recs:
            seq, obj, cnt, x, pf = r[:5]
            if obj == RNG_SERVER:
                if prev is not None and (cnt != prev[0] + 1 or x != lcg(prev[1])):
                    gaps.append(dict(seq=seq, prev=prev, now=[cnt, x]))
                prev = (cnt, x)
                states.add((cnt, x))
            fo.write(json.dumps(dict(seq=seq, obj='S' if obj == RNG_SERVER else f'{obj:08x}', count=cnt, x=x, pf=pf,
                                     at=[fname(a) for a in r[5:11]]), separators=(',', ':')) + '\n')
    res = dict(calls=len(recs), server=sum(1 for r in recs if r[1] == RNG_SERVER), gaps=gaps[:20], nGaps=len(gaps))
    if (D / 'trace.jsonl').exists():
        miss = n = 0
        for l in open(D / 'trace.jsonl'):
            c, x = json.loads(l)['rng']
            if c == 0:
                continue
            n += 1
            miss += (c, x) not in states
        res['traceStates'], res['traceMissing'] = n, miss
    (D / 'rnd-check.json').write_text(json.dumps(res, indent=1))
    log(D.name, res)


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if p.is_file() and not any(x.startswith('_') or x == 'in' for x in rel.parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/87-commanders-battle/oracle/{rel}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    task = sys.argv[1]
    if task == 'run':
        for n in sys.argv[2:]:
            stop_check()
            run(n)
    elif task == 'explore':
        explore()
    elif task == 'why77':
        why77()
    elif task == 'analyse':
        for d in sys.argv[2:]:
            analyse(d)
    elif task == 'manifest':
        manifest()
