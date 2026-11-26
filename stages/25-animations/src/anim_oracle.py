#!/usr/bin/env python3
"""Стенд этапа 25: кадры эталона в нескольких фазах анимации + состояние анимаций из памяти (out/anim.md, scenarios.md).

  python3 -I stages/25-animations/src/anim_oracle.py <сцена…|all>   # эталон под блокировкой этапа 0 (сеанс на сцену)
  python3 -I stages/25-animations/src/anim_oracle.py manifest       # → out/manifest-oracle.sha256
  python3 -I stages/25-animations/src/anim_oracle.py list

Сцена: сохранение «до» → Load → вход в провинцию (правый клик по городу на карте Realm) → указатель на нижнюю полосу
(камера стоит) → серия «стоп-кадров»: игра останавливается SIGSTOP (только когда спит между кадрами — /proc/<pid>/syscall
= nanosleep/select, иначе пускаем и пробуем снова), из памяти читается всё, от чего зависит картинка анимаций, снимается кадр
(Xvfb отдаёт последний показанный), память читается ещё раз (должна совпасть), SIGCONT. Память только читается.

Что читается (адреса — out/anim.md):
  pf      счётчик кадров провинции 0x84ca135 (cProvince::Do ++ в начале кадра)
  water   *(curMap 0x84c943c)+0x10 — счётчик вызовов FUN_08075f40 (шаг воды = DAT_084c76c3[water & 0xf])
  rng     RandomServer 0x8598718 {count, x}
  view    камера curProvince+0x40dc0/+0x40dc4, вид +0x40b30
  birds   птицы cBird (*(prov+0x40da8)): [вид, направление, кадров петли, кадр, x, y, начало петли]; edge — края мира птиц
  anims   список cMapAnim (*(prov+0x40b64) — дизассемблер FUN_081da360; в readable назван paintObjList +0x40e08 ошибочно, узлы cNode {next, prev, vptr}): cMapAnim — +0xc картинка (+0x38 число кадров),
          +0x10 имя, +0x14/+0x18 точка, +0x1c режим, +0x20 старт, +0x24 кадр, +0x28, +0x29 пауза, +0x2d счётчик паузы
  blds    постройки текущей провинции (buildingByIndex 0x864a120, +0x38 провинция): адрес (кадр анимации = (счётчик +
          адрес>>4) % кадров — FUN_081b20f0), +0x15 видна, +0x84, +0x85/+0x89, слои +0x74[+0x78]: +0 +1 +2 байты, +3 счётчик,
          +5/+7 пауза, +9, +0xb/+0xf место, адрес слоя, +0x14 cSharedData_AnimBitmap (+0x48 кадров — только если загружена:
          +0x1c ≠ 0; не загруженная картинка — слой ещё не рисовался), группы слоёв +0x7a u16[5] (animGroupLen), племя +0x3c,
          inside — касты (+0xb3) людей внутри (workers +0x94[+0x90])
  paused  DAT_084c9fa3 (панель паузы)
→ ~/workspace/theocracy/work/25-animations/oracle/<сцена>/{before.tsg, sNN.png, snaps.jsonl, meta.json, game.log}.
"""
import hashlib, json, os, re, shutil, signal, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/25-animations/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/25-animations/out/manifest-oracle.sha256'

FRAME_ADDR = 0x84ca135
CURMAP_ADDR = 0x84c943c       # cFullMap* curMap = провинция + 4 (globals.tsv)
CURPROV_ADDR = 0x865aa80
RNG_ADDR = 0x8598718
BLDS_ADDR = 0x864a120
PAUSED_ADDR = 0x84c9fa3
WATER_ON_ADDR = 0x84c76c2
SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PARK = (700, 590)              # нижняя полоса: камера не едет
SLEEP_SYSCALLS = {162, 142, 82, 168, 7}   # i386: nanosleep, _newselect, select, poll, waitpid

# Сцены: (сохранение «до», провинция, точка города на Realm, число снимков, пауза между снимками, с)
SCENES = {
    # вода + анимации карты 25 (рыбы jump1, утки chick1/chick2) — «до» этапа 23 (p25: камера (3370, 960) на лодке)
    'w25': dict(before=MAIN / 'work/23-mechanics/punt/p25/before.tsg', prov=25, town=(421, 352), n=14, gap=0.37),
    # постройки 25 (свой город, камера сохранения t01) — анимации построек
    'b25': dict(before=MAIN / 'work/12-missions/scenarios/start/t01.tsg', prov=25, town=(421, 352), n=10, gap=0.53),
    # постройки 25: t01, камера провинции 25 правкой .tsg над фермами/складами (make_before: viewX/viewY)
    'f25': dict(before=WORK / '_before/f25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='r.provinces.items[25].viewX = 4900; r.provinces.items[25].viewY = 1500',
                src=MAIN / 'work/12-missions/scenarios/start/t01.tsg'),
    # e7-govjobs/t3 этапа 7 (фермы с назначенными, две стройки по 8 строителей); в сохранении — дальний вид (enterView 1):
    # g25/c25 — дальний вид (птицы шагают и там, вода — нет), h25/k25 — те же места в ближнем виде (enterView 0)
    'h25': dict(before=WORK / '_before/h25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='const p = r.provinces.items[25]; p.viewX = 4900; p.viewY = 1500; p.enterView = 0',
                src=MAIN / 'work/7-economy/scenarios/e7-govjobs/t3.tsg'),
    'k25': dict(before=WORK / '_before/k25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='const p = r.provinces.items[25]; p.viewX = 1900; p.viewY = 2000; p.enterView = 0',
                src=MAIN / 'work/7-economy/scenarios/e7-govjobs/t3.tsg'),
    'g25': dict(before=WORK / '_before/g25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='r.provinces.items[25].viewX = 4900; r.provinces.items[25].viewY = 1500',
                src=MAIN / 'work/7-economy/scenarios/e7-govjobs/t3.tsg'),
    'c25': dict(before=WORK / '_before/c25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='r.provinces.items[25].viewX = 1900; r.provinces.items[25].viewY = 2000',
                src=MAIN / 'work/7-economy/scenarios/e7-govjobs/t3.tsg'),
    # кусок D — свои vslot6 классов: r25 — казарма Barrack1 №475 (раб внутри, учит мечников → слой 9), Bossbld №477;
    # m22 — провинция 22 (after-enter этапа 10): золотая шахта №408 (слой 0 gold.spn — всегда, +0x190 = 1), школы, казармы
    'r25': dict(before=WORK / '_before/r25.tsg', prov=25, town=(421, 352), n=14, gap=0.37,
                edit='const p = r.provinces.items[25]; p.viewX = 3200; p.viewY = 2400; p.enterView = 0',
                src=MAIN / 'work/7-economy/scenarios/e7-govjobs/t3.tsg'),
    'm22': dict(before=WORK / '_before/m22.tsg', prov=22, town=(372, 348), n=14, gap=0.37,
                edit='const p = r.provinces.items[22]; p.viewX = 3100; p.viewY = 3600; p.enterView = 0',
                src=MAIN / 'work/10-realm/scenarios/m4-w-22-enter/after-enter.tsg'),
}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '25-animations' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def find_game_pid():
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
        try:
            if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                return int(d)
        except OSError:
            pass
    return None


class Mem:
    def __init__(self, pid):
        self.pid = pid
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def read(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.read(a, 4))[0]

    def i32(self, a):
        return struct.unpack('<i', self.read(a, 4))[0]

    def u8(self, a):
        return self.read(a, 1)[0]

    def cstr(self, a, n=64):
        return self.read(a, n).split(b'\0')[0].decode('latin1')

    def nodes(self, head):
        out, node = [], self.u32(head)
        for _ in range(4096):
            if not node or self.u32(node) == 0:
                break
            out.append(node)
            node = self.u32(node)
        return out

    def state(self):
        P = self.u32(CURPROV_ADDR)
        c, x = struct.unpack('<II', self.read(RNG_ADDR, 8))
        st = dict(pf=self.i32(FRAME_ADDR), rng=[c, x], paused=self.u8(PAUSED_ADDR), waterOn=self.u8(WATER_ON_ADDR))
        if not P:
            return st
        st.update(prov=P, water=self.u32(self.u32(CURMAP_ADDR) + 0x10) if self.u32(CURMAP_ADDR) else None, view=[self.i32(P + 0x40dc0), self.i32(P + 0x40dc4)],
                  viewKind=self.i32(P + 0x40b30))
        anims = []
        for nd in self.nodes(P + 0x40b64):
            b = self.read(nd, 0x34)
            bmp = struct.unpack_from('<I', b, 0xc)[0]
            anims.append(dict(node=nd, vptr=struct.unpack_from('<I', b, 8)[0], name=self.cstr(struct.unpack_from('<I', b, 0x10)[0]),
                              x=struct.unpack_from('<i', b, 0x14)[0], y=struct.unpack_from('<i', b, 0x18)[0],
                              mode=struct.unpack_from('<I', b, 0x1c)[0], start=struct.unpack_from('<I', b, 0x20)[0],
                              frame=struct.unpack_from('<I', b, 0x24)[0], follow=b[0x28],
                              pause=struct.unpack_from('<i', b, 0x29)[0], wait=struct.unpack_from('<i', b, 0x2d)[0],
                              mos=b[0x31], frames=self.u32(bmp + 0x38) if bmp else None))
        st['anims'] = anims
        # птицы cBird (список +0x40da8, anim-ufo.md §1): +0xc кадр начала петли, +0xd кадров петли, +0xe кадр (u16),
        # +0x10/+0x12 x, y (s16), +0x14 направление, +0x18 вид; края мира cMap+0x4004c/+0x40050 (curMap = провинция + 4)
        birds = []
        for nd in self.nodes(P + 0x40da8):
            b = self.read(nd, 0x1c)
            birds.append([b[0x18], b[0x14], b[0xd], struct.unpack_from('<H', b, 0xe)[0],
                          struct.unpack_from('<h', b, 0x10)[0], struct.unpack_from('<h', b, 0x12)[0], b[0xc]])
        st['birds'] = birds
        cm = self.u32(CURMAP_ADDR)
        st['edge'] = [self.i32(cm + 0x4004c), self.i32(cm + 0x40050)] if cm else None
        blds = []
        ptrs = struct.unpack('<8192I', self.read(BLDS_ADDR, 4 * 8192))
        for i, p in enumerate(ptrs):
            if not p:
                continue
            try:
                b = self.read(p, 0xc0)
            except OSError:
                continue
            if struct.unpack_from('<I', b, 0x38)[0] != P:
                continue
            n = struct.unpack_from('<H', b, 0x78)[0]
            arr = struct.unpack_from('<I', b, 0x74)[0]
            layers = []
            for k in range(n if arr else 0):
                a = self.u32(arr + 4 * k)
                if not a:
                    layers.append(None)
                    continue
                L = self.read(a, 0x18)
                sd = struct.unpack_from('<I', L, 0x14)[0]          # cSharedData_AnimBitmap: +0x10 картинка, +0x1c данные (0 — не загружена)
                loaded = bool(sd) and self.u32(sd + 0x1c) != 0
                layers.append(dict(addr=a, b0=L[0], b1=L[1], b2=L[2], counter=struct.unpack_from('<H', L, 3)[0],
                                   wait=struct.unpack_from('<h', L, 5)[0], reload=struct.unpack_from('<h', L, 7)[0],
                                   f9=struct.unpack_from('<H', L, 9)[0],
                                   x=struct.unpack_from('<i', L, 0xb)[0], y=struct.unpack_from('<i', L, 0xf)[0],
                                   frames=self.u32(sd + 0x48) if loaded else None))
            blds.append(dict(index=i, ptr=p, vptr=struct.unpack_from('<I', b, 8)[0], visible=b[0x15],
                             bx=struct.unpack_from('<i', b, 0x98)[0], by=struct.unpack_from('<i', b, 0x9c)[0],
                             stage=struct.unpack_from('<H', b, 0xa8)[0], flag84=b[0x84],
                             off=[struct.unpack_from('<i', b, 0x85)[0], struct.unpack_from('<i', b, 0x89)[0]],
                             groups=list(struct.unpack_from('<5H', b, 0x7a)), tribe=struct.unpack_from('<H', b, 0x3c)[0],
                             inside=[self.u8(w + 0xb3) for w in (self.u32(struct.unpack_from('<I', b, 0x94)[0] + 4 * j)
                                                                 for j in range(min(struct.unpack_from('<I', b, 0x90)[0], 64))) if w],
                             layers=layers))
        st['blds'] = blds
        return st

    def close(self):
        os.close(self.f)


class Session:
    def __init__(self, rid, saves):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        shutil.rmtree(self.dir, ignore_errors=True)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '1800',
               '--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        for _ in range(20):
            self.pid = find_game_pid()
            if self.pid:
                break
            time.sleep(0.5)
        self.mem = Mem(self.pid)
        self.pos = 0
        log(f'сеанс {rid}: pid {self.pid}')

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name):
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def load(self, slot=0):
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def enter(self, town):
        x, y = town
        for _ in range(3):
            self.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live(f'move {PARK[0]} {PARK[1]}', 'sleep 2')
                return
        raise RuntimeError('не вошли в провинцию')

    def syscall(self):
        try:
            return int(open(f'/proc/{self.pid}/syscall').read().split()[0])
        except (OSError, ValueError):
            return None

    def freeze(self, tries=50):
        """Остановить игру между кадрами (спит в системном вызове). → номер вызова."""
        for _ in range(tries):
            os.kill(self.pid, signal.SIGSTOP)
            for _ in range(100):
                if open(f'/proc/{self.pid}/stat').read().split(') ', 1)[1][0] in 'tT':
                    break
                time.sleep(0.001)
            sc = self.syscall()
            if sc in SLEEP_SYSCALLS:
                return sc
            os.kill(self.pid, signal.SIGCONT)
            time.sleep(0.003)
        raise RuntimeError('не удалось остановить игру во сне')

    def thaw(self):
        os.kill(self.pid, signal.SIGCONT)

    def quit(self):
        self.mem.close()
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def make_before(cfg):
    """«До» правкой сохранения кодеком порта (src/edit-tsg.ts)."""
    if 'edit' not in cfg:
        return
    Path(cfg['before']).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node', '--import', str(HERE / 'register.mjs'), str(HERE / 'edit-tsg.ts'), str(cfg['src']), str(cfg['before']),
                    cfg['edit']], check=True, cwd=REPO)


def scene(name):
    cfg = SCENES[name]
    make_before(cfg)
    D = WORK / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    shutil.copyfile(cfg['before'], D / 'before.tsg')
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(cfg['before'], tmp / 'save00.tsg')
    meta = dict(id=name, before=str(Path(cfg['before']).relative_to(MAIN)), prov=cfg['prov'], err=None, snaps=0)
    s = Session(f's25-anim-{name}-{time.strftime("%m%d-%H%M%S")}', tmp)
    rows = []
    try:
        s.load(0)
        s.enter(cfg['town'])
        for k in range(cfg['n']):
            stop_check()
            sc = s.freeze()
            time.sleep(0.15)                  # Xvfb дорисовал последний показ
            a = s.mem.state()
            png = s.shot(f's{k:02d}')
            b = s.mem.state()
            s.thaw()
            rows.append(dict(k=k, syscall=sc, same=a == b, png=Path(png).name if png else None, **a))
            log(f'  s{k:02d}: pf {a["pf"]} water {a.get("water")} rng {a["rng"][0]} same {a == b}')
            time.sleep(cfg['gap'])
        meta['snaps'] = len(rows)
    except Exception as e:
        meta['err'] = repr(e)
        log('ОШИБКА', repr(e))
    finally:
        try:
            s.thaw()
        except OSError:
            pass
        s.quit()
        with open(D / 'snaps.jsonl', 'w') as fo:
            for r in rows:
                fo.write(json.dumps(r, separators=(',', ':')) + '\n')
        shutil.copyfile(s.dir / 'game.log', D / 'game.log')
        for p in s.dir.glob('s[0-9][0-9].png'):
            shutil.copyfile(p, D / p.name)
        meta['run'] = str(s.dir.relative_to(MAIN))
        (D / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta['err'] else f'FAIL {meta["err"]}', name)


def manifest():
    rows = [f'{sha(p)}  {p.relative_to(MAIN / "work")}' for p in sorted(WORK.rglob('*'))
            if p.is_file() and not {'_in', '_sessions', '_before'} & set(p.parts)]
    MANIFEST.write_text('# этап 25: кадры эталона по фазам анимации (путь от ~/workspace/theocracy/work), '
                        'src/anim_oracle.py\n' + '\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(SCENES))
        sys.exit(0)
    if a == ['all']:
        a = [*SCENES, 'manifest']
    for t in a:
        stop_check()
        manifest() if t == 'manifest' else scene(t)
