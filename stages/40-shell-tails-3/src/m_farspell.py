"""Эталон: заклинание правой кнопкой в дальнем виде (кусок Г, критерий 14). Живой сеанс (см. out/part-d-magic.md):
сохранение saves/moon-start (= work/9-magic/spells/setup/moon/start.tsg: жрец Луны №280 в (118, 240), только он в 25).
Подкоманды (каждая — отдельный вызов в живом сеансе, вывод — JSON-строки в stdout и в work/40-shell-tails-3/farspell/<имя>.json):
  enter                       — Realm → 25 (правый щелчок 421 352), консоль mannaking 1000
  spawn <каста> <племя> <n> <sx> <sy> — консоль `man` в точке экрана ближнего вида
  state                       — жрец, все люди провинции рядом, камера/вид, мана, заклинания ufoList
  cast <имя> <клавиша|-> <цель: man:N | cell:X,Y | pt:SX,SY> [far|near] — выбрать жреца щелчком, клавиша кнопки, правый
                                щелчок по цели (точка — поиском по наведению +0x40e44), запись 3 с
Чтение памяти — omem.Mem (только чтение /proc/<pid>/mem)."""
import json, os, struct, sys, time
import omem

OUT = os.path.join(omem.ROOT, 'work/40-shell-tails-3/farspell')
CUR_PROV = 0x865aa80      # curProvince (structs.md)
MAN_BY_INDEX = 0x85c1120  # manByIndex[]
GAME_INFO = 0x84c9610     # gameInfo*
PRIEST = 280
WIN_Y = 0x1e              # окно карты (0, 0x1e)


def prov(m):
    return m.u32(CUR_PROV)


def view(m):
    p = prov(m)
    return dict(view=m.i32(p + 0x40b30), vx=m.i32(p + 0x40dc0), vy=m.i32(p + 0x40dc4), selMan=struct.unpack('<H', m.read(p + 0x40e44, 2))[0],
                pf=m.i32(omem.PROV_FRAME))


def man(m, i):
    a = m.u32(MAN_BY_INDEX + 4 * i)
    if not a:
        return None
    u16 = lambda o: struct.unpack('<H', m.read(a + o, 2))[0]
    cs = m.u32(a + 0x1ac)
    return dict(i=i, tribe=m.u8(a + 0xb2), caste=m.u8(a + 0xb3), hp=m.i32(a + 0x60), x=m.i16(a + 0xeb), y=m.i16(a + 0xed),
                mode=m.i32(a + 0x104), status=m.i32(a + 0x108), doing=m.i32(a + 0x11c), atk=u16(0x10f),
                tx=m.i32(a + 0x111), ty=m.i32(a + 0x115), dx=m.i32(a + 0x16c), dy=m.i32(a + 0x170),
                spellNo=struct.unpack('<b', m.read(a + 0x1b4, 1))[0], cur=cs, curNo=m.i32(cs + 0x3cc) if cs else 0,
                userCmd=m.read(a + 0x98, 0x16).hex(), xp=m.i32(a + 0x80), stun=m.i16(a + 0xc8))


def tribes_off(m):
    """Смещение tribes[] в cGameInfo: указатель на cTribe с id 0 (+0) и id 1 у следующего."""
    g = m.u32(GAME_INFO)
    for off in range(0, 0x60, 4):
        try:
            t0, t1 = m.u32(g + off), m.u32(g + off + 4)
            if t0 and t1 and m.u8(t0) == 0 and m.u8(t1) == 1:
                return off
        except OSError:
            pass
    raise RuntimeError('tribes не найдено')


def mana(m, tribe=0):
    g = m.u32(GAME_INFO)
    t = m.u32(g + tribes_off(m) + 4 * tribe)
    return [m.i32(t + 0x34 + 4 * k) for k in range(5)]


def spells(m):
    """ufoList провинции (+0x40b80): узлы next = *узел; заклинания — номер 1…33 и жрец."""
    out, p = [], prov(m)
    n = m.u32(p + 0x40b80)
    seen = 0
    while n and seen < 200:
        seen += 1
        nxt = m.u32(n)
        if nxt == 0:
            break
        no = m.i32(n + 0x3cc)
        if 1 <= no <= 33:
            out.append(dict(no=no, phase=m.i32(n + 0x3c4), frame=m.i32(n + 0x3d0), caster=struct.unpack('<H', m.read(n + 0x354, 2))[0],
                            target=struct.unpack('<H', m.read(n + 0x357, 2))[0], tpx=m.i32(n + 0x361), tpy=m.i32(n + 0x365),
                            cost=m.i32(n + 0x3a0), obj=n))
        n = nxt
    return out


def men_all(m, lo=1, hi=1200):
    return [x for x in (man(m, i) for i in range(lo, hi)) if x and x['hp'] > 0]


def screen_of(m, mm):
    """Точка экрана центра клетки человека (без сдвига идущего) в текущем виде."""
    v = view(m)
    if v['view'] == 1:
        wx, wy = mm['x'] * 6 - (3 if mm['y'] & 1 else 0) + 3, mm['y'] * 2
    else:
        wx, wy = mm['x'] * 32 - (16 if mm['y'] & 1 else 0) + 16, mm['y'] * 10
    return wx - v['vx'], wy - v['vy'] + WIN_Y


def find_hover(m, i, around, r=10):
    """Точка, где наведение (+0x40e44) = i: перебор вокруг around (спиралью, шаг 2)."""
    x0, y0 = around
    pts = sorted({(x0 + dx, y0 + dy) for dx in range(-r, r + 1, 2) for dy in range(-r, r + 1, 2)}, key=lambda p: abs(p[0] - x0) + abs(p[1] - y0))
    for x, y in pts:
        omem.live(f'move {x} {y}', 'sleep 0.08')
        if view(m)['selMan'] == i:
            return x, y
    return None


def save(name, obj):
    os.makedirs(OUT, exist_ok=True)
    json.dump(obj, open(os.path.join(OUT, f'{name}.json'), 'w'), indent=1)


def console(*cmds):
    omem.live('console', 'sleep 0.5')
    for c in cmds:
        omem.live(f'type {c}', 'key Return', 'sleep 0.3')
    omem.live('keydown Alt_L', 'key c', 'keyup Alt_L', 'sleep 0.3')


def cmd_enter():
    omem.live('rclick 421 352', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
    console('mannaking 1000')


def cmd_spawn(caste, tribe, n, sx, sy):
    omem.live(f'move {sx} {sy}', 'sleep 0.2')
    console(f'man {caste} {tribe} {n}')


def cmd_state(name='state'):
    m = omem.Mem()
    s = dict(view=view(m), mana=mana(m), priest=man(m, PRIEST), men=men_all(m), spells=spells(m))
    print(json.dumps(s))
    save(name, s)


def cmd_cast(name, key, target, mode='far'):
    m = omem.Mem()
    want = 1 if mode == 'far' else 0
    if view(m)['view'] != want:
        omem.live('key F2' if want == 1 else 'key F1', 'sleep 1')
    pr = man(m, PRIEST)
    p_pt = find_hover(m, PRIEST, screen_of(m, pr))
    if not p_pt:
        raise RuntimeError('жрец не найден наведением')
    omem.live(f'click {p_pt[0]} {p_pt[1]}', 'sleep 0.3')
    if key != '-':
        omem.live(f'key {key}', 'sleep 0.3')
    kind, val = target.split(':')
    if kind == 'man':
        t = man(m, int(val))
        pt = find_hover(m, int(val), screen_of(m, t))
        if not pt:
            raise RuntimeError('цель не найдена наведением')
    elif kind == 'cell':
        cx, cy = map(int, val.split(','))
        pt = screen_of(m, dict(x=cx, y=cy))
        omem.live(f'move {pt[0]} {pt[1]}', 'sleep 0.1')
    else:
        pt = tuple(map(int, val.split(',')))
        omem.live(f'move {pt[0]} {pt[1]}', 'sleep 0.1')
    before = dict(view=view(m), mana=mana(m), priest=man(m, PRIEST), target=man(m, int(val)) if kind == 'man' else None, spells=spells(m),
                  priest_pt=p_pt, pt=pt)
    omem.live(f'rclick {pt[0]} {pt[1]}')
    rec, t0 = [], time.monotonic()
    while time.monotonic() - t0 < 3.0:
        rec.append(dict(view=view(m), priest=man(m, PRIEST), mana=mana(m), spells=spells(m)))
        time.sleep(0.02)
    # сжать: только смены
    comp, last = [], None
    for r in rec:
        key_ = json.dumps({k: r[k] for k in ('priest', 'mana', 'spells')}, sort_keys=True)
        if key_ != last:
            comp.append(r)
            last = key_
    out = dict(name=name, key=key, target=target, mode=mode, before=before, after=comp)
    save(name, out)
    print(json.dumps(dict(name=name, pt=pt, priest_pt=p_pt, first=comp[:3], last=comp[-1])))


if __name__ == '__main__':
    c, a = sys.argv[1], sys.argv[2:]
    if c == 'enter':
        cmd_enter()
    elif c == 'spawn':
        cmd_spawn(a[0], int(a[1]), int(a[2]), int(a[3]), int(a[4]))
    elif c == 'state':
        cmd_state(*a)
    elif c == 'cast':
        cmd_cast(*a)
    else:
        raise SystemExit(__doc__)
