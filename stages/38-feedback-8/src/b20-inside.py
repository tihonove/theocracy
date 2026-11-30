#!/usr/bin/env python3
"""Строка 20, хвост 1 (этап 38): зажатый «−» раба по тем, кто ВНУТРИ постройки, — сколько разных выходит у оригинала.

  python3 -I stages/38-feedback-8/src/b20-inside.py [--speed K] [--tag ИМЯ] [--hold-ms 300,800]
  → ~/workspace/theocracy/work/38-feedback-8/b20/<tag>/{result.json, samples-*.json, *.png}

Сеанс `menu prophecy province` (эталон берёт блокировку сам — out/run). Всё мышью: стройка школы как у b20-oracle.py
(Building Panel → School1 → каста → (240, 470), щелчок по стройке), «+» раба щелчками ×N, ждём, пока назначенные войдут
(кадр in-before: «внутри(назначено)» в панели), затем зажимаем «−» на ms мс. Счёт: сообщения — по кнопке (+0xe5 → 1 + max(0,
F − 5)), труба — сверх 1 за кадр провинции; итог — число в панели (кадры in-after-*). Память — только чтение.
Помощники — из b20-oracle.py (свой src этапа).
"""
import argparse, importlib.util, json, shutil, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('b20', HERE / 'b20-oracle.py')
b20 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b20)
log, Session, hold, btn, summarize_btn, MAIN = b20.log, b20.Session, b20.hold, b20.btn, b20.summarize_btn, b20.MAIN


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--speed')
    ap.add_argument('--tag', default='inside')
    ap.add_argument('--plus', type=int, default=8)
    ap.add_argument('--wait', type=float, default=35)
    ap.add_argument('--hold-ms', default='300,800')
    a = ap.parse_args()
    out = MAIN / 'work/38-feedback-8/b20' / a.tag
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    s = Session(f'e38-b20-{a.tag}', out, ['--speed', a.speed] if a.speed else [])
    res = {'tag': a.tag, 'speed': a.speed or '1', 'plus': a.plus, 'wait': a.wait}
    m = s.mem
    try:
        size = m.i32(b20.PIPE_N)
        clk = lambda x, y: (f'move {x} {y}', 'sleep 0.3', f'click {x} {y}')
        s.live('sleep 1', *clk(371, 13), 'sleep 2', *clk(672, 239), 'sleep 1.5', *clk(673, 207), 'sleep 1.5', 'move 240 470', 'sleep 1.5',
               *clk(240, 470), 'sleep 2', *clk(291, 422), 'sleep 4', 'move 400 560', 'sleep 1')
        s.shot('site')
        rep = [(o, b) for o in m.scan(m.lib + b20.LIB_VT_AB) for b in [btn(m, o)] if b['d4']]

        def find(msg):
            for o, b in rep:
                if b['id'] == msg and b['abs'] != [0, 0]:
                    xy = (b['abs'][0] + 5, b['abs'][1] + 4)
                    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.6')
                    if btn(m, o)['b7']:
                        return o, xy
            return None, None

        (plus, pxy), (minus, mxy) = find(0xca), find(0xcb)
        res['plusBtn'], res['minusBtn'] = [hex(plus or 0), pxy], [hex(minus or 0), mxy]
        if not plus or not minus:
            raise RuntimeError('кнопки «+»/«−» не найдены')
        for _ in range(a.plus):  # щелчки короче 5 кадров — по одному назначению
            s.live(f'move {pxy[0]} {pxy[1]}', 'sleep 0.3', 'down', 'sleep 0.05', 'up', 'sleep 0.3')
        s.live('move 400 560', f'sleep {a.wait}')
        s.shot('in-before')
        res['holds'] = []
        for ms in [int(x) for x in a.hold_ms.split(',')]:
            rows, wall = hold(s, mxy, ms, lambda: btn(m, minus), settle=1.0)
            sm = summarize_btn(rows, size)
            sm.update({'hold_ms': ms, 'wall_ms': wall, 'pipe_extra': sm['pipe'] - (rows[-1]['pf'] - rows[0]['pf'])})
            res['holds'].append(sm)
            (out / f'samples-minus-{ms}.json').write_text(json.dumps(rows))
            log(f'− {ms} мс: F={sm["F_e5max"]} сообщений={sm["expected_msgs"]} труба сверх кадров={sm["pipe_extra"]}')
            s.live('move 400 560', 'sleep 0.5')
            s.shot(f'in-after-{ms}')
            s.live('sleep 5')
            s.shot(f'in-after-{ms}-5s')
    except Exception as e:  # noqa: BLE001
        res['error'] = repr(e)
        log('ОШИБКА:', e)
        s.shot('error')
    finally:
        (out / 'result.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
        s.quit()
    log('итог:', out / 'result.json')


if __name__ == '__main__':
    main()
