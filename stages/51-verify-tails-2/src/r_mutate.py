import subprocess, sys, json
# Этап 51, кусок Р: мутации правок (правка строки → vitest → возврат). Запуск из port/: python3 ../stages/51-verify-tails-2/src/r_mutate.py [M1 …]
PORT='/home/vscode/workspace/theocracy-worktrees/51-verify-tails-2/port/'
M=[
 ('M1','src/core/step.ts',"return (foe && mine) || !!missions?.keepsBattle?.(s, province);","return (foe && mine);",['tests/r51-frame.test.ts']),
 ('M2','src/core/step.ts',"if (province === DRAGON_PROVINCE && missions?.allDone?.(s, province) === false) foe = true;","",['tests/r51-frame.test.ts']),
 ('M3','src/core/step.ts',"if (province === DRAGON_PROVINCE && missions","if (province !== DRAGON_PROVINCE && missions",['tests/r51-frame.test.ts']),
 ('M4','src/core/step.ts',"missions?.allDone?.(s, province) === false) foe = true;","missions?.allDone?.(s, province) === true) foe = true;",['tests/r51-frame.test.ts']),
 ('M5','src/core/step.ts',"hostilesAtEntry(s, c.province, mods.missions)","hostilesAtEntry(s, c.province)",['tests/r51-frame.test.ts']),
 ('M6','src/missions/index.ts',"keepsBattle: (s, p) => prophecy(s) && keepsBattle(s, p),","keepsBattle: (s, p) => keepsBattle(s, p),",['tests/r51-frame.test.ts']),
 ('M7','src/missions/index.ts',"allDone: (s, p) => !prophecy(s) || allDone(s, p),","allDone: (s, p) => allDone(s, p),",['tests/r51-frame.test.ts']),
 ('M8','src/missions/index.ts',"keepsBattle: (s, p) => prophecy(s) && keepsBattle(s, p),","keepsBattle: () => false,",['tests/r51-frame.test.ts']),
 ('M9','src/combat/battle.ts',"b.hostiles = ((foes || dragonFoe) && mine) || !!hooks.allow?.keepsBattle?.();","b.hostiles = ((foes || dragonFoe) && mine);",['tests/r51-frame.test.ts']),
 ('M10','src/combat/battle.ts',"const dragonFoe = c.province === DRAGON_PROVINCE && hooks.allow?.allDone?.() === false;","const dragonFoe = false;",['tests/r51-frame.test.ts']),
 ('M11','src/combat/battle.ts',"const dragonFoe = c.province === DRAGON_PROVINCE &&","const dragonFoe = c.province !== DRAGON_PROVINCE &&",['tests/r51-frame.test.ts']),
 ('M12','src/combat/battle.ts',"b.hostiles = ((foes || dragonFoe) && mine) ||","b.hostiles = (foes || dragonFoe) ||",['tests/r51-frame.test.ts']),
 ('M13','src/combat/index.ts',"keepsBattle: () => gate.keepsBattle?.(s, p) ?? false,","keepsBattle: () => false,",['tests/r51-frame.test.ts','tests/b41-missions.test.ts']),
 ('M14','src/combat/index.ts',"allDone: () => gate.allDone?.(s, p) ?? true","allDone: () => false",['tests/r51-frame.test.ts','tests/b41-missions.test.ts','tests/late-missions.test.ts']),
 ('M15','src/registry.ts',"surrender: allowSurrender, keepsBattle, allDone })","surrender: allowSurrender, allDone })",['tests/r51-frame.test.ts','tests/b41-missions.test.ts']),
 ('M16','src/registry.ts',"surrender: allowSurrender, keepsBattle, allDone })","surrender: allowSurrender, keepsBattle })",['tests/r51-frame.test.ts','tests/b41-missions.test.ts','tests/late-missions.test.ts']),
 ('M17','src/core/step.ts',"return (foe && mine) || !!missions","return (foe || mine) || !!missions",['tests/r51-frame.test.ts']),
]
only=sys.argv[1:]
res=[]
for mid,f,old,new,tests in M:
    if only and mid not in only: continue
    p=PORT+f; src=open(p).read()
    assert src.count(old)==1,(mid,src.count(old))
    open(p,'w').write(src.replace(old,new))
    try:
        r=subprocess.run(['npx','vitest','run',*tests,'--maxWorkers=2'],cwd=PORT,capture_output=True,text=True,timeout=2400)
        out=r.stdout+r.stderr
        import re
        m=re.search(r'Tests\s+(.*)',out)
        tsc=subprocess.run(['npx','tsc','--noEmit','-p','.'],cwd=PORT,capture_output=True,text=True).returncode if r.returncode==0 else 0
        fails=[l.strip() for l in out.splitlines() if l.strip().startswith('FAIL')][:4]
        res.append((mid,'RED' if r.returncode!=0 or tsc!=0 else 'GREEN', m.group(1) if m else '', fails, 'tsc' if tsc else ''))
    finally:
        cur=open(p).read()
        if cur!=src.replace(old,new): print('!!! файл изменён снаружи во время мутации', mid, f, flush=True); open(p+'.mutbak','w').write(src)
        else: open(p,'w').write(src)
    print(res[-1],flush=True)
