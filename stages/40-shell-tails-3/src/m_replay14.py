"""Эталон: повтор хода этапа 14 (work/14-panels/frames/<набор>/run.json) до кадра men в живом сеансе + кто выделен (memory,
m_sel) и значение/диапазон ползунка блока значков. Сеанс открыт заранее (menu [+ prophecy] или menu + load)."""
import json, os, sys
import omem, m_sel

SETS = os.path.join(omem.ROOT, 'work/14-panels/frames')


def replay(set_id, skip_load=False):
    r = json.load(open(os.path.join(SETS, set_id, 'run.json')))
    lines = r['lines'][:r['lines'].index('shot men')]
    if skip_load and 'click 400 156' in lines:
        lines = lines[lines.index('sleep 2') + 1:]  # загрузку делает сеанс (scenario load)
    lines = [l for l in lines if not l.startswith('shot ')]
    omem.live(*lines)
    m = omem.Mem()
    p = m.objects(0x0832c580)[0]
    bar = p + 0x42d4 + 0x70
    sel = m_sel.selected(m)
    res = dict(set=set_id, value=m.i32(bar + 0xf4), range=m.i32(bar + 0xf0), slider_attached=m.u32(bar + 0x70 + 0xc) == bar,
               selected=sel, castes=sorted({s['caste'] for s in sel}), shot=omem.shot(f'{set_id}-men'))
    print(json.dumps(res))
    json.dump(res, open(os.path.join(omem.ROOT, f'work/40-shell-tails-3/replay-{set_id}.json'), 'w'), indent=1)
    return res


if __name__ == '__main__':
    replay(sys.argv[1], skip_load=len(sys.argv) > 2)
