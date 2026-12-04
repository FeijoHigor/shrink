#!/usr/bin/env python3
"""Gera as fontes de 1 bit do painel a partir da IBM Plex Mono (OFL).

Saída: firmware/lib/gfx/fontes.cpp e fontes.h (commitados, para o build não
depender de Python). Rode de novo só ao mudar estilos ou o conjunto de glifos:

    python3 firmware/tools/gerar_fontes.py

Cada estilo do canvas de design (shrink · telas e-paper) vira uma fonte:
o tamanho em px é o font-size do CSS. Os glifos são rasterizados em cinza e
passam por limiar em 128, como o filtro 0/1 do canvas.
Medidas em 1/256 px (avanço, espaçamento entre letras, posição da linha de base).
"""
import struct
from pathlib import Path
from PIL import ImageFont

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI.parent / "lib" / "gfx"
TTF = {
    400: AQUI / "fontes" / "IBMPlexMono_400Regular.ttf",
    500: AQUI / "fontes" / "IBMPlexMono_500Medium.ttf",
    600: AQUI / "fontes" / "IBMPlexMono_600SemiBold.ttf",
}

LATIN = [c for c in range(0x20, 0x7F)] + [c for c in range(0xA0, 0x100)] + [0x2013, 0x2014, 0x2026]
DIGITOS = [ord(c) for c in " 0123456789-"]

# nome, peso, px, letter-spacing (px), glifos. Classes .t1 .t1f .so .t2 .t2r .t3 .n1 .n2 do canvas.
ESTILOS = [
    ("T1", 400, 14, 0.0, LATIN),
    ("T1F", 600, 14, 0.0, LATIN),
    ("SO", 500, 14, 1.0, LATIN),
    ("T2", 500, 18, 0.0, LATIN),
    ("T2R", 400, 18, 0.0, LATIN),
    ("T3", 600, 22, -0.4, LATIN),
    ("N1", 500, 48, -1.0, DIGITOS),
    ("N2", 500, 64, -2.0, DIGITOS),
]


def hhea(caminho):
    """(unitsPerEm, ascender, descender) direto das tabelas head/hhea do TTF."""
    d = caminho.read_bytes()
    n = struct.unpack(">H", d[4:6])[0]
    tabelas = {}
    for i in range(n):
        tag, _, off, _ = struct.unpack(">4sIII", d[12 + 16 * i : 28 + 16 * i])
        tabelas[tag] = off
    upm = struct.unpack(">H", d[tabelas[b"head"] + 18 : tabelas[b"head"] + 20])[0]
    asc, desc = struct.unpack(">hh", d[tabelas[b"hhea"] + 4 : tabelas[b"hhea"] + 8])
    return upm, asc, desc


def gerar():
    h_decl, c_dados, c_fontes = [], [], []
    total = 0
    for nome, peso, px, ls, glifos in ESTILOS:
        fonte = ImageFont.truetype(str(TTF[peso]), px)
        upm, asc, desc = hhea(TTF[peso])
        a, dsc = asc * px / upm, -desc * px / upm
        # CSS com line-height = font-size: a área de conteúdo (asc+desc) fica centrada na linha.
        base = round(((px - (a + dsc)) / 2 + a) * 256)
        avanco = round(px * 0.6 * 256)  # monoespaçada: todo glifo da Plex Mono tem 600/1000 em
        bits = bytearray()
        tab = []
        for cp in glifos:
            ch = chr(cp)
            im, (ox, oy) = fonte.getmask2(ch, mode="L", anchor="ls")
            w, h = im.size
            if ch == " " or w == 0 or h == 0:
                tab.append((cp, len(bits), 0, 0, 0, 0))
                continue
            dados = bytes(im)
            linha_bytes = (w + 7) // 8
            ini = len(bits)
            for y in range(h):
                linha = bytearray(linha_bytes)
                for x in range(w):
                    if dados[y * w + x] >= 128:
                        linha[x // 8] |= 0x80 >> (x % 8)
                bits += linha
            tab.append((cp, ini, w, h, ox, oy))
        var = f"f_{nome.lower()}"
        c_dados.append(f"static const uint8_t {var}_bits[] = {{")
        for i in range(0, len(bits), 24):
            c_dados.append("  " + ", ".join(f"0x{b:02x}" for b in bits[i : i + 24]) + ",")
        c_dados.append("};")
        c_dados.append(f"static const Glifo {var}_glifos[] = {{")
        for cp, ini, w, h, ox, oy in tab:
            c_dados.append(f"  {{0x{cp:04x}, {ini}, {w}, {h}, {ox}, {oy}}},")
        c_dados.append("};")
        c_fontes.append(
            f"const Fonte {nome} = {{{var}_bits, {var}_glifos, {len(tab)}, {px}, {avanco}, {round(ls * 256)}, {base}}};"
        )
        h_decl.append(f"extern const Fonte {nome};  // IBM Plex Mono {peso}, {px} px, {len(tab)} glifos")
        total += len(bits) + len(tab) * 12
        print(f"{nome:4} {peso} {px:2}px  avanço {avanco / 256:.2f}  base {base / 256:.2f}  {len(tab)} glifos  {len(bits)} B")

    aviso = "// Gerado por firmware/tools/gerar_fontes.py. Não edite à mão.\n"
    (SAIDA / "fontes.h").write_text(
        aviso
        + "#pragma once\n#include \"Fonte.h\"\n\n"
        + "\n".join(h_decl)
        + "\n"
    )
    (SAIDA / "fontes.cpp").write_text(aviso + '#include "fontes.h"\n\n' + "\n".join(c_dados) + "\n\n" + "\n".join(c_fontes) + "\n")
    print(f"total ~{total / 1024:.1f} KB de flash")


if __name__ == "__main__":
    gerar()
