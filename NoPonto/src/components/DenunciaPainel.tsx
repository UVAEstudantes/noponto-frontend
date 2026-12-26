import React, { useRef, useState } from "react";
import { Keyboard, Text, TextInput, View } from "react-native";
import { Flag } from "lucide-react-native";
import {
  BotaoDemo,
  PainelDemo,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import {
  DESCRICAO_DENUNCIA_MAXIMA,
  ErroPerfilPublico,
  MOTIVOS_DENUNCIA,
  perfilPublicoApi,
  type MotivoDenuncia,
  type PedidoDenuncia,
} from "@/src/services/perfilPublico";
import { hapticConfirmacao } from "@/src/utils/haptics";

// Denúncia de comentário ou de perfil: motivo obrigatório,
// descrição opcional e botão no rodapé do painel, junto do teclado.
// Sucesso e falha vão no toast padrão; a descrição fica preservada
// se o envio falhar.

export default function DenunciaPainel({
  alvo,
  onFechar,
}: {
  alvo: { tipo: "comentario"; avaliacaoId: string; nomeExibicao: string }
    | { tipo: "perfil"; nomeExibicao: string };
  onFechar: () => void;
}) {
  const { cores, texto, secundario, escuro } = useVisualDemo();
  const [motivo, setMotivo] = useState<MotivoDenuncia | null>(null);
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const lock = useRef(false);

  const enviar = async () => {
    if (lock.current) return;
    if (!motivo) {
      setErro("Escolha o motivo da denúncia.");
      return;
    }
    lock.current = true;
    setEnviando(true);
    setErro("");
    Keyboard.dismiss();
    const pedido: PedidoDenuncia =
      alvo.tipo === "comentario"
        ? {
            tipo: "comentario",
            avaliacaoId: alvo.avaliacaoId,
            nomeExibicaoAlvo: alvo.nomeExibicao,
            motivo,
            descricao,
          }
        : {
            tipo: "perfil",
            nomeExibicaoAlvo: alvo.nomeExibicao,
            motivo,
            descricao,
          };
    try {
      const { sessao } = await contaSessaoAparelho
        .restaurar()
        .catch(() => ({ sessao: null }));
      await perfilPublicoApi.denunciar(pedido, sessao?.token);
      mostrarToast({
        tipo: "sucesso",
        titulo: "Denúncia enviada",
        descricao: "Obrigado. A equipe vai analisar sem avisar a pessoa.",
      });
      hapticConfirmacao();
      onFechar();
    } catch (falha) {
      const mensagem =
        falha instanceof ErroPerfilPublico
          ? falha.message
          : "Não foi possível enviar a denúncia agora. Tente de novo em instantes.";
      setErro(mensagem);
      mostrarToast({ tipo: "erro", titulo: "Denúncia não enviada", descricao: mensagem });
    } finally {
      lock.current = false;
      setEnviando(false);
    }
  };

  return (
    <PainelDemo
      titulo={alvo.tipo === "comentario" ? "Denunciar comentário" : "Denunciar perfil"}
      onFechar={() => {
        if (!lock.current) onFechar();
      }}
      rodape={
        <View style={{ gap: 8 }}>
          <BotaoDemo
            disabled={enviando || !motivo}
            onPress={() => void enviar()}
          >
            {enviando ? "Enviando…" : "Enviar denúncia"}
          </BotaoDemo>
          <BotaoDemo secundario disabled={enviando} onPress={onFechar}>
            Cancelar
          </BotaoDemo>
        </View>
      }
    >
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Flag size={22} color={cores.textoDestaque} />
        <Text style={[secundario, { flex: 1 }]}>
          {alvo.tipo === "comentario"
            ? `Você está denunciando o comentário de @${alvo.nomeExibicao}. A pessoa não fica sabendo quem denunciou.`
            : `Você está denunciando o perfil @${alvo.nomeExibicao}. A pessoa não fica sabendo quem denunciou.`}
        </Text>
      </View>
      <Text style={[texto, { fontWeight: "800" }]}>Qual é o motivo?</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Motivo da denúncia"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {MOTIVOS_DENUNCIA.map((item) => {
          const escolhido = motivo === item.valor;
          return (
            <PressablePadrao
              key={item.valor}
              accessibilityRole="radio"
              accessibilityLabel={item.rotulo}
              accessibilityState={{ selected: escolhido }}
              onPress={() => {
                setMotivo(item.valor);
                setErro("");
              }}
              android_ripple={{ color: "rgba(127,127,127,.14)" }}
              style={{
                minHeight: 42,
                justifyContent: "center",
                borderRadius: 999,
                borderWidth: 1,
                borderColor: escolhido
                  ? escuro
                    ? "rgba(255,193,7,.55)"
                    : "#D9A400"
                  : cores.borda,
                backgroundColor: escolhido
                  ? escuro
                    ? "rgba(255,193,7,.18)"
                    : "#FFF3C4"
                  : cores.fundoInput,
                paddingHorizontal: 14,
                paddingVertical: 9,
              }}
            >
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 14,
                  fontWeight: escolhido ? "800" : "600",
                }}
              >
                {item.rotulo}
              </Text>
            </PressablePadrao>
          );
        })}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={[texto, { fontWeight: "700" }]}>
          Quer contar mais? (opcional)
        </Text>
        <TextInput
          accessibilityLabel="Descrição da denúncia, opcional"
          value={descricao}
          onChangeText={setDescricao}
          maxLength={DESCRICAO_DENUNCIA_MAXIMA}
          multiline
          editable={!enviando}
          placeholder="Conte o que aconteceu, sem dados pessoais de ninguém."
          placeholderTextColor={cores.textoSecundario}
          style={[
            texto,
            {
              minHeight: 96,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: cores.borda,
              backgroundColor: cores.fundoInput,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 15,
              lineHeight: 21,
              textAlignVertical: "top",
            },
          ]}
        />
        <Text style={[secundario, { fontSize: 12, textAlign: "right" }]}>
          {descricao.length}/{DESCRICAO_DENUNCIA_MAXIMA}
        </Text>
      </View>
      {!!erro && (
        <Text accessibilityRole="alert" style={{ color: cores.perigo, lineHeight: 21 }}>
          {erro}
        </Text>
      )}
    </PainelDemo>
  );
}
