"""Распаковка диска с нуля и сверка с манифестом. Вызывается из out/extract (пути — из окружения lib.sh)."""
import hashlib, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.realpath(__file__))
STAGE = os.path.realpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(STAGE, 'out')


def root():
    r = os.environ.get('THEO_ROOT')
    if not r:
        g = subprocess.run(['git', '-C', STAGE, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                           capture_output=True, text=True).stdout.strip()
        r = os.path.dirname(g) if g else os.path.expanduser('~/workspace/theocracy')
    return r


ROOT = root()
IMAGES = os.environ.get('THEO_IMAGES', os.path.join(ROOT, 'raw', 'images'))
WORK = os.path.join(ROOT, 'work', '0-oracle')
MDF = os.path.join(IMAGES, 'THEOCRACY_DISC2.mdf')
MDS = os.path.join(IMAGES, 'THEOCRACY_DISC2.mds')
# что сверяем: имя манифеста -> путь в work/ (каталог или файл)
TREES = {'disc2': os.path.join(WORK, 'disc2'), 'install': os.path.join(WORK, 'install')}
FILES = {'disc2.iso': os.path.join(WORK, 'disc2.iso'), 'cdtracks.txt': os.path.join(WORK, 'cdtracks.txt')}
EXPECT = {'install': 7204, 'disc2': 873}


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def tree(d):
    """{относительный путь: sha256} по всем файлам каталога"""
    r = {}
    for dp, dn, fn in os.walk(d):
        dn.sort()
        for f in fn:
            p = os.path.join(dp, f)
            r[os.path.relpath(p, d)] = sha256(p)
    return r


def manifest_path(name):
    return os.path.join(OUT, f'manifest-{name}.sha256')


def read_manifest(name):
    r = {}
    for line in open(manifest_path(name), encoding='utf-8'):
        h, p = line.rstrip('\n').split('  ', 1)
        r[p] = h
    return r


def current():
    cur = {k: tree(v) if os.path.isdir(v) else {} for k, v in TREES.items()}
    cur['files'] = {k: sha256(v) for k, v in FILES.items() if os.path.exists(v)}
    return cur


def write_manifests():
    cur = current()
    for k, v in cur.items():
        with open(manifest_path(k), 'w', encoding='utf-8') as f:
            for p in sorted(v):
                f.write(f'{v[p]}  {p}\n')
        print(f'{manifest_path(k)}: {len(v)} строк')


def verify():
    ok = True
    cur = current()
    for k, got in cur.items():
        want = read_manifest(k)
        missing = sorted(set(want) - set(got))
        extra = sorted(set(got) - set(want))
        diff = sorted(p for p in set(want) & set(got) if want[p] != got[p])
        good = not (missing or extra or diff) and (k not in EXPECT or len(got) == EXPECT[k])
        ok &= good
        print(f"{'OK  ' if good else 'FAIL'} {k}: файлов {len(got)}, в манифесте {len(want)}, "
              f"нет {len(missing)}, лишних {len(extra)}, sha256 расходится {len(diff)}")
        for p in (missing + extra + diff)[:10]:
            print('     ', p)
    # CRC32 из сценария инсталлятора — по журналу распаковки
    lg = os.path.join(WORK, 'install-extract.log')
    if os.path.exists(lg):
        lines = open(lg, encoding='utf-8').read().splitlines()
        nok = sum(l.startswith('OK') for l in lines)
        good = nok == len(lines) == EXPECT['install']
        ok &= good
        print(f"{'OK  ' if good else 'FAIL'} CRC32 инсталлятора: сошлось {nok} из {len(lines)}")
    else:
        ok = False
        print('FAIL нет install-extract.log (распаковка не делалась)')
    print('PASS' if ok else 'FAIL')
    return ok


def run(*cmd, **kw):
    print('$', ' '.join(cmd), flush=True)
    subprocess.run(cmd, check=True, **kw)


def extract():
    for p in (MDF, MDS):
        if not os.path.exists(p):
            sys.exit(f'нет входа: {p}')
    os.makedirs(WORK, exist_ok=True)
    tmp = os.path.join(WORK, 'extract.tmp')
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    py = [sys.executable, '-I']
    run(*py, os.path.join(HERE, 'mdf2iso.py'), MDF, os.path.join(tmp, 'disc2.iso'))
    run(*py, os.path.join(HERE, 'iso_extract.py'), os.path.join(tmp, 'disc2.iso'), os.path.join(tmp, 'disc2'))
    run(*py, os.path.join(HERE, 'unwise_named.py'), os.path.join(tmp, 'disc2', 'setup.EXE'),
        os.path.join(tmp, 'install'), os.path.join(tmp, 'install-extract.log'))
    with open(os.path.join(tmp, 'cdtracks.txt'), 'w') as f:
        run(*py, os.path.join(HERE, 'mds2tracks.py'), MDS, MDF, stdout=f)
    # заменить старое целиком (chroot держит жёсткие ссылки на старые файлы — ему это не мешает)
    for name in ('disc2.iso', 'disc2', 'install', 'install-extract.log', 'cdtracks.txt'):
        dst = os.path.join(WORK, name)
        if os.path.isdir(dst):
            shutil.rmtree(dst)
        elif os.path.exists(dst):
            os.remove(dst)
        os.rename(os.path.join(tmp, name), dst)
    os.rmdir(tmp)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['--write-manifest']:
        write_manifests()
    elif a == ['--verify']:
        sys.exit(0 if verify() else 1)
    elif not a:
        extract()
        sys.exit(0 if verify() else 1)
    else:
        sys.exit(__doc__ + '\nключи: [--verify | --write-manifest]')
