#!/usr/bin/env python3
"""Срезы журналов звука и CD сквозной партии (этап 30) для тестов порта (в git):
  work/49-playthrough-3/play/<кусок>/sound.log + events.log + game.tlog → out/records/<кусок>.sound.log — сжатие и ввод по кадрам
  тем же кодом, что у этапа 21 (`parse`, `ticks`, `inputs`, `compact` — копия stages/21-sound/src/soundlog.py; чужой src не
  импортируем): без ev=load/tick и пар loop+stop одного AO в кадре (их число — в заголовке), строки «# in f= pf= day= …» —
  ввод сеанса по кадрам (этап 30: ещё и дата Realm кадра «D=» — для часов Realm порта), «# last».
  cd.log → out/records/<кусок>.cd.log — как есть (формат этапа 22, `# record`).

  python3 -I stages/30-playthrough-2/src/slices.py [кусок…]
"""
import os, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'out' / 'records'
PLAY = Path.home() / 'workspace/theocracy/work/49-playthrough-3/play'
CHUNKS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'b32']

LINE = re.compile(r'(\w+)=(\S*)')


def parse(path):
    for ln in open(path, encoding='utf-8', errors='replace'):
        if ln.startswith('#') or not ln.strip():
            continue
        d = dict(LINE.findall(ln))
        d['_line'] = ln.rstrip('\n')
        yield d


def ticks(rows):
    """Шкала кадров: (ms, f, pf) по строкам ev=tick (начало кадра f, BeginRefresh)."""
    return [(int(r['ms']), int(r['f']), int(r['pf']), int(r['day'])) for r in rows if r.get('ev') == 'tick']


INPUT = re.compile(r'^\[\s*([\d.]+)\] (click|rclick|move|down|up|key|keydown|keyup|type|console)\b(.*)$')


def inputs(run_dir, rows):
    """Ввод сценария (events.log) → события мыши/клавиш с моментом (как их подаёт x11.py: click — move, +50 мс down,
    +50 мс up; key — press, +50 мс release; type — по символу через 100 мс) → кадр: следующий за первым ev=tick с
    ms ≥ момента (шкала ms журнала = время events.log − сдвиг; сдвиг — строка «dspshim: sound log -> … ms=» в game.tlog):
    звук нажатия кнопки приходит в этом кадре ✅ (menu-click, views). Игра разбирает событие в кадре f до кадра провинции
    pf+1 (pf строки tick)."""
    ev, tl = run_dir / 'events.log', run_dir / 'game.tlog'
    if not ev.exists() or not tl.exists():
        return []
    off = None
    for ln in open(tl, encoding='utf-8', errors='replace'):
        m = re.match(r'^\[\s*([\d.]+)\] dspshim: sound log -> .* ms=(\d+)', ln)
        if m:
            off = float(m.group(1)) * 1000 - int(m.group(2))
            break
    if off is None:
        return []
    tk = ticks(rows)
    out = []
    import shlex
    for ln in open(ev, encoding='utf-8', errors='replace'):
        m = INPUT.match(ln.rstrip('\n'))
        if not m:
            continue
        t, c, a = float(m.group(1)) * 1000 - off, m.group(2), shlex.split(m.group(3))
        evs = []
        if c in ('click', 'rclick'):
            b = 3 if c == 'rclick' else (int(a[2]) if len(a) > 2 else 1)
            evs = [(t, f'move x={a[0]} y={a[1]}'), (t + 50, f'down b={b}'), (t + 100, f'up b={b}')]
        elif c == 'move':
            evs = [(t, f'move x={a[0]} y={a[1]}')]
        elif c in ('down', 'up'):
            evs = [(t, f'{c} b={a[0] if a else 1}')]
        elif c == 'key':
            for i, k in enumerate(a):
                evs += [(t + 100 * i, f'keydown k={k}'), (t + 100 * i + 50, f'keyup k={k}')]
        elif c in ('keydown', 'keyup'):
            evs = [(t, f'{c} k={a[0]}')]
        elif c == 'type':
            txt = ' '.join(a)
            for i, ch in enumerate(txt):
                k = {' ': 'space'}.get(ch, ch)
                evs += [(t + 100 * i, f'keydown k={k}'), (t + 100 * i + 50, f'keyup k={k}')]
        elif c == 'console':
            evs = [(t, 'console')]
        for ms, what in evs:
            k = next((i for i, x in enumerate(tk) if x[0] > ms), None)
            if k is not None and k + 1 < len(tk):
                hit = tk[k + 1]   # пришло до начала кадра tk[k] — разбирается кадром позже (✅ звук нажатия кнопки — в tk[k+1])
                out.append(f'# in f={hit[1]} pf={hit[2]} ms={int(ms)} {what} D={hit[3]}')
    return out


def rebase(rows, run_dir):
    """Этап 30: кадр провинции — от входа. Счётчик 0x84ca135 у эталона общий на сеанс (второй вход в провинцию продолжает
    счёт: c3 — 1…471, затем 472…), у порта кадры провинции считаются с входа (GameState.screen.frames). Входы — строки
    «Shell Changed to Province Shell» game.tlog (сдвиг шкалы ms — как в inputs); base — pf последнего кадра до входа; у строк
    с f ≥ кадра входа pf −= base (вне провинции после визита — последний кадр визита, как у порта). → [(f входа, base)]."""
    tl = run_dir / 'game.tlog'
    if not tl.exists():
        return []
    off, ent = None, []
    for ln in open(tl, encoding='utf-8', errors='replace'):
        m = re.match(r'^\[\s*([\d.]+)\] dspshim: sound log -> .* ms=(\d+)', ln)
        if m and off is None:
            off = float(m.group(1)) * 1000 - int(m.group(2))
        m = re.match(r'^\[\s*([\d.]+)\] Shell Changed to Province Shell', ln)
        if m:
            ent.append(float(m.group(1)) * 1000)
    if off is None:
        return []
    tk = ticks(rows)
    out = []
    for t in ent:
        ms = t - off
        k = next((i for i, x in enumerate(tk) if x[0] >= ms), None)
        if k is None:
            continue
        out.append((tk[k][1], tk[k - 1][2] if k else 0))
    if not out:
        return []
    for r in rows:
        if 'f' not in r or 'pf' not in r:
            continue
        f = int(r['f'])
        base = next((b for a, b in reversed(out) if f >= a), 0)
        if base:
            r['pf'] = str(int(r['pf']) - base)
            r['_line'] = re.sub(r'\bpf=-?\d+', f'pf={r["pf"]}', r['_line'], count=1)
    return out


def compact(src, dst, run_dir=None):
    """Сжатие: без строк ev=load (их число — в заголовке), ev=tick (шкала кадров: по ней ввод сценария положен на кадры —
    строки «# in f= pf= …», см. inputs) и без пар «loop+stop того же cAO в том же кадре f» (здание пробует звук и тут же
    снимает: микшер смешивает только в начале кадра — такой звук не слышен); их число по файлам — в заголовке.
    Остальное — как есть."""
    rows = list(parse(src))
    visits = rebase(rows, Path(run_dir)) if run_dir else []
    loads = sum(1 for r in rows if r.get('ev') == 'load')
    drop, probes = set(), {}
    pending = {}   # ao → индекс строки loop в том же кадре
    for i, r in enumerate(rows):
        ev = r.get('ev')
        if ev == 'loop':
            pending[r['ao']] = i
        elif ev == 'stop' and r['ao'] in pending:
            j = pending.pop(r['ao'])
            if rows[j]['f'] == r['f']:
                drop.update((i, j))
                probes[rows[j]['file']] = probes.get(rows[j]['file'], 0) + 1
        if ev in ('play', 'stopall', 'end'):
            pending.pop(r.get('ao'), None)
    with open(dst, 'w') as f:
        f.write(f'# сжато из {Path(src).name}: ev=load {loads} строк убрано; пары loop+stop в одном кадре убраны: '
                + (', '.join(f'{k} ×{v}' for k, v in sorted(probes.items())) or 'нет') + '\n')
        if visits:
            f.write('# visits ' + ' '.join(f'f={a}:base={b}' for a, b in visits) + '\n')
        for ln in inputs(Path(run_dir), rows) if run_dir else []:
            f.write(ln + '\n')
        tk = ticks(rows)
        days, last = [], None
        for ms, _f, _pf, d in tk:   # этап 30: первый кадр каждой даты Realm (мс) — часы Realm порта (replay.ts days)
            if d != last and d >= 0:
                days.append(f'{d}:{ms}')
            last = d
        if days:
            f.write('# days ' + ' '.join(days) + '\n')
        if tk:
            f.write(f'# last f={tk[-1][1]} pf={tk[-1][2]}\n')   # последний кадр журнала: докуда гнать порт
        for i, r in enumerate(rows):
            if i not in drop and r.get('ev') not in ('load', 'tick'):
                f.write(r['_line'] + '\n')




def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    for c in names or CHUNKS:
        d = PLAY / c
        if (d / 'sound.log').exists():
            compact(d / 'sound.log', OUT / f'{c}.sound.log', d)
        if (d / 'cd.log').exists():
            (OUT / f'{c}.cd.log').write_text(f'# record {c}: сквозная партия этапа 30, кусок {c} (play2_oracle.py)\n' + (d / 'cd.log').read_text())
        print(c, *(f'{p.name} {p.stat().st_size}' for p in sorted(OUT.glob(f'{c}.*.log'))))


if __name__ == '__main__':
    main(sys.argv[1:])
