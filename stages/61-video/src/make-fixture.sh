#!/bin/sh
# Этап 61: синтетический ролик для юнит-тестов (не данные игры): 64×48, 24 к/с, 0,75 с, I/P/B (GOP 9, 2 B подряд),
# своя intra-матрица (load_intra_quantizer_matrix), MP2 128 кбит/с стерео 44100 Гц. Пересоздание из корня репозитория:
#   sh stages/61-video/src/make-fixture.sh
set -e
out=port/tests/platform/video/fixtures/synth.mpg
M=8,16,19,22,26,27,29,34,16,16,22,24,27,29,34,37,19,22,26,27,29,34,34,38,22,22,26,27,29,34,37,40,22,26,27,29,32,35,40,48,26,27,29,32,35,40,48,58,26,27,29,34,38,46,56,69,27,29,35,38,46,56,69,90
ffmpeg -v error -y -f lavfi -i testsrc=size=64x48:rate=24 -f lavfi -i "sine=frequency=440:sample_rate=44100,pan=stereo|c0=c0|c1=0.5*c0" \
  -t 0.75 -c:v mpeg1video -g 9 -bf 2 -b:v 200k -intra_matrix $M -c:a mp2 -b:a 128k -f mpeg -bitexact "$out"
ls -l "$out"
# Длинный (5 с) — для e2e полного пути (tests/e2e/build-user-video61.spec.ts): ролик успевают пропустить Escape.
out2=port/tests/platform/video/fixtures/synth-long.mpg
ffmpeg -v error -y -f lavfi -i testsrc=size=64x48:rate=24 -f lavfi -i "sine=frequency=330:sample_rate=44100,pan=stereo|c0=c0|c1=0.5*c0" \
  -t 5 -c:v mpeg1video -g 15 -bf 2 -b:v 48k -c:a mp2 -b:a 64k -f mpeg -bitexact "$out2"
ls -l "$out2"
