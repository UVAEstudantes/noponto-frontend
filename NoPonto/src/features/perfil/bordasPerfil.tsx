import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import {
  BORDAS_PERFIL,
  type ColecaoBordaPerfil,
} from "./bordasImagens";
import { GEOMETRIA_MOLDURA } from "./geometriaMoldura";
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

// Avatar atras, borda por cima, na mesma caixa quadrada
// (geometriaMoldura, catalogo v6): caixa externa de 1,34x o
// tamanho pedido, disco/abertura de 450/768 da caixa, centro em
// 0,5/0,5. Quem chama desenha o avatar do site na caixa inteira
// (sem recorte extra) ou a reserva/iniciais no disco visivel;
// aqui ele so e centrado, sem escala nem recorte novo.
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
      {/* Mesmo centro da caixa da moldura, sem recorte extra: o
          filho do site ja e a caixa inteira em disco transparente;
          reserva/iniciais ja vem no disco visivel recortado. */}
      <View
        style={{
          position: "absolute",
          width: externo,
          height: externo,
          left: 0,
          top: 0,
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
