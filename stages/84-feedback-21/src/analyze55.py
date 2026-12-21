#!/usr/bin/env python3
"""Этап 84: разбор кадров записи oracle55 — рамка наведённого (цвет 49,48,255 = 0xff3030) и блок панели (0x280..0x31f, 0x1e..0xa6).
  python3 -I stages/84-feedback-21/src/analyze55.py   # → work/84-feedback-21/oracle55/analysis.txt
"""
import sys, zlib, struct
from pathlib import Path
WORK = Path.home() / 'workspace/theocracy/work/84-feedback-21/oracle55'
BLUE = (49, 48, 255)
import sys, zlib, struct
def png(p):
    d=open(p,'rb').read(); i=8; idat=b''
    while i<len(d):
        n=struct.unpack('>I',d[i:i+4])[0]; t=d[i+4:i+8]; c=d[i+8:i+8+n]
        if t==b'IHDR': w,h,bd,ct=struct.unpack('>IIBB',c[:10])
        if t==b'IDAT': idat+=c
        i+=12+n
    raw=zlib.decompress(idat); bpp={2:3,6:4}[ct]; st=w*bpp; out=[]; prev=bytearray(st); p=0
    for y in range(h):
        f=raw[p]; line=bytearray(raw[p+1:p+1+st]); p+=1+st
        for x in range(st):
            a=line[x-bpp] if x>=bpp else 0; b=prev[x]; c=prev[x-bpp] if x>=bpp else 0
            if f==1: line[x]=(line[x]+a)&255
            elif f==2: line[x]=(line[x]+b)&255
            elif f==3: line[x]=(line[x]+((a+b)>>1))&255
            elif f==4:
                pa=abs(b-c);pb=abs(a-c);pc=abs(a+b-2*c)
                line[x]=(line[x]+(a if pa<=pb and pa<=pc else b if pb<=pc else c))&255
        out.append(line); prev=line
    return w,h,bpp,out

def analyze(p, ref):
    w, h, bpp, o = png(p)
    pts = [(x, y) for y in range(30, 576) for x in range(800) if (o[y][x*bpp], o[y][x*bpp+1], o[y][x*bpp+2]) == BLUE]
    box = f'{min(x for x,_ in pts)},{min(y for _,y in pts)}..{max(x for x,_ in pts)},{max(y for _,y in pts)} ({len(pts)} пикс.)' if pts else '-'
    blk = '-'
    if ref:
        n = sum(1 for y in range(0x1e, 0x1e + 0x89) for x in range(0x280, 0x320) if o[y][x*bpp:x*bpp+3] != ref[y][x*bpp:x*bpp+3])
        blk = f'{n} пикс. отлич. от A1p'
    return box, blk

ref = None
if (WORK / 'A1p-panel-parked.png').exists():
    ref = png(WORK / 'A1p-panel-parked.png')[3]
out = []
for p in sorted(WORK.glob('*.png')):
    box, blk = analyze(p, ref)
    out.append(f'{p.stem}\tрамка {box}\tблок {blk}')
(WORK / 'analysis.txt').write_text('\n'.join(out) + '\n')
print('\n'.join(out))
