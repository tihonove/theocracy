#!/usr/bin/env python3
"""Окно построений TeamHandler (FUN_08180230) в эталоне — этап 31, кусок Г3 (кадры для будущей раскладки).

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/teamhandler_oracle.py shoot
  python3 -I stages/31-ui-tails-2/src/teamhandler_oracle.py manifest   # work/31-ui-tails-2/teamhandler → out/manifest-teamhandler.sha256

Открывается клавишей t (FUN_081e2330 case 0x1f → FUN_081e71e0) или кнопкой верхней полосы (cVOProvince::Notify 0xc1): свой
экран (cScreen, ActivateScreen) и цикл до OK (cVOAButton (0x292, 2)). Новая партия Prophecy, провинция 25. Состояния:
  none    — никого не выделено, t;
  hero    — Alt+h (герой Spearman_Hero №768 — командир без подчинённых), t (лидер окна — выделенный командир);
  comm    — Alt+l (три командира), t;
  formN   — в окне hero: щелчок по кнопке построения N (радио cVORadioB (0x5b, 3), 4 кнопки);
каждый — кадр с курсором в углу и кадры с курсором на элементах (полоса cVOTHHelpBar). Итог — work/31-ui-tails-2/teamhandler/.
"""
import hashlib, json, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/31-ui-tails-2/teamhandler'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-teamhandler.sha256'
log = osn.log
OK = (0x292 + 20, 12)           # cVOAButton (0x292, 2) — OK окна (середина ❓ по размеру картинки)
PARK = (4, 596)                 # курсор в углу
FORM = [(0x5b + 14 + 28 * i, 3 + 12) for i in range(4)]   # кнопки построений: радио (0x5b, 3), шаг — ширина ❓ (кадр покажет)
HOVER = [(100, 200), (300, 200), (500, 200), (700, 200), (100, 400), (400, 400), (700, 400), (400, 560), (700, 100)]


def alt(ch):
    return ['keydown Alt_L', 'sleep 0.15', f'key {ch}', 'sleep 0.15', 'keyup Alt_L', 'sleep 0.6']


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('31-teamhandler', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT)
    index = []

    def shot(tag, at=PARK):
        s.do(f'move {at[0]} {at[1]}', 'sleep 0.6')
        p = s.shot(f'th-{tag}')
        if p:
            shutil.copyfile(p, OUT / f'{tag}.png')
            index.append({'png': f'{tag}.png', 'at': list(at)})
        log('  ', tag, bool(p))

    def window(tag, pre, hover=True):
        osn.stop_check()
        s.mark()
        s.do(*pre, 'key t', 'sleep 1.5')
        log(tag, [l for l in s.since().splitlines() if 'ormation' in l][:3])
        shot(tag)
        if hover:
            for i, at in enumerate(HOVER):
                shot(f'{tag}-h{i}', at)

    try:
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.5')
        window('none', [])
        s.do(f'click {OK[0]} {OK[1]}', 'sleep 1.5')
        shot('none-closed')
        window('hero', alt('h'))
        for i, (x, y) in enumerate(FORM):
            s.do(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.6')
            shot(f'hero-form{i}')
        s.do(f'click {OK[0]} {OK[1]}', 'sleep 1.5')
        window('comm', alt('l'), hover=False)
        s.do(f'click {OK[0]} {OK[1]}', 'sleep 1.5')
        shot('comm-closed')
    finally:
        s.quit()
    (OUT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1))


def manifest():
    files = sorted(p for p in OUT.glob('*') if p.suffix in ('.json', '.png'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# окно построений TeamHandler в эталоне (этап 31, кусок Г3): src/teamhandler_oracle.py shoot; пути от work/\n'
                        + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
