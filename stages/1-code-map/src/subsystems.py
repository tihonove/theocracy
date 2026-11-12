"""Подсистемы: правила отнесения классов (первое совпадение) и пометка «входит в порт Prophecy».

Класс без совпадения получает подсистему первой базы (по иерархии RTTI); если и так нет —
ошибка (критерий 3 — ни одного класса без подсистемы).
"""
import re

# id: (название, входит в порт Prophecy: да / нет / частично, пояснение)
SUBSYSTEMS = {
    'game.flow':     ('Ход игры, режимы, оболочки (shell)', 'да',
                      'главный цикл игры, Realm/Province shell, кампания Prophecy (cScenarioCampaign)'),
    'game.realm':    ('Королевство (Realm): провинции, дороги, время, отряды', 'да', 'стратегическая карта; команды отрядов Realm cUnitCMD/cUCMD*'),
    'game.province': ('Провинция: карта, поиск пути, тактика', 'да', 'экран провинции в реальном времени'),
    'game.units':    ('Юниты (люди в провинции)', 'да', 'cMan_*, работа cJob, строй cFormationLeader'),
    'game.buildings': ('Здания', 'да', 'cBld_* (здание) и cBldReg_* (регистрация типа здания)'),
    'game.magic':    ('Магия и магические предметы', 'да', '5 сфер (Moon/Nature/Soul/Stars/Sun) + cMI_*'),
    'game.combat':   ('Бой: снаряды, битвы', 'да', ''),
    'game.ai':       ('ИИ', 'да', 'cAI*, cLookAroundInterface; основная логика — классы без RTTI (cEmpireAI, cBattleAI, cTribe), их функции в cApplication/cProvince/_other'),
    'game.diplomacy': ('Дипломатия, торговля, сообщения', 'да', ''),
    'game.missions': ('Миссии: задания Prophecy и сценарии Chronicles', 'частично',
                      'нужны: cMission, cMissionHandler, cMissionTimer(_Dragon*, _Spain*), iScenario, 12 несюжетных '
                      'cMission_* (создаёт cMissionHandler @ 08215f00 из cScenarioCampaign), cMI_Ring*, cVOMission*; '
                      'не нужны: cMission_S*/cMissionTimer_S*/cMissionHandler_S*/cScenario_N (Chronicles)'),
    'game.ui':       ('Интерфейс игры (панели, окна, кнопки)', 'да', 'наследники cVObject из движка'),
    'game.menu':     ('Главное меню, загрузка/сохранение, настройки', 'частично',
                      'нужны Prophecy/Load/сохранения; туториал, Chronicles, мультиплеер — нет'),
    'game.saves':    ('Сохранения и настройки', 'да', '.tsg, .gamesettings'),
    'game.sound':    ('Звук и музыка игры (CD-audio)', 'да', ''),
    'game.gfx':      ('Графика игры: спрайты, анимации, палитры', 'да', ''),
    'game.net':      ('Мультиплеер (игра)', 'нет', 'сетевая игра, чат, список серверов'),
    'game.demo':     ('Титры, демо, профайлер, отладка', 'нет', 'RollingDemo, титры, cProfiler'),
    'game.text':     ('Тексты и локализация игры', 'да', ''),
    'game.containers': ('Шаблоны контейнеров (экземпляры в игре)', 'да', 'tNode<…>, cCollection<…>, cAsRay<…>'),
    'engine.gfx':    ('Движок MVOS: графика (cGD, битмапы, палитры, видео)', 'да', 'заменяется Canvas/WebGL'),
    'engine.gui':    ('Движок MVOS: GUI (cVObject, cIntuition)', 'да', ''),
    'engine.sound':  ('Движок MVOS: звук (микшер, wave)', 'да', 'заменяется WebAudio'),
    'engine.input':  ('Движок MVOS: ввод (клавиатура, мышь)', 'да', ''),
    'engine.files':  ('Движок MVOS: файлы и данные (cFile, cData_*, cTextFile)', 'да', 'загрузчики форматов'),
    'engine.anim':   ('Движок MVOS: анимация FLC, ролики MPEG', 'частично', 'ролики не нужны (по желанию)'),
    'engine.net':    ('Движок MVOS: сеть (IPC, TCP/IP, IPX)', 'нет', 'нужно только мультиплееру'),
    'engine.system': ('Движок MVOS: система (память, процессы, потоки, таймеры, журнал)', 'частично',
                      'таймер/главный цикл — да; потоки, процессы, куча — заменяются средой JS'),
    'engine.console': ('Движок MVOS: консоль разработчика', 'нет', 'отладка; для сверки с эталоном'),
    'engine.math':   ('Движок MVOS: геометрия и числа (tPoint, cRectangle, DOUBLE)', 'да', ''),
    'engine.containers': ('Движок MVOS: контейнеры (tNode, tList, cMemBlock)', 'да', ''),
    'engine.plugin': ('Драйверы MVOS (плагины libmvos_*_x: X11 видео, клавиатура, мышь)', 'нет',
                      'заменяются браузером'),
    'runtime':       ('Рантайм C++ (libgcc: type_info, исключения)', 'нет', 'не переносится'),
}

# Пограничные классы, разобранные по коду вручную (кусок B2): имя -> (подсистема, почему). Важнее правил.
GAME_EXPLICIT = {
    'cTown': ('game.realm', 'база cCross: город на карте Realm'),
    'cState': ('game.text', 'история переходов справки, создаётся только в cVOMainFrame'),
    'cVOMainFrame': ('game.text', 'окно справки (data/help/config/)'),
    'cScrollTextVO': ('game.text', 'прокручиваемый текст: заставка и тексты миссий Prophecy'),
    'cGetError': ('game.net', 'база cNetGUICallbackObject, создаётся в cNetGame'),
    'cEnterPosition': ('game.province', 'точки входа в провинцию (разбор .map, cTown)'),
    'cLeavePosition': ('game.province', 'точки выхода, создаются кодом зданий'),
    'cRocket': ('game.combat', 'снаряд cMan_Dragonkiller (база cMissile)'),
    'cDragonBall': ('game.combat', 'атака cDragon'),
    'cDragonSplash': ('game.combat', 'атака cDragon'),
    'cAnimUFO': ('game.combat', 'анимированный снаряд cBullet'),
    'cAIPricesPanel': ('game.province', 'панель цен провинции (UI), создаётся в cBigMap'),
    'cStopper': ('game.demo', 'секундомер профайлера (команда prof)'),
    'cStopperNode': ('game.demo', 'секундомер профайлера (команда prof)'),
    'cCheckPoint': ('game.ai', 'точка маршрута ИИ (FUN_0805cb70, «AI route not found»)'),
    'cSndNot': ('game.gfx', 'звуковая метка анимации cAnimPlayer'),
    'cDipJewelBox': ('game.diplomacy', 'выкуп драгоценностями в дипломатии'),
    'cVOJewel': ('game.ui', 'счётчик драгоценностей на экране'),
    'cVOJewelAmount': ('game.ui', 'счётчик драгоценностей на экране'),
    'cAsylum': ('game.units', 'узел списка людей'),
    'cMagicPosition': ('game.missions', 'сценарий 6 Chronicles'),
    'cWallDestruct': ('game.missions', 'разрушение сюжетной стены: cMission_TheWall, cMission_WallChecker'),
    'cManaSlider': ('game.net', 'настройка сетевой игры'),
}

# (regex по имени класса, подсистема) — для theocracy.real
GAME_RULES = [
    (r'^(__\w+_type_info|type_info|bad_\w+|exception)$', 'runtime'),
    (r'^(tNode|tHNode|cCollection|cAsRay|tMemBlock|tList|taList|tPoint)<', 'game.containers'),
    (r'^(cNode|cHNode|cMemBlock_?|cDimension|tPoint)$', 'game.containers'),
    (r'^(cScenarioCampaign|cGameCallbackObject|cTask_?|cProvinceShell|cRealmShell|cWorldData_\w+)$',
     'game.flow'),
    (r'^(cMission|cScenario_|iScenario|iMissionHandler|cMissionHandler|cMissionTimer|cBaseScenarioVO|'
     r'cVOMission|cVOScenarioLegend|cCheckPoint|cMI_RingPiece|cMI_RingTogether)', 'game.missions'),
    (r'^(cNet|cChat|cJoinedPlayers|cServerListItem|cTCPIPSelect|cVOConnSelect|cVOSetMultiGame|'
     r'cVOGetName|cMapSelector|cGetError$)', 'game.net'),
    (r'^(cSpell|cMI_|cMagicItem|cMagicPosition|cMitemObj|cManaSlider|cVOManaJug|cVOSpellPanel|'
     r'cVOMagicItem|cUFO|cAnimUFO|cLightningUFO|cDragonBall|cDragonSplash|cPaletteSpell|cVOJewel|'
     r'cDipJewelBox|cAsylum)', 'game.magic'),
    (r'^(cBullet|cArrow|cSpear|cMissile|cRocket|cHeroArrow|cHeroSpear|cVOBattle)', 'game.combat'),
    (r'^(cAI|cEnemy|cInferior|cStopper|cLookAroundInterface|cNeighbourNode)', 'game.ai'),
    (r'^(cDip|cVODiplomacy|cTrade|cLetter|cNewLetterMsg|cMsg|cProvMsg|cUnitMsg|cWarningMsg|'
     r'cVOMsgBar|cVOProvMsgBar|cMessageBar|cMessageHistory|cVOMessage|cSndNot|cUnitReq|cUnitCMDReq)',
     'game.diplomacy'),
    (r'^(cBld|cBuilding|c\w+Building$|cRoadBld|cVOBld|cVOBuilding|cTent)', 'game.buildings'),
    (r'^(cMan|caSprMan|cSprMan|cNewMan|cWorker|cJob|cCreature|cHero$|cDragon$|cBird$|'
     r'cSelectedUnits|cVOMan|cVOSelected|cFormationLeader|cVOFormationPanel|cVOLittleManCounter|'
     r'cVOLamaDriverPanel|cVOLamaPanel|cVOEducation|cUnitMenu|cVOCommandPanel|cVOCharPanel|cVOHead$|'
     r'cVOTribeButton|cVOBirthPanel|cPunt)', 'game.units'),
    (r'^(cRealm|cRoad|cCross|cTown$|cUnitCMD|cUCMD|cProvince$|cI_Province|cVODate|cVOTime|cTomyTime|cDayTime|cVOProvince$|'
     r'cBigMap|cRealRadarVO)', 'game.realm'),
    (r'^(cEnterPosition|cLeavePosition|cMap|cFullMap|cDistanceMap|cRouteSearch|cMarchPoint|cManMatrix|cRadarVO|cVOProvinceMap|'
     r'cVOProvExit|cScrollDest|cScrollSource|cVOBitmapProvinf|cProvBitmap|cPaletteProv|cVOFood|cVOStore|'
     r'cVOStat|cPricesPanel|cVOResourceHelp|cVOJobWindow)', 'game.province'),
    (r'^(cCDPlayer|cCDTrackREF|cSample|cSoundServerChannel|cVOCDRequester|cCDOKButton|cData_Sample)$|'
     r'^cVOCDRequester', 'game.sound'),
    (r'^(cSaveObj|cGameSettings|cVOLoadSaveReq)$', 'game.saves'),
    (r'^(cVOPrimaryMenu|cOptionsPanel|cPausePanel|cVOExit|cVOResumeButt|cConfirmVO|cExitButton|cVOExitButton)',
     'game.menu'),
    (r'^(cCreditBitmap|cRDFrameCounter|cRDTextWindow|cProfiler)$', 'game.demo'),
    (r'^(cLocaleEntry|cTextLocaleEntry|cText|cScrollTextVO$|cState$|cVOMainFrame$|cVOText|cVOFullText|cTextWrapperLine|cEditRow|cVOInputString|'
     r'cVOHelp|cVOTHHelpBar|cVOTopicFrame|cHighLightTextSwitchNode|cVOHighLightTextSwitch|cVOLink|cVOLabel)',
     'game.text'),
    (r'^(cSprite|cSpr|cBitmap|cAnimBitmap|cAnimPlayer|cPalette|cData_|cMapAnim|cMapBitmap|cMapCache|'
     r'cChangeColor|cDialogCloud|cVOOPBitmap|cVOMainBitmap|cVOBitmapAMask|cVOTextBitmap)', 'game.gfx'),
    (r'^(cVO|c\w*Button$|cDButton|c1NumberVO|c2NumberVO|cTextBox|cScrollWindow|cMasterVO|cVObject|'
     r'cViewedSlider|cEditRow|cProcess|cStream|cFile|cTextFile|cDirectory)', 'game.ui'),
]

# для libmvos.so и плагинов
ENGINE_RULES = [
    (r'^(__\w+_type_info|type_info|bad_\w+|exception)$', 'runtime'),
    (r'^(sFLC_|sMVOSANIMHeader)', 'engine.anim'),
    (r'^(sRiff|cAO$|cVolume|cCD_Linux$|cVCD$)', 'engine.sound'),
    (r'^(LastChance_|sSPR1$|sTER1$|sRawPicHeader$|sBMPHeader|sMCoord$|sVModeInfo$)', 'engine.gfx'),
    (r'^(sVOMessage$|cLineEditor$|cEditRow$)', 'engine.gui'),
    (r'^(cKeySequence)$', 'engine.input'),
    (r'^(cHeapBlock|cMemBlockPTR|cArray)\b', 'engine.containers'),
    (r'^(DEC|HEX|cConvert|cStdConv|cOldString|cProcIniFile)$', 'engine.files'),
    (r'^(cMemoryPipe|cMsgCenter|cMsgReceiver|cMsgSender|cSyncSystem|cLibrary|cLib[A-Z]\w*|cLinuxTimer|cDayTime)$',
     'engine.system'),
    (r'^(cConsole|cVOConsole|cConsoleVO|cConsoleShell)', 'engine.console'),
    (r'^(tNode|tHNode|tList|taList|tMemBlock|tStack|tQueue|tArray|tHash)<|'
     r'^(cNode|cHNode|cList|cMemBlock_?|cSystemMemory|cHeap|cMemPool|cLink|cHList)$', 'engine.containers'),
    (r'^(tPoint|tRect|tDimension)<|^(cRectangle|cDimension|DOUBLE|cRandom|cMath\w*|cFixed|cCRC\w*)$',
     'engine.math'),
    (r'^(cIPC|cPipe|cSocket|cNet|cTCP|cIPX|cServer|cClient)', 'engine.net'),
    (r'^(cFLC|cAnim|cMPEG|cMovie|cSMPEG|cData_AnimBitmap|cSharedData_AnimBitmap|cSprAnim)', 'engine.anim'),
    (r'^(cSound|cMixer|sWave|cWave|cSample|cData_Sample|cMusic|cCDAudio|cCD$|cAudio|cDSP)', 'engine.sound'),
    (r'^(sInput|cKeyboard|cMouse|cPointer|cInput|cJoystick|cIntuitionInput|eKey)', 'engine.input'),
    (r'^(cVO|cVObject|cIntuition|cMasterVO|cShell|cScreen$|cGadget|cMenu|cRequester|cFiler|cVOFiler)',
     'engine.gui'),
    (r'^(cGD|cBitmap|cPalette|cColor|cVVC|cVMode|cVideo|cFont|cData_Font|cData_Bitmap|cData_Palette|'
     r'cSharedData_Bitmap|cSprite|cSpr|cScreen|cDisplay|cBlitter|cLFB|cZBuffer|cGlyph|cImage)', 'engine.gfx'),
    (r'^(cFile|cTextFile|cDirectory|cDirent|cData|cSharedData|cFileSystem|cCompatibilityFileSystem|'
     r'cStream|cEnv|cConfig|cFFilter|cResource|cPack|cArchive|CHAR|cPath|cString|cLocale|cTextData)',
     'engine.files'),
    (r'^(cProcess|cThread|cSemaphore|cMutex|cTimer|cVTimer|cTimerSystem|cEvent|cSystem|cApplication|'
     r'Log|cLog|cTask|cSignal|cModule|cDynLib|cError|cException|cProfiler|cClock|cTime)', 'engine.system'),
]


def classify(name, binary, bases_of):
    """-> (подсистема, способ). bases_of(name) -> список баз (имена)."""
    if binary.startswith('libmvos_'):
        rules = [(r'^(__\w+_type_info|type_info|bad_\w+|exception)$', 'runtime')]
        default = 'engine.plugin'
    elif binary.startswith('libmvos'):
        rules, default = ENGINE_RULES, None
    else:
        rules, default = GAME_RULES, None
        if name in GAME_EXPLICIT:
            return GAME_EXPLICIT[name][0], 'вручную'
    for rx, sub in rules:
        if re.search(rx, name):
            return sub, 'имя'
    seen = set()
    todo = list(bases_of(name))
    while todo:
        b = todo.pop(0)
        if b in seen:
            continue
        seen.add(b)
        for rx, sub in rules:
            if re.search(rx, b):
                return sub, f'база {b}'
        todo.extend(bases_of(b))
    if default:
        return default, 'бинарник'
    return None, None
