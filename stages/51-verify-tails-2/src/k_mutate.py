import subprocess, sys, re
# Этап 51, кусок К: мутации правок (правка строки → vitest → возврат). Запуск из port/: python3 -I ../stages/51-verify-tails-2/src/k_mutate.py [K1 …]
# tsc не гоняется: красный tsc соседнего куска (core/fog.ts в работе) дал бы ложный RED; мутации ниже типы не ломают.
PORT='/home/vscode/workspace/theocracy-worktrees/51-verify-tails-2/port/'
W=['tests/verify-51k-wall.test.ts']
G=['tests/verify-51k-ghost.test.ts']
M=[
 ('K1','src/missions/descr/m11.ts',"if (u.counter < WALL_UFO_FRAMES - 1) u.counter++;","if (u.counter < WALL_UFO_FRAMES) u.counter++;",W),
 ('K2','src/missions/descr/m11.ts',"if (u.counter < WALL_UFO_FRAMES - 1) u.counter++;\n  else p.wallUfo = null;","if (u.counter < WALL_FIRE_COUNTER) u.counter++;\n  else p.wallUfo = null;",W),
 ('K3','src/missions/descr/m11.ts',"export const WALL_UFO_FRAMES = 32;","export const WALL_UFO_FRAMES = 31;",W),
 ('K4','src/missions/descr/m11.ts',"export const WALL_UFO_AT = { x: 0xecf, y: 0xb21 };","export const WALL_UFO_AT = { x: 0xecf, y: 0xb20 };",W),
 ('K5','src/missions/descr/m11.ts',"if (u.counter === WALL_FIRE_COUNTER) wallDown(c, prov, true);","if (u.counter === WALL_FIRE_COUNTER + 1) wallDown(c, prov, true);",W),
 ('K6','src/missions/descr/m11.ts',"  c.ctx.emit({ type: 'wallUfoCreated', province: c.prov });\n","",W),
 ('K7','src/missions/descr/m11.ts',"  if (p) delete p.wallUfo;","",['tests/verify-51k-lab.test.ts','tests/b41-missions.test.ts','tests/late-missions.test.ts']),
 ('K8','src/app/wall-view.ts',"mode: 'add' }]","mode: 'key' }]",W),
 ('K9','src/app/wall-view.ts',"frame: u.counter,","frame: 0,",W),
 ('K10','src/app/magic-view.ts',"  out.push(...wallSprites(p));","",W),
 ('K11','src/app/combat-view.ts',"  for (const f of wallFiles()) s.add(f);","",W),
 ('K12','src/sound/index.ts',"case 'wallUfoCreated': byCall('wallDestroyed'); break;","case 'wallUfoCreated': break;",W+['tests/sound/lab.test.ts']),
 ('K13','src/sound/index.ts',"if (!e.animated) byCall('wallDestroyed');","byCall('wallDestroyed');",W),
 ('K14','src/app/panels/input.ts',"type === TENT ? 0 : 2;","type === TENT ? 0 : 0;",G+['tests/verify-51k-lab.test.ts']),
 ('K15','src/app/panels/input.ts',"type === TENT ? 0 : 2;","type === TENT ? 2 : 2;",['tests/tent-frames.test.ts','tests/tent-lab.test.ts']),
 ('K16','src/view/province/buildings.ts',"gfx.sets[0][(g.stage ?? 0) * 2 + (far ? 1 : 0)]","gfx.sets[0][far ? 1 : 0]",G),
 ('K17','src/app/session.ts',"=== 0, stage: ghostStage(pn.placing) };","=== 0 };",G),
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
