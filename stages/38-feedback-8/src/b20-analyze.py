#!/usr/bin/env python3
"""Строка 20: разбор замеров b20-oracle.py → таблицы markdown (stdout) и манифест сырых файлов.

  python3 -I stages/38-feedback-8/src/b20-analyze.py s1 s04 [--manifest stages/38-feedback-8/out/b20-manifest.sha256]

Провинция (кнопка cVOAButton «+»/«−» cVOBldMIB): сообщений = записей в трубу команд − кадров провинции за то же время
(в покое труба растёт ровно на 1 за кадр — строка «3 с покоя»); ожидание по коду cVOAButton::Process 0x472f0 —
1 (нажатие) + max(0, F − 5), F — кадров удержания (+0xe5 к отпусканию).
Realm (cVOValueBox ▲ Storage Limit): Δ значения против предсказания vslot2 0x8080740 по числу кадров с нажатой ▲ + 1
(Notify 0x80806a0 при отпускании: у кнопок ящика b3 = 0 — сообщение при отпускании).
"""
import hashlib, json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
B20 = MAIN / 'work/38-feedback-8/b20'


def messages(rows, size):
    """Сообщения кнопки = записи в трубу сверх «одной за кадр». Запись кадра идёт через ~3–5 мс после pf++ (начало
    cProvince::Do), поэтому разность (записей − кадров) берём только в строках сразу после записи в трубу — иначе окно,
    начатое между pf++ и записью кадра, даёт лишнюю единицу."""
    n, prev, settled = 0, None, []
    for r in rows:
        w = r['pw']
        if prev is not None and w >= 0 and w != prev:
            n += (w - prev) % size
            settled.append(n - r['pf'])
        if w >= 0:
            prev = w
    return settled[-1] - settled[0] if settled else 0


def first(rows, cond):
    return next((r for r in rows if cond(r)), None)


def predict_vbox(frames, v0, vmax):
    d, w, v = 40, 4, v0
    for _ in range(frames):
        old, w = w, w - 1
        if old == 0:
            d = max(1, d * 9 // 10)
            w = d // 10
            v = min(vmax, v + 20 // (d + 1) + 1)
    return v


def prov_table(tag, res):
    size = res['pipeSize']
    print(f'\n#### {tag}: провинция, «+»/«−» рабов стройки школы (cVOBldMIB), speed {res["speed"]}\n')
    print('| кнопка | держали, мс (команда / по часам скрипта) | взведена (+0xb8), мс | F, кадров (+0xe5) | кадр пров., мс (медиана) | '
          'сообщений (труба − кадры) | по коду 1 + max(0, F − 5) | 1-й повтор после нажатия, мс |')
    print('|---|---|---|---|---|---|---|---|')
    ok = 0
    for p in res.get('prov', []):
        rows = json.loads((B20 / tag / f'samples-prov-{p["which"]}-{p["hold_ms"]}.json').read_text())
        msgs = messages(rows, size)
        F = max(r['e5'] for r in rows)
        exp = 1 + max(0, F - 5)
        a = first(rows, lambda r: r['b8'])
        rep = first(rows, lambda r: r['e5'] >= 6)
        z = [r for r in rows if r['b8']]
        armed = round(z[-1]['t'] - z[0]['t'], 0) if z else 0
        delay = round(rep['t'] - a['t'], 0) if a and rep else '—'
        ok += msgs == exp
        print(f'| {"+" if p["which"] == "plus" else "−"} | {p["hold_ms"]} / {p["wall_ms"]:.0f} | {armed:.0f} | {F} | '
              f'{p["prov_frame"]["median"]:.1f} | {msgs} | {exp} {"✅" if msgs == exp else "❌"} | {delay} |')
    print(f'\nСошлось: {ok} из {len(res.get("prov", []))}.')


def realm_table(tag, res):
    print(f'\n#### {tag}: Realm, ▲ строки 0 окна Storage Limit (cVOValueBox), speed {res["speed"]}\n')
    print('| держали, мс | кадров экрана с нажатой ▲ | кадр экрана, мс (медиана) | Δ значения | по коду (кадры) + 1 при отпускании | разница |')
    print('|---|---|---|---|---|---|')
    for p in res.get('realm', []):
        rows = json.loads((B20 / tag / f'samples-realm-up-{p["hold_ms"]}.json').read_text())
        z = [r for r in rows if r['up']]
        fr = z[-1]['fc'] - z[0]['fc'] + 1 if z else 0
        pred = predict_vbox(fr, rows[0]['v'], rows[0]['max']) - rows[0]['v'] + 1
        dv = rows[-1]['v'] - rows[0]['v']
        print(f'| {p["hold_ms"]} | {fr} | {p["screen_frame"]["median"]:.2f} | {dv} | {pred} | {dv - pred:+d} |')


def main():
    args = sys.argv[1:]
    man = None
    if '--manifest' in args:
        i = args.index('--manifest')
        man = Path(args[i + 1])
        args = args[:i] + args[i + 2:]
    for tag in args:
        res = json.loads((B20 / tag / 'result.json').read_text())
        print(f'\n### Прогон {tag}: speed {res["speed"]}, 3 с покоя: {res.get("idle3s")}')
        if res.get('error'):
            print('ОШИБКА:', res['error'])
        prov_table(tag, res)
        realm_table(tag, res)
    if man:
        lines = []
        for tag in args:
            for f in sorted((B20 / tag).iterdir()):
                lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  work/38-feedback-8/b20/{tag}/{f.name}')
        man.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
