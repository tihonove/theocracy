"""Эталон: список отрядов cUnitReq (built/trade-seven: 7 отрядов у 25), перетаскивание бегунка ползунка — кадры и строки
«UNIT CMD NOTIFY» (cUnitReq::Notify 0x82d9440). Окно открыто левым щелчком по отрядам (422, 357)."""
import json, os, re, sys, time
import omem

RUN = os.path.join(omem.ROOT, 'work/0-oracle/runs/e40-unitreq')


def notifies():
    return re.findall(r'UNIT CMD NOTIFY (-?\d+)', open(os.path.join(RUN, 'game.log'), errors='replace').read())


def drag(x, y0, dys, name):
    out = []
    omem.live(f'move {x} {y0}', 'sleep 0.4', 'down', 'sleep 0.3')
    for dy in dys:
        omem.live(f'move {x} {y0 + dy}', 'sleep 0.5')
        n = notifies()
        p = omem.shot(f'{name}-{dy:+04d}'.replace('+', 'p').replace('-', 'm'))
        out.append(dict(dy=dy, y=y0 + dy, last_notify=n[-1] if n else None, notifies=len(n), shot=os.path.basename(p)))
        print(json.dumps(out[-1]), flush=True)
    omem.live('up', 'sleep 0.5')
    return out


if __name__ == '__main__':
    rows = drag(506, 250, [0, 4, 8, 12, 16, 18, 20, 24, 28, 32, 36, 40, 60, 20, -20], sys.argv[1] if len(sys.argv) > 1 else 'ur')
    json.dump(rows, open(os.path.join(omem.ROOT, 'work/40-shell-tails-3/unitreq-drag.json'), 'w'), indent=1)
