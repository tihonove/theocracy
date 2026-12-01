"""Этап 40, кусок Б (критерии 11, 15): полоса подсказок экрана Realm и окон торговли в живом эталоне.

Полоса Realm — сам объект cRealm (*(0x85c0b74)): FUN_081fc4b0 строит его как cVOProvMsgBar в (0, 0x240). Цикл Realm FUN_081a67a0
каждый кадр, если курсор сдвинулся или сообщений нет (+0x90 = 0), кладёт GetHelpText фокуса в +0x78 и 10 в +0x7c.
Здесь: для каждой сцены (сохранение + действия мышью) — сетка точек экрана 8…792 × 8…584 шаг 16: курсор в точку, строка
по указателю +0x78 (null — 0); затем кадры в выбранных точках с метками памяти до и после снимка (+0x78, +0x7c, +0x84, +0x90).

Запуск (из корня репозитория; блокировку эталона держит весь прогон):
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/40-shell-tails-3/src/m_realmhelp.py [сцены…]
Выход: ~/workspace/theocracy/work/40-shell-tails-3/realm-help/<сцена>.json, frames/<сцена>-<метка>.png, frames/index.json.
"""
import json, os, shutil, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import omem

ROOT = omem.ROOT
OUT = os.path.join(ROOT, 'work/40-shell-tails-3/realm-help')
REALM = 0x85c0b74  # DAT_085c0b74 — указатель на cRealm (он же полоса сообщений Realm)
INTUITION = 0x8598454  # Intuition (nm theocracy.real): +0xac — объект в фокусе
PALETTE16 = 0x8598138  # Palette16 (nm theocracy.real, копия из libmvos): 256 × u16 565 — палитра PutBitmap*_I без своей
C1 = os.path.join(ROOT, 'work/13-playthrough/play/c1/cmd.tsg')  # c1 этапа 13: отряд игрока в городе 25
C0 = os.path.join(ROOT, 'work/16-panels-rest/frames/trade-c0/in.tsg')  # trade-c0 этапа 16: 4 отряда в городе 25 (караван лам)

LOAD = ['click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
        'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', 'move 760 300', 'sleep 1']

# сцена: сохранение, действия после загрузки, точки кадров (метка, x, y)
SCENES = {
    'c1-map': (C1, [], [('exit', 0x53 + 8, 12), ('save', 0x6c + 8, 12), ('pause', 0x10b + 8, 12), ('date', 0x1a0, 12),
                        ('jug0', 0x29a + 10, 12), ('jewels', 0x215, 12), ('p25', 430, 362), ('p32', 470, 400), ('sea', 420, 200),
                        ('bar', 400, 590), ('frame', 20, 300)]),
    'c1-t0': (C1, ['move 421 355', 'sleep 0.3', 'click 421 355', 'sleep 0.8', 'click 421 355', 'sleep 1'],
              [('food0', 0x73 + 72 + 20, 0x9c + 46 + 10), ('exit', 300 + 72 + 20, 0x1dd + 46 + 8), ('health', 0x57 + 72 + 10, 0x52 + 46 + 1),
               ('client', 0x48 + 72 + 100, 0x17f + 46 + 30), ('tharm', 0xf0 + 72 + 100, 0x2f + 46 + 60), ('bg', 72 + 20, 46 + 200)]),
    'c0-list': (C0, ['move 421 358', 'sleep 0.3', 'click 421 358', 'sleep 1.3'], [('row0', 380, 243), ('bg', 300, 300)]),
    'c0-t1': (C0, ['move 421 358', 'sleep 0.3', 'click 421 358', 'sleep 1.3', 'move 380 243', 'sleep 0.3', 'rclick 380 243', 'sleep 1.1'],
              [('food2', 0x73 + 72 + 20, 0xe9 + 46 + 10), ('food3', 0x73 + 72 + 20, 0x106 + 46 + 10), ('up0', 414, 171),
               ('slider', 0x47 + 72 + 200, 0x16f + 46 + 5), ('tharm', 0xf0 + 72 + 150, 0x2f + 46 + 100), ('client', 0x48 + 72 + 300, 0x17f + 46 + 30)]),
    'c1-cmd': (C1, ['move 421 355', 'sleep 0.3', 'click 421 355', 'sleep 0.8', 'move 470 400', 'sleep 0.5', 'rclick 470 400', 'sleep 1'],
               [('attack', 400, 170), ('cancel', 312, 216), ('b0', 230, 165), ('bg', 300, 140)]),
}


def cstr(m, p):
    if not p:
        return None
    b = m.read(p, 512)
    return b[:b.index(0)].decode('latin-1') if 0 in b else b.decode('latin-1')


def marks(m):
    bar = m.u32(REALM)
    return dict(help=cstr(m, m.u32(bar + 0x78)), helpT=m.i32(bar + 0x7c), same=m.i32(bar + 0x84), msgs=m.i32(bar + 0x90))


def focus_vt(m):
    f = m.u32(m.u32(INTUITION) + 0xac)
    return m.u32(f + 8) if f else 0


def run(scene):
    save, acts, shots = SCENES[scene]
    sd = os.path.join(OUT, 'saves', scene)
    os.makedirs(sd, exist_ok=True)
    shutil.copy(save, os.path.join(sd, 'save00.tsg'))
    p = subprocess.Popen([os.path.join(omem.ORACLE, 'out/run'), 'menu', '--saves', sd, '--session', '--id', f'e40b-{scene}-{time.strftime("%H%M%S")}', '--idle', '300'],
                         stdout=subprocess.PIPE, text=True)
    for line in p.stdout:
        if line.startswith('SESSION'):
            break
    else:
        raise RuntimeError(f'сеанс не открылся (код {p.wait()})')
    try:
        omem.live(*LOAD)
        if acts:
            omem.live(*acts)
        m = omem.Mem()
        omem.live('move 455 385', 'sleep 0.5')
        u16s = lambda a: (lambda b: [b[2 * i] | b[2 * i + 1] << 8 for i in range(256)])(list(m.read(a, 512)))
        realm = m.u32(REALM)
        pf = realm + 0x1454  # cPaletteFull Realm: +0 — палитра (cPalette realm+0x1428), +0xc — кэш 565 (FUN_081f9280 сбрасывает)
        pal = dict(palette16=u16s(PALETTE16), full=[m.u32(pf + 4 * i) for i in range(5)], rgb=list(m.read(m.u32(realm + 0x1434), 768)) if m.u32(realm + 0x1434) else None,
                   cache=u16s(m.u32(pf + 0xc)) if m.u32(pf + 0xc) else None)
        print(scene, 'палитры', json.dumps(dict(full=pal['full'], p16_33=pal['palette16'][33], cache_33=(pal['cache'] or [0] * 256)[33], rgb_33=(pal['rgb'] or [0] * 768)[99:102])), flush=True)
        omem.live('move 91 12', 'sleep 0.3')
        print(scene, 'проба', json.dumps(marks(m)), hex(focus_vt(m)), flush=True)
        if os.environ.get('PROBE'):
            return
        pts = []
        for y in range(8, 600, 16):
            for x in range(8, 800, 16):
                omem.live(f'move {x} {y}', 'sleep 0.12')
                pts.append([x, y, marks(m)['help'], focus_vt(m)])
        json.dump(dict(scene=scene, save=os.path.relpath(save, ROOT), acts=acts, pal=pal, points=pts), open(os.path.join(OUT, f'{scene}.json'), 'w'))
        os.makedirs(os.path.join(OUT, 'frames'), exist_ok=True)
        idx_p = os.path.join(OUT, 'frames/index.json')
        idx = [s for s in (json.load(open(idx_p)) if os.path.exists(idx_p) else []) if s['scene'] != scene]
        for tag, x, y in shots:
            omem.live(f'move {x} {y}', 'sleep 0.6')
            before = marks(m)
            png = omem.shot(f'{scene}-{tag}')
            after = marks(m)
            dst = os.path.join(OUT, 'frames', f'{scene}-{tag}.png')
            shutil.copy(png, dst)
            idx.append(dict(png=os.path.basename(dst), scene=scene, tag=tag, at=[x, y], before=before, after=after))
            print(scene, tag, json.dumps(before), json.dumps(after), flush=True)
        json.dump(idx, open(idx_p, 'w'), indent=1)
    finally:
        omem.live('quit')
        p.wait()


if __name__ == '__main__':
    for s in sys.argv[1:] or list(SCENES):
        run(s)
