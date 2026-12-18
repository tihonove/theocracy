#!/usr/bin/env python3
"""Этап 71 (замечание 40): съёмка Stars1 Charge of the Stars у эталона — звёзды по кадрам и скриншоты.
Копия stages/27-verify-magic/src/magic_oracle.py (чужой src не импортируем) с добавками:
  * у объекта Stars1 (no 13) в ufo[] trace.jsonl — поле `stars`: px/py звёзд (+0x3d8 + 8i), vx/vy (+0x568 + 8i), задержка
    рисования delay (+0x6f8 + 4i, int), общий счётчик урона wound (+0x7c0);
  * скриншоты эталона (out/shot) в фоне — shots.jsonl (имя, кадр до/после, путь PNG);
  * сцены SCENES71 (stars1r — повтор stars1 этапа 27 с записью звёзд; stars1x3 — три жреца звёзд охраной по врагам).
  python3 -I stages/71-feedback-15/src/stars_oracle.py run <сцена>   (блокировку эталона берёт out/run сам)
Записи — work/71-feedback-15/spells/<сцена>/. Ниже — шапка оригинала (этап 27), пути в ней — этапа 27.

Этап 27: заклинания эталона с трассой ГСЧ (rndshim этапа 17) и людьми/заклинаниями/маной по кадрам — для сверки магии
порта кадр в кадр (как бои этапа 26, stages/26-battle-exact/src/rng_oracle.py).

  python3 -I stages/27-verify-magic/src/magic_oracle.py run <сцена> [<сцена>…]   # съёмка (блокировку эталона берёт out/run)
  python3 -I stages/27-verify-magic/src/magic_oracle.py analyse <каталог>        # rnd.bin → rnd.jsonl
  python3 -I stages/27-verify-magic/src/magic_oracle.py slice                    # → out/records/magic-exact.json (в git)
  python3 -I stages/27-verify-magic/src/magic_oracle.py manifest                 # → out/manifest-magic.sha256
  python3 -I stages/27-verify-magic/src/magic_oracle.py check                    # work/ против манифеста (код 1 — расхождение)
  python3 -I stages/27-verify-magic/src/magic_oracle.py list

Сцена (SCENES): один сеанс эталона с rndshim.
  1. Подготовка: Load старт этапа 9 (work/9-magic/spells/setup/<base>/start.tsg: новая партия, `killtribe 0`, жрец №280
     в клетке (118,240); h<сфера> — верховный) → провинция 25 → консоль (`mannaking`, люди `man <каста> <племя> <n>`) →
     Escape → Realm → сохранение в слот 1 = **start.tsg сцены** (всё нужное уже в сохранении: годится для каталога и
     лаборатории, порту не нужны подмостки консоли).
  2. Съёмка: Load слота 1 (ГСЧ сбрасывается: count 1) → правый клик по провинции 25 → кадры провинции; приказы каста — как
     человек (щелчок по жрецу, горячая клавиша кнопки Insert/Delete/Home/End/PgUp/PgDn = 0…5, правый щелчок по цели/клетке,
     как spells.py этапа 9) → до тишины (нет заклинаний `idle` кадров) → выход.
Записи — work/27-verify-magic/spells/<сцена>/: start.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl (по кадру:
ГСЧ, люди провинции с полями магии и userCmd, объекты ufoList, мана племён 0 и 1), meta.json (шаги с кадрами), game.log.
Снимок кадра f — последний, пока счётчик кадров и ГСЧ стояли (после тела кадра f; ГСЧ — с контрольной суммой f + 1).
Происхождение: MagicTracer — ProvTracer stages/26-battle-exact/src/rng_oracle.py + spells()/mana() stages/9-magic/src/mlib.py;
analyse/funcs/fname/read_bin — копия rng_oracle.py этапа 26 (та — rnd.py этапа 17); cast/scr/scr_cell/select — копия
stages/9-magic/src/spells.py.
"""
import argparse, bisect, glob, hashlib, json, re, struct, subprocess, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib71 import *  # noqa

OUT = WORK / 'spells'
REC = REPO / 'stages/71-feedback-15/out/records'
SETUP9 = MAIN / 'work/9-magic/spells/setup'
RNG_SERVER = 0x8598718
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
REC_SIZE = 48
STARS1_NO = 13   # cSpell_Stars1 +0x3cc = 0xd
SHOT_DT = 0.25   # с между скриншотами (своё)
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'mst', 'att', 'matt', 'def', 'mdef', 'xp', 'tribe', 'caste',
           'target', 'atkTarget', 'leader', 'dir', 'frame', 'endFrame', 'destX', 'destY', 'food', 'bonus', 'magicRes',
           'meleeRes', 'missileRes', 'stun', 'blind', 'hide', 'curSpell', 'effSpell', 'spellNo', 'sphere', 'userCmd',
           'speed', 'cooldown', 'tgtX', 'tgtY', 'tmask', 'shooter', 'posFlags'}
# осмотр (копия stages/26-battle-exact/src/rng_oracle.py: запрос +0x19c → cLookAroundInterface, 0x44 байта; сервер осмотра;
# цены шага 18 DAT_0865aa84/88; осмотр строя командира +0x22c)
LOOK_OFF, LOOK_SIZE = 0x19c, 0x44
LOOK_SERVER = 0x859ae40
MANREFS = 0x8601108
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}
CHPRIEST, CHPRIEST_LOOK = 27, 0x210   # cMan_ChPriest: +0x210 встроенный запрос осмотра «кто колдует» (structs.md этапа 4)
MAN_FIELDS.update(tgtX=(0x111, '<i'), tgtY=(0x115, '<i'), tmask=(0x1a0, '<I'), shooter=(0x187, '<H'),
                  posFlags=(0xf8, '<H'))   # +0xf8 posFlags: бит 0x80 — выделен (SelectedMen.Add 0x81c053b, FUN_080ac9d0)


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                ready=b[0x38], found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0])
KEYS = ['0xff63', '0xffff', '0xff50', '0xff57', '0xff55', '0xff56']   # Insert, Delete, Home, End, PgUp, PgDn → кнопка 0…5
PRIEST = 280                 # жрец стартов этапа 9 (setup.json)
FOE_FAR = (600, 470)         # spells.py этапа 9: ≈ 11 клеток вправо от жреца (в дальности охраны 16)
PIN_DX = 25


# ---------------------------------------------------------------- помощники провинции (копия spells.py этапа 9)
def scr(m, x, y):
    """Точка экрана у ступней человека в клетке (x, y). У этапа 9 сдвиг +16 по нечётным строкам был перевёрнут: на нечётной
    строке щелчок уходил на 32 px вправо от фигуры — мимо рамки человека (наведение FUN_080991d0, cProvince 0x81dd6da), и
    правый щелчок давал «идти в клетку» (этап 27, stars4: PP(4192,2390) при всаднике в (130,241) — пиксель 4160). Исправлено:
    x — как cellPix (32x + 16 на чётной строке)."""
    P = m.prov()
    return 32 * x - P['viewX'] + (0 if y % 2 else 16), 10 * y - P['viewY'] + 10


def scr_cell(m, x, y):
    P = m.prov()
    return 32 * x + 8 - P['viewX'], 10 * y + 3 - P['viewY'] + 30


def man_xy(m, i):
    v = m.men({i}, fields={'x', 'y'})[i]
    return v['x'], v['y']


class MagicTracer:
    """По кадрам провинции: люди с prov = текущая провинция (поля TFIELDS), ГСЧ, объекты ufoList, мана племён 0 и 1."""

    def __init__(self, mem):
        self.mem = mem
        self.frames = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _snap(self):
        P = self.mem.u32(CURPROV_ADDR)
        if not P:
            return None
        men, look2 = {}, {}
        for i, p in enumerate(self.mem.man_ptrs()):
            if not p:
                continue
            if struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0] != P:
                continue
            v = men[i] = self.mem.man(p, TFIELDS)
            if v['hp'] <= 0:
                # запрос осмотра погибшего ещё кадр стоит в очереди сервера (nature4 @369) — номер, а не адрес
                lp = struct.unpack('<I', self.mem.read(p + LOOK_OFF, 4))[0]
                if lp:
                    v['lookPtr'] = lp
                continue
            v['refs'] = struct.unpack('<i', self.mem.read(MANREFS + 4 * i, 4))[0]
            if v.get('caste') in LEADER_CASTES:
                v['lookF'] = look_fields(self.mem.read(p + 0x22c, LOOK_SIZE))
            lp = struct.unpack('<I', self.mem.read(p + LOOK_OFF, 4))[0]
            if lp:
                v['look'] = look_fields(self.mem.read(lp, LOOK_SIZE))
                v['lookPtr'] = lp
            if v.get('caste') == CHPRIEST:
                # второй запрос иезуита — встроенный cLookAroundInterface +0x210 (структуры этапа 4); в очереди — −номер (как порт)
                v['look2'] = look_fields(self.mem.read(p + CHPRIEST_LOOK, LOOK_SIZE))
                look2[p + CHPRIEST_LOOK] = -i
        rs, la = struct.unpack('<ii', self.mem.read(0x865aa84, 8))
        srv = self.mem.read(LOOK_SERVER, 0x28)
        queue, node, n = [], struct.unpack_from('<I', srv, 0)[0], 0
        req2man = {v['lookPtr']: k for k, v in men.items() if v.get('lookPtr')}
        req2man.update(look2)
        while node and n < 4096:
            nxt = struct.unpack('<I', self.mem.read(node, 4))[0]
            if not nxt:
                break
            queue.append(req2man.get(node, f'0x{node:x}'))
            node, n = nxt, n + 1
        for v in men.values():
            v.pop('lookPtr', None)
        ufo = []
        for d in self.mem.spells():
            if not 1 <= d['no'] <= 33:
                ufo.append({'no': 0})
                continue
            u = {k: v for k, v in d.items() if k not in ('ptr', 'vtbl')}
            if d['no'] == STARS1_NO:
                b = self.mem.read(d['ptr'] + 0x3d8, 0x7c4 - 0x3d8)
                pv = struct.unpack_from('<100i', b, 0)
                vv = struct.unpack_from('<100i', b, 0x568 - 0x3d8)
                u['stars'] = dict(px=list(pv[0::2]), py=list(pv[1::2]), vx=list(vv[0::2]), vy=list(vv[1::2]),
                                  delay=list(struct.unpack_from('<50i', b, 0x6f8 - 0x3d8)),
                                  wound=struct.unpack_from('<i', b, 0x7c0 - 0x3d8)[0])
                u['ptr'] = d['ptr']
            try:
                fx = self._fx(d['no'], d['ptr'])
            except (OSError, struct.error):   # объект рушится между чтениями — кадр без полей класса
                fx = None
            if fx:
                u['fx'] = fx
            ufo.append(u)
        return dict(men=men, ufo=ufo, mana=[self.mem.mana(0), self.mem.mana(1)], rs=rs, la=la, queue=queue)

    def _fx(self, no, p):
        """Этап 71, пачка «частицы и большие»: поля объекта, которые читает vslot9 класса (смещения — cSpell_<Класс>.c)."""
        rd = self.mem.read
        i32 = lambda a: struct.unpack('<i', rd(a, 4))[0]
        if no == 5:      # Sun5: +0x3d8 → int[2n] смещения, +0x3dc → short[n] кадры; n = Sun5_StarCount (DAT_084c7a2c)
            n = i32(0x84c7a2c)
            po, pd = struct.unpack('<II', rd(p + 0x3d8, 8))
            o = struct.unpack(f'<{2 * n}i', rd(po, 8 * n))
            return dict(ox=list(o[0::2]), oy=list(o[1::2]), delay=list(struct.unpack(f'<{n}h', rd(pd, 2 * n))))
        if no == 9:      # Moon3: счёт +0x3d8, возраст int +0x508[25], точка +0x56c[25]
            b = rd(p + 0x3d8, 0x634 - 0x3d8)
            pv = struct.unpack_from('<50i', b, 0x56c - 0x3d8)
            return dict(count=struct.unpack_from('<i', b, 0)[0], d=list(struct.unpack_from('<25i', b, 0x508 - 0x3d8)),
                        px=list(pv[0::2]), py=list(pv[1::2]))
        if no == 14:     # Stars2: счётчики byte +0x3d8[20], P +0x3ec[20]
            b = rd(p + 0x3d8, 0x3ec + 160 - 0x3d8)
            pv = struct.unpack_from('<40i', b, 0x14)
            return dict(cnt=list(b[:20]), px=list(pv[0::2]), py=list(pv[1::2]))
        if no == 24:     # Nature6: счёт +0x730, возраст u32 +0x4d8[50], точка +0x5a0[50]
            b = rd(p + 0x4d8, 0x734 - 0x4d8)
            n = max(0, min(struct.unpack_from('<i', b, 0x730 - 0x4d8)[0], 50))
            pv = struct.unpack_from('<100i', b, 0x5a0 - 0x4d8)
            return dict(count=n, age=list(struct.unpack_from('<50I', b, 0))[:n], px=list(pv[0::2])[:n], py=list(pv[1::2])[:n])
        if no == 21:     # Nature3: +0x3d8 → int[60] (dx, dy), +0x3dc → short[30], +0x3e0 → byte[30]; клетка +0x3e4/+0x3e8
            po, pc, ps, cx, cy = struct.unpack('<IIIii', rd(p + 0x3d8, 20))
            o = struct.unpack('<60i', rd(po, 240))
            return dict(cx=cx, cy=cy, dx=list(o[0::2]), dy=list(o[1::2]), cnt=list(struct.unpack('<30h', rd(pc, 60))),
                        st=list(rd(ps, 30)))
        if no == 25:     # Soul1: смещения +0x3d8[6], кадры short +0x408[6], +0x414 счётчик, +0x416 задержка
            b = rd(p + 0x3d8, 0x41c - 0x3d8)
            o = struct.unpack_from('<12i', b, 0)
            fr = struct.unpack_from('<8h', b, 0x408 - 0x3d8)
            return dict(ox=list(o[0::2]), oy=list(o[1::2]), fr=list(fr[:6]), k=fr[6], delay=fr[7])
        if no == 27:     # Soul3: счёт A short +0x36a4, B +0x36a6; A точка +0x3d8, кадр short +0x1cd8; B точка +0x2318, кадр +0x32b8
            na, nb = struct.unpack('<hh', rd(p + 0x36a4, 4))
            na, nb = max(0, min(na, 800)), max(0, min(nb, 500))
            a = struct.unpack(f'<{2 * na}i', rd(p + 0x3d8, 8 * na)) if na else ()
            bp = struct.unpack(f'<{2 * nb}i', rd(p + 0x2318, 8 * nb)) if nb else ()
            return dict(na=na, ax=list(a[0::2]), ay=list(a[1::2]),
                        al=list(struct.unpack(f'<{na}h', rd(p + 0x1cd8, 2 * na))) if na else [],
                        nb=nb, bx=list(bp[0::2]), by=list(bp[1::2]),
                        bl=list(struct.unpack(f'<{nb}h', rd(p + 0x32b8, 2 * nb))) if nb else [])
        return None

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

    def last_spells(self):
        if not self.frames:
            return []
        return [u for u in self.frames[max(self.frames)][2]['ufo'] if u['no']]

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, **s}, separators=(',', ':')) + '\n')
        return len(self.frames)


class Ctx:
    """Шаги сцены (копия Ctx spells.py этапа 9, кадры каждого шага — в meta['steps'])."""

    def __init__(self, s, meta):
        self.s, self.m, self.meta = s, s.mem, meta
        self.men = {}          # имя группы → номера (подготовка)

    def ev(self, kind, **kw):
        e = dict(f=self.m.frame(), kind=kind, **kw)
        self.meta['steps'].append(e)
        return e

    def console(self, cmd, at=(400, 300), expect=None):
        out = self.s.console(cmd, expect, at=at)
        self.ev('console', cmd=cmd, out=out)
        return out

    def spawn(self, name, caste, tribe, n, at):
        before = set(self.m.men())
        self.s.console(f'man {caste} {tribe} {n}', 'created', at=at)
        new = sorted(set(self.m.men()) - before)
        self.men[name] = new
        self.ev('spawn', name=name, cmd=f'man {caste} {tribe} {n}', at=list(at), men=new,
                cells={i: man_xy(self.m, i) for i in new})
        return new

    def select(self, i):
        x, y = scr(self.m, *man_xy(self.m, i))
        self.s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
        self.ev('select', man=i, screen=[x, y])

    def cast(self, idx, target=None, sel=True):
        """Выделить жреца, клавиша кнопки idx; target: None (сразу), ('man', i) или ('cell', x, y) — правый щелчок.
        По фигуре — пробуем точки вокруг, пока у жреца не сменится userCmd/currentSpell (промах игра молча пропускает)."""
        pr = PRIEST
        if sel:
            self.select(pr)
        if target is None:
            pts, tgt = [None], None
        elif target[0] == 'man':
            cx, cy = man_xy(self.m, target[1])
            x0, y0 = scr(self.m, cx, cy)
            pts = [(x0, y0), (x0, y0 - 12), (x0 - 8, y0 - 22), (x0 + 8, y0 - 6), scr_cell(self.m, cx, cy), (x0, y0 + 6)]
            tgt = dict(kind='man', ref=target[1], cell=[cx, cy])
        else:
            cx, cy = target[1], target[2]
            pts = [scr_cell(self.m, cx, cy)]
            tgt = dict(kind='cell', ref=None, cell=[cx, cy])
        tries = []
        for pt in pts:
            self.s.mark()
            before = self.m.men({pr}, fields={'curSpell', 'userCmd'})[pr]
            fk = self.m.frame()
            self.s.live(f'key {KEYS[idx]}')
            fk2 = self.m.frame()
            if pt:
                self.s.live('sleep 0.3', f'move {pt[0]} {pt[1]}', 'sleep 0.3', f'rclick {pt[0]} {pt[1]}')
            fc = self.m.frame()
            act = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', self.s.since())
            time.sleep(0.4)
            v = self.m.men({pr}, fields={'curSpell', 'mode', 'userCmd'})[pr]
            # приказ «колдовать» — userCmd 0xa/0xb/0xc (CastAt/CastAtPoint/CastSelf); «идти» (промах по фигуре) не в счёт
            ok = v['mode'] == 11 or v['curSpell'] != before['curSpell'] or (
                v['userCmd'] != before['userCmd'] and int(v['userCmd'][:2] or '0', 16) in (0xa, 0xb, 0xc))
            tries.append(dict(screen=list(pt) if pt else None, frameKey=[fk, fk2], frameClick=fc, accepted=ok,
                              actual=[list(map(int, a)) for a in act]))
            if ok or target is None or target[0] != 'man':
                break
        return self.ev('cast', button=idx, key=KEYS[idx], target=tgt, tries=tries, accepted=tries[-1]['accepted'])

    def wait(self, sec):
        self.s.live(f'sleep {sec}')

    def wait_quiet(self, tr, idle=60, timeout=60, after_end=10):
        """Ждать: заклинаний (1…33 в ufoList) нет `idle` кадров подряд после хоть одного. «Battle situation end» — ещё не
        больше `after_end` с (заклинание доживает; окно итогов боя может остановить кадры)."""
        t0, seen, last, end = time.time(), False, self.m.frame(), None
        while time.time() - t0 < timeout:
            f = self.m.frame()
            if tr.last_spells():
                seen, last = True, f
            elif seen and f - last >= idle:
                return True
            if end is None and 'Battle situation end' in self.s.since():
                end = time.time()
                self.ev('battleEnd')
            if end is not None and time.time() - end > after_end:
                return True
            time.sleep(0.05)
        return False

    def near_priest(self, dx, dy):
        """Точка экрана рядом с жрецом (dx, dy пикселей от его ступней)."""
        x, y = scr(self.m, *man_xy(self.m, PRIEST))
        return x + dx, y + dy


# ---------------------------------------------------------------- сцены
def pin(c, n, at=FOE_FAR, holder='stone', foe='knight'):
    """Как spells.py этапа 9: свои каменные воины (сопр. магии 100) у at, враги-всадники вплотную справа — стоят и рубятся."""
    c.spawn('holder', holder, 0, n, at)
    return c.spawn('foe', foe, 1, n, (at[0] + PIN_DX, at[1]))


def mana_js(v=1000, tribe=0):
    """Мана племени во всех сферах — правкой сохранения кодеком порта (вместо консоли `mannaking` до сохранения)."""
    return f'g.tribes[{tribe}].mana = [{v}, {v}, {v}, {v}, {v}];'


def edit_tsg(src, dst, js):
    """Правка .tsg кодеком порта (edit-tsg.ts — копия этапа 26, тождественный readSave/writeSave)."""
    r = subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(dst), js], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


def center(c, men):
    cells = [man_xy(c.m, i) for i in men]
    return round(sum(x for x, _ in cells) / len(cells)), round(sum(y for _, y in cells) / len(cells))


def act_guard(c, tr):
    """Охрана: всадник прижат каменным воином в ≈11 клетках; жрец сам (кнопка 0) бьёт его заклинанием 0 сферы."""
    pin(c, 1)
    c.wait_quiet(tr, idle=90, timeout=60)


def act_self_melee(button, foe='swordsman', n=2, delay=1.5):
    """Заклинание на себя (кнопка), затем n врагов вплотную к жрецу (рубят его; огни/эффект бьют их)."""
    def fn(c, tr):
        c.cast(button)
        c.wait(delay)
        c.spawn('foe', foe, 1, n, c.near_priest(40, 20))
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_area(button, n=3, delay=1, select_first=False):
    """n врагов прижаты каменными воинами; заклинание кнопки в клетку их центра (охрана кнопкой 0 тоже стреляет).
    select_first: сначала выделить жреца — выделенный один колдун охраной сам не бьёт (0x80a4a38)."""
    def fn(c, tr):
        if select_first:
            c.select(PRIEST)
        f = pin(c, n)
        c.wait(delay)
        c.cast(button, ('cell',) + center(c, f), sel=not select_first)
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_friend(button, delay=1):
    """Свой мечник рядом (консоль), заклинание кнопки — правый щелчок по нему; врагов нет."""
    def fn(c, tr):
        o = c.spawn('own', 'swordsman', 0, 1, c.near_priest(80, 40))
        c.wait(delay)
        c.cast(button, ('man', o[0]))
        c.wait_quiet(tr, idle=60, timeout=40)
    return fn


def act_point(button, dx, dy, timeout=50):
    """Заклинание кнопки в клетку (жрец + dx, dy клеток людей); врагов нет."""
    def fn(c, tr):
        x, y = man_xy(c.m, PRIEST)
        c.cast(button, ('cell', x + dx, y + dy))
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_icon(button, n, at=None, holder='stone', foe='knight', select_first=False, timeout=60):
    """«Нажать иконку» кнопки (без цели); n врагов прижаты держателями у at (экран; None — FOE_FAR; ('near', dx, dy) — от
    жреца). select_first: сначала выделить жреца (выделенный один колдун охраной сам не бьёт, 0x80a4a38), потом враги."""
    def fn(c, tr):
        if select_first:
            c.select(PRIEST)
        if n:
            p = c.near_priest(at[1], at[2]) if at and at[0] == 'near' else (at or FOE_FAR)
            pin(c, n, p, holder, foe)
            c.wait(1)
        c.cast(button, sel=not select_first)
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_heal_late(button, delay=4):
    """Свой мечник рядом; заклинание кнопки по нему (вне боя — в бою щелчок по фигуре не принимается, этап 9), через delay с
    — враг-всадник вплотную к мечнику: рубятся, лечение видно."""
    def fn(c, tr):
        o = c.spawn('own', 'swordsman', 0, 1, c.near_priest(80, 40))
        c.wait(1)
        c.cast(button, ('man', o[0]))
        c.wait(delay)
        x, y = scr(c.m, *man_xy(c.m, o[0]))
        c.spawn('foe', 'knight', 1, 1, (x + PIN_DX, y))
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_self_then(button, foe, n, at, delay=1.5, timeout=50):
    """Заклинание на себя, через delay с — n врагов у точки экрана at (от жреца, dx, dy)."""
    def fn(c, tr):
        c.cast(button)
        c.wait(delay)
        c.spawn('foe', foe, 1, n, c.near_priest(*at))
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


MAN_JS = ('for (const l of r.provinces.items[25].men) if (l) for (const m of [...l.singles, ...l.groups.flatMap(q => '
          '[q.leader, ...q.members])]) if (m.index === {i}) {{ {set} }}')   # правка человека {i} провинции 25 (кодек порта)


def act_guard_n(n, timeout=60):
    """Охрана (кнопка 0, без приказов): n всадников прижаты каменными воинами в ≈11 клетках."""
    def fn(c, tr):
        pin(c, n)
        c.wait_quiet(tr, idle=90, timeout=timeout)
    return fn


def act_foe(button, n=1, delay=1, timeout=50, select_first=False):
    """n врагов прижаты каменными воинами; заклинание кнопки — правый щелчок по первому врагу (тип цели 2 «враг»).
    select_first: жрец выделен до врагов — охрана Stars1 молчит и не убивает цель до наложения (первая съёмка stars4:
    всадник умирал (doing 2) к фазе 1 — Man_AddBonus* мёртвому ничего не делает)."""
    def fn(c, tr):
        if select_first:
            c.select(PRIEST)
        f = pin(c, n)
        c.wait(delay)
        c.cast(button, ('man', f[0]), sel=not select_first)
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_holders(button, n=5, delay=1, timeout=50, select_first=False):
    """n всадников прижаты каменными воинами; заклинание кнопки в клетку центра **держателей** (всадники смотрят на них —
    для Stars5: оглушает только смотрящих на центр, mechanics.md §7.3 Stars5). select_first: жрец выделен до врагов —
    охрана молчит (0x80a4a38), всадников не добивает до поля."""
    def fn(c, tr):
        if select_first:
            c.select(PRIEST)
        pin(c, n)
        c.wait(delay)
        c.cast(button, ('cell',) + center(c, c.men['holder']), sel=not select_first)
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_vampire(caste, at=(-160, 0), timeout=60):
    """Вампир (каста 38 vampire / 39 vampireking) племени 0 сам бьёт своим заклинанием (Vampire1/2): жрец выделен до всех
    (выделенный один колдун охраной сам не бьёт, 0x80a4a38 — Sun1 не мешает), всадник врага прижат каменным воином в ≈11
    клетках, вампир — в at (px от каменного воина). Осмотр cMan::vslot13 находит всадника → заклинание vslot29, BloodThirst."""
    def fn(c, tr):
        c.select(PRIEST)
        pin(c, 1)
        c.spawn('vamp', caste, 0, 1, (FOE_FAR[0] + at[0], FOE_FAR[1] + at[1]))
        c.wait_quiet(tr, idle=90, timeout=timeout)
    return fn


def act_chpriest(at=FOE_FAR, timeout=40):
    """Иезуит (каста 27 chpriest) врага в ≈11 клетках от жреца Солнца: охрана жреца (Sun1, кнопка 0) видит врага и колдует;
    иезуит своим осмотром (vslot52, раз в 10 кадров: кто держит currentSpell) находит жреца → userCmd 10 → cSpell_ChPriest →
    отмена Sun1 жреца на первом такте (бросок trunc(101·Rnd))."""
    def fn(c, tr):
        c.spawn('jesuit', 'chpriest', 1, 1, at)
        c.wait_quiet(tr, idle=90, timeout=timeout)
    return fn


def act_vampire_n(caste, n, timeout=60):
    """Как act_vampire, но n всадников прижаты: вампир бьёт второго после перезарядки VAMPIRE_GUARD_DELAY (кадр второго каста)."""
    def fn(c, tr):
        c.select(PRIEST)
        pin(c, n)
        c.spawn('vamp', caste, 0, 1, (FOE_FAR[0] - 160, FOE_FAR[1]))
        c.wait_quiet(tr, idle=90, timeout=timeout)
    return fn


def act_self_alone(button, timeout=60):
    """Заклинание на себя (кнопка), врагов нет — объект доживает до своего конца (Stars2: кадр Star2_EndTime фазы 3)."""
    def fn(c, tr):
        c.cast(button)
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_chpriest_own(timeout=40):
    """CHPRIEST_ANY_TRIBE: иезуит СВОЕГО племени (0) рядом со жрецом; всадник врага прижат каменным воином в ≈11 клетках —
    охрана жреца колдует Sun1; осмотр иезуита (маска всех племён) снимает ли заклинание своего жреца."""
    def fn(c, tr):
        c.spawn('jesuit', 'chpriest', 0, 1, c.near_priest(60, 20))
        pin(c, 1)
        c.wait_quiet(tr, idle=90, timeout=timeout)
    return fn


# имя → base (старт этапа 9: sun … / hsun … — верховный), mana (племени 0 во всех сферах, по умолчанию 1000), act (шаги после
# входа: люди консолью, приказы), desc
SCENES = {
    'sun1': dict(base='sun', act=act_guard,
                 desc='Sun1 Sacred Fire — охрана: всадник (племя 1) прижат каменным воином в ≈11 клетках, жрец сам'),
    'sun2': dict(base='sun', act=act_self_melee(1), desc='Sun2 Arms of the Father — на себя, затем 2 мечника врага вплотную'),
    'sun3': dict(base='sun', act=act_area(2), desc='Sun3 Daemon Ball — в центр 3 всадников, прижатых каменными воинами'),
    'sun4': dict(base='sun', act=act_friend(3), desc='Sun4 Cloud of the Dragon — свой мечник (врагов нет)'),
    'sun5': dict(base='hsun', act=act_area(4, 5), desc='Sun5 Flash of Sun (верховный) — в центр 5 всадников (ослепление, ГСЧ)'),
    'sun6': dict(base='hsun', act=act_area(5, 5), desc='Sun6 Ring of Flame (верховный) — в центр 5 всадников'),
    # Природа: кнопки 0 Nature1, 1 Nature2, 2 Nature3, 3 — класс Nature5, 4 — класс Nature4 (верх.), 5 Nature6 (верх.);
    # жрец Природы охраной не бьёт (Man_GetAttackRange: каста 23 → 0)
    'nature1': dict(base='nature', act=act_point(0, 8, -10), desc='Nature1 Winged Eye — в точку (+8, −10 клеток): 260 кадров ГСЧ'),
    'nature2': dict(base='nature', act=act_self_then(1, 'swordsman', 1, (40, 20), 1.5, 50),
                    desc='Nature2 Ring of Love — на себя, затем мечник врага вплотную (лечение +20 раз в 10 кадров, −70 после)'),
    'nature3': dict(base='nature', act=act_area(2, 3), desc='Nature3 Sprouting of Roots — в центр 3 всадников'),
    'nature4': dict(base='hnature', act=act_icon(4, 10, ('near', 130, 20)),
                    desc='Nature4 White Collar (верх., кнопка 4) — 10 всадников врага (прижаты каменными воинами) в ≈4 клетках: '
                         'превращение в лам (мечники против мечников гибли до конца концентрации — 1-я съёмка: 0 лам)'),
    'nature5': dict(base='nature', act=act_heal_late(3), desc='Nature5 Help from Nature (кнопка 3) — свой мечник, затем всадник рубит его'),
    'nature6': dict(base='hnature', act=act_icon(5, 0, timeout=60), desc='Nature6 Yellow Death (верх.) — 12 ягуаров, врагов нет'),
    # Душа: кнопка 0 — охрана Soul1 (дальность 14)
    'soul1': dict(base='soul', act=act_guard, desc='Soul1 Daemon of Blood — охрана: всадник прижат каменным воином'),
    'soul2': dict(base='soul', act=act_self_then(1, 'archer', 2, (190, 60), 1.5, 50),
                  desc='Soul2 Protecting Veil — на себя, затем 2 лучника врага (missileRes 80; охрана Soul1 по ним)'),
    'soul3': dict(base='soul', act=act_area(2, 3, select_first=True),
                  desc='Soul3 Charge of Souls — жрец выделен (охрана молчит; 1-я съёмка: приказ съела охрана Soul1), в центр 3 всадников'),
    'soul4': dict(base='soul', act=act_friend(3), desc='Soul4 Spirit of Braveness — свой мечник (врагов нет)'),
    'soul5': dict(base='hsoul', act=act_point(4, 8, -10), desc='Soul5 Mouth of the Void (верх.) — телепорт в (+8, −10)'),
    'soul6': dict(base='hsoul', act=act_icon(5, 8, ('near', 130, 20), 'swordsman', 'swordsman', select_first=True),
                  desc='Soul6 Souls of Betrayal (верх.) — жрец выделен (охрана молчит), 8 мечников врага в ≈4 клетках (перешли 2)'),
    # Луна: кнопки 0 Moon1 (охрана, дальность 16), 1 Moon2 (на себя), 2 Moon3 (точка), 3 Moon4 (свой), 4 Moon5 (свой, верх.),
    # 5 Moon6 (без цели, верх.)
    'moon1': dict(base='moon', act=act_guard_n(3), desc='Moon1 Anger of the Moon — охрана: 3 всадника прижаты (клетка цели и 8 соседей)'),
    'moon2': dict(base='moon', act=act_self_melee(1), desc='Moon2 Shield of the Sky — на себя, затем 2 мечника врага вплотную'),
    'moon3': dict(base='moon', act=act_area(2, 3), desc='Moon3 White Wind — в центр 3 всадников, прижатых каменными воинами'),
    'moon4': dict(base='moon', act=act_friend(3), desc='Moon4 Skin of Stone — свой мечник (врагов нет)'),
    'moon5': dict(base='hmoon', act=act_friend(4), desc='Moon5 Shroud of the Moon (верх.) — свой мечник: hideTime +240 и убывание'),
    'moon6': dict(base='hmoon', act=act_icon(5, 3, timeout=200),
                  desc='Moon6 Grey Death (верх.) — 8 каменных воинов на 2880 кадров; 3 всадника прижаты в ≈11 клетках'),
    # Звёзды: 0 Stars1 (охрана, дальность 20), 1 Stars2 (на себя), 2 Stars3 (точка), 3 Stars4 (враг), 4 Stars5 (точка, верх.),
    # 5 Stars6 (без цели, верх.; само не кончается — запись по таймауту)
    'stars1': dict(base='stars', act=act_guard_n(3), desc='Stars1 Charge of the Stars — охрана: 3 всадника прижаты'),
    'stars2': dict(base='stars', act=act_self_melee(1), desc='Stars2 Cloud of Sparks — на себя, затем 2 мечника врага вплотную'),
    'stars3': dict(base='stars', act=act_area(2, 3), desc='Stars3 Night Vortex — в центр 3 всадников (ГСЧ блуждания)'),
    'stars4': dict(base='stars', act=act_foe(3, timeout=70, select_first=True),
                   desc='Stars4 Dark Flower — жрец выделен (охрана молчит), правый щелчок по прижатому всаднику врага'),
    'stars5': dict(base='hstars', act=act_holders(4, 5),
                   desc='Stars5 Eyes of the Snake (верх.) — в центр каменных воинов: 5 всадников смотрят на них (оглушение, ГСЧ)'),
    'stars6': dict(base='hstars', act=act_icon(5, 3, ('near', 130, 20), timeout=40),
                   desc='Stars6 Black Death (верх.) — 5 теней; 3 всадника прижаты в ≈4 клетках (угасание, лечение от удара)'),
    # вторые сцены для ❓ этапа 9: MOON2_MELEE_SUB (родной meleeRes жреца 30: щит 100 — ближний урон 0, после снятия 20),
    # Moon5 — невидимый мечник рядом с врагом (убывание hideTime, засвет)
    'moon2b': dict(base='moon', js=MAN_JS.format(i=PRIEST, set='m.meleeRes = 30;'), act=act_self_melee(1),
                   desc='Moon2 — родной meleeRes жреца 30 (MOON2_MELEE_SUB): щит 100, снятие −80 → 20; 2 мечника врага рубят'),
    'moon5b': dict(base='hmoon', act=act_heal_late(4, 2),
                   desc='Moon5 — невидимый свой мечник, через 2 с всадник врага вплотную (невидимость, убывание, засвет)'),
    'moon6b': dict(base='hmoon', act=act_icon(5, 0, timeout=200),
                   desc='Moon6 — без врагов: 8 каменных воинов живут 2880 кадров, деструктор их убивает'),
    'stars5b': dict(base='hstars', act=act_holders(4, 5, select_first=True),
                    desc='Stars5 — жрец выделен до врагов (охрана молчит): 5 всадников живы к осмотрам поля (оглушение)'),
    # вне сфер (сфера 5): вампиры и иезуит — колдуют сами (не жрец 280)
    'vampire1': dict(base='sun', act=act_vampire('vampire'),
                     desc='Vampire1 Daemon Touch — вампир племени 0 сам бьёт прижатого всадника врага (жрец выделен — охрана молчит)'),
    'vampire2': dict(base='sun', act=act_vampire('vampireking'),
                     desc='Vampire2 Advanced Daemon Touch — король вампиров племени 0 сам бьёт прижатого всадника врага'),
    'chpriest': dict(base='sun', act=act_chpriest(),
                     desc='ChPriest — иезуит врага в ≈11 клетках: снимает Sun1 охраны жреца Солнца'),
    # вторые сцены куска Г для ❓ этапа 9
    'vampire1b': dict(base='sun', act=act_vampire_n('vampire', 2),
                      desc='Vampire1 — 2 всадника прижаты: второй каст после перезарядки VAMPIRE_GUARD_DELAY'),
    'chpriest2': dict(base='sun', act=act_chpriest_own(),
                      desc='ChPriest своего племени рядом со жрецом (CHPRIEST_ANY_TRIBE): охрана Sun1 по всаднику врага'),
    'soul2b': dict(base='soul', js=MAN_JS.format(i=PRIEST, set='m.missileRes = 30;'), act=act_self_then(1, 'archer', 2, (190, 60), 1.5, 50),
                   desc='Soul2 — родной missileRes жреца 30 (SOUL2_MISSILE): 30 → 100 → 20; 2 лучника врага'),
    'stars2b': dict(base='stars', act=act_self_alone(1, 70),
                    desc='Stars2 — на себя, врагов нет: кольцо искр доживает до конца (Star2_EndTime)'),
    'sun2b': dict(base='sun', js=MAN_JS.format(i=PRIEST, set='m.y = 241;'), act=act_self_melee(1),
                  desc='Sun2 — жрец на нечётной строке 241 (SUN2_PARITY): огни по кольцу, 2 мечника врага'),
}


def prepare(name):
    """Старт сцены: старт этапа 9 + правка кодеком порта (мана племени 0 во всех сферах) → spells/<сцена>/start.tsg.
    Врагов в сохранении держать нельзя (разведка 2026-11-25): Escape при врагах в провинции — окно «Gods do not favour you.
    Do you surrender? Escape / Emulate / Cancel», а до сохранения враги и жрец успевают убить друг друга. Поэтому люди
    сцены ставятся консолью уже в провинции (как бой SQ этапа 26), порт повторяет их по записи (tests/lib/magic-exact.ts)."""
    sc = SCENES[name]
    D = OUT / name
    D.mkdir(parents=True, exist_ok=True)
    if sc.get('start27'):   # этап 71: старт сцены этапа 27 как есть (база stars + мана 1000) — work/27-verify-magic/spells/<сцена>
        put(MAIN / 'work/27-verify-magic/spells' / sc['start27'] / 'start.tsg', D / 'start.tsg')
        return
    edit_tsg(SETUP9 / sc['base'] / 'start.tsg', D / 'start.tsg', mana_js(sc.get('mana', 1000)) + sc.get('js', ''))


class Shooter:
    """Этап 71: скриншоты эталона в фоне, пока идёт сцена; у каждого — кадр провинции до и после (shots.jsonl)."""

    def __init__(self, s, active):
        self.s, self.active, self.rows = s, active, []
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        while not self.stop_ev.is_set():
            if not self.active():
                time.sleep(0.02)
                continue
            f1 = self.s.mem.frame()
            path = self.s.shot()
            f2 = self.s.mem.frame()
            self.rows.append(dict(f1=f1, f2=f2, png=path))
            time.sleep(SHOT_DT)

    def stop(self, D):
        self.stop_ev.set()
        self.th.join(10)
        (D / 'shots').mkdir(exist_ok=True)
        with open(D / 'shots.jsonl', 'w') as fo:
            for r in self.rows:
                if r['png'] and Path(r['png']).exists():
                    dst = D / 'shots' / Path(r['png']).name
                    shutil.copy(r['png'], dst)
                    r['file'] = str(dst.relative_to(D))
                fo.write(json.dumps(r) + '\n')
        return len(self.rows)


def act_stars_x3(n_priests=2, n_foes=3):
    """Этап 71: ещё n_priests жрецов звёзд (консоль `man starpriest 0 n` у жреца 280), затем n_foes всадников прижаты в
    ≈11 клетках — все жрецы охраной (кнопка 0, Stars1) бьют по врагам."""
    def fn(c, tr):
        c.spawn('priests', 'starpriest', 0, n_priests, c.near_priest(0, 40))
        pin(c, n_foes)
        c.wait_quiet(tr, idle=90, timeout=90)
    return fn


def scene(name, reprep=False):
    """Съёмка: Load start.tsg (rndshim) → провинция 25 → шаги act → тишина → выход. start.tsg готовится один раз."""
    sc = SCENES[name]
    D = OUT / name
    if reprep or not (D / 'start.tsg').exists():
        prepare(name)
    for f in ('trace.jsonl', 'rnd.bin', 'rnd.jsonl', 'rnd-check.json', 'meta.json', 'game.log', 'game.tlog'):
        (D / f).unlink(missing_ok=True)
    shutil.rmtree(D / 'in', ignore_errors=True)
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's71-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, desc=sc['desc'], base=sc['base'], prov=25, priest=PRIEST, steps=[])
    tr = sh = None
    try:
        c = Ctx(s, meta)
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = MagicTracer(s.mem)
        s.to_province()
        no = sc.get('no', STARS1_NO)   # этап 71, пачка S: скриншоты, пока жив объект своего класса
        sh = Shooter(s, lambda: any(u['no'] == no for u in (tr.last_spells() if tr else [])))
        c.ev('province')
        sc['act'](c, tr)
        s.live('sleep 0.5')
        meta['shots'] = sh.stop(D)
        sh = None
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        import traceback
        meta['ok'], meta['error'] = False, traceback.format_exc()
        log('ОШИБКА', e)
        if sh:
            sh.stop(D)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'Battle|surrender|Cancel|mana|Mana|spell|Spell|warning|Actual', l)][-80:]
        s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
    shutil.rmtree(D / 'in', ignore_errors=True)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    analyse(D)
    log(name, 'ok' if meta['ok'] else 'FAIL', meta.get('frames'))


# ---------------------------------------------------------------- разбор (копия rng_oracle.py этапа 26)
_FUNCS = None


def funcs():
    global _FUNCS
    if _FUNCS:
        return _FUNCS
    d = {}
    for f in glob.glob(str(READABLE / '*.c')) + glob.glob(str(READABLE / '_other/*.c')):
        txt = open(f, errors='replace').read()
        for part in re.split(r'\n// =+\n', txt):
            m = re.search(r'// @ ([0-9a-f]{8})', part)
            if not m:
                continue
            first = part.strip().split('\n')[0]
            name = first[3:].strip() if first.startswith('// ') else 'FUN_' + m.group(1)
            d[int(m.group(1), 16)] = re.sub(r'\(.*', '', name)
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


# ---------------------------------------------------------------- срез и манифест
def slice_():
    """Срез в git (без файлов игры): по сцене — шаги с кадрами, ГСЧ по кадрам [кадр, count последнего вызова], объекты
    заклинаний по кадрам (только смены), мана племени 0 по кадрам (только смены). Люди — в trace.jsonl (манифест)."""
    REC.mkdir(parents=True, exist_ok=True)
    out = {}
    for D in sorted(OUT.iterdir()):
        if not (D / 'rnd.jsonl').exists() or not (D / 'trace.jsonl').exists():
            continue
        rows = [json.loads(l) for l in open(D / 'rnd.jsonl')]
        i = max(k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1)
        last = {}
        for r in rows[i:]:
            if r['obj'] == 'S':
                last[r['pf']] = r['count']
        meta = json.loads((D / 'meta.json').read_text())
        spells, mana, pu, pm = [], [], None, None
        for l in open(D / 'trace.jsonl'):
            t = json.loads(l)
            u = [[x['no'], x['phase'], x['pf'], x['total'], x['cancelled']] for x in t['ufo'] if x['no']]
            if u != pu:
                spells.append([t['f'], u])
                pu = u
            if t['mana'][0] != pm:
                mana.append([t['f'], t['mana'][0]])
                pm = t['mana'][0]
        steps = [s for s in meta['steps'] if s['kind'] in ('province', 'select', 'cast')]
        out[D.name] = dict(desc=meta['desc'], ok=meta.get('ok'), steps=steps, frames=sorted([f, c] for f, c in last.items()),
                           spells=spells, mana=mana)
    (REC / 'magic-exact.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n')
    log('magic-exact.json', (REC / 'magic-exact.json').stat().st_size)


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p) and 'no' not in SCENES.get(p.relative_to(OUT).parts[0], {}):   # пачка S — manifest-spells.txt
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/71-feedback-15/out/manifest-40.txt').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def check():
    """Сверить work/27-verify-magic/spells/ с out/manifest-magic.sha256: нет файла / другой sha256 / файл вне манифеста."""
    want = {}
    for mf in ('manifest-40.txt', 'manifest-spells.txt'):   # пачка S (сцены <сцена>r) — свой манифест
        for line in (REPO / 'stages/71-feedback-15/out' / mf).read_text().splitlines():
            h, path = line.split('  ', 1)
            want[path] = h
    bad = []
    for path, h in want.items():
        p = MAIN / 'work' / path
        if not p.is_file():
            bad.append(f'нет: {path}')
        elif hashlib.sha256(p.read_bytes()).hexdigest() != h:
            bad.append(f'sha256: {path}')
    have = {str(p.relative_to(MAIN / 'work')) for p in OUT.rglob('*') if p.is_file() and '/in/' not in str(p)}
    bad += [f'вне манифеста: {x}' for x in sorted(have - set(want))]
    log(f'{len(want)} файлов в манифесте, расхождений {len(bad)}', *bad[:20])
    return not bad


SCENES27 = SCENES   # сцены этапа 27 (выше) — их приказы для повторов пачки S


def _rep27(name, no):
    """Этап 71, пачка S: повтор сцены этапа 27 (старт и приказы те же) со скриншотами, пока жив объект класса `no`."""
    b = SCENES27[name]
    return dict(base=b['base'], start27=name, act=b['act'], no=no,
                desc=f'Этап 71, пачка S: повтор {name} этапа 27 со скриншотами (класс {no}) — ' + b['desc'])


SCENES = {
    **{f'{n}r': _rep27(n, no) for n, no in (('sun6', 6), ('stars5', 17), ('stars6', 18), ('moon6', 12), ('nature1', 19),
                                             ('sun2', 2), ('moon1', 7), ('vampire1', 31),
                                             # пачка «эффект на людях» (кадр заклинания на человеке, vslot13/14)
                                             ('sun4', 4), ('moon2', 8), ('moon4', 10), ('stars4', 16), ('nature2', 20),
                                             ('nature5', 23), ('soul2', 26), ('soul4', 28), ('soul5', 29),
                                             # пачка «частицы и большие»
                                             ('sun5', 5), ('moon3', 9), ('stars2', 14), ('nature6', 24), ('nature3', 21),
                                             ('soul1', 25), ('soul3', 27))},
    'stars1r': dict(base='stars', start27='stars1', act=act_guard_n(3),
                    desc='Этап 71: повтор stars1 этапа 27 (охрана, 3 всадника прижаты) с записью звёзд и скриншотами'),
    'stars1x3': dict(base='stars', start27='stars1', act=act_stars_x3(2, 3),
                     desc='Этап 71: три жреца звёзд (280 + 2 консолью), 3 всадника прижаты — Stars1 охраной у всех'),
}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'analyse', 'slice', 'manifest', 'check', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reprep', action='store_true', help='заново подготовить start.tsg')
    a = ap.parse_args()
    if a.task == 'run':
        for b in a.ids or list(SCENES):
            stop_check()
            # блокировка эталона на всю сцену: rnd.bin лежит в save/ chroot и копируется после выхода игры — без этого
            # следующий сеанс (другой этап/реализатор) успевал стереть его (2026-11-26, nature3: «нет rnd.bin»)
            sys.path.insert(0, str(ORACLE.parent / 'src/oracle'))
            from common import Lock  # noqa: E402
            with Lock(f'magic_oracle {b}'):
                scene(b, a.reprep)
    elif a.task == 'slice':
        slice_()
    elif a.task == 'manifest':
        manifest()
    elif a.task == 'check':
        sys.exit(0 if check() else 1)
    elif a.task == 'list':
        for k, v in SCENES.items():
            print(k, v['base'], v['desc'])
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
