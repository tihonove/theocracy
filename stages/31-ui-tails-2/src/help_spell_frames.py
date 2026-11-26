#!/usr/bin/env python3
"""Кадры эталона: подсказки кнопок заклинаний жреца и кнопок предметов в полосе сообщений провинции (этап 31, кусок А).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/31-ui-tails-2/src/help_spell_frames.py frames   # эталон (out/run берёт блокировку)
  python3 -I stages/31-ui-tails-2/src/help_spell_frames.py manifest  # work/31-ui-tails-2/help-spells → out/manifest-help-spells.sha256

Приём — как `stages/24-ui-tails/src/help_panels.py frames` (его сеанс a5-new: новая партия, люди из консоли — рецепт этапа 14
frames_province.py): тот же модуль, другие точки курсора и другой каталог. Точки — по записям памяти этапа 24 (help-panels
a5-new-priest / a5-new-items): кнопки заклинаний жреца Луны (Anger of the Moon, White Wind), кнопки предметов Comm1 (Mask of
the Brave, Axe of Flame) и портрет Comm1 («Axe of Flame - Click here…» — общий буфер FUN_080c6810). Кадр помечен памятью до и
после снимка (строка +0x78, +0x84). Итог — work/31-ui-tails-2/help-spells/frames/{*.png, index.json}.
"""
import hashlib, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
OUT = MAIN / 'work/31-ui-tails-2/help-spells'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-help-spells.sha256'
FRAME_AT = {
    'a5-new-priest': [[718, 456], [670, 456]],              # White Wind, Anger of the Moon
    'a5-new-items': [[682, 396], [754, 396], [670, 240]],   # Mask of the Brave, Axe of Flame, портрет Comm1
}


def frames():
    sys.path.insert(0, str(REPO / 'stages/24-ui-tails/src'))
    import help_panels as hp  # noqa: E402 — сеанс a5-new и съёмка кадра (образец приёма этапа 24)
    hp.OUT = OUT
    hp.FRAMES_ONLY = True
    hp.FRAME_AT.clear()
    hp.FRAME_AT.update(FRAME_AT)
    (OUT / 'frames').mkdir(parents=True, exist_ok=True)
    hp.a5_new()
    (OUT / 'frames' / 'index.json').write_text(json.dumps(hp.FRAMES_INDEX, ensure_ascii=False, indent=1))
    print('кадров:', len(hp.FRAMES_INDEX), flush=True)


def manifest():
    files = sorted((OUT / 'frames').glob('*'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('# кадры эталона подсказок заклинаний и предметов (этап 31, кусок А): src/help_spell_frames.py frames; пути от work/\n'
                        + '\n'.join(lines) + '\n')
    print(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'frames':
        frames()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
