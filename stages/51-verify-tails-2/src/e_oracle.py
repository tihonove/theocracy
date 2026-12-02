#!/usr/bin/env python3
"""Этап 51, кусок Э (критерий 11): автобой Emulate (окно выхода из провинции cVOProvExit → Emulate → Yes) с выжившими
не-бойцами побеждённого — люди провинции после Province_EmulatedBattle 0x81eb450 (касты, племя).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/e_oracle.py run <сцена>[,<сцена>…]
  python3 -I stages/51-verify-tails-2/src/e_oracle.py list
  python3 -I stages/51-verify-tails-2/src/e_oracle.py slice [сцена…]  # → stages/51-verify-tails-2/out/records-e/<сцена>.json
  python3 -I stages/51-verify-tails-2/src/e_oracle.py manifest   # → stages/51-verify-tails-2/out/manifest-part-e.sha256

Стенд — съёмщик автобоя этапа 10 (stages/10-realm/src/realm_oracle.py `battle`/`run_exit`), вызывается модулем, не
правится: подменяются каталог записей (work/51-verify-tails-2/e/scenarios) и таблица составов BATTLES. Основа — K0 этапа 10
(провинция 25 игрока, `killtribe 0`; 19 — своя для Escape). Люди — консолью `man` (как А1–А4), всё прочее — мышью и
клавишами, как человек: Escape → окно выхода → Emulate → Return (подтверждение) → Realm → after.tsg.

Сцены:
  • e-win  — 15 мечников игрока против 4 мечников племени 1 и его не-бойцов (фермеры, рабы, погонщики, торговец, лама,
             наместник): победа игрока, выжившие племени 1 → TransferTribe(1 → 0, 1).
  • e-lose — 1 мечник игрока и его не-бойцы против 10 мечников племени 1: поражение, люди игрока → TransferTribe(0 → 1, 1),
             ChangeOwner(25, 1, 1).
"""
import hashlib, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/10-realm/src'))
import realm_oracle as R  # noqa: E402

MAIN = R.MAIN
WE = MAIN / 'work/51-verify-tails-2/e'
R.SC = WE / 'scenarios'          # SETUP (K0) остаётся этапа 10 — только читается
OUTD = REPO / 'stages/51-verify-tails-2/out'
MANIFEST = OUTD / 'manifest-part-e.sha256'

ENEMY_NONFIGHTERS = ['man farmer 1 3', 'man slave 1 2', 'man lamadriver 1 2', 'man trader 1 1', 'man lama 1 1', 'man governor 1 1']
OWN_NONFIGHTERS = ['man farmer 0 3', 'man slave 0 2', 'man lamadriver 0 1', 'man trader 0 1', 'man lama 0 1']
SCENES = {
    # 10 на 1 — враг сразу сдаётся («Enemy surrenders.»: перевес R ≥ 10, ≈ Np/Ne); состав А3 против 10 — проигрыш (ГСЧ);
    # 15 на 4: R ≈ 3,75 < 10 — не сдаётся, автобой выигрывается при любом ГСЧ
    'e-win': (['man swordsman 0 15'], ['man swordsman 1 4'] + ENEMY_NONFIGHTERS, None, 'emulate'),
    'e-lose': (['man swordsman 0 1'] + OWN_NONFIGHTERS, ['man swordsman 1 10'], None, 'emulate'),
}
R.BATTLES.update(SCENES)


def manifest():
    lines = []
    for p in sorted(R.SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts:
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/51-verify-tails-2/e/{p.relative_to(WE)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    R.log(f'{len(lines)} файлов → {MANIFEST}')


FIELDS = ('leader', 'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'tribe', 'caste', 'sphere', 'food', 'xp')


def slice_scene(sid):
    """Срез сцены в git: люди кадра «до» (предпоследний кадр записи, без племени 9), кадр «после» (последний: [племя, каста,
    HP] — память провинции в окне итогов), ходы журнала, итог по after.tsg
    (владелец 25, живые «племя:каста», люди [племя, каста, жив]) — after.tsg читает кодек порта (peek-tsg.ts)."""
    import json, re, subprocess
    D = R.SC / sid
    rows = [json.loads(l) for l in (D / 'frames.jsonl').read_text().splitlines() if l.strip()]
    meta = json.loads((D / 'meta.json').read_text())
    pre = {i: {k: m[k] for k in FIELDS} for i, m in rows[-2]['men'].items() if m['tribe'] != 9}
    turns = []
    for l in meta['log']:
        m = re.search(r'(Before|After)\.\.\.\s+Player : (\d+)\s+Enemy : (\d+)', l)
        if m:
            turns.append([int(m.group(2)), int(m.group(3))])
    js = ("(()=>{const p=r.provinces.items[25],men={},c={};p.men.forEach(l=>{for(const m of [...l.groups.flatMap(g=>[g.leader,...g.members]),...l.singles]){"
          "const a=m.cur[0]>0&&m.doing!==2&&m.doing!==10?1:0;men[m.index]=[m.tribe,m.caste,a];if(a)c[m.tribe+':'+m.caste]=(c[m.tribe+':'+m.caste]??0)+1}});"
          "return {owner:p.owner,castes:Object.fromEntries(Object.entries(c).sort()),men}})()")
    out = subprocess.run(['node', '--import', './register.mjs', 'peek-tsg.ts', str(D / 'after.tsg'), js], cwd=HERE,
                         capture_output=True, text=True, check=True).stdout
    after = json.loads(out)
    last = {i: [m['tribe'], m['caste'], m['hp']] for i, m in rows[-1]['men'].items() if m['tribe'] != 9}
    rec = dict(id=sid, frame=rows[-2]['f'], rng=rows[-2]['rng'], turns=turns, pre=pre,
               lastFrame=dict(f=rows[-1]['f'], rng=rows[-1]['rng'], men=last), after=after)
    d = OUTD / 'records-e'
    d.mkdir(parents=True, exist_ok=True)
    (d / f'{sid}.json').write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    R.log(sid, 'людей «до»', len(pre), 'ходов', len(turns) // 2, 'итог', after['owner'], after['castes'])


def main():
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(SCENES))
    elif a[0] == 'slice':
        for k in (a[1].split(',') if len(a) > 1 else SCENES):
            slice_scene(k)
    elif a[0] == 'manifest':
        manifest()
    elif a[0] == 'run':
        import time
        tag = time.strftime('%H%M%S')
        for k in a[1].split(','):
            R.stop_check()
            if (MAIN / 'sprints/STOP').exists():
                sys.exit('STOP')
            R.battle(k, tag)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
