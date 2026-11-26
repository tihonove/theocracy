#!/usr/bin/env python3
"""Журнал CD эталона (этап 22): снятие записей переходов экранов.

  cdlog.py record [ИМЯ…]     прогоны эталона с --cdlog (по умолчанию все сценарии ниже); сырые каталоги прогонов →
                             work/22-music/cdlog/<имя>/{cd,game,events}.log, журнал → out/records/<имя>.cd.log,
                             манифест сырых → out/records/manifest.sha256
  cdlog.py manifest          пересчитать out/records/manifest.sha256 по work/22-music/cdlog
  cdlog.py list              имена и сценарии

Формат строки — out/oracle-cdlog.md. Эталон — только через stages/0-oracle/out/run (блокировку берёт сам). Перед каждым
прогоном проверяется стоп-файл sprints/STOP: есть — выход.
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
OUT = STAGE / 'out' / 'records'
ORACLE = STAGE.parent / '0-oracle' / 'out' / 'run'


def main_root():
    g = subprocess.run(['git', '-C', str(STAGE), 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                       capture_output=True, text=True).stdout.strip()
    return Path(g).parent if g else Path.home() / 'workspace' / 'theocracy'


ROOT = Path(os.environ.get('THEO_ROOT') or main_root())
WORK = ROOT / 'work' / '22-music' / 'cdlog'
STOP = ROOT / 'sprints' / 'STOP'


def c(*lines):
    out = []
    for ln in lines:
        out += ['-c', ln]
    return out


def console(x, y, cmd, hide='^Hide console'):
    """Консоль разработчика (как у этапов 8, 21): указатель в точку, команда, Alt+C."""
    return c(f'move {x} {y}', 'sleep 0.3', 'console', 'wait_log "Console: Show console for editing" 5', f'type {cmd}',
             'key Return', 'sleep 0.5', 'keydown Alt_L', 'key c', 'keyup Alt_L', f'wait_log "{hide}" 5')


ENTER = c('rclick 421 352', 'wait_log "Shell Changed to Province Shell" 30')        # своя провинция Halls of Freedom
LEAVE = c('key Escape', 'wait_log "Shell Restored to Realm Shell" 10')
QUIT = c('click 95 13', 'sleep 1.5', 'click 364 331', 'wait_log "^Inint menu buttons done" 30')   # Quit → Yes → меню
SETTINGS, CD_TRACKS, SETTINGS_OK = 'click 145 13', 'click 163 293', 'click 395 481'          # Realm: Settings, флажок, OK
BACK = 'click 388 537'                                                                       # заставка: Back

# имя → (аргументы out/run, шаги для сверки с портом, что видно). Шаги: экраны порта (MusicScreen) и 'on'/'off' (CD Tracks)
# в том порядке, в каком эталон меняет режим cCDPlayer (строки ev=cat); сверка — port/tests/sound/music-scenarios.test.ts.
SCENARIOS = {
    'menu': (['menu', *c('sleep 12')], 'menu', 'запуск → меню: CDROMSTOP конструктора, дорожка 3, опрос потока'),
    'prophecy': (['menu', 'prophecy', *c('sleep 7')], 'menu briefing', 'меню → заставка Prophecy: режим 2, дорожка 6/7'),
    'province': (['menu', 'prophecy', 'province', *c('sleep 7')], 'menu briefing province', 'заставка → провинция: режим 3, 2/5'),
    'realm': (['menu', 'prophecy', 'province', 'realm', *c('sleep 7')], 'menu briefing province realm', 'провинция → Realm: 8'),
    'reenter': (['menu', 'prophecy', 'province', 'realm', *ENTER, *c('sleep 3'), *LEAVE, *c('sleep 3'), *ENTER, *c('sleep 3'),
                 *LEAVE, *c('sleep 3'), *ENTER, *c('sleep 3')],
                'menu briefing province realm province realm province realm province',
                'Realm ↔ провинция трижды: каждый вход — новый выбор 2/5'),
    'quit': (['menu', 'prophecy', 'province', 'realm', *QUIT, *c('sleep 4')], 'menu briefing province realm menu',
             'Realm → Quit → меню: снова 3'),
    'back': (['menu', 'prophecy', *c('sleep 2', BACK, 'wait_log "^Inint menu buttons done" 30', 'sleep 4')], 'menu briefing menu',
             'заставка → Back → меню'),
    'settings': (['menu', 'prophecy', 'province', 'realm', *c(SETTINGS, 'sleep 1.5', CD_TRACKS, 'sleep 7', CD_TRACKS, 'sleep 3',
                                                              SETTINGS_OK, 'sleep 3')],
                 'menu briefing province realm off on', 'Settings: CD Tracks выкл (стоп, опрос молчит) → вкл (снова 8), OK'),
    'battle': (['menu', 'prophecy', 'province', *c('sleep 2'), *console(500, 470, 'man swordsman 1 1', 'Hide console'), *c('sleep 6')],
               'menu briefing province battle', 'провинция → чужой воин (hostilesPresent): режим 2, дорожка 6/7'),
    'save': (['menu', 'prophecy', 'province', 'realm', 'save', *c('sleep 3')], 'menu briefing province realm',
             'Realm → Save (окно, слот 1, Ok): музыка не меняется'),
    'load': ({'saves': 'save'}, 'menu realm', 'меню → Load → Realm: 8'),
    'loop': (['menu', *c('sleep 140')], 'menu', 'меню 140 с: дорожка 3 (127 с) кончается — опрос, новый выбор'),
}


def stopped():
    if STOP.exists():
        print(f'стоп-файл {STOP} — выход', file=sys.stderr)
        return True
    return False


def run(name):
    args, _, _ = SCENARIOS[name]
    extra = []
    if isinstance(args, dict):   # load: сохранение из записи save (work/22-music/cdlog/save/save/save00.tsg)
        src = WORK / args['saves'] / 'save'
        if not (src / 'save00.tsg').exists():
            raise SystemExit(f'нет {src}/save00.tsg — сначала record save')
        args, extra = ['menu', 'load', *c('sleep 6')], ['--saves', str(src)]
    rid = f's22-cd-{name}-{time.strftime("%H%M%S")}'
    p = subprocess.run([str(ORACLE), *args, '--cdlog', '--env', 'THEO_CD_TIMEEND=1', '--id', rid, '--timeout', '400', *extra], capture_output=True, text=True)
    d = Path(p.stdout.strip().splitlines()[-1]) if p.stdout.strip() else None
    if p.returncode != 0 or not d or not (d / 'cd.log').exists():
        print(p.stdout[-2000:], p.stderr[-2000:], file=sys.stderr)
        raise SystemExit(f'{name}: прогон не удался ({d})')
    dst = WORK / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    for f in ('cd.log', 'game.log', 'events.log', 'result.json'):
        if (d / f).exists():
            shutil.copy(d / f, dst / f)
    if (d / 'save').is_dir():
        shutil.copytree(d / 'save', dst / 'save')
    OUT.mkdir(parents=True, exist_ok=True)
    _, steps, what = SCENARIOS[name]
    body = (dst / 'cd.log').read_text()
    head = f'# record {name}: {what}\n# steps {steps}\n# run {d.name}: out/run {" ".join(args)}{" " + " ".join(extra) if extra else ""} --cdlog --env THEO_CD_TIMEEND=1\n'
    (OUT / f'{name}.cd.log').write_text(head + body)
    n = sum(1 for ln in open(dst / 'cd.log') if not ln.startswith('#'))
    print(f'{name}: {n} строк → {OUT / (name + ".cd.log")}')


def manifest():
    rows = []
    for d in sorted(WORK.iterdir()) if WORK.exists() else []:
        for f in sorted(d.rglob('*')):
            if f.is_file():
                rows.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(ROOT)}')
    (OUT / 'manifest.sha256').write_text('\n'.join(rows) + '\n')
    print(f'{OUT / "manifest.sha256"}: {len(rows)} файлов')


def main():
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'):
        print(__doc__)
        return
    if a[0] == 'list':
        for k, (args, steps, what) in SCENARIOS.items():
            print(f'{k:10} [{steps}] {what}')
    elif a[0] == 'record':
        names = a[1:] or list(SCENARIOS)
        for n in names:
            if stopped():
                break
            run(n)
        manifest()
    elif a[0] == 'manifest':
        manifest()
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main()
