#!/usr/bin/env bash
# Desenha as telas no PC: compila o ambiente native, grava out/*.pbm e converte para PNG.
#   firmware/tools/telas.sh        → firmware/out/<tela>.png (1×) e <tela>@3x.png
set -euo pipefail
cd "$(dirname "$0")/.."
PIO="${PIO:-$(command -v pio || echo "$HOME/.platformio/penv/bin/pio")}"
"$PIO" run -e native -s
mkdir -p out
.pio/build/native/program out
python3 - <<'PY'
from pathlib import Path
from PIL import Image
for p in sorted(Path("out").glob("*.pbm")):
    im = Image.open(p).convert("1")
    im.save(p.with_suffix(".png"))
    im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(p.with_name(p.stem + "@3x.png"))
    p.unlink()
print("PNGs em firmware/out/")
PY
