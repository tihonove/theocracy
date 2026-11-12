"""Общие функции ячеек B1/B2/D1: пути, декомпилят этапа 1 (по манифесту), функции по адресу."""
import os, re, csv, subprocess, hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent.parent                       # stages/3-cross-check
STAGES = STAGE.parent
ROOT = Path(os.environ.get('THEO_ROOT', Path.home() / 'workspace/theocracy'))
W1 = ROOT / 'work/1-code-map'
WB = ROOT / 'work/3-cross-check/b'
GAME = Path(os.environ.get('THEO_GAME_DIR', ROOT / 'work/0-oracle/chroot/usr/games/theocracy_base'))
CD = ROOT / 'work/0-oracle/chroot/mnt/cdrom'
BIN = ROOT / 'work/0-oracle/disc2/linux'
OUT = STAGE / 'out/parts'
S1 = STAGES / '1-code-map/out'
S2 = STAGES / '2-resources/out'
S0 = STAGES / '0-oracle/out'

_funcs = None
def functions():
    """index/functions.tsv этапа 1: (bin, addr) -> строка."""
    global _funcs
    if _funcs is None:
        _funcs = {}
        with open(W1 / 'index/functions.tsv', newline='') as f:
            for r in csv.DictReader(f, delimiter='\t'):
                _funcs[(r['bin'], int(r['addr'], 16))] = r
    return _funcs

_cache = {}
def body(binname, addr):
    """Текст функции из декомпилята этапа 1. addr — адрес как в formats.tsv (для libmvos — без сдвига Ghidra)."""
    a = addr
    key = (binname, a)
    if key in _cache: return _cache[key]
    fs = functions()
    r = fs.get((binname, a)) or fs.get((binname, a + 0x10000))
    if r is None:
        _cache[key] = None; return None
    text = (W1 / 'decomp' / r['file']).read_text(errors='replace')
    m = re.search(r'^// @ 0*%x\b' % a, text, re.M)
    if not m:
        _cache[key] = None; return None
    start = text.rfind('// ===', 0, m.start())
    end = text.find('\n// ===', m.end())
    s = text[start if start >= 0 else m.start(): end if end >= 0 else len(text)]
    _cache[key] = s
    return s

def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for ch in iter(lambda: f.read(1 << 20), b''): h.update(ch)
    return h.hexdigest()

def verify_dump_manifest():
    """Сверить декомпилят на диске с manifest-dump.sha256 этапа 1 (без пересоздания)."""
    bad = 0; n = 0
    for line in open(S1 / 'manifest-dump.sha256'):
        h, p = line.rstrip('\n').split('  ', 1)
        n += 1
        fp = W1 / p
        if not fp.exists() or sha(fp) != h: bad += 1
    return n, bad

class Elf32:
    """Минимальный разбор ELF32 LE: чтение байт по виртуальному адресу (сегменты PT_LOAD)."""
    def __init__(self, path):
        import struct
        self.b = open(path, 'rb').read()
        b = self.b
        assert b[:4] == b'\x7fELF' and b[4] == 1
        phoff, = struct.unpack_from('<I', b, 0x1c)
        phentsize, phnum = struct.unpack_from('<HH', b, 0x2a)
        self.segs = []
        for i in range(phnum):
            t, off, va, pa, fsz, msz = struct.unpack_from('<IIIIII', b, phoff + i * phentsize)
            if t == 1: self.segs.append((va, off, fsz, msz))
    def read(self, va, n):
        for v, off, fsz, msz in self.segs:
            if v <= va and va + n <= v + msz:
                rel = va - v
                data = self.b[off + rel: off + min(rel + n, fsz)] if rel < fsz else b''
                return data + b'\0' * (n - len(data))      # .bss — нули
        raise KeyError(hex(va))
    def u32(self, va):
        import struct; return struct.unpack('<I', self.read(va, 4))[0]
    def i32(self, va):
        import struct; return struct.unpack('<i', self.read(va, 4))[0]
    def cstr(self, va, maxn=256):
        s = self.read(va, maxn); return s[:s.index(b'\0')] if b'\0' in s else s

_elf = {}
def elf(binname):
    if binname not in _elf: _elf[binname] = Elf32(BIN / binname)
    return _elf[binname]
