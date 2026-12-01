"""Эталон: кадры вихря Stars3 (Night Vortex) в фазе 2 — второй спрайт stars3s.sp0 (критерий 15, сборка этапа 40).
Живой сеанс (блокировка этапа 0), из корня репозитория:
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock ~/workspace/theocracy/stages/0-oracle/out/run menu load \
      --saves ~/workspace/theocracy/work/40-shell-tails-3/saves/stars-start --session --speed 0.1 --id e40-stars3 &
  python3 -I stages/40-shell-tails-3/src/m_stars3.py setup   — вход в 25, мана, 9 своих камней и 9 вражеских мечников (как e-stars3 этапа 9)
  python3 -I stages/40-shell-tails-3/src/m_stars3.py cast    — жрец 280 (243, 432), Home (Stars3), правый щелчок в (675, 462)
  python3 -I stages/40-shell-tails-3/src/m_stars3.py shots N — N кадров, пока вихрь в фазе 2: процесс игры остановлен (SIGSTOP)
      на время снимка, метки памяти до и после снимка
  ~/workspace/theocracy/stages/0-oracle/out/input --live quit
Прогон e40-stars3 (журнал — work/40-shell-tails-3/oracle/e40-stars3/events.log): первый каст по мечникам (setup + cast) кончился
окном «Victory» (модальное, провинция стоит, Ok — выход в Realm) — кадры с вихрем сняты двумя кастами по пустой земле без врагов:
повторный вход в 25, щелчок по жрецу (243, 432), Home, правый щелчок (520, 420) — кадры s000…s011 (курсор там же), затем
(450, 380) и курсор в (790, 140) — s012…s027.
Сохранение saves/stars-start = work/9-magic/spells/setup/stars/start.tsg (жрец звёзд №280, этап 9). Сырьё — work/40-shell-tails-3/stars3/
(`index.json`: кадр, камера, точка +0x3b1/+0x3b5, кадр анимации +0x3d0, фаза +0x3c4 до и после снимка)."""
import json, os, shutil, signal, struct, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import omem
from m_farspell import console, prov, view

OUT = os.path.join(omem.ROOT, 'work/40-shell-tails-3/stars3')
STARS3 = 15  # номер класса cSpell_Stars3 (+0x3cc)


def vortex(m):
    """Вихрь Stars3 в ufoList провинции (+0x40b80): фаза, кадр, точка мира; камера и кадр провинции."""
    p = prov(m)
    n, seen, out = m.u32(p + 0x40b80), 0, []
    while n and seen < 300:
        seen += 1
        nxt = m.u32(n)
        if nxt == 0:
            break
        if m.i32(n + 0x3cc) == STARS3:
            out.append(dict(phase=m.i32(n + 0x3c4), frame=m.i32(n + 0x3d0), nframes=m.i32(n + 0x3d4),
                            x=struct.unpack('<i', m.read(n + 0x3b1, 4))[0], y=struct.unpack('<i', m.read(n + 0x3b5, 4))[0]))
        n = nxt
    v = view(m)
    return dict(pf=v['pf'], view=v['view'], vx=v['vx'], vy=v['vy'], spells=out)


def cmd_setup():
    omem.live('move 421 352', 'sleep 0.3', 'rclick 421 352', 'wait_log "Shell Changed to Province Shell" 60', 'sleep 3')
    omem.live('move 400 300', 'sleep 0.3')
    console('mannaking 1000')
    omem.live('move 600 470', 'sleep 0.3')
    console('man stone 0 9')
    omem.live('move 625 470', 'sleep 0.3')
    console('man knight 1 9')
    print(json.dumps(vortex(omem.Mem())))


def cmd_cast():
    omem.live('move 243 432', 'sleep 0.3', 'click 243 432', 'sleep 1', 'key 0xff50', 'sleep 0.5', 'move 675 462', 'sleep 0.5',
              'rclick 675 462')
    print(json.dumps(vortex(omem.Mem())))


def cmd_shots(n, limit=600.0):
    os.makedirs(os.path.join(OUT, 'frames'), exist_ok=True)
    m, idx, t0 = omem.Mem(), [], time.monotonic()
    path = os.path.join(OUT, 'index.json')
    if os.path.exists(path):
        idx = json.load(open(path))
    k = len(idx)
    while len(idx) < k + n and time.monotonic() - t0 < limit:
        before = vortex(m)
        if not any(s['phase'] == 2 for s in before['spells']):
            time.sleep(0.05)
            continue
        name = f's{len(idx):03d}'
        os.kill(m.pid, signal.SIGSTOP)  # игра стоит: кадр в Xvfb и память — одного кадра провинции
        try:
            time.sleep(0.2)
            before = vortex(m)
            src = omem.shot(name)
            after = vortex(m)
        finally:
            os.kill(m.pid, signal.SIGCONT)
        time.sleep(0.3)
        dst = os.path.join(OUT, 'frames', f'{name}.png')
        shutil.copy(src, dst)
        idx.append(dict(png=f'frames/{name}.png', before=before, after=after, same=before == after))
        print(json.dumps(idx[-1]))
        json.dump(idx, open(path, 'w'), indent=1)
    print(f'{len(idx) - k} кадров, из них метки до = после: {sum(1 for r in idx[k:] if r["same"])}')


if __name__ == '__main__':
    c, a = sys.argv[1], sys.argv[2:]
    if c == 'setup':
        cmd_setup()
    elif c == 'cast':
        cmd_cast()
    elif c == 'shots':
        cmd_shots(int(a[0]))
    elif c == 'state':
        print(json.dumps(vortex(omem.Mem())))
    else:
        raise SystemExit(__doc__)
