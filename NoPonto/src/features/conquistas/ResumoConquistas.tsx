import React, { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Image, Modal, Text, View } from "react-native";
import { Trophy } from "lucide-react-native";
import { BotaoDemo, useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import {
  progressoNivel,
  trofeus,
  xpDosConquistados,
  type Trofeu,
} from "./catalogoConquistas";
import {
  assinarEstadoConquistas,
  carregarEstadoConquistas,
  estadoConquistasAtual,
  type EstadoConquistas,
} from "./estadoConquistas";
import {
  assinarCelebracoes,
  celebracaoAtual,
  fecharCelebracaoAtual,
} from "./acoesConquistas";
import { imagensInsignias } from "./imagensInsignias";

// Resumo local das conquistas para aparecer fora da tela de
// conquistas: perfil proprio e card publico do proprio perfil.
// Nesta fatia o estado e deste aparelho, sem servidor, entao nunca
// mostrar isto no perfil de outra pessoa.

export function useEstadoConquistas(): EstadoConquistas {
  const [estado, setEstado] = useState<EstadoConquistas>(
    estadoConquistasAtual,
  );
  useEffect(() => {
    let ativo = true;
    const atualizar = () => {
      if (ativo) setEstado(estadoConquistasAtual());
    };
    const desassinar = assinarEstadoConquistas(atualizar);
    void carregarEstadoConquistas().then(atualizar);
    return () => {
      ativo = false;
      desassinar();
    };
  }, []);
  // Voltar para a tela (ex.: Conquistas -> Perfil, com o Perfil
  // congelado fora de foco) recarrega do armazenamento: nivel,
  // destaque e trofeus refletem o que mudou sem reiniciar o app.
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      void carregarEstadoConquistas().then((e) => {
        if (ativo) setEstado(e);
      });
      return () => {
        ativo = false;
      };
    }, []),
  );
  return estado;
}

// Hospedeiro global da celebracao: montado uma vez no layout, mostra
// a fila de trofeus recem-ganhos venha o desbloqueio de onde vier
// (favoritar no mapa, avaliar em Linhas, conta no Perfil...).
export function CelebracaoConquistasHost() {
  const [, setVersao] = useState(0);
  useEffect(
    () => assinarCelebracoes(() => setVersao((v) => v + 1)),
    [],
  );
  return (
    <CelebracaoConquista
      trofeu={celebracaoAtual()}
      aoFechar={fecharCelebracaoAtual}
    />
  );
}

export function TagNivel({
  estado,
  centralizada = false,
}: {
  estado: EstadoConquistas;
  // Card do perfil publico e centralizado; a tag acompanha em vez de
  // ficar presa na esquerda pelo alignSelf padrao.
  centralizada?: boolean;
}) {
  const { cores } = useVisualDemo();
  const nivel = progressoNivel(xpDosConquistados(estado.conquistados));
  return (
    <View
      accessibilityLabel={`Nível ${nivel.atual.nivel}, ${nivel.atual.titulo}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        alignSelf: centralizada ? "center" : "flex-start",
        justifyContent: "center",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: "#FFC107",
      }}
    >
      <Trophy size={13} color={cores.textoSobrePrimario} />
      <Text
        style={{
          color: cores.textoSobrePrimario,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "800",
          textAlign: "center",
        }}
      >
        Nível {nivel.atual.nivel} · {nivel.atual.titulo}
      </Text>
    </View>
  );
}

export function BarraNivel({ estado }: { estado: EstadoConquistas }) {
  const { cores, texto, secundario } = useVisualDemo();
  const xp = xpDosConquistados(estado.conquistados);
  const nivel = progressoNivel(xp);
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <Text style={[texto, { fontSize: 15, fontWeight: "800" }]}>
          Nível {nivel.atual.nivel} · {nivel.atual.titulo}
        </Text>
        <Text style={[texto, { fontWeight: "800" }]}>{xp} XP</Text>
      </View>
      <View
        accessibilityLabel={`Progresso de XP: ${Math.round(nivel.fracao * 100)} por cento`}
        style={{
          height: 12,
          borderRadius: 999,
          backgroundColor: cores.fundoSecundario,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${Math.round(nivel.fracao * 100)}%`,
            backgroundColor: "#FFC107",
            borderRadius: 999,
          }}
        />
      </View>
      <Text style={secundario}>
        {nivel.proximo
          ? `Faltam ${nivel.proximo.xpMinimo - xp} XP para o nível ${nivel.proximo.nivel}, ${nivel.proximo.titulo}.`
          : "Nível máximo. A cidade inteira conhece você."}
      </Text>
    </View>
  );
}

export function DestaqueConquistas({
  estado,
  tamanho = 76,
}: {
  estado: EstadoConquistas;
  tamanho?: number;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const destaques = estado.destaque
    .map((id) => trofeus.find((t) => t.id === id))
    .filter((t): t is Trofeu => !!t);
  if (destaques.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={[texto, { fontSize: 15, fontWeight: "800" }]}>
        Conquistas em destaque
      </Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {destaques.map((trofeu) => {
          const imagem = trofeu.imagem
            ? imagensInsignias[trofeu.imagem]
            : undefined;
          return (
            <View
              key={trofeu.id}
              accessibilityLabel={`Conquista em destaque: ${trofeu.nome}`}
              style={{ alignItems: "center", gap: 4, width: tamanho + 8 }}
            >
              {imagem ? (
                <Image
                  source={{ uri: imagem }}
                  accessibilityIgnoresInvertColors
                  style={{
                    width: tamanho,
                    height: tamanho,
                    borderRadius: 16,
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: tamanho,
                    height: tamanho,
                    borderRadius: tamanho / 2,
                    borderWidth: 4,
                    borderColor: "#FFC107",
                    backgroundColor: cores.fundoCard,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Trophy size={28} color="#B48200" />
                </View>
              )}
              <Text
                numberOfLines={1}
                style={[secundario, { fontSize: 11, textAlign: "center" }]}
              >
                {trofeu.nome}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Celebracao ao ganhar conquista: aparece na tela com a insignia,
// o nome e o XP, em vez de o trofeu so surgir na lista.
export function CelebracaoConquista({
  trofeu,
  aoFechar,
}: {
  trofeu: Trofeu | null;
  aoFechar: () => void;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  if (!trofeu) return null;
  const imagem = trofeu.imagem ? imagensInsignias[trofeu.imagem] : undefined;
  return (
    <Modal
      transparent
      animationType="fade"
      visible
      onRequestClose={aoFechar}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,.55)",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <View
          accessibilityRole="alert"
          style={{
            width: "100%",
            maxWidth: 360,
            borderRadius: 24,
            borderWidth: 2,
            borderColor: "#FFC107",
            backgroundColor: cores.fundoCard,
            alignItems: "center",
            gap: 10,
            padding: 24,
          }}
        >
          <Text style={[secundario, { fontWeight: "800" }]}>
            Conquista desbloqueada
          </Text>
          {imagem ? (
            <Image
              source={{ uri: imagem }}
              accessibilityIgnoresInvertColors
              style={{ width: 150, height: 150, borderRadius: 24 }}
              resizeMode="cover"
            />
          ) : (
            <Trophy size={72} color="#B48200" />
          )}
          <Text
            style={[
              texto,
              { fontSize: 24, fontWeight: "800", textAlign: "center" },
            ]}
          >
            {trofeu.nome}
          </Text>
          <Text style={[secundario, { textAlign: "center", lineHeight: 20 }]}>
            {trofeu.descricao}
          </Text>
          <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
            +{trofeu.xp} XP
          </Text>
          <View style={{ alignSelf: "stretch" }}>
            <BotaoDemo onPress={aoFechar}>Boa!</BotaoDemo>
          </View>
        </View>
      </View>
    </Modal>
  );
}
