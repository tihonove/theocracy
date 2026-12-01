#!/usr/bin/env python3
"""П. 13: у кого после входа mode 6/13 сменился в кадрах 1…10 и (номер + кадр) & 3 — ворота cMan::Process 0x80a0c60.
  gate_check.py <trace.jsonl>…  (трассы ProvTracer этапа 39, напр. work/39-province-enter/a/s3/trace.jsonl)"""
import json,sys
for path in sys.argv[1:]:
    prev={}; seen=set(); frames=[]
    for line in open(path):
        r=json.loads(line)
        if 'men' not in r: continue
        f=r['f']; frames.append(f)
        if f>10: break
        for k,m in r['men'].items():
            p=prev.get(k); prev[k]=m
            if f==0 or not p or k in seen: continue
            if p['mode']==6 and p['status']==13 and (m['mode'],m['status'])!=(6,13):
                seen.add(k)
                print(path.split('/')[-2], k, m['caste'], 'кадр',f, 'mode/status',m['mode'],m['status'],'route',m['routeLen'], '(idx+f)&3 =',(int(k)+f)&3, 'кадр без пропуска' if f-1 in frames else 'пред. кадр пропущен')
