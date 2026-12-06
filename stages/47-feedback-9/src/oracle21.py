#!/usr/bin/env python3
"""Этап 47, замечание 21 (логово лам): записи эталона на каждое звено цепочки.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/47-feedback-9/src/oracle21.py setup
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/47-feedback-9/src/oracle21.py run <сценарий>…
  python3 -I stages/47-feedback-9/src/oracle21.py manifest        # → stages/47-feedback-9/out/manifest-oracle21.sha256

setup: Load work/7-economy/scenarios/_setup/chain/1.tsg (партия этапа 7: провинция 25, кукуруза 310) → провинция → вид 2 →
       консоль `building lamalair` → щелчок в NEWB (готовое логово лам) → Realm → сохранение → work/47-feedback-9/base/lair.tsg.
Сценарии (каждый — новый запуск, Load lair.tsg; всё мышью, консоль — обходом этапа 0):
  a1   — в провинции щелчок по логову, «+» раба ×1 → Realm → пауза → сохранение start.tsg → время (шкала партии: сутки за кадр)
         до DAYS суток → снимок по суткам (trace.jsonl) → пауза → сохранение end.tsg → вход в провинцию (enter.json: кто где
         после входа) → выход.
  a10  — то же, «+» раба ×10.
  drv  — консоль `man lamadriver 0 1` (готовый погонщик), выделить его щелчком, правый щелчок по логову (вход); раба не
         назначаем → дальше как a1.
Запись по суткам (последний снимок, снятый пока дата стояла): логово (места +0x90/+0x94 по порядку, menInside, AssignedMen,
learnTimer, educatedCaste, birthTimer), запасы провинции resTotal (+0x4099c), люди провинции (каста, здание +0xe9, командир
+0xc, место работы +0x20c, +0xfc, +0x100, HP, клетка). Память только читается.
"""
import hashlib, json, shutil, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib21 import *  # noqa

BASE = WORK / 'base'
CHAIN1 = MAIN / 'work/7-economy/scenarios/_setup/chain/1.tsg'
NEWB = (250, 470)                 # место новой постройки консолью (этап 7, act_jewel/act_hosp)
PLUS_SLAVE = (767, 271)           # «+» (pg1) третьей колонки блока cVOBldMIB логова — раб (разведка x21a: щелчок назначает)
PLUS_DRV = (685, 271)             # «+» первой колонки — погонщик (касты блока логова: 30, 28, 25; шаг колонок 41 — кадр порта)
LAIR_SEL = (252, 458)             # щелчок по логову 629 (33, 103) в виде 2
MANIFEST = REPO / 'stages/47-feedback-9/out/manifest-oracle21.sha256'


class Tracer:
    """Фоновый опрос памяти. В Realm ключ — сутки (последний снимок, снятый, пока дата стояла), в провинции — кадр провинции
    (последний снимок, пока счётчик кадров стоял)."""

    def __init__(self, mem, lair_ptr, key, all_men=False):
        self.mem, self.lp, self.key, self.all_men = mem, lair_ptr, key, all_men
        self.rows = {}
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        k = self.mem.day if self.key == 'd' else self.mem.frame
        while not self.ev.is_set():
            try:
                d1 = k()
                s = self.mem.snap(self.lp, self.all_men)
                d2 = k()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if d1 == d2 and d1 is not None:
                self.rows[d1] = (round(time.time(), 3), s)
            time.sleep(0.003)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for d in sorted(self.rows):
                t, s = self.rows[d]
                fo.write(json.dumps({self.key: d, 't': t, **s}, separators=(',', ':')) + '\n')
        return len(self.rows)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def find_lair(s):
    L = s.mem.lairs(0)
    P = None
    for i, p in L.items():
        d = s.mem.lair(p)
        if d['uc'] == 0:
            return i, p
    raise RuntimeError(f'логова игрока нет: {L}')


def setup():
    tmp = WORK / '_in' / 'setup' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(CHAIN1, tmp / 'save00.tsg')
    s = Session('x21-setup', saves=tmp)
    try:
        s.load(0)
        s.to_province()
        s.view2()
        before = set(s.mem.lairs(0))
        cons = s.console('building lamalair', 'place the building')
        s.live(f'click {NEWB[0]} {NEWB[1]}', 'sleep 1.5')
        s.shot('lair', park=(400, 560))
        new = {i: p for i, p in s.mem.lairs(0).items() if i not in before}
        log('логово:', {i: s.mem.lair(p) for i, p in new.items()}, cons)
        if not new:
            raise RuntimeError('логово не поставлено')
        s.to_realm()
        s.pause()
        sv = s.save(1)
        BASE.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(sv, BASE / 'lair.tsg')
        (BASE / 'meta.json').write_text(json.dumps({'from': str(CHAIN1.relative_to(MAIN)), 'console': cons,
                                                    'lair': sorted(new), 'day': s.mem.day()}, ensure_ascii=False, indent=1))
        shutil.copyfile(s.dir / 'game.log', BASE / 'game.log')
    finally:
        s.quit()


def run_realm(s, lp, days, path, meta):
    """Время Realm (шкала партии: сутки за кадр) на `days` суток с записью по суткам; затем пауза."""
    tr = Tracer(s.mem, lp, 'd')
    d0 = s.mem.day()
    s.unpause()
    stall, last = 0, s.mem.day()
    while s.mem.day() < d0 + days:
        stop_check()
        time.sleep(0.5)
        d = s.mem.day()
        if d == last:
            stall += 1
            if stall >= 3:
                s.live('click 277 13', f'move {REALM_PARK[0]} {REALM_PARK[1]}')   # сообщение поставило паузу — пустить
                meta['notes'].append(f'пауза на сутках {d} — пущено снова')
                stall = 0
        else:
            stall = 0
        last = d
    d1 = s.pause()
    n = tr.stop(path)
    return {'from': d0, 'to': d1, 'rows': n}


def run_province(s, lp, li, act, secs, path, meta, early=False):
    """Вход в провинцию 25 → действие → secs секунд кадров провинции с записью по кадрам → выход в Realm (пауза).
    early — опрос памяти с ДО входа (кадры входа и первые кадры провинции; иначе запись начинается через `sleep 2`)."""
    tr = Tracer(s.mem, lp, 'f', all_men=True) if early else None
    f_pre = s.mem.frame()
    s.to_province()
    tr = tr or Tracer(s.mem, lp, 'f')
    f0 = f_pre if early else s.mem.frame()
    enter_day = s.mem.day()   # после сохранения начала фазы время Realm шло до входа (окно Save снимает паузу) — сутки входа
    if act:
        act(s, li, lp, meta)
    t0 = time.time()
    while time.time() - t0 < secs:
        stop_check()
        time.sleep(0.5)
    s.shot(path.stem, park=(400, 560))
    f1 = s.mem.frame()
    n = tr.stop(path)
    s.to_realm()
    s.pause()
    return {'enterFrame': f0, 'lastFrame': f1, 'rows': n, 'enterDay': enter_day, 'early': early}


def scenario(name, plan, selap=None, base=None):
    """plan — список фаз: ('prov', действие|None, секунд) или ('realm', суток). Перед каждой фазой — сохранение
    (NN-<фаза>.tsg: состояние, с которого порт повторит фазу), в конце — end.tsg."""
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(base or BASE / 'lair.tsg', tmp / 'save00.tsg')   # base — сохранение другой записи (повтор с загрузки)
    if selap:
        selap_install(selap)
    try:
        s = Session(f'x21-{name}', saves=tmp)
    finally:
        selap_restore()   # игра прочла selap.txt при старте (до меню) — файл можно вернуть сразу
    meta = {'id': name, 'province': 25, 'phases': [], 'notes': [], 'selap': selap or {}, 'base': str(base) if base else None}
    try:
        s.load(0)
        li, lp = find_lair(s)
        meta['lair'] = li
        L0 = s.mem.lair(lp)
        meta['lairStart'] = {k: L0[k] for k in ('learnTimer', 'birthTimer', 'birthPeriod')}
        if selap and L0['birthPeriod'] != selap.get('LLAIR_LAMA_BIRTH', 100) * 86400:
            raise RuntimeError(f'selap не подействовал: {meta["lairStart"]}')
        s.pause()
        for k, ph in enumerate(plan):
            stop_check()
            sv = s.save(1)
            pre = out / f'{k:02d}-{ph[0]}.tsg'
            shutil.copyfile(sv, pre)
            rec = {'kind': ph[0], 'save': pre.name, 'day': s.mem.day(), 'frame': s.mem.frame()}
            if ph[0] == 'prov':
                act, secs = ph[1], ph[2]
                rec['act'] = act.__name__ if act else None
                rec['secs'] = secs
                rec.update(run_province(s, lp, li, act, secs, out / f'{k:02d}-prov.jsonl', meta, early=name in EARLY))
            else:
                rec['days'] = ph[1]
                rec.update(run_realm(s, lp, ph[1], out / f'{k:02d}-realm.jsonl', meta))
            meta['phases'].append(rec)
            log(name, k, rec)
            (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        sv = s.save(1)
        shutil.copyfile(sv, out / 'end.tsg')
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        s.quit()


def select_lair(s, li):
    s.live(f'click {LAIR_SEL[0]} {LAIR_SEL[1]}', 'sleep 1.2')
    sel = s.mem.u16(s.mem.u32(CURPROV_ADDR) + 0x40e74)   # выбранная постройка провинции (cVOBldPanel: curProvince + 0x40e74)
    if sel != li:
        raise RuntimeError(f'выбрана постройка {sel}, а не логово {li}')


def press(s, xy):
    """Нажатие кнопки панели: навести, кадр фокуса, нажать/отпустить (cVOAButton шлёт сообщение при нажатии)."""
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', 'down', 'sleep 0.05', 'up', 'sleep 0.6')


def act_slaves(n):
    def act(s, li, lp, meta):
        s.view2()
        select_lair(s, li)
        for _ in range(n):
            press(s, PLUS_SLAVE)
        L = s.mem.lair(lp)
        meta['notes'].append(f'после «+» раба ×{n}: назначено {L["as"]}, внутри {L["inside"]}')
        if L['as'].get(25) != n:
            raise RuntimeError(f'назначено {L["as"]}, ждали {n} рабов')
    act.__name__ = f'slaves{n}'
    return act


def act_driver(s, li, lp, meta):
    """Готовый погонщик: консоль `man lamadriver 0 1`, затем «+» погонщика в панели логова (свободный, не в здании)."""
    s.view2()
    meta['notes'].append({'console': s.console('man lamadriver 0 1', 'created')})
    select_lair(s, li)
    press(s, PLUS_DRV)
    L = s.mem.lair(lp)
    meta['notes'].append(f'после «+» погонщика: назначено {L["as"]}, внутри {L["inside"]}')
    if L['as'].get(30) != 1:
        raise RuntimeError(f'назначено {L["as"]}, ждали погонщика')


PLANS = {   # фазы: ('prov', действие, секунд) / ('realm', суток)
    'a1': [('prov', act_slaves(1), 15), ('realm', 240), ('prov', None, 15), ('realm', 1150), ('prov', None, 20),
           ('realm', 300), ('prov', None, 15)],
    'a10': [('prov', act_slaves(10), 25), ('realm', 1250), ('prov', None, 20), ('realm', 1150), ('prov', None, 20),
            ('realm', 300), ('prov', None, 15)],
    'drv': [('prov', act_driver, 15), ('realm', 1150), ('prov', None, 20), ('realm', 300), ('prov', None, 15)],
}


# Длинные прогоны (б-сценарии): кукурузы у партии chain/1 хватает на ~177 суток (✅ a1: на 177-е сутки resTotal[0] = 0 — таймер
# рождения встал), а цепочка с полными сроками — ~1100 суток. Поэтому сроки укорочены подменой selap.txt (решено без человека):
# LLAIR_LAMA_BIRTH и LAMADRIVER_LEARN_IN_DAYS = 5 — код тот же, порт гоняется с теми же параметрами (port21*.ts читают meta.selap).
SHORT = {'LLAIR_LAMA_BIRTH': 5, 'LAMADRIVER_LEARN_IN_DAYS': 5}
SELAP = {'b1': SHORT, 'b10': SHORT, 'bdrv': SHORT, 'b1r': SHORT}
# b1r: то же, что фаза 4 записи b1 (вход к полному погонщику), но с **загрузки** её сохранения — приказ «выйти» (userCmd 5,
# в .tsg не пишется) потерян: выходит ли погонщик при входе из-за приказа в памяти или из-за расстановки входа
BASES = {'b1r': WORK / 'b1' / '04-prov.tsg', 'b10e': WORK / 'b10' / '04-prov.tsg'}
# b10e: как фаза 4 записи b10 (вход к полному погонщику; место занимает лама следующего), но запись с кадра входа и все люди
# провинции: клетки расстановки отряда (FUN_081cdb20) и кто из лам первой идёт в логово (Р9)
EARLY = {'b10e'}
# bdrvb: продолжение bdrv с её сохранения перед последним входом — готовый погонщик (добавлен «+») доживает до рождения ламы
# (таймер рождения из сохранения ~100 сут; в bdrv прошло 84) и следующих (срок 5, SHORT); затем вход
BASES['bdrvb'] = WORK / 'bdrv' / '04-prov.tsg'
SELAP['bdrvb'] = SHORT
SELAP['b10e'] = SHORT
PLANS.update({
    'b1': [('prov', act_slaves(1), 15), ('realm', 12), ('prov', None, 15), ('realm', 62), ('prov', None, 25), ('realm', 22),
           ('prov', None, 15)],
    'b10': [('prov', act_slaves(10), 25), ('realm', 57), ('prov', None, 25), ('realm', 62), ('prov', None, 25), ('realm', 22),
            ('prov', None, 15)],
    'bdrv': [('prov', act_driver, 20), ('realm', 62), ('prov', None, 25), ('realm', 22), ('prov', None, 15)],
    'b1r': [('prov', None, 30), ('realm', 6), ('prov', None, 15)],
    'b10e': [('realm', 6), ('prov', None, 8)],
    'bdrvb': [('realm', 20), ('prov', None, 15)],
})


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{sha(p)}  work/47-feedback-9/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'setup':
        setup()
    elif cmd == 'run':
        for n in sys.argv[2:]:
            scenario(n, PLANS[n], SELAP.get(n), BASES.get(n))
    elif cmd == 'manifest':
        manifest()
