import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { mensagemDeErro } from "@/erros";
import { sessao, useSessao } from "@/sessao";
import { Botao, Campo, Erro, estilos, Titulo } from "@/ui";

/** APP-1: e-mail → código de 6 dígitos. */
export default function Login() {
  const estado = useSessao();
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"email" | "codigo">("email");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const motivo = estado.fase === "deslogado" ? estado.motivo : undefined;

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  async function pedir() {
    setErro(null);
    setCarregando(true);
    try {
      await sessao.pedirCodigo(email.trim());
      setEtapa("codigo");
      setCodigo("");
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setCarregando(false);
    }
  }

  async function verificar() {
    setErro(null);
    setCarregando(true);
    try {
      await sessao.entrar(email.trim(), codigo);
      // O Stack.Protected da raiz troca para as abas sozinho.
    } catch (e) {
      setErro(mensagemDeErro(e));
      setCarregando(false);
    }
  }

  return (
    <SafeAreaView style={estilos.tela}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={[estilos.conteudo, { flex: 1, justifyContent: "center" }]}>
          <Titulo>shrink</Titulo>
          {motivo && etapa === "email" ? <Text style={estilos.suave}>{motivo}</Text> : null}

          {etapa === "email" ? (
            <>
              <Text style={estilos.texto}>Entre com o seu e-mail. Mandamos um código de 6 dígitos.</Text>
              <Campo
                value={email}
                onChangeText={setEmail}
                placeholder="voce@exemplo.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
                returnKeyType="send"
                onSubmitEditing={() => emailOk && void pedir()}
              />
              <Erro>{erro}</Erro>
              <Botao titulo="Enviar código" onPress={pedir} disabled={!emailOk} carregando={carregando} />
            </>
          ) : (
            <>
              <Text style={estilos.texto}>
                Se {email.trim()} puder entrar, o código chega em até 1 minuto. Ele vale por 10 minutos.
              </Text>
              <Campo
                value={codigo}
                onChangeText={(t) => setCodigo(t.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                keyboardType="number-pad"
                inputMode="numeric"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
                style={{ fontSize: 24, letterSpacing: 8, textAlign: "center" }}
                onSubmitEditing={() => codigo.length === 6 && void verificar()}
              />
              <Erro>{erro}</Erro>
              <Botao titulo="Entrar" onPress={verificar} disabled={codigo.length !== 6} carregando={carregando} />
              <Botao
                titulo="Usar outro e-mail"
                variante="secundario"
                onPress={() => {
                  setEtapa("email");
                  setErro(null);
                }}
                disabled={carregando}
              />
              <Botao titulo="Mandar outro código" variante="secundario" onPress={pedir} disabled={carregando} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
