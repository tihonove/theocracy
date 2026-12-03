# Откаты правки 4d4a32c9 (part-fix-e2e.md): из port/ — python3 ../stages/51-verify-tails-2/src/fix_e2e_mutate.py <тесты vitest>; ONLY=M1,M5 — выборочно.
import subprocess, sys, shutil
muts = [
 ("M1", "src/realm/autobattle.ts", "  endFlag(s, prov, rc.ctx); // +0x40aad := 1 (конец Province_EmulatedBattle)\n", ""),
 ("M2", "src/realm/autobattle.ts", "  endFlag(s, prov, rc.ctx); // +0x40aad := 1 (конец Province_EmulatedEscape)\n", ""),
 ("M3", "src/combat/frame.ts", "    battleLeaveEarly(c);", "    void battleLeaveEarly;"),
 ("M4", "src/combat/tactics-ops.ts", "    endFlag: () => battleEndFlag(c),", "    endFlag: () => { void battleEndFlag; },"),
 ("M5", "src/combat/battle.ts", "  if (b.ending || !b.situation) return;", "  if (b.ending) return;"),
 ("M6", "src/combat/battle.ts", "  if (b.ending || !b.situation) return;", "  if (!b.situation) return;"),
 ("M7", "src/realm/autobattle.ts", "  if (s.screen.kind !== 'province' || s.screen.province !== prov) return;\n  ctx.battleOps", "  ctx.battleOps"),
 ("M8", "src/combat/battle.ts", "  recountOwner(c);\n  let mine", "  let mine"),
]
tests = sys.argv[1:]
import os
sel=os.environ.get('ONLY','').split(',')
for name, f, a, b in muts:
    if sel != [''] and name not in sel: continue
    src = open(f).read(); assert a in src, name
    open(f, 'w').write(src.replace(a, b, 1))
    try:
        r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], capture_output=True, text=True, timeout=1500)
        out = r.stdout + r.stderr
        import re
        m = re.search(r'Tests\s+(.*)', out)
        fails = sorted(set(re.findall(r'FAIL\s+(\S+) > (.*?)(?: \d+ms)?$', out, re.M)))
        print(name, f, '->', m.group(1) if m else '?', '|', '; '.join(x[0] + ' > ' + x[1][:90] for x in fails[:6]), flush=True)
    finally:
        open(f, 'w').write(src)
