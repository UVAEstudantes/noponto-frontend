import React, { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { Flag, Instagram, Lock, MessageCircle } from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import DenunciaPainel from "@/src/components/DenunciaPainel";
import {
  BotaoDemo,
  PainelDemo,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import {
  ErroPerfilPublico,
  perfilPublicoApi,
  type PerfilUsuario,
} from "@/src/services/perfilPublico";

// Perfil de outra pessoa, aberto ao tocar no avatar ou no @ do
// comentário. Privado mostra só avatar, @ e o aviso de privacidade.
// Público mostra apenas informações seguras: Instagram (se a pessoa
// colocou), desde quando usa e quantas avaliações fez. Login,
// localização e favoritos nunca aparecem aqui.

function membroDesdeTexto(valor?: string): string | null {
  if (!valor) return null;
  // O servidor manda só mês e ano ("2026-02"): montar a data no dia
  // 15 evita o fuso empurrar para o mês anterior.
  const mesAno = /^(\d{4})-(\d{2})$/.exec(valor.trim());
  const data = mesAno
    ? new Date(Number(mesAno[1]), Number(mesAno[2]) - 1, 15)
    : new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

export default function PerfilUsuarioPainel({
  nomeExibicao,
  avatarInicial,
  onFechar,
}: {
  nomeExibicao: string;
  avatarInicial?: {
    avatarTipo: PerfilUsuario["avatarTipo"];
    avatarCor: string;
    avatarOpcao: PerfilUsuario["avatarOpcao"];
  };
  onFechar: () => void;
}) {
  const { cores, texto, secundario, escuro } = useVisualDemo();
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [erro, setErro] = useState("");
  const [leitura, setLeitura] = useState(0);
  const [denunciando, setDenunciando] = useState(false);

  useEffect(() => {
    let ativo = true;
    setErro("");
    void (async () => {
      const { sessao } = await contaSessaoAparelho
        .restaurar()
        .catch(() => ({ sessao: null }));
      try {
        const resultado = await perfilPublicoApi.perfilDe(
          nomeExibicao,
          sessao?.token,
        );
        if (ativo) setPerfil(resultado);
      } catch (falha) {
        if (ativo) {
          setErro(
            falha instanceof ErroPerfilPublico
              ? falha.message
              : "Não foi possível abrir esse perfil agora.",
          );
        }
      }
    })();
    return () => {
      ativo = false;
    };
  }, [nomeExibicao, leitura]);

  if (denunciando) {
    return (
      <DenunciaPainel
        alvo={{ tipo: "perfil", nomeExibicao }}
        onFechar={() => setDenunciando(false)}
      />
    );
  }

  // No privado/indisponível vale o avatar já visto no comentário; a
  // resposta 404 não traz avatar nenhum para mostrar.
  const avatar = perfil?.publico ? perfil : (avatarInicial ?? perfil);
  const desde = membroDesdeTexto(perfil?.membroDesde);

  return (
    <PainelDemo
      titulo="Perfil"
      onFechar={onFechar}
      rodape={
        <View style={{ gap: 8 }}>
          <BotaoDemo secundario onPress={() => setDenunciando(true)}>
            Denunciar perfil
          </BotaoDemo>
          <BotaoDemo secundario onPress={onFechar}>
            Voltar
          </BotaoDemo>
        </View>
      }
    >
      <View style={{ alignItems: "center", gap: 10 }}>
        <AvatarUsuario
          nome={nomeExibicao}
          avatarTipo={avatar?.avatarTipo ?? "iniciais"}
          avatarCor={avatar?.avatarCor ?? "#14634C"}
          avatarOpcao={avatar?.avatarOpcao ?? "onibus"}
          tamanho={88}
        />
        <Text
          accessibilityRole="header"
          style={[texto, { fontSize: 23, fontWeight: "800" }]}
        >
          @{perfil?.nomeExibicao ?? nomeExibicao}
        </Text>
        {perfil?.publico &&
        perfil.nomePerfil &&
        perfil.nomePerfil !== perfil.nomeExibicao ? (
          <Text style={secundario}>{perfil.nomePerfil}</Text>
        ) : null}
        {perfil ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 6,
              backgroundColor: perfil.publico
                ? escuro
                  ? "rgba(21,152,117,.18)"
                  : "#E2F4EC"
                : cores.fundoInput,
              borderWidth: 1,
              borderColor: cores.bordaSuave,
            }}
          >
            {perfil.publico ? null : (
              <Lock size={14} color={cores.textoSecundario} />
            )}
            <Text
              style={{
                color: cores.textoPrimario,
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              {perfil.publico ? "Perfil público" : "Perfil privado ou indisponível"}
            </Text>
          </View>
        ) : null}
      </View>

      {!perfil && !erro ? (
        <View accessibilityLabel="Carregando perfil" style={{ gap: 10 }}>
          <Skeleton style={{ width: "62%", height: 15, borderRadius: 6, alignSelf: "center" }} />
          <Skeleton style={{ width: "84%", height: 13, borderRadius: 6, alignSelf: "center" }} />
          <Text style={[secundario, { textAlign: "center" }]}>
            Carregando perfil…
          </Text>
        </View>
      ) : erro ? (
        <View style={{ gap: 10 }}>
          <Text
            accessibilityRole="alert"
            style={{ color: cores.perigo, lineHeight: 21, textAlign: "center" }}
          >
            {erro}
          </Text>
          <BotaoDemo secundario onPress={() => setLeitura((v) => v + 1)}>
            Tentar novamente
          </BotaoDemo>
        </View>
      ) : perfil && !perfil.publico ? (
        <Text style={[secundario, { textAlign: "center", lineHeight: 22 }]}>
          Este perfil é privado ou não está disponível. Você vê só o
          avatar e o nome que a pessoa usa nos comentários; o resto
          fica só para ela.
        </Text>
      ) : perfil ? (
        <View style={{ gap: 12 }}>
          {perfil.instagram ? (
            <PressablePadrao
              accessibilityRole="link"
              accessibilityLabel={`Instagram de @${perfil.nomeExibicao}: @${perfil.instagram}`}
              onPress={() => {
                void Linking.openURL(
                  `https://instagram.com/${perfil.instagram}`,
                ).catch(() =>
                  mostrarToast({
                    tipo: "erro",
                    titulo: "Não foi possível abrir o Instagram",
                  }),
                );
              }}
              android_ripple={{ color: "rgba(127,127,127,.14)" }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 56,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 10,
                backgroundColor: cores.fundoInput,
                borderWidth: 1,
                borderColor: cores.bordaSuave,
              }}
            >
              <Instagram size={22} color={cores.textoDestaque} />
              <View style={{ flex: 1 }}>
                <Text style={[texto, { fontWeight: "700" }]}>
                  @{perfil.instagram}
                </Text>
                <Text style={[secundario, { fontSize: 13 }]}>Instagram</Text>
              </View>
            </PressablePadrao>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {perfil.totalAvaliacoes !== undefined ? (
              <View
                style={{
                  flex: 1,
                  borderRadius: 14,
                  padding: 14,
                  gap: 4,
                  backgroundColor: cores.fundoInput,
                  borderWidth: 1,
                  borderColor: cores.bordaSuave,
                }}
              >
                <MessageCircle size={20} color={cores.textoDestaque} />
                <Text style={[texto, { fontSize: 22, fontWeight: "800" }]}>
                  {perfil.totalAvaliacoes}
                </Text>
                <Text style={[secundario, { fontSize: 13 }]}>
                  {perfil.totalAvaliacoes === 1
                    ? "avaliação no NoPonto"
                    : "avaliações no NoPonto"}
                </Text>
              </View>
            ) : null}
            {desde ? (
              <View
                style={{
                  flex: 1,
                  borderRadius: 14,
                  padding: 14,
                  gap: 4,
                  backgroundColor: cores.fundoInput,
                  borderWidth: 1,
                  borderColor: cores.bordaSuave,
                }}
              >
                <Flag size={20} color={cores.textoDestaque} />
                <Text style={[texto, { fontSize: 16, fontWeight: "800" }]}>
                  {desde}
                </Text>
                <Text style={[secundario, { fontSize: 13 }]}>
                  usando o NoPonto desde
                </Text>
              </View>
            ) : null}
          </View>
          {!perfil.instagram &&
          perfil.totalAvaliacoes === undefined &&
          !desde ? (
            <Text style={[secundario, { textAlign: "center" }]}>
              Essa pessoa ainda não colocou informações públicas aqui.
            </Text>
          ) : null}
        </View>
      ) : null}
    </PainelDemo>
  );
}
