"""Список мутаций сплошного прохода реализатора Т (этап 50, п. 12 — «труба») по своим правкам port/src
(src/app/pipe.ts — новый, src/app/session.ts). (id, файл, было, стало, что, быстрый набор). Каждая добавленная строка/условие/
аргумент/элемент множества: удалить, инвертировать, подменить, откатить к прежнему."""

T = 'tests/'
T_TESTS = [T + 'feedback-50-t12.test.ts', T + 'feedback-50-states.test.ts', T + 'feedback-39c-pipe.test.ts', T + 'feedback-39c-oracle.test.ts']
SETS = {
    'QT': T_TESTS,
    'FULL': T_TESTS + [T + x + '.test.ts' for x in (
        'feedback-50-n16', 'feedback-38b', 'feedback-37', 'feedback-39b', 'far-order-e2', 'keysel', 'panels-group', 'team-window',
        'team', 'panels-v1', 'economy-panels', 'app-flow', 'app-frame-version', 'tails3-far-spell', 'windows-lab', 'input-province', 'panels-special')],
    'WIDE': [T + 'feedback-3', T + 'app-', T + 'panels-', T + 'sound/', T + 'team', T + 'magic-', T + 'tails3', T + 'playthrough/play-chain'],
}

from pathlib import Path
PI, SE = 'src/app/pipe.ts', 'src/app/session.ts'
_SRC = (Path(__file__).resolve().parents[3] / 'port' / SE).read_text()
PIPE_SET = """export const PIPE_COMMANDS: ReadonlySet<string> = new Set([
  'assignMen', 'leaveBuilding', 'manLeave', 'menOrder', 'menGroup', 'formation', 'cast', 'leaveSquad',
  'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamAssemble', 'manSetStore', 'menKill',
]);"""
SEL_SET = """export const BY_SELECTION: ReadonlySet<string> = new Set([
  'manMove', 'manToBuilding', 'manAttack', 'manPickUp', 'manPatrol', 'manStop', 'manGuard', 'cast',
  'menOrder', 'menGroup', 'manSetStore', 'menKill',
]);"""
PIPE_ITEMS = ['assignMen', 'leaveBuilding', 'manLeave', 'menOrder', 'menGroup', 'formation', 'cast', 'leaveSquad',
              'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamAssemble', 'manSetStore', 'menKill']
SEL_ITEMS = ['manMove', 'manToBuilding', 'manAttack', 'manPickUp', 'manPatrol', 'manStop', 'manGuard', 'cast',
             'menOrder', 'menGroup', 'manSetStore', 'menKill']
PIPED = "export const piped = (c: Command, marked: boolean): boolean => marked || PIPE_COMMANDS.has(c.type);"
ENTER_FROM = "  if (from !== province) return [];"
ENTER_FILTER = "  return pipe.filter(c => c.type !== 'manSelect' && !BY_SELECTION.has(c.type));"
CMD = "          if (piped(a.command, a.pipe === true) && i !== null && this.openProvince() === i) { this.pipe.push(...cs); this.pipeProvince = i;"
FLUSH = "      if (due && this.pipe.length && this.openProvince() !== null) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; this.selShown = null; }\n"
REPEAT = "      if (due) this.repeatActions(shellRepeatFrame(this.shell, this.lay, this.hit()));\n"
SLIDE = "        this.shell = shellProvinceFrame(sl.state, this.frames, this.hit());\n"
OLD_REPEAT = "        this.repeatActions(shellRepeatFrame(this.shell, this.lay, this.hit())); // этап 38, М1: повтор зажатой кнопки — кадр провинции\n"
ENTER = "    this.pipe = pipeOnEnter(this.pipe, this.pipeProvince, province); // этап 50 (п. 12): остаток трубы — первому кадру входа\n"
DROP = "  private dropPipe(): void { this.pipe = []; this.pipeProvince = null; }"
LEAVE = "      case 'leaveProvince': { // этап 50 (п. 12): трубу не чистить — остаток исполнит первый кадр следующего входа (pipeOnEnter)\n"

_i, _j = _SRC.find(SLIDE), _SRC.find(REPEAT)
MOVE_A = _SRC[_i:_j + len(REPEAT)] if 0 <= _i < _j else 'НЕТ'
MOVE_B = SLIDE + OLD_REPEAT + _SRC[_i + len(SLIDE):_j] if 0 <= _i < _j else 'НЕТ'



def drop_item(block, item):
    return block.replace(f"'{item}', ", '', 1) if f"'{item}', " in block else block.replace(f", '{item}'", '', 1)


M = []
for k, it in enumerate(PIPE_ITEMS, 1):
    M.append((f'T{k:02d}', PI, PIPE_SET, drop_item(PIPE_SET, it), f'PIPE_COMMANDS без {it} (сразу ядру)', 'QT'))
for k, it in enumerate(SEL_ITEMS, len(PIPE_ITEMS) + 1):
    M.append((f'T{k:02d}', PI, SEL_SET, drop_item(SEL_SET, it), f'BY_SELECTION без {it} (при входе исполняется)', 'QT'))
n = len(M)
M += [
    (f'T{n + 1:02d}', PI, PIPED, PIPED.replace('marked || ', ''), 'piped: без пометки правой кнопки', 'QT'),
    (f'T{n + 2:02d}', PI, PIPED, PIPED.replace(' || PIPE_COMMANDS.has(c.type)', ''), 'piped: только правая кнопка (до правки)', 'QT'),
    (f'T{n + 3:02d}', PI, PIPED, PIPED.replace('marked || PIPE_COMMANDS.has(c.type)', 'true'), 'piped: всё трубой', 'QT'),
    (f'T{n + 4:02d}', PI, ENTER_FROM, '', 'вход: другая провинция — остаток не отброшен', 'QT'),
    (f'T{n + 5:02d}', PI, ENTER_FROM, ENTER_FROM.replace('!==', '==='), 'вход: условие провинции наоборот', 'QT'),
    (f'T{n + 6:02d}', PI, ENTER_FILTER, '  return [...pipe];', 'вход: приказы выделенным не отброшены', 'QT'),
    (f'T{n + 7:02d}', PI, ENTER_FILTER, '  return [];', 'вход: остаток всегда отброшен (до правки — Escape чистил)', 'QT'),
    (f'T{n + 8:02d}', PI, ENTER_FILTER, ENTER_FILTER.replace('&& !BY_SELECTION', '&& BY_SELECTION'), 'вход: фильтр наоборот', 'QT'),
    (f'T{n + 9:02d}', SE, CMD, CMD.replace(' && this.openProvince() === i', ''), 'команда: трубой и вне открытой провинции (ядро не в ней)', 'QT'),
    (f'T{n + 10:02d}', SE, CMD, CMD.replace(' && i !== null', ''), 'команда: трубой и без провинции экрана (Realm)', 'QT'),
    (f'T{n + 11:02d}', SE, CMD, CMD.replace(' this.pipeProvince = i;', ''), 'команда: провинция трубы не запомнена', 'QT'),
    (f'T{n + 12:02d}', SE, CMD, CMD.replace('a.pipe === true', 'false'), 'команда: пометка правой кнопки не передана', 'QT'),
    (f'T{n + 13:02d}', SE, FLUSH, FLUSH.replace(' && this.openProvince() !== null', ''), 'кадр: труба разбирается и при выходе в очереди', 'QT'),
    (f'T{n + 14:02d}', SE, FLUSH + "      if (due && this.shell.team)", "      if (due && this.shell.team)", 'кадр: труба не разбирается вовсе', 'QT'),
    (f'T{n + 15:02d}', SE, FLUSH + "      if (due && this.shell.team)", "      if (this.pipe.length && this.openProvince() !== null) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; this.selShown = null; }\n      if (due && this.shell.team)", 'кадр: труба разбирается и без кадра провинции', 'QT'),
    (f'T{n + 16:02d}', SE, MOVE_A, MOVE_B, 'повтор зажатых кнопок — до кадра ядра (до правки): выбор «кого» без итога прошлого кадра', 'QT'),
    (f'T{n + 17:02d}', SE, ENTER, '', 'вход: pipeOnEnter не зовётся (остаток как есть)', 'QT'),
    (f'T{n + 18:02d}', SE, DROP, "  private dropPipe(): void { }", 'новая партия: труба не чистится', 'QT'),
    (f'T{n + 19:02d}', SE, "    this.game = { state, runner };\n    this.dropPipe();\n", "    this.game = { state, runner };\n", 'загрузка: без dropPipe', 'QT'),
    (f'T{n + 20:02d}', SE, "          this.game = { state, runner };\n          this.dropPipe();\n", "          this.game = { state, runner };\n", 'Prophecy: без dropPipe', 'QT'),
    (f'T{n + 21:02d}', SE, LEAVE, LEAVE + "        this.pipe = [];\n", 'Escape чистит трубу (до правки)', 'QT'),
    # --- второй заход: выделение трубой (shell.ts selSync, session.ts selShown / shownProv, pipe.ts pipeOnEnter)
]
SH = 'src/app/shell.ts'
SELSYNC = "  actions.push({ type: 'command', command: manSelectOf(pc.playerTribe, province, b), pipe: true, was: a });"
WAS = " if (a.was && !this.selShown) this.selShown = [...a.was];"
SHOWN = "  private shownProv(c: ProvCam): ProvCam { return this.selShown ? { ...c, selectedMen: [...this.selShown], selSlots: [...this.selShown] } : c; }"
MSG = "      this.msgFrame(f0, from, work);\n"
k = len(M)
M += [
    (f'T{k + 1:02d}', SH, SELSYNC, SELSYNC.replace(', pipe: true', ''), 'выделение — мимо трубы (до второго захода)', 'QT'),
    (f'T{k + 2:02d}', SH, SELSYNC, SELSYNC.replace(', was: a', ''), 'выделение без «было» — показ сразу', 'QT'),
    (f'T{k + 3:02d}', SE, WAS, '', 'показ — не запоминается (сразу новое)', 'QT'),
    (f'T{k + 4:02d}', SE, WAS, WAS.replace(' && !this.selShown', ''), 'показ — по последнему «было» (второе изменение в кадре)', 'QT'),
    (f'T{k + 5:02d}', SE, WAS, WAS.replace('[...a.was]', '[]'), 'показ до исполнения — пусто', 'QT'),
    (f'T{k + 6:02d}', SE, FLUSH, FLUSH.replace(' this.selShown = null;', ''), 'разбор трубы не снимает показ', 'QT'),
    (f'T{k + 7:02d}', SE, "    this.selShown = null;\n", '', 'вход не снимает показ', 'QT'),
    (f'T{k + 8:02d}', SE, SHOWN, "  private shownProv(c: ProvCam): ProvCam { return c; }", 'показ — всегда новое', 'QT'),
    (f'T{k + 9:02d}', SE, "      ui: panelUi(pn, this.shownProv(c), pressedOf(this.shell.buttons)) };", "      ui: panelUi(pn, c, pressedOf(this.shell.buttons)) };", 'панель — по новому выделению', 'QT'),
    (f'T{k + 10:02d}', SE, "selected: this.shownProv(c).selectedMen, mouse", "selected: c.selectedMen, mouse", 'указатель — по новому выделению', 'QT'),
    (f'T{k + 11:02d}', SE, "selected: new Set(this.shownProv(c).selectedMen), pose", "selected: new Set(c.selectedMen), pose", 'рамки людей — по новому выделению', 'QT'),
    (f'T{k + 12:02d}', PI, ENTER_FILTER, ENTER_FILTER.replace("c.type !== 'manSelect' && ", ''), 'вход: выделение из остатка исполняется', 'QT'),
    (f'T{k + 13:02d}', SE, MSG + REPEAT, REPEAT + MSG, 'повтор кнопок — до msgFrame (подсказка портрета по неисполненному)', 'QT'),
]
