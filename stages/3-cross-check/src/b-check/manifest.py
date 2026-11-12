"""Манифест того, что B1/B2/D1 берут или пишут вне git: out/parts/b-manifest.sha256 (пути + sha256)."""
import declib as D
paths = [D.WB / 'd1-data.json'] + sorted((D.ROOT / 'work/0-oracle/runs').glob('*/strace/*'))
with open(D.OUT / 'b-manifest.sha256', 'w') as f:
    for p in paths:
        if p.exists(): f.write(f'{D.sha(p)}  {p.relative_to(D.ROOT)}\n')
print('манифест:', D.OUT / 'b-manifest.sha256')
