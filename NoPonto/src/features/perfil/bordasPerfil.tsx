import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import {
  BORDAS_PERFIL,
  type ColecaoBordaPerfil,
} from "./bordasImagens";
import {
  GEOMETRIA_MOLDURA,
  encaixeCirculoMoldura,
} from "./geometriaMoldura";
import { useImagemPrateleira } from "@/src/features/prateleira/prateleiraAparelho";

export type { ColecaoBordaPerfil };

// Escolha da borda do perfil: colecao (A com placa do nivel, B sem
// placa) e, opcionalmente, um nivel abaixo do atual ja desbloqueado.
// nivel null = acompanha o nivel atual (padrao e o comportamento de
// quem nunca escolheu uma borda antiga). A escolha fica neste
// aparelho, como a colecao ja ficava; outra pessoa so ve a borda
// quando o servidor passar a mandar a escolha no perfil publico.
export type EscolhaBordaPerfil = {
  colecao: ColecaoBordaPerfil;
  nivel: number | null;
};

const CHAVE = "@noponto/escolha-borda-perfil-v2";
const CHAVE_ANTIGA = "@noponto/colecao-borda-perfil-v1";
let atual: EscolhaBordaPerfil = { colecao: "a", nivel: null };
let carregou = false;
const ouvintes = new Set<() => void>();

function avisar() {
  ouvintes.forEach((o) => o());
}

function interpretar(valor: string | null): EscolhaBordaPerfil | null {
  if (!valor) return null;
  try {
    const bruto = JSON.parse(valor) as Partial<EscolhaBordaPerfil>;
    if (bruto.colecao !== "a" && bruto.colecao !== "b") return null;
    const nivel =
      typeof bruto.nivel === "number" && Number.isFinite(bruto.nivel)
        ? Math.min(8, Math.max(1, Math.floor(bruto.nivel)))
        : null;
    return { colecao: bruto.colecao, nivel };
  } catch {
    return null;
  }
}

function carregarUmaVez() {
  if (carregou) return;
  carregou = true;
  AsyncStorage.getItem(CHAVE)
    .then(async (valor) => {
      const escolha = interpretar(valor);
      if (escolha) {
        atual = escolha;
        avisar();
        return;
      }
      // Migracao: quem ja tinha escolhido a colecao mantem a colecao,
      // acompanhando o nivel atual como antes.
      const antiga = await AsyncStorage.getItem(CHAVE_ANTIGA).catch(
        () => null,
      );
      if (antiga === "a" || antiga === "b") {
        atual = { colecao: antiga, nivel: null };
        avisar();
      }
    })
    .catch(() => {});
}

export function useEscolhaBordaPerfil(): EscolhaBordaPerfil {
  const [escolha, setEscolha] = useState(atual);
  useEffect(() => {
    const ouvir = () => setEscolha(atual);
    ouvintes.add(ouvir);
    carregarUmaVez();
    ouvir();
    return () => {
      ouvintes.delete(ouvir);
    };
  }, []);
  return escolha;
}

export function salvarEscolhaBordaPerfil(escolha: EscolhaBordaPerfil) {
  atual = escolha;
  avisar();
  void AsyncStorage.setItem(CHAVE, JSON.stringify(escolha)).catch(() => {});
}

// Nivel da borda que aparece: o escolhido, nunca acima do nivel
// atual (borda de nivel nao desbloqueado nao aparece, mesmo se a
// escolha veio de uma conta com mais XP neste aparelho).
export function nivelBordaResolvido(
  escolha: EscolhaBordaPerfil,
  nivelAtual: number,
): number {
  const teto = Math.min(8, Math.max(1, Math.floor(nivelAtual || 1)));
  if (!escolha.nivel) return teto;
  return Math.min(teto, Math.max(1, Math.floor(escolha.nivel)));
}

export function imagemBordaPerfil(nivel: number, colecao: ColecaoBordaPerfil) {
  const i = Math.min(8, Math.max(1, Math.floor(nivel || 1))) - 1;
  return BORDAS_PERFIL[colecao][i];
}

// Avatar no centro da abertura, borda por cima. Regra unica
// (geometriaMoldura): caixa externa de 1,34x o tamanho pedido e
// circulo do meio com 60% da caixa, centrado em 47,5% da altura,
// o mesmo circulo da moldura de conquista. Quem chama ja desenha
// o avatar nesse diametro exato; aqui ele so e posicionado e
// recortado redondo, sem escala (escala + overflow vazava o
// fundo quadrado atras da moldura no Android).
export function AvatarComBorda({
  tamanho,
  nivel,
  colecao,
  children,
}: {
  tamanho: number;
  nivel: number;
  colecao: ColecaoBordaPerfil;
  children: React.ReactNode;
}) {
  const nivelLimpo = Math.min(8, Math.max(1, Math.floor(nivel || 1)));
  const bordaUri = useImagemPrateleira(`moldura-perfil-${colecao}-${nivelLimpo}`, imagemBordaPerfil(nivel, colecao));
  const externo = tamanho * GEOMETRIA_MOLDURA.externoAvatar;
  const encaixe = encaixeCirculoMoldura(externo, false);
  return (
    <View
      pointerEvents="none"
      style={{
        width: externo,
        height: externo,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          width: encaixe.diametro,
          height: encaixe.diametro,
          left: (externo - encaixe.diametro) / 2,
          top: externo * GEOMETRIA_MOLDURA.centroY - encaixe.diametro / 2,
          borderRadius: encaixe.diametro / 2,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {children}
      </View>
      <Image
        source={{ uri: bordaUri }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        style={{ position: "absolute", width: externo, height: externo }}
      />
    </View>
  );
}
