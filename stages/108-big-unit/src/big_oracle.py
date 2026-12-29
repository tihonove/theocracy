#!/usr/bin/env python3
"""Этап 108: отряд больше 500 человек — кнопка Escape окна выхода (Province_EmulatedEscape 0x81eb0f0 → FUN_081e9f00) на эталоне.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/108-big-unit/src/big_oracle.py run <сцена>
  python3 -I stages/108-big-unit/src/big_oracle.py list
  (cd stages/108-big-unit/src && node --import ./register.mjs slice.ts <сцена>…)   # → out/records/<сцена>.json (в git)
  python3 -I stages/108-big-unit/src/big_oracle.py manifest         # → out/manifest-oracle.sha256

Стенд — съёмщик этапа 10 (realm_oracle.py), вызывается модулем, не правится. Одна сцена — один сеанс (~2–4 мин).
Память игры только читается: на каждом кадре провинции — списки людей (командиры → подчинённые, одиночки) ПО ПОРЯДКУ
списков оригинала (+0x40b98 / +0x40bb0 + 0x30·племя), поля людей и ГСЧ. Прогоны — work/108-big-unit/scenarios/<сцена>/:
before.tsg, frames.json (кадры у автобоя), rng.json, after.tsg, arrived.tsg, game.log, кадры, meta.json.
"""
import hashlib, json, re, shutil, struct, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/10-realm/src'))
import realm_oracle as R  # noqa: E402

MAIN = R.MAIN
W = MAIN / 'work/108-big-unit'
R.SC = W / 'scenarios'
OUTD = REPO / 'stages/108-big-unit/out'
HUMAN = MAIN / 'work/human-saves'
K0 = R.SETUP / 'battle/K0.tsg'     # SETUP остаётся этапа 10 — только читается
log = R.log

# сцена: (сохранение, провинция, [(точка карты вида 3, точка экрана, команда)…])
SW = 'man swordsman'
OWN, ENEMY = (R.OWN_MAP, R.OWN_AT), (R.ENEMY_MAP, R.ENEMY_AT)
SCENES = {
    # три раза по 200 мечников (счётчик консоли — байт); врагов больше десятой части — иначе «Enemy surrenders»
    'big-escape': (K0, 25, [(OWN, f'{SW} 0 200')] * 3 + [(ENEMY, f'{SW} 1 80')]),
    # Сохранения человека — только без осады (realm+0x5c0 = 0): при осаде игра пускает лишь в осаждённую провинцию (0x81a9500),
    # поэтому save06 и save07 не годятся. Племя 2 — в войне с игроком во всех трёх сценах.
    # провинция 22 save01: 463 живых, отряды по 33 подчинённых; +120 мечников консолью — чтобы было больше 500
    'human-22': (HUMAN / 'save01.tsg', 22, [(OWN, f'{SW} 0 120'), (ENEMY, f'{SW} 2 70')]),
    # провинция 25 save09: 626 живых, командиры, предметы, люди в постройках и с работой
    'human-25': (HUMAN / 'save09.tsg', 25, [(ENEMY, f'{SW} 2 80')]),
    # провинция 16 save01: 1191 живой, 96 командиров, 441 в постройках (в самом сохранении — 429) — лишних почти 650
    'human-16': (HUMAN / 'save01.tsg', 16, [(ENEMY, f'{SW} 2 130')]),
}

TOWN = {16: (295, 273 + 23)}   # город провинции 16 на карте Realm (crosses сохранения); прочие — таблица этапа 10
RAW = 0x220
F = {'hp': (0x60, '<i'), 'st': (0x64, '<i'), 'att': (0x68, '<i'), 'def': (0x6c, '<i'),
     'mhp': (0x70, '<i'), 'mst': (0x74, '<i'), 'matt': (0x78, '<i'), 'mdef': (0x7c, '<i'),
     'xp': (0x80, '<i'), 'food': (0x84, '<h'), 'index': (0x96, '<H'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'),
     'nitems': (0xd8, '<H'), 'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'doing': (0x11c, '<i'),
     'sphere': (0x1b8, '<B')}


def chain(m, head):
    """Список cList: head — узел/голова; +0 — следующий; у последнего узла (хвоста) *узел == 0."""
    out, p = [], m.u32(head)
    while p and m.u32(p) and len(out) < 5000:
        out.append(p)
        p = m.u32(p)
    return out


class Rec:
    """Снимки списков провинции по кадрам (сырые байты; разбор — в конце)."""

    def __init__(self, m):
        self.m, self.P, self.rows, self.rng, self.ev = m, m.prov()['ptr'], {}, [], threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m, out = self.m, {}
        for t in range(11):
            base = self.P + 0x40b98 + t * 0x30
            gs = []
            for p in chain(m, base):
                gs.append((m.read(p, RAW), [m.read(q, RAW) for q in chain(m, p + 0x10)]))
            ss = [m.read(p, RAW) for p in chain(m, base + 0x18)]
            if gs or ss:
                out[t] = (gs, ss)
        return out

    def _run(self):
        last = None
        while not self.ev.is_set():
            try:
                a, ra = self.m.frame(), R.rng(self.m)
                if not self.rng or self.rng[-1][:2] != [a, ra['count']]:
                    self.rng.append([a, ra['count'], ra['x']])
                if (a, ra['count']) == last:   # кадр стоит, а ГСЧ ушёл — автобой: снимок «после» нужен тоже
                    time.sleep(0.001)
                    continue
                v = self.snap()
                b, rb = self.m.frame(), R.rng(self.m)
            except (OSError, struct.error, TypeError):
                time.sleep(0.01)
                continue
            if a == b and ra == rb:
                self.rows[(a, ra['count'])] = (ra, v)
                last = (a, ra['count'])

    def stop(self):
        self.ev.set()
        self.th.join(10)


def man(b):
    g = lambda o, f: struct.unpack_from(f, b, o)[0]
    d = {k: g(o, f) for k, (o, f) in F.items()}
    d['bonus'] = list(struct.unpack_from('<4i', b, 0x40))
    d['lead'] = list(struct.unpack_from('<4i', b, 0x50))
    return d


def decode(v):
    return {t: {'groups': [[man(l), [man(x) for x in ms]] for l, ms in gs], 'singles': [man(x) for x in ss]}
            for t, (gs, ss) in v.items()}


def count0(v):
    gs, ss = v.get(0, ([], []))
    return len(ss) + sum(1 + len(x[1]) for x in gs)


def run(sid):
    src, prov, cons = SCENES[sid]
    D = R.SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    if src == K0:
        R.put(src, D / 'before.tsg')
    s = R.load_session(f's108-{sid}-{time.strftime("%H%M%S")}', src)
    meta = dict(id=sid, before=str(src.relative_to(MAIN)), prov=prov, console=[], err=None)
    rec = None
    try:
        meta['unitsBefore'] = s.state()['units']
        x, y = TOWN.get(prov) or R.town_xy(prov)
        for k in range(4):   # в осаду (realm+0x5c0) внутрь не пускают: сохранение нужно без неё (save07 не годится)
            s.mark()
            s.live(f'move {x} {y}', 'sleep 0.5', 'down 3', f'sleep {0.15 + 0.15 * k}', 'up 3')
            if s.live('wait_log "Shell Changed to Province Shell" 15'):
                break
            s.shot(f'try{k}')
        else:
            raise RuntimeError('не вошёл в провинцию')
        s.live('sleep 1')
        s.shot('entered', park=(400, 560))
        view = None
        for (mp, at), cmd in cons:
            if view != mp:
                s.live('click 212 13', 'sleep 1.5', f'click {mp[0]} {mp[1]}', 'sleep 1', 'key F1', 'sleep 1.5')
                view = mp
            meta['console'].append([cmd, s.con(cmd, at=at, expect='created')])
        s.shot('ready', park=(400, 560))
        rec = Rec(s.mem)
        s.live('sleep 0.5')
        s.mark()
        s.live('key Escape', 'sleep 1')
        s.shot('exit-window', park=(400, 560))
        bx, by = R.EXIT_ESCAPE
        s.live(f'move {bx} {by}', 'sleep 0.3', f'click {bx} {by}', 'sleep 1')
        s.shot('confirm', park=(400, 560))
        s.live('key Return')
        ok = s.live('wait_log "(Shell Restored to Realm Shell|Show battlestat)" 30')
        s.live('sleep 1.5')
        if ok and 'Show battlestat' in s.since():
            s.shot('battlestat', park=(400, 560))
            rec.stop()
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
            ok = s.live('wait_log "Shell Restored to Realm Shell" 20')
        rec.stop()
        s.live('sleep 2')
        meta['log'] = [l for l in s.since().splitlines() if R.BATTLE_RX.search(l) and 'dspshim' not in l]
        if not ok:
            s.shot('stuck')
            raise RuntimeError('не вышли в Realm')
        s.shot('realm-after', park=R.REALM_PARK)
        meta['units'] = s.state()['units']
        s.save_to(1, D / 'after.tsg')
    except Exception as e:  # noqa
        meta['err'] = repr(e)
        log('  ОШИБКА', repr(e))
        s.shot('error')
    finally:
        if rec:
            rec.stop()
        s.quit()
    if rec:
        fs = sorted(rec.rows)
        cut = next((k for k in range(1, len(fs)) if count0(rec.rows[fs[k - 1]][1]) > 100 and count0(rec.rows[fs[k]][1]) == 0), None)
        meta['frames'] = [len(fs), fs[0], fs[-1]] if fs else None
        meta['cut'] = [fs[cut - 1], fs[cut]] if cut else None
        keep = fs[max(0, cut - 2):cut + 2] if cut else fs[-3:]
        (D / 'frames.json').write_text(json.dumps([{'f': f[0], 'rng': rec.rows[f][0], 'men': decode(rec.rows[f][1])} for f in keep], separators=(',', ':')))
        (D / 'rng.json').write_text(json.dumps(rec.rng, separators=(',', ':')))
    if (s.dir / 'game.log').exists():
        R.put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        R.put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    R.write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid, json.dumps({k: meta.get(k) for k in ('console', 'log', 'frames', 'cut')}, ensure_ascii=False, indent=1))


def manifest():
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/108-big-unit/{p.relative_to(W)}'
             for p in sorted(R.SC.rglob('*')) if p.is_file() and '_in' not in p.parts]
    (OUTD / 'manifest-oracle.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(SCENES))
    elif a[0] == 'run':
        if (MAIN / 'sprints/STOP').exists():
            sys.exit('STOP')
        run(a[1])
    elif a[0] == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
