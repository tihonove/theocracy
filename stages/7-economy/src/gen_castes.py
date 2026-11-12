#!/usr/bin/env python3
"""Таблица свойств каст cCasteProperties из бинарника theocracy.real → port/src/core/castes.gen.ts.

Запуск: python3 stages/7-economy/src/gen_castes.py  (из корня репозитория; нужны бинарник этапа 0 и objdump этапа 4).
Откуда (📖, этап 7, кусок В1):
  • PTR_DAT_084c9ee0[42] (.data) → запись E (.bss); свойства P = E − 0x3c заполняет статический инициализатор каждого
    класса cMan_* (inline-копия CasteProperties_Init 0x80ae470): +0 каста, +1 int[4] новичок (HP, ST, ATT, DEF),
    +0x11 int[4] ветеран, +0x24 сфера, +0x28 мана за жертву, +0x2c мана за жертву на 1000 опыта, +0x30 обзор,
    +0x34 byte скорость (≤ 250), +0x35 byte[5] сопротивления. Значения — блоки .data по 13 int на касту (не selap),
    находятся трассировкой инициализаторов по objdump (сравнение скорости `cmpl $0xfa`, два вызова 0x80b7b90).
  • касты 9, 11, 12 — нет; каста 5 (cMitemObj, 0x8243386) — константы: всё 1, обзор 5, скорость 0, сфера 5.
  • CAP (предел максимумов HP, ST, ATT, DEF) — .data 0x84c861d…0x84c8629; MAX_XP — 0x84c8639 (Man_RecalcStats 0x80937f0).
  • IS_LEADER_CASTE — .data 0x84c7740, 42 байта (FUN_081d7c50: лидер — в отряды, иначе — в одиночки).
Файл адреса → смещение: .data VA 0x84c7580 ↔ файл 0x47e580.
"""

import struct, re, sys, glob, os
B='/home/vscode/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real'
OBJ='/home/vscode/workspace/theocracy/work/4-balance/theocracy.real.objdump'
RD='/home/vscode/workspace/theocracy/work/4-balance/readable/theocracy.real'
d=open(B,'rb').read()
DATA_VA,DATA_OFF,DATA_SZ=0x84c7580,0x47e580,0xbd4c   # .data: file off = va-0x84c7580+0x47e580
def rd(va,n=4):
    assert DATA_VA<=va<DATA_VA+DATA_SZ, hex(va)
    o=va-DATA_VA+DATA_OFF
    return struct.unpack_from('<i' if n==4 else '<B',d,o)[0]
tbl=[struct.unpack_from('<I',d,0x84c9ee0-DATA_VA+DATA_OFF+4*i)[0] for i in range(42)]
# class names by props address
names={}
for f in glob.glob(RD+'/cMan_*.c'):
    for m in re.finditer(r'::c\w+\(this,&DAT_([0-9a-f]{8}),param_2',open(f,errors='replace').read()):
        names[int(m.group(1),16)]=os.path.basename(f)[:-2]
lines=open(OBJ).read().splitlines()
ins=[]
for l in lines:
    m=re.match(r'\s*([0-9a-f]+):\t(\S+)\s*(.*)',l)
    if m: ins.append((int(m.group(1),16),m.group(2),re.sub(r'\s*<.*','',m.group(3))))
idx={a:i for i,(a,_,_) in enumerate(ins)}
def val(src,regs,frame):
    if src.startswith('$'): return ('imm',int(src[1:],16))
    if re.fullmatch(r'0x[0-9a-f]+',src): return ('mem',int(src,16))
    if src.startswith('%'): return regs.get({'al':'eax','bl':'ebx','cl':'ecx','dl':'edx'}.get(src[1:],src[1:]))
    m=re.fullmatch(r'(-?0x[0-9a-f]+)\(%ebp\)',src)
    if m: return frame.get(int(m.group(1),16))
    return None
res={}
for i,(a,op,arg) in enumerate(ins):
    if op=='cmpl' and arg.startswith('$0xfa,') and a!=0x80ae4ba:
        j=i
        while not (ins[j][1]=='call' and ins[j][2]=='80b7b90'): j-=1
        j-=1
        while not (ins[j][1]=='call' and ins[j][2]=='80b7b90'): j-=1
        j-=25
        regs={};frame={};stack=[];vecs=[];out={}
        for k in range(j,i+25):
            a2,op2,arg2=ins[k]
            if op2=='push':
                stack.append(val(arg2,regs,frame))
            elif op2=='call' and arg2=='80b7b90':
                vecs.append([stack[-2],stack[-3],stack[-4],stack[-5]]); stack=[]
            elif op2 in('mov','movb','movl'):
                s,t=arg2.split(',')
                v=val(s,regs,frame)
                if t.startswith('%'):
                    r=t[1:]; r={'al':'eax','bl':'ebx','cl':'ecx','dl':'edx'}.get(r,r); regs[r]=v
                elif re.fullmatch(r'0x[0-9a-f]+',t):
                    out[int(t,16)]=v
                elif '(%ebp)' in t: frame[int(t.split('(')[0],16)]=v
                elif '(%eax)' in t and t.startswith('0x'):  # resist loop
                    out[int(t.split('(')[0],16)]=v
            if op2=='ret': break
        cb=[x for x in out if out[x] and out[x][0]=='imm' and 0x8660000<x<0x8670000 and (x+0x3c) in tbl]
        P=cb[0] if cb else None
        if P is None: print('?? site',hex(a)); continue
        def g(v,n=4):
            if v is None: print("None at",hex(a)); return -999
            return v[1] if v[0]=="imm" else rd(v[1],n)
        sp=frame.get(-0x2c)
        res[P]=dict(caste=out[P][1],nov=[g(x) for x in vecs[0]],vet=[g(x) for x in vecs[1]],
            sphere=g(out[P+0x24]),mana=g(out[P+0x28]),mana1000=g(out[P+0x2c]),
            vision=g(regs.get('vis') or frame.get(-0x25),1) if frame.get(-0x25) else None,
            speed=g(sp) if sp else None, resist=g(out[P+0x35],1) if P+0x35 in out else g(frame.get(-0x2d),1),
            src=hex(sp[1]) if sp and sp[0]=='mem' else 'imm', site=hex(a))
if False: print('c  class                 novice(HP,ST,ATT,DEF)    veteran(HP,ST,ATT,DEF)   sph mana m/1000 vis spd res  data-block  site')
for c,E in enumerate(tbl):
    if not E: print(f'{c:2d} (null)'); continue
    P=E-0x3c; r=res.get(P)
    if not r: print(f'{c:2d} {names.get(P,"?"):20s} P={P:#x} not parsed (uses 0x80ae470?)'); continue
    assert r['caste']==c,(c,r['caste'])
    print(f"{c:2d} {names.get(P,'?'):20s} {str(r['nov']):24s} {str(r['vet']):24s} {r['sphere']:3d} {r['mana']:4d} {r['mana1000']:6d} {r['vision']:3d} {r['speed']:3d} {r['resist']:3d}  {r['src']}  {r['site']}")
import json, os
tab={}
for c,E in enumerate(tbl):
    if not E: continue
    r=res.get(E-0x3c)
    if r: tab[c]=r
tab[5]=dict(nov=[1,1,1,1],vet=[1,1,1,1],sphere=5,mana=0,mana1000=0,vision=5,speed=0,resist=0)
cap=[rd(0x84c861d+4*i) for i in range(4)]
maxxp=rd(0x84c8639)
leader=list(d[0x84c7740-DATA_VA+DATA_OFF:][:42])
out=['// СГЕНЕРИРОВАНО stages/7-economy/src/gen_castes.py из бинарника theocracy.real (не selap: .data и статические',
     '// инициализаторы классов cMan_*). Не править руками. Что откуда — в docstring скрипта.','',
     '/** Свойства касты cCasteProperties (PTR_DAT_084c9ee0[каста] − 0x3c). */',
     'export interface CasteProps {',
     '  /** +1 новичок и +0x11 ветеран: HP, ST, ATT, DEF. */',
     '  novice: readonly number[]; veteran: readonly number[];',
     '  /** +0x24 сфера (5 — нет), +0x28 мана за жертву, +0x2c мана за жертву на 1000 опыта, +0x30 обзор, +0x34 скорость, +0x35 сопротивления. */',
     '  sphere: number; mana: number; mana1000: number; vision: number; speed: number; resist: number;','}','',
     '/** По касте 0…41; null — касты нет (9, 11, 12). */',
     'export const CASTE_PROPS: readonly (CasteProps | null)[] = [']
for c in range(42):
    r=tab.get(c)
    if not r: out.append(f'  null, // {c}'); continue
    out.append(f"  {{ novice: {r['nov']}, veteran: {r['vet']}, sphere: {r['sphere']}, mana: {r['mana']}, mana1000: {r['mana1000']}, vision: {r['vision']}, speed: {r['speed']}, resist: {r['resist']} }}, // {c} {names.get(tbl[c]-0x3c,'cMitemObj') if tbl[c] else ''}")
out+=['];','','/** Предел максимумов HP, ST, ATT, DEF (.data 0x84c861d…, Man_RecalcStats 0x80937f0). */',
      f'export const STAT_CAP: readonly number[] = {cap};',
      '/** Опыт ветерана (.data 0x84c8639). */', f'export const MAX_XP = {maxxp};',
      '/** Лидерская каста (IS_LEADER_CASTE .data 0x84c7740). */',
      f'export const IS_LEADER_CASTE: readonly boolean[] = [{", ".join("true" if x else "false" for x in leader)}];','']
root=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'))
p=os.path.join(root,'port/src/core/castes.gen.ts')
open(p,'w').write('\n'.join(out))
print('записано',p)
