import type { OpcaoBusca } from "@/src/types/transporte";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTema } from "@/src/hooks/useTema";
import { ChevronRight, Clock3, CornerUpLeft, Eye, MapPin, Search, SearchX, Star } from "lucide-react-native";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";
import {
  formatarDistanciaParada,
  rotuloTipoBusca,
  type ParadaProxima,
} from "@/src/services/searchContext";
import BotaoFavorito from "@/src/components/botaoFavorito";
import type { LugarBusca } from "@/src/services/rotasApi";
import SeloTuristica from "@/src/components/seloTuristica";
import {
  apresentarIdentidadeLinha,
  ehLinhaBarcaTuristica,
} from "@/src/services/searchPresentation";
import React from "react";
import { ScrollView, Text, View, ViewStyle } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import EstadoErro from "@/src/components/ui/EstadoErro";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

interface Props {
  recentes: OpcaoBusca[];
  resultados: OpcaoBusca[];
  // Contexto local ao focar: favoritos e paradas perto do usuario.
  favoritosItens?: OpcaoBusca[];
  paradasProximas?: ParadaProxima[];
  // Paradas achadas pelo nome, usadas no modo de escolha da programacao.
  paradasBuscadas?: ParadaProxima[];
  modoEscolhaParada?: boolean;
  onSelectParada?: (parada: ParadaProxima) => void;
  locais?: LugarBusca[];
  onSelectLocal?: (local: LugarBusca) => void;
  carregando?: boolean;
  // Termo atual e erro de rede: alimentam o estado vazio sem limpar a lista.
  termo?: string;
  erro?: boolean;
  onLimpar?: () => void;
  onTentarNovamente?: () => void;
  onSelect: (item: OpcaoBusca) => void;
  onSelectionStart?: () => void;
  style?: ViewStyle;
  maxHeight?: number;
  embedded?: boolean;
  favoritos?: { ids: ReadonlySet<string>; disabled: boolean; onToggle: (item: OpcaoBusca) => void };
}

export default function SearchSections({ recentes, resultados, favoritosItens = [],
  paradasProximas = [], paradasBuscadas = [], modoEscolhaParada = false,
  onSelectParada, locais = [], onSelectLocal, carregando = false, termo = "", erro = false,
  onLimpar, onTentarNovamente, onSelect, onSelectionStart, style, maxHeight = 400, embedded = false, favoritos }: Props) {
  const { cores, temaAtual } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const termoLimpo = termo.trim();
  // Paradas perto so no contexto inicial; com termo digitado quem manda
  // sao os resultados, e recentes/favoritos ja vem filtrados pelo termo.
  const paradasVisiveis = termoLimpo ? [] : paradasProximas;
  const total = recentes.length + favoritosItens.length + paradasVisiveis.length
    + paradasBuscadas.length + resultados.length + locais.length;
  if (!total && !carregando && !termoLimpo) return null;

  const cabecalho = (title: string, Icon: typeof Search) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 14, paddingTop: 10, paddingBottom: 5 }}>
      <Icon size={14} color={cores.textoSecundario} />
      <Text style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "700" }}>{title}</Text>
    </View>
  );

  const section = (title: string, values: OpcaoBusca[], Icon: typeof Search, recent = false) => values.length ? (
    <View>
      {cabecalho(title, Icon)}
      {values.map((item) => {
        const categoria = categoriaLinhaV2({ modal: item.linha.modal ?? "", tipoRota: item.linha.tipoRota ?? "" });
        const { Icon: IconeModal, cor, texto } = identidadeModalMapa(categoria);
        const corIcone = temaAtual === "escuro" ? cor : texto;
        const fundoIcone = `${cor}${temaAtual === "escuro" ? (recent ? "20" : "30") : (recent ? "10" : "1F")}`;
        const turistica = item.turistica
          ?? ehLinhaBarcaTuristica(item.linha.codigo, item.linha.nome);
        return <View key={item.linha.id} style={{ flexDirection: "row", alignItems: "center",
          borderBottomWidth: 1, borderBottomColor: cores.bordaSuave }}>
          <PressablePadrao semEscala onPressIn={onSelectionStart}
          onPress={() => onSelect(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.displayName}, ${rotuloTipoBusca(categoria)}, ${item.displaySubtitle}`}
          style={{ paddingHorizontal: 14, paddingVertical: 10, minHeight: 56,
            flex: 1, minWidth: 0, flexDirection: "row",
            alignItems: "center", gap: 11 }}>
          <View style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 11, alignItems: "center",
            justifyContent: "center", backgroundColor: fundoIcone }}>
            <IconeModal size={18} color={corIcone} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              <Text numberOfLines={1} style={{ flexShrink: 0, color: cores.textoPrimario, fontSize: 16, fontWeight: "700" }}>{item.displayName}</Text>
              {item.displayAlias ? <Text numberOfLines={1} style={{ flexShrink: 1, color: cores.textoSecundario, fontSize: 12, fontWeight: "500" }}>{item.displayAlias}</Text> : null}
              {turistica ? <SeloTuristica /> : (
              <View style={{ flexShrink: 0, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999,
                backgroundColor: fundoIcone }}>
                <Text numberOfLines={1} style={{ color: corIcone, fontSize: 12, fontWeight: "700" }}>
                  {rotuloTipoBusca(categoria)}
                </Text>
              </View>
              )}
            </View>
            <TextoDeslizante texto={item.displaySubtitle} style={{ color: cores.textoSecundario, fontSize: 12 }} />
          </View>
          {recent ? <CornerUpLeft size={16} color={cores.iconeSecundario} />
            : <ChevronRight size={17} color={cores.iconeSecundario} />}
        </PressablePadrao>
        {favoritos && <BotaoFavorito favorita={favoritos.ids.has(item.linha.id)}
          disabled={favoritos.disabled} nome={item.linha.nome} onPress={() => favoritos.onToggle(item)} />}
        </View>;
      })}
    </View>
  ) : null;

  const secaoDeParadas = (titulo: string, paradas: ParadaProxima[]) => paradas.length ? (
    <View>
      {cabecalho(titulo, MapPin)}
      {paradas.map((parada) => {
        const distancia = formatarDistanciaParada(parada.distanciaMetros);
        const modais = parada.modais ?? [];
        const observadas = parada.linhasObservadas ?? [];
        // Nome amigavel, nunca o codigo cru (TREM-SANTA-CRUZ vira
        // Santa Cruz); codigo curto de verdade continua codigo.
        const codigos = (parada.linhas ?? []).map(
          (linha) => apresentarIdentidadeLinha(linha).titulo,
        );
        const observadasAmigaveis = observadas.map(
          (codigo) => apresentarIdentidadeLinha({ codigo }).titulo,
        );
        const identidade = modais[0] ? identidadeModalMapa(modais[0]) : null;
        const IconeParada = identidade?.Icon ?? MapPin;
        const corIcone = identidade
          ? (temaAtual === "escuro" ? identidade.cor : identidade.texto)
          : cores.textoSecundario;
        const fundoIcone = identidade
          ? `${identidade.cor}${temaAtual === "escuro" ? "30" : "1F"}`
          : cores.fundoSecundario;
        const detalheLinhas = observadas.length
          ? `Sua linha ${observadasAmigaveis.slice(0, 3).join(", ")}`
          : codigos.length
            ? `Linhas ${codigos.slice(0, 3).join(", ")}${codigos.length > 3 ? ` e mais ${codigos.length - 3}` : ""}`
            : "";
        const detalhe = [detalheLinhas, distancia].filter(Boolean).join(" · ")
          || "Parada";
        const rotulosModais = modais.map((modal) => rotuloTipoBusca(modal));
        return (
        <PressablePadrao semEscala key={parada.paradaId} onPressIn={onSelectionStart}
          onPress={() => onSelectParada?.(parada)}
          accessibilityRole="button"
          accessibilityLabel={[
            `Parada ${parada.nome}`,
            ...rotulosModais,
            observadas.length ? `com sua linha observada ${observadasAmigaveis.join(", ")}` : "",
            distancia ? `a ${distancia}` : "",
          ].filter(Boolean).join(", ")}
          style={{ paddingHorizontal: 14, paddingVertical: 10, minHeight: 56, flexDirection: "row",
            alignItems: "center", gap: 11,
            borderBottomWidth: 1, borderBottomColor: cores.bordaSuave,
            backgroundColor: observadas.length ? "#F59E0B14" : undefined }}>
          <View style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 11, alignItems: "center",
            justifyContent: "center", backgroundColor: fundoIcone }}>
            <IconeParada size={18} color={corIcone} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, color: cores.textoPrimario, fontSize: 15, fontWeight: "700" }}>
                {parada.nome}
              </Text>
              {modais.map((modal) => {
                const identidadeModal = identidadeModalMapa(modal);
                const corModal = temaAtual === "escuro" ? identidadeModal.cor : identidadeModal.texto;
                return (
                  <View key={modal} style={{ flexShrink: 0, paddingHorizontal: 6, paddingVertical: 1,
                    borderRadius: 999,
                    backgroundColor: `${identidadeModal.cor}${temaAtual === "escuro" ? "30" : "1F"}` }}>
                    <Text numberOfLines={1} style={{ color: corModal, fontSize: 12, fontWeight: "700" }}>
                      {rotuloTipoBusca(modal)}
                    </Text>
                  </View>
                );
              })}
              {!!observadas.length && (
                <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 3,
                  paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999,
                  backgroundColor: temaAtual === "escuro" ? "#14532D" : "#DCFCE7" }}>
                  <Eye size={12} color={temaAtual === "escuro" ? "#86EFAC" : "#166534"} />
                  <Text numberOfLines={1} style={{ color: temaAtual === "escuro" ? "#86EFAC" : "#166534",
                    fontSize: 12, fontWeight: "700" }}>
                    Observada
                  </Text>
                </View>
              )}
            </View>
            <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontSize: 12 }}>
              {detalhe}
            </Text>
          </View>
          <ChevronRight size={17} color={cores.iconeSecundario} />
        </PressablePadrao>
        );
      })}
    </View>
  ) : null;
  const secaoParadas = secaoDeParadas("Paradas perto de você", paradasVisiveis);
  const secaoParadasBuscadas = secaoDeParadas("Paradas", paradasBuscadas);

  const secaoLocais = locais.length ? (
    <View>
      {cabecalho("Locais", MapPin)}
      {locais.map((local, i) => (
        <PressablePadrao semEscala key={`${local.nome}-${local.latitude}-${local.longitude}-${i}`}
          onPressIn={onSelectionStart} onPress={() => onSelectLocal?.(local)}
          accessibilityRole="button" accessibilityLabel={`Local ${local.nome}`}
          style={{ paddingHorizontal: 14, paddingVertical: 10, minHeight: 56, flexDirection: "row",
            alignItems: "center", gap: 11, borderBottomWidth: 1, borderBottomColor: cores.bordaSuave }}>
          <View style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 11, alignItems: "center",
            justifyContent: "center", backgroundColor: "#EF44441F" }}>
            <MapPin size={18} color="#EF4444" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontSize: 15, fontWeight: "700" }}>{local.nome}</Text>
            <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontSize: 12 }}>
              {[local.detalhe, local.tipo].filter(Boolean).join(" · ") || "Ver no mapa"}
            </Text>
          </View>
          <ChevronRight size={17} color={cores.iconeSecundario} />
        </PressablePadrao>
      ))}
    </View>
  ) : null;

  const vazio = !total && !carregando && termoLimpo ? (erro ? (
    <EstadoErro titulo="Não foi possível buscar agora"
      descricao="Verifique sua conexão e tente de novo."
      aoTentarNovamente={onTentarNovamente} />
  ) : (
    <View style={{ alignItems: "center", paddingHorizontal: 20, paddingVertical: 22, gap: 6 }}>
      <SearchX size={26} color={cores.iconeSecundario} />
      <Text accessibilityLiveRegion="polite" style={{ color: cores.textoPrimario, fontSize: 14,
        fontWeight: "700", textAlign: "center" }}>
        {`Nenhum resultado para “${termoLimpo}”`}
      </Text>
      <Text style={{ color: cores.textoSecundario, fontSize: 12, textAlign: "center" }}>
        {modoEscolhaParada
            ? "Confira o nome da parada ou toque numa parada no mapa."
            : "Confira o número da linha ou o nome do destino."}
      </Text>
      {onLimpar && (
        <PressablePadrao semEscala onPress={onLimpar} accessibilityRole="button"
          accessibilityLabel="Limpar busca"
          style={{ marginTop: 6, minHeight: 48, paddingHorizontal: 18, borderRadius: 999,
            alignItems: "center", justifyContent: "center",
            backgroundColor: cores.fundoSecundario }}>
          <Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: "700" }}>Limpar busca</Text>
        </PressablePadrao>
      )}
    </View>
  )) : null;

  return <Animated.View entering={movimentoReduzido ? undefined : FadeIn.duration(140)}
    exiting={movimentoReduzido ? undefined : FadeOut.duration(100)}
    layout={movimentoReduzido ? undefined : LinearTransition.duration(140)} style={[{ backgroundColor: cores.fundoCard,
      borderColor: cores.borda, borderWidth: embedded ? 0 : 1,
      borderRadius: embedded ? 0 : 16, overflow: "hidden" }, style]}>
    <ScrollView style={{ maxHeight }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
      {/* Com termo, resultados primeiro: recentes/favoritos que casam ficam
          abaixo, separados e sem esconder o resultado da busca. */}
      {termoLimpo ? <>
        {secaoParadasBuscadas}
        {secaoLocais}
        {section("Resultados", resultados, Search)}
        {section("Buscas recentes", recentes, Clock3, true)}
        {section("Favoritos", favoritosItens, Star)}
      </> : <>
        {section("Buscas recentes", recentes, Clock3, true)}
        {section("Favoritos", favoritosItens, Star)}
        {secaoParadas}
        {section("Resultados", resultados, Search)}
      </>}
      {vazio}
      {carregando && !resultados.length && !total ? (
        // Skeleton no formato das linhas de resultado; o contexto local ja
        // conhecido continua visivel acima, sem travar a busca.
        <View accessibilityLabel={modoEscolhaParada ? "Buscando paradas e linhas" : "Buscando linhas"}>
          {[0, 1, 2].map((linha) => (
            <View key={linha} style={{ flexDirection: "row", alignItems: "center", gap: 11,
              paddingHorizontal: 14, paddingVertical: 10,
              borderBottomWidth: 1, borderBottomColor: cores.bordaSuave }}>
              <Skeleton style={{ width: 36, height: 36, borderRadius: 11}} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton style={{ width: linha === 1 ? "52%" : "68%", height: 15, borderRadius: 5}} />
                <Skeleton style={{ width: "42%", height: 11, borderRadius: 5}} />
              </View>
            </View>
          ))}
        </View>
      ) : carregando ? (
        <Text style={{ padding: 12, color: cores.textoSecundario, fontSize: 12 }}>Buscando…</Text>
      ) : erro && total > 0 ? (
        <Text accessibilityLiveRegion="polite" style={{ padding: 12, color: cores.textoSecundario, fontSize: 12 }}>
          Sem conexão para atualizar os resultados.
        </Text>
      ) : null}
    </ScrollView>
  </Animated.View>;
}
