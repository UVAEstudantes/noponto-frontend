import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { BORDAS_PERFIL, type ColecaoBordaPerfil } from "./bordasImagens";

export type { ColecaoBordaPerfil };
const CHAVE = "@noponto/colecao-borda-perfil-v1";
let atual: ColecaoBordaPerfil = "a";
const ouvintes = new Set<() => void>();
export function useColecaoBordaPerfil() {
  const [colecao, setColecao] = useState(atual);
  useEffect(() => {
    const ouvir = () => setColecao(atual);
    ouvintes.add(ouvir);
    AsyncStorage.getItem(CHAVE).then((v) => {
      if (v === "a" || v === "b") { atual = v; ouvintes.forEach((o) => o()); }
    }).catch(() => {});
    return () => { ouvintes.delete(ouvir); };
  }, []);
  return colecao;
}
export function salvarColecaoBordaPerfil(colecao: ColecaoBordaPerfil) {
  atual = colecao;
  ouvintes.forEach((o) => o());
  void AsyncStorage.setItem(CHAVE, colecao).catch(() => {});
}
export function imagemBordaPerfil(nivel: number, colecao: ColecaoBordaPerfil) {
  const i = Math.min(8, Math.max(1, Math.floor(nivel || 1))) - 1;
  return BORDAS_PERFIL[colecao][i];
}
// Avatar no centro, borda por cima. A arte tem respiro proprio;
// o avatar ocupa a abertura interna sem cobrir o detalhe.
export function AvatarComBorda({ tamanho, nivel, colecao, children }: {
  tamanho: number; nivel: number; colecao: ColecaoBordaPerfil; children: React.ReactNode;
}) {
  const externo = tamanho * 1.34;
  return (
    <View pointerEvents="none" style={{ width: externo, height: externo, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, overflow: "hidden" }}>{children}</View>
      <Image source={{ uri: imagemBordaPerfil(nivel, colecao) }} resizeMode="contain"
        style={{ position: "absolute", width: externo, height: externo }} />
    </View>
  );
}
