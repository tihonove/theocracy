"""Адрес → имя функции оригинала (для трассы rndshim): начала функций — псевдокод work/4-balance/readable."""
import bisect, re
from pathlib import Path
R = Path.home() / 'workspace/theocracy/work/4-balance/readable/theocracy.real'
_t = None


def name(a):
    global _t
    if a == 0:
        return '0'
    if _t is None:
        d = {}
        for f in R.rglob('*.c'):
            prev = ''
            for l in open(f, errors='replace'):
                m = re.match(r'// @ ([0-9a-f]{8})', l)
                if m:
                    d[int(m[1], 16)] = prev[3:].strip().split('(')[0]
                prev = l
        k = sorted(d)
        _t = (k, d)
    k, d = _t
    i = bisect.bisect_right(k, a) - 1
    return f'{d[k[i]]}+{a - k[i]:#x}' if i >= 0 and a - k[i] < 0x8000 else hex(a)
