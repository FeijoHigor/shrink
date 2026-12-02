import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { LIMITE_TAREFAS_NA_TELA, type Tarefa } from "@shrink/contracts";
import { mensagemDeErro } from "@/erros";
import { useApagarTarefa, useCriarTarefa, useEditarTarefa, useOrdenarTarefas, useTarefas } from "@/tarefas/consultas";
import { EditorPrazo } from "@/tarefas/EditorPrazo";
import { atrasada, diaLocal, formatarPrazo, idsNoPainel } from "@/tarefas/painel";
import { Botao, Cartao, Campo, cores, Erro, estilos, Rotulo } from "@/ui";

const DESFAZER_MS = 5000;
const temporaria = (t: Tarefa) => t.id.startsWith("tmp_");

function Icone({ glifo, rotulo, onPress, disabled }: { glifo: string; rotulo: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.25 : pressed ? 0.5 : 1 })}
    >
      <Text style={{ fontSize: 18, color: cores.suave }}>{glifo}</Text>
    </Pressable>
  );
}

function Caixa({ marcada, onPress, disabled }: { marcada: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={{
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        borderColor: cores.destaque,
        backgroundColor: marcada ? cores.destaque : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {marcada ? <Text style={{ color: cores.destaqueTexto, fontWeight: "700" }}>✓</Text> : null}
    </Pressable>
  );
}

function Linha(props: {
  t: Tarefa;
  noPainel: boolean;
  hoje: string;
  onAlternar: () => void;
  onSalvar: (texto: string, prazo: string | null) => void;
  onApagar: () => void;
  onSubir?: () => void;
  onDescer?: () => void;
}) {
  const { t, noPainel, hoje } = props;
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(t.texto);
  const [prazo, setPrazo] = useState<string | null | undefined>(t.prazo);
  const bloqueada = temporaria(t);

  if (editando) {
    const ok = texto.trim().length >= 1 && texto.trim().length <= 80 && prazo !== undefined;
    return (
      <Cartao>
        <Campo value={texto} onChangeText={setTexto} maxLength={80} autoFocus />
        <EditorPrazo valor={prazo ?? null} onChange={setPrazo} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Botao
              titulo="Salvar"
              disabled={!ok}
              onPress={() => {
                props.onSalvar(texto.trim(), prazo ?? null);
                setEditando(false);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Botao titulo="Cancelar" variante="secundario" onPress={() => setEditando(false)} />
          </View>
        </View>
      </Cartao>
    );
  }

  const vencida = !t.feita && atrasada(t, hoje);
  return (
    <View style={[estilos.cartao, { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 }]}>
      <Caixa marcada={t.feita} onPress={props.onAlternar} disabled={bloqueada} />
      <Pressable
        style={{ flex: 1, gap: 2 }}
        disabled={bloqueada}
        accessibilityHint="Toque para editar"
        onPress={() => {
          setTexto(t.texto);
          setPrazo(t.prazo);
          setEditando(true);
        }}
      >
        <Text style={[estilos.texto, t.feita && { textDecorationLine: "line-through", color: cores.suave }]}>{t.texto}</Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {t.prazo ? (
            <Text style={[estilos.suave, vencida && { color: cores.erro, fontWeight: "600" }]}>
              {vencida ? "atrasada · " : ""}
              {formatarPrazo(t.prazo, hoje)}
            </Text>
          ) : null}
          {noPainel ? <Text style={[estilos.suave, { color: cores.destaque, fontWeight: "600" }]}>▣ no painel</Text> : null}
          {bloqueada ? <Text style={estilos.suave}>salvando…</Text> : null}
        </View>
      </Pressable>
      {!t.feita ? (
        <View style={{ flexDirection: "row" }}>
          <Icone glifo="↑" rotulo="Subir" onPress={() => props.onSubir?.()} disabled={!props.onSubir || bloqueada} />
          <Icone glifo="↓" rotulo="Descer" onPress={() => props.onDescer?.()} disabled={!props.onDescer || bloqueada} />
        </View>
      ) : null}
      <Icone glifo="✕" rotulo="Apagar" onPress={props.onApagar} disabled={bloqueada} />
    </View>
  );
}

/** APP-6 / F4. */
export default function Tarefas() {
  const lista = useTarefas();
  const criar = useCriarTarefa();
  const editar = useEditarTarefa();
  const apagar = useApagarTarefa();
  const ordenar = useOrdenarTarefas();

  const [texto, setTexto] = useState("");
  const [prazo, setPrazo] = useState<string | null | undefined>(null);
  const [mostrarPrazo, setMostrarPrazo] = useState(false);

  // Apagar com "desfazer" por 5 s: some da lista na hora e o DELETE só sai depois.
  const [apagando, setApagando] = useState<Tarefa | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const apagandoRef = useRef<Tarefa | null>(null);
  apagandoRef.current = apagando;

  const efetivar = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const t = apagandoRef.current;
    if (t) apagar.mutate(t.id);
    setApagando(null);
  };

  const pedirApagar = (t: Tarefa) => {
    efetivar(); // uma de cada vez: a anterior vai na hora
    setApagando(t);
    apagandoRef.current = t;
    timer.current = setTimeout(efetivar, DESFAZER_MS);
  };

  const desfazer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setApagando(null);
  };

  // Saindo da tela com algo pendente: apaga de vez.
  useEffect(() => () => efetivar(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const hoje = diaLocal();
  const visiveis = useMemo(() => (lista.data ?? []).filter((t) => t.id !== apagando?.id), [lista.data, apagando]);
  const pendentes = useMemo(() => visiveis.filter((t) => !t.feita).sort((a, b) => a.ordem - b.ordem), [visiveis]);
  const feitas = useMemo(() => visiveis.filter((t) => t.feita), [visiveis]);
  const noPainel = useMemo(() => idsNoPainel(visiveis, hoje), [visiveis, hoje]);

  const mover = (i: number, delta: -1 | 1) => {
    const ids = pendentes.map((t) => t.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    ordenar.mutate(ids);
  };

  const podeCriar = texto.trim().length >= 1 && prazo !== undefined && !criar.isPending;
  const adicionar = () => {
    if (!podeCriar) return;
    criar.mutate({ texto: texto.trim(), prazo: prazo ?? null });
    setTexto("");
    setPrazo(null);
    setMostrarPrazo(false);
  };

  const erroMutacao = [criar.error, editar.error, apagar.error, ordenar.error].find(Boolean);

  return (
    <View style={estilos.tela}>
      <ScrollView
        contentContainerStyle={[estilos.conteudo, { paddingBottom: 96 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={lista.isRefetching} onRefresh={() => void lista.refetch()} />}
      >
        <Cartao>
          <Campo
            value={texto}
            onChangeText={setTexto}
            placeholder="Nova tarefa"
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={adicionar}
          />
          {mostrarPrazo ? (
            <EditorPrazo valor={prazo ?? null} onChange={setPrazo} />
          ) : (
            <Pressable onPress={() => setMostrarPrazo(true)}>
              <Text style={[estilos.suave, { color: cores.destaque }]}>+ prazo</Text>
            </Pressable>
          )}
          <Botao titulo="Adicionar" onPress={adicionar} disabled={!podeCriar} />
        </Cartao>

        <Erro>{lista.error ? mensagemDeErro(lista.error) : erroMutacao ? mensagemDeErro(erroMutacao) : null}</Erro>

        <Rotulo>Pendentes ({pendentes.length})</Rotulo>
        <Text style={estilos.suave}>
          O painel mostra {LIMITE_TAREFAS_NA_TELA}: atrasadas primeiro, depois por prazo, depois nesta ordem (↑ ↓).
        </Text>
        {lista.isPending ? <Text style={estilos.suave}>Carregando…</Text> : null}
        {!lista.isPending && pendentes.length === 0 ? <Text style={estilos.suave}>Nada pendente.</Text> : null}
        {pendentes.map((t, i) => (
          <Linha
            key={t.id}
            t={t}
            hoje={hoje}
            noPainel={noPainel.has(t.id)}
            onAlternar={() => editar.mutate({ id: t.id, feita: true })}
            onSalvar={(tx, pz) => editar.mutate({ id: t.id, texto: tx, prazo: pz })}
            onApagar={() => pedirApagar(t)}
            onSubir={i > 0 ? () => mover(i, -1) : undefined}
            onDescer={i < pendentes.length - 1 ? () => mover(i, 1) : undefined}
          />
        ))}

        {feitas.length > 0 ? <Rotulo>Feitas nos últimos 7 dias ({feitas.length})</Rotulo> : null}
        {feitas.map((t) => (
          <Linha
            key={t.id}
            t={t}
            hoje={hoje}
            noPainel={false}
            onAlternar={() => editar.mutate({ id: t.id, feita: false })}
            onSalvar={(tx, pz) => editar.mutate({ id: t.id, texto: tx, prazo: pz })}
            onApagar={() => pedirApagar(t)}
          />
        ))}
      </ScrollView>

      {apagando ? (
        <View
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: 16,
            backgroundColor: cores.texto,
            borderRadius: 10,
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Text style={{ color: "#fff", flex: 1 }} numberOfLines={1}>
            Apagada: {apagando.texto}
          </Text>
          <Pressable accessibilityRole="button" onPress={desfazer} hitSlop={8}>
            <Text style={{ color: "#9FD8C4", fontWeight: "700" }}>DESFAZER</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
