import sys, re
P='/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port/src/combat/'
src=open(P+'enter.ts').read()
a,b,out=sys.argv[1],sys.argv[2],sys.argv[3]
a=a.encode().decode('unicode_escape'); b=b.encode().decode('unicode_escape')
assert src.count(a)==1, src.count(a)
s=src.replace(a,b)
s=s.replace("from '../core/", "from '/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port/src/core/")
s=re.sub(r"from '\./", "from '"+P, s)
s=s.replace("      const q = cur.pop()!;","      const q = cur.pop()!; if (++(globalThis as any).__n > 200000) throw new Error('loop');",1)
s=s.replace("  const st = smallMapStart(g, from);\n  if (!st) return from;","  const st = smallMapStart(g, from);\n  (globalThis as any).__n = 0;\n  if (!st) return from;",1)
open(out,'w').write(s)
