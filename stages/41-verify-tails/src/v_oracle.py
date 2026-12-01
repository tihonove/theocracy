#!/usr/bin/env python3
"""Этап 41, кусок В (критерии 12, 13): держатели ссылок (ягуары Nature6 за жрецом и дикие после его смерти; ГСЧ панели
человека) и магия вне сцен этапа 27 (заклинание на отряд, жрец ИИ, нейтралы, два наложения подряд) — сцены эталона в формате
этапа 27 (trace.jsonl, rnd.jsonl, meta.json, start.tsg), порт сверяет их тем же стендом (port/tests/lib/magic-exact.ts).

  python3 -I stages/41-verify-tails/src/v_oracle.py run <сцена> [<сцена>…]   # съёмка (блокировка эталона — на всю сцену)
  python3 -I stages/41-verify-tails/src/v_oracle.py list
  python3 -I stages/41-verify-tails/src/v_oracle.py slice      # → stages/41-verify-tails/out/records-v/v41-magic.json (в git)
  python3 -I stages/41-verify-tails/src/v_oracle.py manifest   # → stages/41-verify-tails/out/manifest-part-v.sha256
  python3 -I stages/41-verify-tails/src/v_oracle.py check      # work/ против манифеста

Стенд — съёмщик этапа 27 (stages/27-verify-magic/src/magic_oracle.py: MagicTracer, Ctx, scene, analyse) — вызывается как
модуль, не правится: здесь подменяются каталог записей (work/41-verify-tails/v/spells), подготовка start.tsg (база — любой
.tsg, не только старты этапа 9) и номер жреца (сцена отряда ставит жреца консолью). Свои шаги сцен:
  • move — щелчок по жрецу и правый щелчок по клетке (FUN_080a85d0, userCmd 1; клетка приказа — из userCmd +0xa0/+0xa2);
  • poke — hp жреца := 0 записью в память (единственная запись; как вор М3 куска Г): смерть хозяина без врагов рядом;
  • click/box/key — выделение и боковая панель (сцена ГСЧ панели человека).
"""
import hashlib, json, os, re, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/27-verify-magic/src'))
import olib27  # noqa: E402
import magic_oracle as M  # noqa: E402

MAIN = olib27.MAIN
WV = MAIN / 'work/41-verify-tails/v'
olib27.WORK = WV
M.OUT = WV / 'spells'
OUTD = REPO / 'stages/41-verify-tails/out'
RECS = OUTD / 'records-v'
MANIFEST = OUTD / 'manifest-part-v.sha256'
SETUP9 = MAIN / 'work/9-magic/spells/setup'
SQUAD8 = MAIN / 'work/8-combat/squad/start.tsg'      # этап 8: командир №280 + 5 мечников в отряде, своя 25, killtribe 0
log = olib27.log
JAGUAR = 2


def base_tsg(sc):
    b = sc['base']
    return Path(b) if '/' in str(b) else SETUP9 / b / 'start.tsg'


def prepare(name):
    """start.tsg сцены: база (старт этапа 9 или любой .tsg) + мана племени 0 во всех сферах (кодек порта)."""
    sc = M.SCENES[name]
    D = M.OUT / name
    D.mkdir(parents=True, exist_ok=True)
    M.edit_tsg(base_tsg(sc), D / 'start.tsg', M.mana_js(sc.get('mana', 1000)) + sc.get('js', ''))


M.prepare = prepare


# ---------------------------------------------------------------- шаги
def poke_i32(c, addr, v):
    fd = os.open(f'/proc/{c.m.pid}/mem', os.O_RDWR)
    try:
        os.pwrite(fd, struct.pack('<i', v), addr)
    finally:
        os.close(fd)


def kill_priest(c):
    """hp жреца := 0 (cMan +0x60) — следующий cMan::Process: hp ≤ 0 → анимация смерти (doing 2), затем призрак."""
    pr = M.PRIEST
    ptr = c.m.man_ptrs()[pr]
    f = c.m.frame()
    poke_i32(c, ptr + 0x60, 0)
    c.ev('poke', man=pr, field='hp', value=0, frameBefore=f, frameAfter=c.m.frame())


def jaguars(c, tribe=None):
    return {i: v for i, v in c.m.men(fields={'caste', 'tribe', 'hp', 'x', 'y', 'doing', 'prov'}).items()
            if v['caste'] == JAGUAR and v['hp'] > 0 and (tribe is None or v['tribe'] == tribe)}


def wait_jaguars(c, timeout=40):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = jaguars(c, 0)
        if j:
            time.sleep(0.5)
            j = jaguars(c, 0)
            c.ev('jaguars', men=sorted(j), cells={i: [v['x'], v['y']] for i, v in j.items()})
            return j
        time.sleep(0.1)
    raise RuntimeError('ягуаров нет')


def cdist(a, b):
    """FUN_080add00: dy = |Δy|/2, |dx − dy| + min(dx, dy)."""
    dx, dy = abs(a[0] - b[0]), abs(a[1] - b[1]) // 2
    return abs(dx - dy) + min(dx, dy)


def move_priest(c, cells, need=16):
    """Щелчок по жрецу, правый щелчок по клетке (первая из cells на экране, дальше need клеток от жреца), пока у жреца
    не появится приказ «идти» (userCmd 1) или не сменится destX/Y."""
    pr = M.PRIEST
    px, py = M.man_xy(c.m, pr)
    tries = []
    for dx, dy in cells:
        tx, ty = px + dx, py + dy
        if cdist((px, py), (tx, ty)) < need:
            continue
        sx, sy = M.scr_cell(c.m, tx, ty)
        if not (8 <= sx <= 630 and 40 <= sy <= 590):
            tries.append(dict(cell=[tx, ty], screen=[sx, sy], skip='вне экрана'))
            continue
        c.select(pr)
        before = c.m.men({pr}, fields={'userCmd', 'destX', 'destY', 'mode'})[pr]
        c.s.mark()
        f0 = c.m.frame()
        c.s.live(f'move {sx} {sy}', 'sleep 0.3', f'rclick {sx} {sy}')
        fc = c.m.frame()
        act = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', c.s.since())
        time.sleep(0.6)
        v = c.m.men({pr}, fields={'userCmd', 'destX', 'destY', 'mode', 'x', 'y'})[pr]
        ok = (v['userCmd'] != before['userCmd'] and v['userCmd'][:2] == '01') or (v['destX'], v['destY']) != (before['destX'], before['destY'])
        tries.append(dict(cell=[tx, ty], screen=[sx, sy], frameKey=[f0, f0], frameClick=fc, accepted=ok, now=v,
                          actual=[list(map(int, a)) for a in act]))
        if ok:
            break
    return c.ev('move', man=pr, tries=tries, accepted=bool(tries and tries[-1].get('accepted')))


FAR = [(0, -36), (0, 36), (-12, -30), (12, -30), (-12, 30), (12, 30), (-17, 0), (17, 0), (-10, -40), (10, 40)]


def wait_spell_end(c, tr, timeout=60):
    c.wait_quiet(tr, idle=60, timeout=timeout)


def act_jag_follow(c, tr):
    """Nature6 (верх., кнопка 5) → ягуары; жрец уходит дальше JAGUARMAXDISTANCE (15) → ягуары идут следом (FollowMaster)."""
    c.cast(5)
    wait_jaguars(c)
    c.wait(1)
    move_priest(c, FAR)
    c.wait(6)
    c.ev('jaguarsLater', cells={i: [v['x'], v['y']] for i, v in jaguars(c).items()})
    wait_spell_end(c, tr, timeout=60)


def act_jag_wild(c, tr):
    """Свой мечник у жреца; Nature6 → ягуары; hp жреца := 0 → хозяин мёртв: ягуары дичают (племя 8) рядом со своим мечником."""
    c.spawn('own', 'swordsman', 0, 1, c.near_priest(60, 30))
    c.wait(0.5)
    c.cast(5)
    wait_jaguars(c)
    c.wait(1.5)
    kill_priest(c)
    c.wait(3)
    c.ev('jaguarsLater', tribes={i: v['tribe'] for i, v in jaguars(c).items()})
    wait_spell_end(c, tr, timeout=60)


def act_jag_far(c, tr):
    """Nature6 → жрец уходит (ягуары следом) → hp жреца := 0 вдали от своих: ягуары дичают там, где игроку не видно."""
    c.cast(5)
    wait_jaguars(c)
    c.wait(1)
    move_priest(c, FAR)
    c.wait(5)
    kill_priest(c)
    c.wait(3)
    c.ev('jaguarsLater', tribes={i: v['tribe'] for i, v in jaguars(c).items()})
    wait_spell_end(c, tr, timeout=60)


def act_squad(button, target_member=0):
    """Жрец Солнца консолью рядом с отрядом этапа 8 (командир №280 + 5 мечников); заклинание кнопки — правый щелчок по
    подчинённому (не командиру) — цель → командир (FUN_080aa030 / CastAt)."""
    def fn(c, tr):
        x, y = M.scr(c.m, *M.man_xy(c.m, 280))
        pr = c.spawn('priest', 'sunpriest', 0, 1, (x + 110, y + 20))[0]
        M.PRIEST = pr
        c.meta['priest'] = pr
        lead = c.m.men({280}, fields={'leader'})
        sq = sorted(i for i, v in c.m.men(fields={'leader', 'hp', 'tribe'}).items() if v['tribe'] == 0 and v['hp'] > 0 and v['leader'])
        c.ev('squad', members=sq, lead=lead)
        c.wait(1)
        c.cast(button, ('man', sq[target_member]))
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_ai_priest(c, tr):
    """Жрец ИИ: свой жрец выделен (выделенный один колдун охраной сам не бьёт, 0x80a4a38) — вражеский жрец Солнца (племя 1,
    ИИ, мана 70000 у старта) в ≈11 клетках сам колдует (охрана Sun1, vslot13) по нашему жрецу."""
    c.select(M.PRIEST)
    c.spawn('enemyPriest', 'sunpriest', 1, 1, M.FOE_FAR)
    c.wait_quiet(tr, idle=90, timeout=60)


def act_neutral(c, tr):
    """Нейтралы: жрец выделен (охрана молчит); 5 всадников племени 2 (у племени 0 отношение 0 — не война, не союз) прижаты
    своими каменными воинами; Sun5 (верх., кнопка 4) в центр всадников — слепит ли нейтралов (SUN5_NEUTRAL)."""
    c.select(M.PRIEST)
    c.spawn('holder', 'stone', 0, 5, M.FOE_FAR)
    f = c.spawn('foe', 'knight', 2, 5, (M.FOE_FAR[0] + M.PIN_DX, M.FOE_FAR[1]))
    c.wait(1)
    c.cast(4, ('cell',) + M.center(c, f), sel=False)
    c.wait_quiet(tr, idle=60, timeout=50)


def act_twice(button, gap, foe='swordsman', n=1, at=(40, 20), delay=1.5):
    """Два наложения подряд: заклинание кнопки на себя, через gap с — ещё раз; потом n врагов у жреца."""
    def fn(c, tr):
        c.cast(button)
        c.wait(gap)
        c.cast(button)
        c.wait(delay)
        c.spawn('foe', foe, 1, n, c.near_priest(*at))
        c.wait_quiet(tr, idle=60, timeout=60)
    return fn


def act_panel(c, tr):
    """ГСЧ панели человека: свой мечник рядом; щелчок по жрецу (панель cVOSelectedMan), по мечнику, по пустой земле, рамка по
    обоим, пробел (скрыть/показать боковую панель) — между шагами по 1,5 с. Сверка — в rnd.jsonl нет вызовов ГСЧ вне
    cProvince::Do, кроме входа и конструкторов консоли."""
    o = c.spawn('own', 'swordsman', 0, 1, c.near_priest(80, 40))[0]
    c.wait(1.5)
    c.select(M.PRIEST)
    c.wait(1.5)
    c.select(o)
    c.wait(1.5)
    x, y = c.near_priest(-150, -80)
    c.s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
    c.ev('click', screen=[x, y], what='земля')
    c.wait(1.5)
    (ax, ay), (bx, by) = M.scr(c.m, *M.man_xy(c.m, M.PRIEST)), M.scr(c.m, *M.man_xy(c.m, o))
    x0, y0, x1, y1 = min(ax, bx) - 30, min(ay, by) - 50, max(ax, bx) + 30, max(ay, by) + 15
    c.s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
             f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')
    c.ev('box', rect=[x0, y0, x1, y1])
    c.wait(1.5)
    for _ in range(2):
        c.s.live('move 600 590', 'sleep 0.3', 'key space', 'sleep 1.2')
        c.ev('key', key='space')
    c.select(M.PRIEST)
    c.wait(2)


def view(c):
    P = c.m.prov()
    return P['viewX'], P['viewY']


def wait_arrive(c, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = c.m.men({M.PRIEST}, fields={'x', 'y', 'mode', 'destX', 'destY'})[M.PRIEST]
        if v['mode'] != 0:
            return v
        time.sleep(0.2)
    return c.m.men({M.PRIEST}, fields={'x', 'y', 'mode'})[M.PRIEST]


def scroll_to_priest(c, tries=12):
    """Прокрутка вида краем экрана (вид — не симуляция), пока жрец не окажется у середины по вертикали."""
    for _ in range(tries):
        x, y = M.scr(c.m, *M.man_xy(c.m, M.PRIEST))
        if 220 <= y <= 380 and 100 <= x <= 540:
            break
        ex = 320 if 100 <= x <= 540 else (1 if x < 100 else 798)
        ey = 300 if 220 <= y <= 380 else (0 if y < 220 else 599)
        c.s.live(f'move {ex} {ey}', 'sleep 0.6', 'move 320 300', 'sleep 0.2')
    c.ev('view', view=list(view(c)), priest=list(M.man_xy(c.m, M.PRIEST)))


LEG = [(0, -26), (-8, -24), (8, -24), (0, 26)]


def act_jag_dark(c, tr):
    """Жрец уходит тремя переходами (≈ 40 клеток вверх) прочь от построек игрока, там Nature6 → ягуары; hp жреца := 0 —
    дикие ягуары там, где игрок не видит (Man_IsVisibleToPlayer == 2 → Man_Die, когда стоят: status 0xd)."""
    for _ in range(3):
        move_priest(c, LEG, need=12)
        wait_arrive(c)
        scroll_to_priest(c)
    c.cast(5)
    wait_jaguars(c)
    c.wait(2)
    kill_priest(c)
    c.wait(4)
    c.ev('jaguarsLater', tribes={i: [v['tribe'], v['hp']] for i, v in jaguars(c).items() if i < 400})
    wait_spell_end(c, tr, timeout=40)


SCENES = {
    'v41-jag-follow': dict(base='hnature', act=act_jag_follow,
                           desc='Nature6 — жрец уходит на ≥ 16 клеток: ягуары идут следом (FollowMaster, JAGUARMAXDISTANCE 15)'),
    'v41-jag-wild': dict(base='hnature', act=act_jag_wild,
                         desc='Nature6 — свой мечник рядом; hp жреца := 0: ягуары дичают (племя 8) у своего мечника'),
    'v41-jag-far': dict(base='hnature', act=act_jag_far,
                        desc='Nature6 — жрец уходит, ягуары следом; hp жреца := 0 вдали от своих: дикие ягуары вне видимости'),
    'v41-jag-dark': dict(base='hnature', act=act_jag_dark,
                         desc='Nature6 вдали от построек (жрец ушёл ≈ 40 клеток); hp жреца := 0: дикие ягуары вне видимости игрока'),
    'v41-squad-sun4': dict(base=str(SQUAD8), act=act_squad(3),
                           desc='Sun4 на подчинённого отряда (жрец Солнца консолью; цель → командир)'),
    'v41-ai-priest': dict(base='sun', act=act_ai_priest,
                          desc='Жрец ИИ: жрец Солнца племени 1 в ≈11 клетках сам колдует по нашему (наш выделен — молчит)'),
    'v41-neutral-sun5': dict(base='hsun', act=act_neutral,
                             desc='Sun5 (верх.) в центр 5 всадников племени 2 (нейтралы, отношение 0), прижатых каменными воинами'),
    'v41-twice-nature2': dict(base='nature', act=act_twice(1, 3.0),
                              desc='Nature2 на себя дважды (через 3 с): конец первого — magicRes −70 при живом втором (RES_OVERWRITE)'),
    'v41-twice-moon2': dict(base='moon', act=act_twice(1, 1.0, n=2),
                            desc='Moon2 на себя дважды (через 1 с), затем 2 мечника врага вплотную'),
    'v41-panel': dict(base='sun', act=act_panel,
                      desc='ГСЧ панели человека: выделение жреца, мечника, земли, рамкой, пробел — вызовов ГСЧ вне Do нет?'),
}
M.SCENES.update(SCENES)


def run(names):
    sys.path.insert(0, str(M.ORACLE.parent / 'src/oracle'))
    from common import Lock  # noqa: E402
    for b in names:
        olib27.stop_check()
        if (MAIN / 'sprints/STOP').exists():
            sys.exit('STOP')
        M.PRIEST = 280
        with Lock(f'v_oracle {b}'):
            M.scene(b, reprep=True)


# ---------------------------------------------------------------- срез, манифест
def slice_():
    """Срез в git: по сцене — шаги (с кадрами), ГСЧ по кадрам [кадр, count], заклинания ufoList (смены), племя/hp/клетка
    ягуаров и жреца по кадрам (смены: [кадр, номер, племя, hp, x, y, doing, mode]), вызовы ГСЧ вне cProvince::Do
    после входа (кадр > 0; кто звал)."""
    RECS.mkdir(parents=True, exist_ok=True)
    out = {}
    for name in SCENES:
        D = M.OUT / name
        if not (D / 'rnd.jsonl').exists() or not (D / 'trace.jsonl').exists():
            continue
        rows = [json.loads(l) for l in open(D / 'rnd.jsonl')]
        i0 = max(k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1)
        last, outside = {}, {}
        for r in rows[i0:]:
            if r['obj'] != 'S':
                continue
            last[r['pf']] = r['count']
            if r['pf'] > 0 and not any(a and a.startswith('FUN_081da420') for a in r['at']):   # после входа (вход — кадр 0)
                k = ' < '.join(str(a) for a in r['at'][:3])
                outside[k] = outside.get(k, 0) + 1
        meta = json.loads((D / 'meta.json').read_text())
        spells, people, pu, pp = [], [], None, {}
        pr = str(meta['priest'])
        for l in open(D / 'trace.jsonl'):
            t = json.loads(l)
            u = [[x['no'], x['phase'], x['pf'], x['total'], x['cancelled']] for x in t['ufo'] if x['no']]
            if u != pu:
                spells.append([t['f'], u])
                pu = u
            for k, v in t['men'].items():
                if v['caste'] != JAGUAR and k != pr:
                    continue
                cur = [v['tribe'], v['hp'], v['x'], v['y'], v['doing'], v['mode']]
                if pp.get(k) != cur:
                    people.append([t['f'], int(k)] + cur)
                    pp[k] = cur
        steps = [{k: v for k, v in s.items() if k not in ('out',)} for s in meta['steps']]
        out[name] = dict(desc=meta['desc'], ok=meta.get('ok'), priest=meta['priest'], steps=steps,
                         frames=sorted([f, c] for f, c in last.items()), spells=spells,
                         people=people, outsideDo=outside)
    (RECS / 'v41-magic.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n')
    log('v41-magic.json', (RECS / 'v41-magic.json').stat().st_size)


def manifest():
    lines = []
    for p in sorted(WV.rglob('*')):
        if p.is_file() and '/in/' not in str(p) and '/_sessions/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def check():
    want = dict(reversed(l.split('  ', 1)) for l in MANIFEST.read_text().splitlines() if l)
    bad = []
    for path, h in want.items():
        p = MAIN / 'work' / path
        if not p.is_file():
            bad.append(f'нет: {path}')
        elif hashlib.sha256(p.read_bytes()).hexdigest() != h:
            bad.append(f'sha256: {path}')
    log(f'{len(want)} файлов в манифесте, расхождений {len(bad)}', *bad[:20])
    return not bad


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == 'run':
        run(a[1:] or list(SCENES))
    elif a[0] == 'list':
        for k, v in SCENES.items():
            print(k, v['base'], v['desc'])
    elif a[0] == 'slice':
        slice_()
    elif a[0] == 'manifest':
        manifest()
    elif a[0] == 'check':
        sys.exit(0 if check() else 1)
    elif a[0] == 'analyse':
        for d in a[1:]:
            M.analyse(d)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
