#!/usr/bin/env python3
"""Захват зданий врагом (боевой ИИ, этап 17, кусок Д): отряд Axocopan (296 человек) пришёл к провинции игрока 25
(stages/11-ai: work/11-ai/scenarios/attack-player-men/arr.tsg, С4) → игрок входит в 25 → боевой ИИ нападает (defender 0)
→ ~70 с без приказов. Покадрово: люди провинции (src/rnd.py ProvTracer), владелец/племя каждого здания провинции, ГСЧ с
адресами (rndshim). Только чтение памяти.

  python3 -I stages/17-ai-tactics/src/capture_ai.py run [--secs 70]
  python3 -I stages/17-ai-tactics/src/capture_ai.py summary       # → out/records/capture-ai.json
"""
import argparse, json, re, struct, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa
import rnd as R

D = WORK / 'capture' / 'K1'
REC = REPO / 'stages/17-ai-tactics/out/records'
ARR = MAIN / 'work/11-ai/scenarios/attack-player-men/arr.tsg'
TOWN25 = (421, 355)          # город 25 на карте Realm (stages/10-realm realm_oracle.py TOWNS: (421, 332) + 23)
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'tribe', 'caste', 'building', 'target', 'atkTarget', 'leader', 'destX', 'destY', 'destBld'}


class Tracer(R.ProvTracer):
    """Быстрее ProvTracer: поле prov людей — из кэша (указатель → провинция, полный пересмотр раз в 40 снимков), здания
    провинции — указатели один раз, дальше только племя (+0x3c) и «внутри» (+0xac)."""
    n = 0
    cache = {}
    bptr = None

    def _snap(self):
        P = self.mem.u32(CURPROV_ADDR)
        if not P:
            return None
        self.n += 1
        ptrs = self.mem.man_ptrs()
        men = {}
        for i, p in enumerate(ptrs):
            if not p:
                continue
            c = self.cache.get(i)
            if c is None or c[0] != p or self.n % 40 == 0:
                c = (p, struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0])
                self.cache[i] = c
            if c[1] == P:
                men[i] = self.mem.man(p, self.fields)
        if self.bptr is None:
            self.bptr = {i: (v['name'], v['bx'], v['by']) for i, v in self.mem.blds().items() if v['prov'] in (P, P + 4)}
            raw = self.mem.read(BLDS_ADDR, 4 * 0x2000)
            self.bp = {i: struct.unpack_from('<I', raw, 4 * i)[0] for i in self.bptr}
        b = {}
        for i, (name, bx, by) in self.bptr.items():
            q = self.bp[i]
            b[i] = [struct.unpack('<H', self.mem.read(q + 0x3c, 2))[0], name, struct.unpack('<H', self.mem.read(q + 0xac, 2))[0], bx, by]
        ai = self.mem.u32(R.AI_PTR)
        st = self.mem.read(ai + 0x14, 5) if ai else None
        return dict(prov=P, ai=[ai, st[0], struct.unpack('<i', st[1:5])[0]] if ai else None, men=men, blds=b,
                    owner=self.mem.read(P + 0x40aae, 1)[0])

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, 'ai': s['ai'], 'owner': s.get('owner'), 'blds': s['blds'], 'men': s['men']},
                                    separators=(',', ':')) + '\n')
        return len(self.frames)


def run(secs):
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = Session('s17-capture-K1', scen=('menu',), saves=R.shim_saves(D, ARR), env=RNDSHIM_ENV)
    meta = dict(id='K1', save='11-ai/scenarios/attack-player-men/arr.tsg', secs=secs)
    tr = None
    try:
        m = s.mem
        s.load(0)
        tr = Tracer(m, FIELDS)
        s.mark()
        s.live(f'move {TOWN25[0]} {TOWN25[1]}', 'sleep 0.3', f'rclick {TOWN25[0]} {TOWN25[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 25')
        s.live(f'sleep {secs}')
        txt = s.since()
        meta['log'] = [l for l in txt.splitlines() if 'dspshim' not in l and re.search(
            r'Battle|surrend|captur|Captur|occup|GAME OVER|lost|asylum|harmless|BATTLE|Owner|owner', l)][:200]
        s.shot('end', park=(700, 590))
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        log('ОШИБКА', e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        s.quit()
    R.collect(s, D, meta)
    R.analyse(D)
    summary()


def summary():
    """Срез: здания (номер → имя, клетка) и смены племени зданий по кадрам; владелец провинции по кадрам; люди — смерти,
    смены племени/касты, вход в здания (кадр, номер, здание); по кадрам — число живых по племенам."""
    if not (D / 'trace.jsonl').exists():
        return
    first, prev_b, prev_m, prev_owner = None, {}, {}, None
    bev, mev, owner, alive = [], [], [], []
    for l in open(D / 'trace.jsonl'):
        r = json.loads(l)
        if first is None:
            first = dict(f=r['f'], blds=r['blds'], men={i: [v['tribe'], v['caste'], v['x'], v['y'], v['hp'], v['leader'], v['building']]
                                                         for i, v in r['men'].items()})
        for i, b in r['blds'].items():
            p = prev_b.get(i)
            if p is not None and (p[0], p[2]) != (b[0], b[2]):
                who = [int(k) for k, v in prev_m.items() if v.get('destBld') == int(i) and v['tribe'] != p[0]]   # шли в это здание
                bev.append([r['f'], int(i), b[1], p[0], b[0], p[2], b[2], who])
        prev_b = r['blds']
        if r.get('owner') != prev_owner:
            owner.append([r['f'], r.get('owner')])
            prev_owner = r.get('owner')
        cnt = {}
        for i, v in r['men'].items():
            ok = v['hp'] > 0 and v['doing'] not in (2, 10)
            if ok:
                cnt[v['tribe']] = cnt.get(v['tribe'], 0) + 1
            p = prev_m.get(i)
            if p is None:
                continue
            if p['hp'] > 0 and v['hp'] <= 0:
                mev.append([r['f'], 'died', int(i), v['tribe'], v['caste']])
            if (p['tribe'], p['caste']) != (v['tribe'], v['caste']):
                mev.append([r['f'], 'caste', int(i), p['tribe'], p['caste'], v['tribe'], v['caste']])
            if p['building'] != v['building']:
                mev.append([r['f'], 'building', int(i), v['tribe'], v['caste'], p['building'], v['building']])
        prev_m = r['men']
        alive.append([r['f'], cnt.get(0, 0), cnt.get(1, 0)])
    meta = json.loads((D / 'meta.json').read_text())
    out = dict(meta={k: meta.get(k) for k in ('save', 'secs', 'log', 'frames')}, first=first, buildingEvents=bev, ownerByFrame=owner,
               menEvents=mev, alive=alive[::10])
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'capture-ai.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log('capture-ai.json', (REC / 'capture-ai.json').stat().st_size, 'зданий сменилось', len(bev), 'владелец', owner[:5])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'summary'])
    ap.add_argument('--secs', type=int, default=70)
    a = ap.parse_args()
    if a.task == 'run':
        stop_check(); run(a.secs)
    else:
        summary()


if __name__ == '__main__':
    main()
