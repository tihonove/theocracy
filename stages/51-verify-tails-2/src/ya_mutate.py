import subprocess, sys, re
# Этап 51, кусок Я: мутации правок (правка строки → vitest → возврат). Запуск: python3 -I stages/51-verify-tails-2/src/ya_mutate.py [Y1 …]
PORT='/home/vscode/workspace/theocracy-worktrees/51-verify-tails-2/port/'
J=['tests/verify-51ya-jaguars.test.ts']
F=['tests/verify-51ya-fog.test.ts']
M=[
 ('Y1','src/combat/move.ts',"setInForest(fighterFor(c, m), c.g.type[menIndex(c.g, n.x, n.y)] === CELL_FOREST);","lv.rt.inForest = c.g.type[menIndex(c.g, n.x, n.y)] === CELL_FOREST ? 1 : 0;",J),
 ('Y2','src/combat/fighter.ts',"if (on && f.rt.hideTime === 0 && f.man.caste !== CASTE_MITEM) f.rt.hideTime = 1;","if (on && f.man.caste !== CASTE_MITEM) f.rt.hideTime = 1;",J),
 ('Y3','src/combat/fighter.ts',"if (on && f.rt.hideTime === 0 && f.man.caste !== CASTE_MITEM) f.rt.hideTime = 1;","if (on && f.rt.hideTime === 0) f.rt.hideTime = 1;",J),
 ('Y4','src/combat/fighter.ts',"f.rt.inForest = on ? 1 : 0;","f.rt.inForest = 1;",J),
 ('Y5','src/combat/jaguar.ts',"const vis = fogNow(p.fogLive, fogInput(","const vis = fogNow(undefined, fogInput(",F),
 ('Y6','src/core/fog.ts',"    if (prev.frame === frame) return liveVisibility(prev, inp.grid);\n","",F),
 ('Y7','src/core/fog.ts',"if (prev.frame === frame - 1) return","if (prev.frame === frame - 2) return",F),
 ('Y8','src/core/fog.ts',"if (prev && prev.base === baseKey(inp)) {","if (prev) {",F),
 ('Y9','src/core/fog.ts',"fogSync(structuredClone(prev), inp, frame, order)","fogSync(prev, inp, frame, order)",F),
 ('Y10','src/combat/jaguar.ts',"c.s.screen?.kind === 'province' && c.s.screen.province === c.province ? c.s.screen.frames","c.s.screen?.kind === 'province' ? c.s.screen.frames",F),
 ('Y11','src/combat/jaguar.ts',"c.params, c.env.playerTribe, c.buildingMask)","c.params, c.env.playerTribe)",F),
 ('Y12','src/combat/frame.ts',", buildingMask: ctx.buildingMask };"," };",F),
 ('Y13','src/missions/descr/m03.ts',"const vis = fogNow(p.fogLive, {","const vis = fogNow(undefined, {",F),
 ('Y14','src/missions/descr/m03.ts',"mask: c.ctx.buildingMask ?? (b =>","mask: (b =>",F),
 ('Y15','src/missions/descr/m03.ts',"sc.kind === 'province' && sc.province === c.prov ? sc.frames","sc.kind === 'province' ? sc.frames + 1",F),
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
        m=re.search(r'Tests\s+(.*)',out)
        fails=[l.strip() for l in out.splitlines() if l.strip().startswith(('FAIL','×'))][:4]
        res.append((mid,'RED' if r.returncode!=0 else 'GREEN', m.group(1) if m else '', fails))
    finally:
        cur=open(p).read()
        if cur!=src.replace(old,new): print('!!! файл изменён снаружи во время мутации', mid, f, flush=True); open(p+'.mutbak','w').write(src)
        else: open(p,'w').write(src)
    print(res[-1],flush=True)
