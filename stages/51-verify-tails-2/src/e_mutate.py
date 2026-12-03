import subprocess, sys, json
# Этап 51, кусок Э: мутации правок (правка строки → vitest → возврат). Запуск из port/: python3 ../stages/51-verify-tails-2/src/e_mutate.py [M1 …]
PORT='/home/vscode/workspace/theocracy-worktrees/51-verify-tails-2/port/'
M=[
 ('E1', 'src/realm/province.ts', '  if (ops?.transferTribeMen) ops.transferTribeMen(from, to, chain);', '  if (false) ops?.transferTribeMen?.(from, to, chain);', ['tests/verify-51e-emulate.test.ts']),
 ('E2', 'src/realm/province.ts', 'const ops = closed ? null : ctx.battleOps?.(s, prov);\n  if (ops?.transferTribeMen)', 'const ops = ctx.battleOps?.(s, prov);\n  if (ops?.transferTribeMen)', ['tests/verify-51e-emulate.test.ts']),
 ('E3', 'src/realm/province.ts', 'ops.transferTribeMen(from, to, chain);', 'ops.transferTribeMen(from, to, true);', ['tests/verify-51e-emulate.test.ts']),
 ('E4', 'src/combat/tactics-ops.ts', 'transferTribeMen: (from: number, to: number, chain: boolean) => transferTribe(c, from, to, chain),', 'transferTribeMen: (from: number, to: number) => transferTribe(c, from, to, false),', ['tests/verify-51e-emulate.test.ts']),
 ('E5', 'src/combat/tactics-ops.ts', '    transferTribeMen: (from: number, to: number, chain: boolean) => transferTribe(c, from, to, chain),\n', '', ['tests/verify-51e-emulate.test.ts']),
 ('E6', 'src/realm/autobattle.ts', 'const CHAIN = true;', 'const CHAIN = false;', ['tests/verify-51e-emulate.test.ts', 'tests/verify-41d-units.test.ts', 'tests/verify-41m-realm.test.ts']),
 ('E7', 'src/realm/autobattle.ts', 'if (t !== player) transferTribeFlag(s, prov, t, player, rc.ctx, CHAIN);', 'if (t !== player) transferTribeFlag(s, prov, t, player, rc.ctx, false);', ['tests/verify-51e-emulate.test.ts', 'tests/verify-41d-units.test.ts', 'tests/verify-41m-realm.test.ts']),
 ('E8', 'src/realm/autobattle.ts', '    transferTribeFlag(s, prov, player, w, rc.ctx, CHAIN);\n    changeOwner', '    transferTribeFlag(s, prov, player, w, rc.ctx, false);\n    changeOwner', ['tests/verify-51e-emulate.test.ts', 'tests/verify-41d-units.test.ts', 'tests/verify-41m-realm.test.ts']),
 ('E9', 'src/realm/autobattle.ts', 'changeOwner(s, prov, player, rc.ctx, rc.dirty, CHAIN);', 'changeOwner(s, prov, player, rc.ctx, rc.dirty);', ['tests/verify-51e-emulate.test.ts', 'tests/verify-41d-units.test.ts', 'tests/verify-41m-realm.test.ts']),
 ('E10', 'src/realm/autobattle.ts', '    changeOwner(s, prov, w, rc.ctx, rc.dirty, CHAIN);\n  }\n  //', '    changeOwner(s, prov, w, rc.ctx, rc.dirty);\n  }\n  //', ['tests/verify-51e-emulate.test.ts', 'tests/verify-41d-units.test.ts', 'tests/verify-41m-realm.test.ts']),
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
