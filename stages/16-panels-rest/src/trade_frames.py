#!/usr/bin/env python3
"""Кадры эталона этапа 16, кусок Б (торговля целиком): список отрядов в точке (cUnitReq), Caravan Command Panel
(cUnitCMDReq), Transportation Panel Tharm0/1/2, окна поверх неё (Province Info, Storage Limit), числа c2NumberVO;
сохранения до/после погрузки и выгрузки Tharm1 (caravanCargo / caravanDump) и маршрута Tharm2 (caravanTrade).

  python3 -I stages/16-panels-rest/src/trade_frames.py list              # наборы
  python3 -I stages/16-panels-rest/src/trade_frames.py shoot [набор…]    # снять (живой эталон; блокировку держит сеанс)
  python3 -I stages/16-panels-rest/src/trade_frames.py manifest          # → out/manifest-trade.sha256

Старт — сохранения этапа 10 (work/10-realm/scenarios/_setup: R0 — в городе 25 отряды L (погонщик + 10 лам, груз
дерево 20), S (раб), W (5 мечников); C0 — то же + T (торговец + погонщик с 3 ламами)), копируются в набор (in.tsg).
Набор — ~/workspace/theocracy/work/16-panels-rest/frames/<набор>/: кадры *.png, run.json (строки сценария в формате
out/run этапа 0 — порт прогоняет их на AppSession: tests/lib/trade-replay.ts), save/*.tsg — сохранения прогона.
Д-40: между нажатиями — паузы; консоль и Alt+C не нужны.
"""
import argparse, hashlib, json, shutil, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tlib import MAIN, REALM_PTR, Session, coll, log, stop_check  # noqa: E402
import struct  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
WORK = MAIN / 'work/16-panels-rest'
FRAMES = WORK / 'frames'
SRC10 = MAIN / 'work/10-realm/scenarios/_setup'
MANIFEST = REPO / 'stages/16-panels-rest/out/manifest-trade.sha256'

P = (760, 300)                      # курсор над камнем справа от карты (вне всех окон)
TOWN = {19: (400, 327), 25: (421, 358), 31: (389, 379), 32: (450, 379)}   # город на экране: поля + (0, 23); 25 — на 3 ниже точки
# cUnitReq (FUN_081aa540): le3.raw 290×179 MoveToCenter → (255, 211); строка k — y 0x15 + 0x1b·k (Process 0x82d9480)
ROW = lambda k: (380, 243 + 27 * k)
# Transportation Panel (72, 46), Tharm (+0xf0, +0x2f) = (312, 93); ящик Tharm1 строки i (0x30, 0x4a + 29i), ▲ (+0x31, 0), ▼ (+0x31, 9)
UP = lambda i: (414, 171 + 29 * i)
DOWN = lambda i: (414, 180 + 29 * i)
DUMP = lambda i: (628, 178 + 29 * i)        # «выбросить» (0x12a, 0x4a + 29i) 36×23
HERE = lambda i: (312 + 0x82 + 6, 93 + 0x4e + 29 * i + 7)
THERE = lambda i: (312 + 0xb2 + 6, 93 + 0x4e + 29 * i + 7)
EAT1 = (312 + 0x11b + 8, 93 + 0x10d + 10)
PINFO = (406, 109)                  # Province Info subject: левее имени «Halls of Freedom» (кадр trade-window этапа 10)
PINFO2 = (567, 109)                 # Province Info destination: правее имени
PRICE1, PRICE2 = (448, 144), (496, 144)
EXIT = (402, 531)
CMD = {1: (232, 167), 2: (286, 167), 3: (340, 167), 4: (394, 167)}   # cUnitCMDReq (0xb4, 0x78) + (0x1e + 0x36k, 0x1b) + полкнопки
CMD_CANCEL = (313, 217)
INFO_OK = (700, 14)
# Storage Limit из Transportation Panel (FUN_081ac4b0(…, родитель = окно торговли)): MoveToCenter (245, 119) относительно окна
# (72, 46) → (317, 165); Ok (0x89, 0x14b) 55×25 — середина
STORAGE_OK = (317 + 0x89 + 27, 165 + 0x14b + 12)


class Rec(Session):
    """Сеанс, который записывает каждую команду ввода (для повтора на порте)."""

    def __init__(self, *a, **k):
        self.lines = []
        super().__init__(*a, **k)

    def live(self, *cmds):
        self.lines.extend(cmds)
        return super().live(*cmds)

    def shot(self, name=None, park=P):
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        self.lines.append(f'shot {name}')
        return super().shot(name, park=None)

    def cargo(self, k):
        """Склад отряда k (+0xa4, 7 × u32) из памяти игры (только чтение)."""
        u = coll(self.mem, self.mem.u32(REALM_PTR) + 0x1f398)[k]
        return list(struct.unpack('<7I', self.mem.read(u + 0xa4, 28)))


def snap(s, name):
    """Кадр с курсором вне окон (move P; sleep 0.7 — в shot)."""
    s.live('sleep 0.5')
    s.shot(name)


def click(s, xy, n=1, pause=0.4):
    for _ in range(n):
        s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', f'click {xy[0]} {xy[1]}', f'sleep {pause}')


def tap(s, xy, unit, n=1):
    """Стрелка ящика Tharm1: нажать и сразу отпустить (без удержания — иначе автоповтор cVOValueBox vslot2 0x8080740
    прибавляет по кадрам); после каждого нажатия — склад отряда из памяти в журнал (mark cargo)."""
    for _ in range(n):
        s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', 'down', 'up', 'sleep 0.4')
        s.live(f'mark cargo {unit} ' + ' '.join(map(str, s.cargo(unit))))


def rclick(s, xy):
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', f'rclick {xy[0]} {xy[1]}', 'sleep 0.6')


def save(s, slot, name, D):
    p = s.save(slot)
    (D / 'save').mkdir(exist_ok=True)
    shutil.copyfile(p, D / 'save' / name)


def list_open(s):
    s.mark()
    click(s, TOWN[25], pause=0.8)


# ---------------------------------------------------------------- наборы
def set_c0(s, D):
    """C0: список из 4 отрядов; Tharm1 L (▲ кукуруза ×3, ▼ дерево ×5, выбросить дерево), Tharm1 T (▲ мясо ×2);
    сохранение cargo.tsg; T → 31: Caravan Command Panel → exchange goods → Tharm2, флаги, Exit — trade.tsg;
    W → 32 (чужая): Command Panel; T → 19: Tharm2, Storage Limit ×2, Province Info ×2; Tharm1 L → Province Info."""
    s.shot('realm')
    list_open(s); snap(s, 'list4')
    rclick(s, ROW(0)); snap(s, 't1-L')
    tap(s, UP(0), 0, 3); snap(s, 't1-L-corn3')
    tap(s, DOWN(2), 0, 5); snap(s, 't1-L-wood15')
    click(s, DUMP(2)); s.live('mark cargo 0 ' + ' '.join(map(str, s.cargo(0)))); snap(s, 't1-L-dump')
    click(s, EXIT, pause=0.8); snap(s, 'list-after-t1')
    rclick(s, ROW(3)); snap(s, 't1-T')
    tap(s, UP(1), 3, 2); snap(s, 't1-T-meat2')
    click(s, EXIT, pause=0.8)
    click(s, ROW(3), pause=0.8); snap(s, 'sel-T')
    save(s, 1, 'cargo.tsg', D)
    # T → 31: exchange goods
    list_open(s); click(s, ROW(3), pause=0.8)
    rclick(s, TOWN[31]); snap(s, 'cmd-T-31')
    click(s, CMD[3], pause=1.2); snap(s, 't2-T-31')
    click(s, HERE(2)); click(s, THERE(0)); click(s, EAT1); snap(s, 't2-T-31-flags')
    click(s, EXIT, pause=1.0); snap(s, 'after-t2')
    save(s, 2, 'trade.tsg', D)
    # W → 32 (Axocopan): только Attack
    list_open(s); click(s, ROW(2), pause=0.8)
    rclick(s, TOWN[32]); snap(s, 'cmd-W-32')
    click(s, CMD_CANCEL, pause=0.8); snap(s, 'after-cancel')
    # T → 19: Tharm2, окна поверх
    list_open(s); click(s, ROW(3), pause=0.8)
    rclick(s, TOWN[19]); snap(s, 'cmd-T-19')
    click(s, CMD[3], pause=1.2); snap(s, 't2-T-19')
    click(s, PRICE1, pause=1.0); snap(s, 't2-price1')
    click(s, STORAGE_OK, pause=1.0); snap(s, 't2-price1-ok')
    click(s, PRICE2, pause=1.0); snap(s, 't2-price2')
    click(s, STORAGE_OK, pause=1.0)
    click(s, PINFO2, pause=1.5); snap(s, 't2-pinfo2')
    click(s, INFO_OK, pause=1.0); snap(s, 't2-pinfo2-ok')
    click(s, PINFO, pause=1.5); snap(s, 't2-pinfo')
    click(s, INFO_OK, pause=1.0)
    click(s, EXIT, pause=1.0)
    save(s, 3, 'trade19.tsg', D)
    # Tharm1 L → Province Info
    list_open(s); rclick(s, ROW(0)); snap(s, 't1-L-again')
    click(s, PINFO, pause=1.5); snap(s, 't1-pinfo')
    click(s, INFO_OK, pause=1.0); snap(s, 't1-pinfo-ok')
    click(s, EXIT, pause=0.8)
    click(s, ROW(0), pause=0.8)


def set_r0(s, D):
    """R0: список из 3 отрядов; L → 31: Command Panel (exchange серая — торговца нет); S (лам нет) — Tharm0 из списка."""
    s.shot('realm')
    list_open(s); snap(s, 'list3')
    click(s, ROW(0), pause=0.8)
    rclick(s, TOWN[31]); snap(s, 'cmd-L-31')
    click(s, CMD_CANCEL, pause=0.8)
    list_open(s); rclick(s, ROW(1)); snap(s, 't0-S')
    click(s, EXIT, pause=0.8); snap(s, 'list-after-t0')
    click(s, ROW(1), pause=0.8)


SETS = {'trade-c0': ('trade/C0.tsg', set_c0), 'trade-r0': ('routes/R0.tsg', set_r0)}


def shoot(name, tag):
    stop_check()
    src, fn = SETS[name]
    D = FRAMES / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    shutil.copyfile(SRC10 / src, D / 'in.tsg')
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SRC10 / src, tmp / 'save00.tsg')
    s = Rec(f's16b-{name}-{tag}', saves=tmp)
    err = None
    try:
        s.load(0)
        fn(s, D)
    except Exception as e:  # noqa: BLE001
        err = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    got = []
    for p in sorted(s.dir.glob('*.png')):
        if p.name.startswith('wait_frame-') or p.name == 'error.png':
            continue
        shutil.copyfile(p, D / p.name)
        got.append(p.stem)
    shutil.copyfile(s.dir / 'game.log', D / 'game.log')
    (D / 'run.json').write_text(json.dumps({'run': str(s.dir.relative_to(MAIN)), 'start': f'work/10-realm/scenarios/_setup/{src}',
                                            'lines': s.lines, 'frames': got, 'err': err,
                                            'saves': sorted(p.name for p in (D / 'save').glob('*.tsg')) if (D / 'save').exists() else []},
                                           ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров, ошибка: {err}')
    if err:
        raise SystemExit(1)


def manifest():
    rows = []
    for p in sorted(FRAMES.rglob('*')):
        if p.relative_to(FRAMES).parts[0] not in SETS:   # наборы соседа (куска А) — в его манифесте
            continue
        if p.is_file() and p.suffix in ('.png', '.tsg', '.json'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'shoot', 'manifest'])
    ap.add_argument('sets', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k, (src, f) in SETS.items():
            log(f'{k} ({src}): {(f.__doc__ or "").strip()}')
        return
    if a.task == 'shoot':
        for n in a.sets or list(SETS):
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
