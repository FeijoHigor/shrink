// =====================================================================
//  shrink v1 — carcaça para ESP32 DevKit (30 pinos) + WeAct e-paper 4.2"
//  Unidades: mm.  Abra no OpenSCAD, ajuste os parâmetros (Customizer)
//  e exporte cada peça mudando `part`.
//
//  Referencial da montagem (vista de frente, olhando para a tela):
//    X -> direita, Y -> cima, Z -> para fora da tela (em direção a você).
//    Z = 0 é a face de trás da caixa.
// =====================================================================

include <ref/weact_bboxes.scad>

/* [Peça] */
// Qual peça renderizar/exportar
part = "montagem"; // [montagem, frente, caixa, botao, suporte, teste_frente, teste_esp32, colisao_frente, colisao_caixa, colisao_esp32, colisao_frente_caixa]

/* [Paredes e folgas] */
wall      = 2.2;   // parede lateral da caixa
back_t    = 2.0;   // fundo da caixa
bezel_t   = 2.4;   // espessura da moldura frontal
clr       = 2.0;   // folga entre a borda da placa da tela e a parede
corner_r  = 4.0;   // raio dos cantos externos
lip_h     = 3.0;   // aba da moldura que encaixa dentro da caixa
lip_t     = 1.2;
lip_clr   = 0.25;  // folga da aba para a parede (ajuste p/ sua impressora)

/* [Tela WeAct 4.2" — medidas do STEP/PDF oficiais] */
pcb_w   = 91.8;    // placa, na horizontal (paisagem)
pcb_h   = 89.8;
pcb_t   = 1.69;
// painel (vidro) no referencial da placa vista de frente: [x, y, larg, alt]
panel   = [0.4, 6.4, 91.0, 77.0];
panel_t = 1.35;    // vidro 1.15 + fita
// área ativa (pixels) — borda grossa (10.3) fica do lado do flat, embaixo
aa      = [3.5, 16.7, 84.8, 63.6];
win_m   = 0.6;     // janela = área ativa + esta margem por lado
win_chamfer = 1.2; // chanfro da janela na face da frente
holes   = [[2.8, 2.8], [89.0, 2.8], [2.8, 87.0], [89.0, 87.0]]; // furos Ø3.2 (M3)
gap_front = 1.75;  // placa -> face interna da moldura (vidro 1.35 + 0.4 de folga)
back_comp_h = 2.0; // componente mais alto atrás da placa (fora o header)
fpc_relief  = [36, 3.0, 20, 4.5]; // [x, y, larg, alt] onde o flat dobra na borda

/* [Parafusos M3] */
screw_d       = 3.4;   // furo passante na moldura
screw_head_d  = 6.6;   // cabeça escareada (DIN 965) M3
pilot_d       = 2.5;   // furo-guia no pilar (auto-atarraxante em PLA/PETG)
pilot_depth   = 12;
boss_d        = 5.5;   // apoio da moldura na frente da placa (borda a ~0.85 mm do vidro)
standoff_d    = 7.0;   // pilar no fundo da caixa

/* [ESP32 DevKit 30 pinos — CONFIRA COM PAQUÍMETRO] */
esp_l      = 51.5;  // comprimento da placa
esp_w      = 28.5;  // largura da placa
esp_pcb_t  = 1.6;
esp_top_h  = 3.3;   // altura do módulo WROOM acima da placa
esp_cy     = 46;    // centro da placa do ESP32 em Y (altura na caixa)
esp_gap_wall = 1.5; // ponta do USB -> parede direita
// do fundo da placa do ESP32 até o fundo da caixa:
// header 2.5 + dupont 14 + curva do fio 5
dupont_drop = 21.5;
// USB-C (spec): receptáculo 8.94 x 3.26, metal do plugue 8.25 x 2.40, inserção 6.65.
// A ponta da placa fica a esp_gap_wall + wall = 3.7 mm da face externa, então só o
// metal do plugue passa pela parede (a capa do cabo fica do lado de fora).
usb_cut    = [10, 4.6];  // recorte oblongo na lateral direita [larg, alt]
usb_c_h    = 3.26;       // altura do receptáculo USB-C (centro = topo da placa + metade)
rail_len   = 3.0;       // apoio sob cada ponta do ESP32
post_h     = 2.5;       // pinos-guia acima da placa do ESP32

/* [Botões táteis 6x6] */
sw       = 6.0;    // corpo do botão (quadrado)
sw_h     = 5.0;    // altura total: corpo + haste
btn_x    = [24, 76]; // posição dos botões ao longo da largura (de fora)
btn_z    = 13;     // altura do eixo dos botões (a partir do fundo)
cap_d    = 6.0;    // haste da tecla impressa
cap_out  = 1.8;    // quanto a tecla fica para fora da parede
flange_d = 9.5;
flange_t = 1.2;
cap_tab_w = 7.0;   // largura da aba da tecla (bolso do botão tem sw + 1.4 = 7.4)

/* [Suporte de mesa] */
tilt      = 15;    // inclinação para trás (graus)
stand_w   = 60;    // largura do suporte
stand_base_t = 3;
stand_lip = 8;     // quanto a aba da frente sobe
stand_back_v = 40; // até onde o apoio traseiro sobe pelas costas
stand_clr = 0.4;

/* [Outros] */
engrave = true;    // escrever "shrink" atrás
$fn = 48;

// ---------------------------------------------------------------- derivadas
ox = wall + clr;                    // origem da placa da tela na caixa
oy = wall + clr;
outer_w = pcb_w + 2 * ox;
outer_h = pcb_h + 2 * oy;
z_esp_bot  = back_t + dupont_drop;
z_esp_top  = z_esp_bot + esp_pcb_t + esp_top_h;
z_pcb_back = z_esp_top + 1.0 + back_comp_h;
z_pcb_front = z_pcb_back + pcb_t;
z_bezel    = z_pcb_front + gap_front;   // topo da caixa = costas da moldura
total_d    = z_bezel + bezel_t;
esp_x1 = outer_w - wall - esp_gap_wall; // ponta do USB
esp_x0 = esp_x1 - esp_l;
y_in   = outer_h - wall;                // face interna da parede de cima

echo(str("Dimensões externas: ", outer_w, " x ", outer_h, " x ", total_d, " mm"));
echo(str("Parafuso: M3 escareado, comprimento >= ", bezel_t + gap_front + pcb_t + 6, " mm (use M3x12)"));

// ---------------------------------------------------------------- utilidades
module rrect2d(w, h, r) {
    if (r > 0) translate([r, r]) offset(r = r) square([w - 2 * r, h - 2 * r]);
    else square([w, h]);
}
module outer2d()  rrect2d(outer_w, outer_h, corner_r);
module cavity2d() translate([wall, wall]) rrect2d(outer_w - 2 * wall, outer_h - 2 * wall, corner_r - wall);

// placa da tela no referencial da caixa
module at_module() translate([ox, oy, z_pcb_front]) children();
// STEP (x,y,z) -> placa vista de frente (mx,my,mz), mz = 0 na face da frente
module step_to_module()
    multmatrix([[0, -1, 0, pcb_w], [-1, 0, 0, pcb_h], [0, 0, -1, -pcb_t], [0, 0, 0, 1]]) children();

// ---------------------------------------------------------------- referências
module epaper_ref_boxes() {   // conservador: caixa envolvente de cada componente
    at_module() {
        step_to_module()
            for (b = weact_bboxes) translate(b[0]) cube(b[1] - b[0]);
        // vidro do painel (não vem no STEP)
        translate([panel[0], panel[1], 0]) cube([panel[2], panel[3], panel_t]);
    }
}
module epaper_ref_mesh() at_module() step_to_module() import("ref/weact_epaper42.stl");

module esp32_ref() {
    yc = esp_cy;
    // placa
    translate([esp_x0, yc - esp_w / 2, z_esp_bot]) cube([esp_l, esp_w, esp_pcb_t]);
    // módulo WROOM (lado da antena = esquerda)
    translate([esp_x0, yc - 9, z_esp_bot + esp_pcb_t]) cube([25.5, 18, esp_top_h]);
    // conector USB-C (sobressai 1 mm da ponta)
    translate([esp_x1 - 6.5, yc - 8.94 / 2, z_esp_bot + esp_pcb_t]) cube([7.5, 8.94, usb_c_h]);
    // headers + dupont por baixo
    for (s = [-1, 1])
        translate([esp_x0 + 5.4, yc + s * (esp_w / 2 - 1.3) - 1.3, z_esp_bot - 16.5])
            cube([esp_l - 10.8, 2.6, 16.5]);
}

module switch_ref(x) {
    translate([x - sw / 2, y_in - flange_t - 0.2 - sw_h, btn_z - sw / 2]) cube([sw, sw_h - 1.5, sw]);
    translate([x, y_in - flange_t - 0.2 - 1.5, btn_z]) rotate([-90, 0, 0]) cylinder(d = 3.5, h = 1.5);
}

// ---------------------------------------------------------------- FRENTE (moldura)
module bezel() {
    wx0 = ox + aa[0] - win_m;  wy0 = oy + aa[1] - win_m;
    ww  = aa[2] + 2 * win_m;   wh  = aa[3] + 2 * win_m;
    difference() {
        union() {
            translate([0, 0, z_bezel]) linear_extrude(bezel_t) outer2d();
            // aba de encaixe
            translate([0, 0, z_bezel - lip_h]) linear_extrude(lip_h + 0.01)
                difference() {
                    offset(delta = -lip_clr) cavity2d();
                    offset(delta = -(lip_clr + lip_t)) cavity2d();
                }
            // apoios dos parafusos (encostam na frente da placa, fora do vidro)
            for (h = holes) translate([ox + h[0], oy + h[1], z_pcb_front])
                cylinder(d = boss_d, h = gap_front + 0.01);
        }
        // janela
        translate([wx0, wy0, z_bezel - 1]) cube([ww, wh, bezel_t + 2]);
        // chanfro na face da frente
        hull() {
            translate([wx0, wy0, z_bezel + bezel_t - win_chamfer]) cube([ww, wh, 0.01]);
            translate([wx0 - win_chamfer, wy0 - win_chamfer, z_bezel + bezel_t])
                cube([ww + 2 * win_chamfer, wh + 2 * win_chamfer, 0.01]);
        }
        // parafusos M3 escareados
        for (h = holes) translate([ox + h[0], oy + h[1], 0]) {
            translate([0, 0, z_pcb_front - 1]) cylinder(d = screw_d, h = 20);
            translate([0, 0, total_d - (screw_head_d - screw_d) / 2])
                cylinder(d1 = screw_d, d2 = screw_head_d, h = (screw_head_d - screw_d) / 2 + 0.01);
        }
        // alívio onde o flat da tela dobra na borda de baixo
        translate([ox + fpc_relief[0], oy + fpc_relief[1], z_bezel - 0.01])
            cube([fpc_relief[2], fpc_relief[3], 0.6]);
    }
}

// ---------------------------------------------------------------- CAIXA (fundo)
module button_holder(x) {
    hw = max(flange_d + 3, sw + 5);
    yb = y_in - flange_t - 0.2 - sw_h;     // face onde encosta o fundo do botão
    top = btn_z + sw / 2 + 2;
    difference() {
        union() {
            // bloco preso na parede de cima
            translate([x - hw / 2, yb - 2, back_t - 0.01]) cube([hw, y_in - yb + 2 + 0.01, top - back_t]);
        }
        // bolso do botão (aberto para cima; perninhas saem pelos lados)
        translate([x - (sw + 1.4) / 2, yb, btn_z - sw / 2 - 0.2]) cube([sw + 1.4, y_in - yb, 50]);
        // passagem das perninhas/fios atrás do apoio central (de 3 mm)
        for (s = [-1, 1]) translate([s > 0 ? x + 1.5 : x - 1.5 - 2.7, yb - 3, btn_z - sw / 2 - 0.2])
            cube([2.7, 3.1, 50]);
        // rebaixo do flange da tecla (aberto para cima para montar)
        hull() {
            translate([x, y_in - flange_t - 0.3, btn_z]) rotate([-90, 0, 0]) cylinder(d = flange_d + 1, h = flange_t + 0.31);
            translate([x, y_in - flange_t - 0.3, 60]) rotate([-90, 0, 0]) cylinder(d = flange_d + 1, h = flange_t + 0.31);
        }
    }
}

module esp32_cradle() {
    yc = esp_cy;
    wy = esp_w + 2 * 0.3;
    for (e = [[esp_x0, 1], [esp_x1 - rail_len, 0]]) {
        // apoio sob a ponta da placa
        translate([e[0], yc - wy / 2 - 1.5, back_t - 0.01]) cube([rail_len, wy + 3, z_esp_bot - back_t + 0.01]);
        // pinos-guia nos cantos (fora do contorno da placa)
        for (s = [-1, 1]) translate([e[0], yc + s * (wy / 2 + 0.75) - 0.75, z_esp_bot - 0.01])
            cube([rail_len, 1.5, esp_pcb_t + post_h]);
    }
    // batente na ponta da antena
    translate([esp_x0 - 1.8, yc - 6, back_t - 0.01]) cube([1.5, 12, z_esp_bot + esp_pcb_t + post_h - back_t]);
}

module standoffs() {
    for (h = holes) {
        cx = ox + h[0]; cy = oy + h[1];
        kx = h[0] < pcb_w / 2 ? wall : outer_w - wall - 1;
        ky = h[1] < pcb_h / 2 ? wall : outer_h - wall - 1;
        translate([0, 0, back_t - 0.01]) linear_extrude(z_pcb_back - back_t + 0.01)
            hull() { translate([cx, cy]) circle(d = standoff_d); translate([kx, ky]) square(1); }
    }
}

module case_body() {
    difference() {
        union() {
            difference() {
                linear_extrude(z_bezel) outer2d();
                translate([0, 0, back_t]) linear_extrude(z_bezel) cavity2d();
            }
            standoffs();
            esp32_cradle();
            for (x = btn_x) button_holder(x);
        }
        // furos-guia dos parafusos
        for (h = holes) translate([ox + h[0], oy + h[1], z_pcb_back - pilot_depth]) cylinder(d = pilot_d, h = pilot_depth + 1);
        // cabo USB na lateral direita
        translate([outer_w - wall - 1, esp_cy - usb_cut[0] / 2, z_esp_bot + esp_pcb_t + usb_c_h / 2 - usb_cut[1] / 2])
            rotate([90, 0, 90]) linear_extrude(wall + 2) rrect2d(usb_cut[0], usb_cut[1], usb_cut[1] / 2 - 0.01);
        // furos das teclas
        for (x = btn_x) translate([x, y_in - 1, btn_z]) rotate([-90, 0, 0]) cylinder(d = cap_d + 0.5, h = wall + 2);
        // nome atrás (espelhado para ler por trás)
        if (engrave) translate([outer_w / 2, outer_h / 2, -0.01]) mirror([1, 0, 0])
            linear_extrude(0.6) text("shrink", size = 10, halign = "center", valign = "center");
    }
}

// ---------------------------------------------------------------- TECLA
// O flange é uma aba, não um disco: precisa caber no bolso do botão (sw + 1.4)
// para a tecla descer afastada da parede e depois deslizar até o furo.
// Embaixo (lado do fundo da caixa) ele é cortado rente à haste para não bater
// no piso do bolso. No sistema local, -y aponta para a abertura da caixa.
// Retângulo de cantos vivos: nas paredes do bolso (7,4 mm) ele só gira ~3°,
// então a aba nunca entra no rasgo lateral e trava (problema da versão redonda).
module cap_flange2d()
    translate([-cap_tab_w / 2, -(sw / 2 + 2 - 0.3)]) square([cap_tab_w, sw / 2 + 2 - 0.3 + cap_d / 2]);
module button_cap() {
    linear_extrude(flange_t) cap_flange2d();
    cylinder(d = cap_d, h = flange_t + wall + cap_out, $fn = 64);
}

// ---------------------------------------------------------------- SUPORTE
// ponto (u = profundidade, v = altura) da caixa inclinada, no perfil do suporte
function stand_y0() = stand_base_t + (total_d + stand_clr) * sin(tilt) + stand_clr * cos(tilt);
function P(u, v) = [u * cos(tilt) + v * sin(tilt), -u * sin(tilt) + v * cos(tilt) + stand_y0()];
module stand2d() {
    a = tilt; c = stand_clr; D = total_d;
    y0 = stand_y0();
    lip_top = y0 + stand_lip;
    vf = (lip_top - y0 - c * sin(a)) / cos(a);
    xf = P(-c, vf)[0] - 3;
    back_top = P(D + c + 4, stand_back_v);
    difference() {
        hull() {
            translate([xf - 3, 0]) square([1, stand_base_t]);
            translate([xf, lip_top - 1]) square([1, 1]);
            translate([back_top[0] - 1, back_top[1] - 1]) square([1, 1]);
            translate([P(D + c + 4, 0)[0] + 6, 0]) square([1, stand_base_t]);
        }
        polygon([P(-c, -c), P(D + c, -c), P(D + c, 300), P(-c, 300)]);
    }
}
module stand() linear_extrude(stand_w) stand2d();   // imprime deitado de lado

// ---------------------------------------------------------------- MONTAGEM / EXPORT
module assembly() {
    color("WhiteSmoke", 0.9) bezel();
    color("SlateGray") case_body();
    %epaper_ref_mesh();
    color("RoyalBlue") esp32_ref();
    for (x = btn_x) color("Orange") switch_ref(x);
    for (x = btn_x) color("Gold") translate([x, y_in - flange_t, btn_z]) rotate([-90, 0, 0]) button_cap();
}

if (part == "montagem") assembly();
// moldura de cabeça para baixo (face da frente na mesa)
if (part == "frente") translate([0, outer_h, total_d]) rotate([180, 0, 0]) bezel();
if (part == "caixa") case_body();
if (part == "botao") button_cap();
if (part == "suporte") stand();
// impressão rápida (~15 min) para conferir janela e furos antes de tudo
if (part == "teste_frente") translate([0, outer_h, total_d]) rotate([180, 0, 0])
    intersection() { bezel(); translate([-1, -1, total_d - 1.2]) cube([outer_w + 2, outer_h + 2, 50]); }

// pedaço da caixa com o berço do ESP32 e a parede do USB-C, na altura real (~30 min)
if (part == "teste_esp32") translate([-(esp_x0 - 4), -(esp_cy - esp_w / 2 - 6), 0])
    intersection() {
        case_body();
        translate([esp_x0 - 4, esp_cy - esp_w / 2 - 6, -1]) cube([outer_w - esp_x0 + 5, esp_w + 12, z_esp_bot + esp_pcb_t + 8]);
    }

// checagens de colisão: o resultado precisa sair VAZIO
if (part == "colisao_frente") intersection() { bezel(); epaper_ref_boxes(); }
if (part == "colisao_caixa") intersection() { case_body(); epaper_ref_boxes(); }
if (part == "colisao_esp32") intersection() { case_body(); union() { esp32_ref(); for (x = btn_x) switch_ref(x); } }
if (part == "colisao_frente_caixa") intersection() { bezel(); case_body(); }
