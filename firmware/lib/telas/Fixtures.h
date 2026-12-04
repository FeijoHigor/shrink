#pragma once
// Dados de exemplo, os mesmos dos artboards do canvas de design.
#include "Telas.h"

static const DadosClima FIX_CLIMA = {
    "São Paulo", Icone::NubladoParcial, 24, 25, 18, 27, 40, "Parcialmente nublado", "Chuva fraca à tarde",
    {{"15h", Icone::NubladoParcial, 26, 10},
     {"18h", Icone::Chuva, 23, 60},
     {"21h", Icone::Chuva, 20, 40},
     {"00h", Icone::Lua, 19, 10}},
};

static const DadosIa FIX_IA = {23, 61, "reseta às 16:00 · em 2 h", "reseta seg 03:00 · em 3 dias"};

static const Tarefa FIX_TAREFAS_ITENS[] = {
    {"Revisar PR do backend", "hoje", false},
    {"Comprar M3 × 12 escareado", "amanhã", false},
    {"Ligar para o dentista e remarcar a limpeza", "ter", false},
    {"Trocar o filtro do ar-condicionado", "qui", false},
    {"Renovar a CNH", "12/12", false},
};
static const DadosTarefas FIX_TAREFAS = {FIX_TAREFAS_ITENS, 5, 5};

static const Tarefa FIX_ATRASO_ITENS[] = {
    {"Pagar boleto do condomínio", "23/11", true},
    {"Revisar PR do backend", "hoje", false},
    {"Comprar M3 × 12 escareado", "amanhã", false},
    {"Ligar para o dentista", "qui", false},
    {"Trocar o filtro do ar-condicionado", nullptr, false},
    {"Renovar a CNH", "12/12", false},
    {"Separar as notas para o IR", nullptr, false},
};
static const DadosTarefas FIX_TAREFAS_ATRASO = {FIX_ATRASO_ITENS, 7, 9};
static const DadosTarefas FIX_TAREFAS_VAZIA = {nullptr, 0, 0};

static const DadosTelas FIX_TELAS = {&FIX_CLIMA, &FIX_IA, &FIX_TAREFAS};
