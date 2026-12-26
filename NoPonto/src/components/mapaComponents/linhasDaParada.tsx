import { useReducedMotion } from "react-native-reanimated";
import { buscarModais } from "@/src/services/mobilidadeRio";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions } from "react-native";
import { ChevronRight, Route } from "lucide-react-native";
import BotaoFechar from "@/src/components/ui/BotaoFechar";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import EstadoErro from "@/src/components/ui/EstadoErro";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import { categoriaModalV2, type CategoriaTransporteV2 } from "@/src/types/estruturaV2";
import { api } from "@/src/services/api";
import { useTema } from "@/src/hooks/useTema";
type Linha = { linhaId: string; codigo: string; nome: string; modalId?: string; sentidoId: string; sentido: string };
export interface LinhaFocoParada {
  linhaId: string;
  linhaIds: string[];
  codigo: string;
  nome: string;
  modal: CategoriaTransporteV2;
}
export function agruparLinhas(linhas: Linha[]) {
  const grupos = new Map<string, Linha & { sentidos: string[]; linhaIds: string[] }>();
  const normalizar = (valor: string) => valor.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  for (const linha of linhas) {
    // A mesma linha pode vir com IDs diferentes por sentido/padrao: para
    // quem le, codigo + nome + modal iguais sao uma linha so, e o
    // contador nao pode dizer "2 linhas" mostrando o mesmo codigo duas vezes.
    const chave = linha.codigo.trim()
      ? [linha.modalId ?? '', normalizar(linha.codigo), normalizar(linha.nome)].join('|')
      : linha.linhaId;
    const grupo = grupos.get(chave) ?? { ...linha, sentidos: [], linhaIds: [] };
    if (!grupo.linhaIds.includes(linha.linhaId)) grupo.linhaIds.push(linha.linhaId);
    const sentido = linha.sentido.trim().replace(/\s+/g, ' ');
    if (sentido && !grupo.sentidos.some(nome => normalizar(nome) === normalizar(sentido))) grupo.sentidos.push(sentido);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()];
}
export default function LinhasDaParada({ paradaId, nome, onFocarLinha }: {
  paradaId: string; nome?: string; onFocarLinha?: (linha: LinhaFocoParada) => void;
}) {
  const { cores, temaAtual } = useTema();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [modais, setModais] = useState<Record<string, string>>({});
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const aberto = abertaId === paradaId;
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => { setAbertaId(null); setLinhas(null); setErro(false); }, [paradaId]);
  useEffect(() => {
    if (!aberto || linhas !== null) return;
    const controller = new AbortController();
    setLinhas(null); setErro(false);

    void api.get<Linha[]>(`/paradas/${encodeURIComponent(paradaId)}/linhas`, { signal: controller.signal }).then(response => {
      if (controller.signal.aborted) return;
      if (!response.ok || !Array.isArray(response.data)) { setErro(true); return; }
      setLinhas(response.data);
    }).catch(() => { if (!controller.signal.aborted) setErro(true); });
    return () => controller.abort();
  }, [aberto, paradaId, tentativa, linhas]);
  useEffect(() => {
    if (!aberto) return;
    let live = true;
    void buscarModais().then(items => { if (live) setModais(Object.fromEntries(items.map(m => [m.id, m.nome]))); }).catch(() => {});
    return () => { live = false; };
  }, [aberto]);
  const grupos = agruparLinhas(linhas ?? []);
  const variosModais = new Set(grupos.map(l => l.modalId).filter(Boolean)).size > 1;
  const focarLinha = async (linha: (typeof grupos)[number]) => {
    if (!onFocarLinha) return;
    let modalNome = linha.modalId ? modais[linha.modalId] : undefined;
    if (!modalNome && linha.modalId) {
      const catalogo = await buscarModais().catch(() => []);
      modalNome = catalogo.find((modal) => modal.id === linha.modalId)?.nome;
    }
    setAbertaId(null);
    onFocarLinha({
      linhaId: linha.linhaId,
      linhaIds: linha.linhaIds,
      codigo: linha.codigo,
      nome: linha.nome,
      modal: categoriaModalV2(modalNome ?? linha.modalId) ?? "onibus",
    });
  };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Ver linhas que passam nesta parada" accessibilityState={{ expanded: aberto }} onPress={() => setAbertaId(paradaId)} hitSlop={6} android_ripple={{ color: "rgba(16,185,129,.2)", borderless: true }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: temaAtual === "escuro" ? "#173D36" : "#E0F3EC" }}><Route size={22} color={temaAtual === "escuro" ? "#8CE0BF" : "#14634C"}/></Pressable>
    <Modal visible={aberto} transparent animationType={reduced ? "none" : "fade"} statusBarTranslucent onRequestClose={() => setAbertaId(null)}>
      <StatusBar barStyle={temaAtual === "escuro" ? "light-content" : "dark-content"} />
      <SafeAreaView style={{ flex: 1, backgroundColor: "rgba(0,0,0,.58)", justifyContent: "center", padding: 20 }}>
        <Pressable accessibilityLabel="Fechar linhas da parada" onPress={() => setAbertaId(null)} style={{ position: "absolute", inset: 0 }}/>
        <View accessibilityViewIsModal style={{ maxHeight: Math.min(560, (height - insets.top - insets.bottom - 40) * .82), width: "100%", maxWidth: 440, alignSelf: "center", borderRadius: 26, backgroundColor: cores.fundoPainel, padding: 20, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}><View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: cores.textoPrimario, fontSize: 20, fontWeight: "800" }}>Linhas nesta parada</Text>
            <Text style={{ color: temaAtual === "escuro" ? "#B8C2CC" : "#596575", fontSize: 14, lineHeight: 21, marginTop: 5 }}>{nome ?? "Parada"}{linhas !== null && !erro ? ` · ${grupos.length} ${grupos.length === 1 ? "linha" : "linhas"}` : ""}</Text>
          </View><BotaoFechar rotulo="Fechar" onPress={() => setAbertaId(null)} /></View>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ flexShrink: 1, minHeight: 0 }} contentContainerStyle={{ paddingBottom: 36 }}>
            {erro ? <EstadoErro titulo="Não foi possível consultar as linhas" descricao="Confira sua conexão e tente de novo." aoTentarNovamente={() => setTentativa(v => v + 1)} />
              : linhas === null ? <View accessibilityLabel="Carregando linhas da parada" style={{ paddingVertical: 6 }}>
                {[0,1,2].map(i => <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: cores.bordaSuave }}>
                  <View style={{ width: 46, height: 28, borderRadius: 10, backgroundColor: cores.fundoSecundario }}/>
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ width: i === 1 ? "55%" : "72%", height: 14, borderRadius: 6, backgroundColor: cores.fundoSecundario }}/>
                    <View style={{ width: "42%", height: 11, borderRadius: 5, backgroundColor: cores.fundoSecundario }}/>
                  </View>
                </View>)}
              </View>
              : linhas.length === 0 ? <EstadoErro titulo="Nenhuma linha nesta parada" descricao="Não há linhas publicadas para este ponto." aoTentarNovamente={() => setTentativa(v => v + 1)} />
              : grupos.map(l => {
                const categoria = categoriaModalV2(
                  (l.modalId ? modais[l.modalId] : undefined) ?? l.modalId) ?? "onibus";
                const identidade = identidadeModalMapa(categoria);
                const nomeFinal = apresentarIdentidadeLinha({ codigo: l.codigo, nome: l.nome, modal: categoria });
                return <PressablePadrao key={l.linhaIds.join("|")} semEscala
                  disabled={!onFocarLinha}
                  accessibilityRole={onFocarLinha ? "button" : undefined}
                  accessibilityLabel={onFocarLinha ? `Ver linha ${nomeFinal.titulo} em foco no mapa` : undefined}
                  onPress={() => { void focarLinha(l); }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12,
                    minHeight: 64, padding: 12, marginBottom: 8, borderRadius: 16,
                    borderWidth: 1, borderColor: cores.bordaSuave,
                    backgroundColor: cores.fundoCard }}>
                  <View style={{ width: 4, alignSelf: "stretch", borderRadius: 2,
                    backgroundColor: identidade.cor }} />
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ minWidth: 52, maxWidth: "58%", flexShrink: 1,
                        backgroundColor: cores.fundoSecundario,
                        paddingHorizontal: 8, paddingVertical: 7, borderRadius: 11 }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}
                          style={{ color: cores.textoPrimario, fontWeight: "800", textAlign: "center" }}>{nomeFinal.titulo}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0, flexDirection: "row",
                        flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                        <Text numberOfLines={2} style={{ flexShrink: 1, color: cores.textoPrimario, fontWeight: "700", fontSize: 15 }}>{nomeFinal.subtitulo || nomeFinal.titulo}</Text>
                        {nomeFinal.turistica && <SeloTuristica />}
                      </View>
                    </View>
                    {!!l.sentidos.length && <Text style={{ color: cores.textoSecundario, fontSize: 13, lineHeight: 18 }}>{l.sentidos.length > 1 ? "Sentidos: " : "Sentido: "}{l.sentidos.join(" · ")}</Text>}
                    {variosModais && !!l.modalId && !!modais[l.modalId] && <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>{modais[l.modalId]}</Text>}
                  </View>
                  {!!onFocarLinha && <View style={{ width: 32, height: 32, borderRadius: 16,
                    alignItems: "center", justifyContent: "center",
                    backgroundColor: cores.fundoSecundario }}>
                    <ChevronRight size={18} color={cores.textoSecundario} />
                  </View>}
                </PressablePadrao>;
              })}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  </>;
}
