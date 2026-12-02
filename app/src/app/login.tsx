/**
 * APP-1. Artboards "Login · e-mail" (Main), "Login · código" e "Login · código invalidado"
 * do canvas "shrink · telas do app".
 */
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FalhaApi } from "@shrink/contracts";
import { mensagemDeErro } from "@/erros";
import { sessao } from "@/sessao";
import { fonte, texto, useCores } from "@/tema";
import { Aviso, Botao, Campo, Marca, T, Topo } from "@/ui/base";
import { Codigo } from "@/ui/Codigo";

const TENTATIVAS = 5; // por código (03 §2)
const ESPERA_REENVIO_S = 60;

type Etapa = "email" | "codigo" | "invalidado";

export default function Login() {
  const c = useCores();
  const [etapa, setEtapa] = useState<Etapa>("email");
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [erroEmail, setErroEmail] = useState<string | null>(null);
  const [erroCodigo, setErroCodigo] = useState<string | null>(null);
  const [falhas, setFalhas] = useState(0);
  const [espera, setEspera] = useState(0);
  const verificado = useRef<string | null>(null);

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function pedir() {
    setErroEmail(null);
    setEnviando(true);
    try {
      await sessao.pedirCodigo(email.trim());
      setCodigo("");
      setFalhas(0);
      setErroCodigo(null);
      verificado.current = null;
      setEspera(ESPERA_REENVIO_S);
      setEtapa("codigo");
    } catch (e) {
      const msg = mensagemDeErro(e);
      if (etapa === "email") setErroEmail(msg);
      else setErroCodigo(msg);
    } finally {
      setEnviando(false);
    }
  }

  async function verificar(cod: string) {
    if (cod.length !== 6 || verificando || verificado.current === cod) return;
    verificado.current = cod;
    setErroCodigo(null);
    setVerificando(true);
    try {
      await sessao.entrar(email.trim(), cod);
      // O Stack.Protected da raiz troca para o Início sozinho.
    } catch (e) {
      setVerificando(false);
      if (e instanceof FalhaApi && e.codigo === "CODIGO_INVALIDO") {
        const n = falhas + 1;
        setFalhas(n);
        if (n >= TENTATIVAS) {
          setEtapa("invalidado");
          return;
        }
        const restam = TENTATIVAS - n;
        setErroCodigo(`Código errado. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`}.`);
      } else {
        setErroCodigo(mensagemDeErro(e));
      }
    }
  }

  // Ao completar os 6 dígitos, envia sozinho (README do Codigo).
  useEffect(() => {
    if (etapa === "codigo" && codigo.length === 6) void verificar(codigo);
  }, [codigo, etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  const voltarAoEmail = () => {
    setEtapa("email");
    setErroCodigo(null);
    setCodigo("");
  };

  const negrito = (s: string) => <Text style={{ fontFamily: fonte.texto600, color: c.tinta }}>{s}</Text>;
  const tempo = `${Math.floor(espera / 60)}:${String(espera % 60).padStart(2, "0")}`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.papel }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: etapa === "email" ? 56 : 16, paddingHorizontal: 24, paddingBottom: 24, gap: 24 }}
        >
          {etapa === "email" ? (
            <>
              <Marca grande />
              <View style={{ gap: 8 }}>
                <T v="tituloTela">Entrar</T>
                <T cor="tinta2">Digite seu e-mail. Mandamos um código de 6 dígitos para você entrar, sem senha.</T>
              </View>
              <Campo
                rotulo="E-mail"
                icone="email"
                value={email}
                onChangeText={setEmail}
                placeholder="voce@exemplo.com"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
                returnKeyType="send"
                onSubmitEditing={() => emailOk && void pedir()}
                erro={!!erroEmail}
                ajuda={erroEmail}
              />
              <View style={{ flexGrow: 1, minHeight: 8 }} />
              <View style={{ gap: 12 }}>
                <Botao titulo="Enviar código" textoCarregando="Enviando…" bloco onPress={pedir} disabled={!emailOk} carregando={enviando} />
                <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
                  Só e-mails autorizados recebem o código. O app fica conectado até você sair.
                </T>
              </View>
            </>
          ) : (
            <>
              <View style={{ marginHorizontal: -16 }}>
                <Topo onVoltar={voltarAoEmail} />
              </View>
              <View style={{ gap: 8 }}>
                <T v="tituloTela">Digite o código</T>
                <T cor="tinta2">
                  Enviamos 6 dígitos para {negrito(email.trim())}.{etapa === "codigo" ? " Pode levar até 1 minuto." : ""}
                </T>
              </View>

              <View style={{ gap: 8 }}>
                <Codigo valor={codigo} onChange={setCodigo} erro={etapa === "invalidado" || !!erroCodigo} desativado={etapa === "invalidado" || verificando} />
                {etapa === "invalidado" || erroCodigo ? (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Text style={{ fontFamily: fonte.texto600, fontSize: 13, lineHeight: 18, color: c.erro, flex: 1 }}>
                      {etapa === "invalidado" ? `Código errado ${TENTATIVAS} vezes.` : erroCodigo}
                    </Text>
                  </View>
                ) : null}
              </View>

              {etapa === "invalidado" ? (
                <>
                  <Aviso
                    tipo="erro"
                    titulo="Este código não vale mais"
                    acoes={<Botao titulo="Enviar novo código" textoCarregando="Enviando…" pequeno carregando={enviando} onPress={pedir} />}
                  >
                    Por segurança, ele foi cancelado depois de 5 tentativas. Peça um novo e use o último e-mail que chegar.
                  </Aviso>
                  <View style={{ flexGrow: 1, minHeight: 8 }} />
                  <Botao titulo="Usar outro e-mail" variante="fantasma" style={{ alignSelf: "center" }} onPress={voltarAoEmail} />
                </>
              ) : (
                <>
                  <View style={{ gap: 4, alignItems: "flex-start" }}>
                    <Text style={{ ...texto.legenda, color: c.tinta2 }}>
                      {espera > 0 ? `Não chegou? Veja o spam ou peça outro em ${tempo}.` : "Não chegou? Veja o spam ou peça outro."}
                    </Text>
                    <Botao titulo="Reenviar código" textoCarregando="Enviando…" variante="fantasma" style={{ paddingLeft: 0 }} disabled={espera > 0} carregando={enviando} onPress={pedir} />
                    <Botao titulo="Usar outro e-mail" variante="fantasma" style={{ paddingLeft: 0 }} onPress={voltarAoEmail} />
                  </View>
                  <View style={{ flexGrow: 1, minHeight: 8 }} />
                  <Aviso elevado>Ao completar os 6 dígitos, o app entra sozinho.</Aviso>
                  <Botao
                    titulo="Entrar"
                    textoCarregando="Verificando…"
                    bloco
                    disabled={codigo.length !== 6}
                    carregando={verificando}
                    onPress={() => {
                      verificado.current = null;
                      void verificar(codigo);
                    }}
                  />
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
