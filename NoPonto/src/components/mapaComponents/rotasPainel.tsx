import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUpDown, Briefcase, Footprints, GraduationCap, Home, MapPin, Navigation, School, SlidersHorizontal, Star, X } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import PressablePadrao from "../ui/PressablePadrao";
import type { LinhaParaMostrar } from "../mapOSM/types";
import { MODAIS_ROTA, buscarLugares, buscarRotas, type LugarBusca, type ModalRota, type OrdenacaoRotas, type PontoRota, type RotaPlanejada } from "@/src/services/rotasApi";
import { carregarEnderecos, removerEndereco, salvarEndereco, type EnderecoSalvo, type IconeEndereco } from "@/src/services/enderecosSalvos";

const CORES_PERNA = ["#FFC107", "#38BDF8", "#A78BFA", "#34D399"];
const ICONES: { id: IconeEndereco; rotulo: string; Icon: any }[] = [
  { id: "casa", rotulo: "Casa", Icon: Home }, { id: "trabalho", rotulo: "Trabalho", Icon: Briefcase },
  { id: "faculdade", rotulo: "Faculdade", Icon: GraduationCap }, { id: "escola", rotulo: "Escola", Icon: School },
  { id: "estrela", rotulo: "Favorito", Icon: Star }, { id: "pin", rotulo: "Lugar", Icon: MapPin },
];
const iconeDe = (id: IconeEndereco) => ICONES.find((i) => i.id === id)?.Icon ?? MapPin;
const fmtTempo = (min?: number | null) => min == null ? "—" : min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;
const fmtReal = (v?: number | null) => v == null ? "tarifa a confirmar" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const chegada = (min?: number | null) => min == null ? "" : new Date(Date.now() + min * 60000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function desenhoDaRota(rota: RotaPlanejada | null, origem: PontoRota | null, destino: PontoRota | null): LinhaParaMostrar[] {
  if (!rota) return [];
  const itens: LinhaParaMostrar[] = [];
  (rota.pernas ?? []).forEach((perna, i) => {
    const geo = (perna.geometria ?? []).map((p) => [p.latitude, p.longitude] as [number, number]);
    if (geo.length > 1) itens.push({ nome: perna.linhaCodigo ?? "Trecho", modal: perna.modal ?? undefined,
      cor: CORES_PERNA[i % CORES_PERNA.length], segmentos: [geo], coordenadas: geo,
      structureKey: `rota:${i}:${perna.linhaCodigo}:${geo.length}`, mostrarParadas: true,
      paradas: (perna.paradas ?? []).filter((p) => p.latitude != null && p.longitude != null)
        .map((p, j) => ({ paradaId: p.id ?? `rota-${i}-${j}`, nome: p.nome, ordem: p.ordem ?? j,
          latitude: p.latitude!, longitude: p.longitude!, posicaoLinha: j })) });
  });
  // Caminhadas como segmentos próprios (origem→embarque, troca, desembarque→destino).
  (rota.etapas ?? []).filter((e) => e.tipo === "caminhada" && (e.geometria?.length ?? 0) > 1)
    .forEach((e, i) => { const geo = e.geometria!.map((p) => [p.latitude, p.longitude] as [number, number]);
      itens.push({ nome: "Caminhada", cor: "#9CA3AF", segmentos: [geo], coordenadas: geo,
        structureKey: `rota-pe:${i}:${geo.length}`, mostrarParadas: false, paradas: [] }); });
  if (!itens.length && (rota.geometria?.length ?? 0) > 1) {
    const geo = rota.geometria!.map((p) => [p.latitude, p.longitude] as [number, number]);
    itens.push({ nome: rota.linhaCodigo ?? "Rota", cor: CORES_PERNA[0], segmentos: [geo], coordenadas: geo, structureKey: "rota:geral", mostrarParadas: false, paradas: [] });
  }
  void origem; void destino;
  return itens;
}

interface Props {
  localizacao: { latitude: number; longitude: number } | null;
  aoFechar: () => void;
  aoDesenhar: (linhas: LinhaParaMostrar[], pontos: { latitude: number; longitude: number }[], codigos: string[], apenasProximos: boolean) => void;
}

export default function RotasPainel({ localizacao, aoFechar, aoDesenhar }: Props) {
  const { cores } = useTema(); const insets = useSafeAreaInsets();
  const [origem, setOrigem] = useState<PontoRota | null>(null);
  const [destino, setDestino] = useState<PontoRota | null>(null);
  const [texto, setTexto] = useState({ origem: "", destino: "" });
  const [campo, setCampo] = useState<"origem" | "destino" | null>(null);
  const [sugestoes, setSugestoes] = useState<LugarBusca[]>([]);
  const [salvos, setSalvos] = useState<EnderecoSalvo[]>([]);
  const [modais, setModais] = useState<ModalRota[]>(MODAIS_ROTA.map((m) => m.id));
  const [filtros, setFiltros] = useState(false);
  const [ordenacao, setOrdenacao] = useState<OrdenacaoRotas>("tempo");
  const [baldeacoes, setBaldeacoes] = useState<0 | 1 | 2>(2);
  const [forcadas, setForcadas] = useState(""); const [costume, setCostume] = useState("");
  const [rotas, setRotas] = useState<RotaPlanejada[]>([]);
  const [selecionada, setSelecionada] = useState(0);
  const [buscando, setBuscando] = useState(false); const [mapeando, setMapeando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [apenasProximos, setApenasProximos] = useState(true);
  const [salvando, setSalvando] = useState<"origem" | "destino" | null>(null);
  const [nomeSalvar, setNomeSalvar] = useState(""); const [iconeSalvar, setIconeSalvar] = useState<IconeEndereco>("pin");
  const timer = useRef<any>(null);

  useEffect(() => { void carregarEnderecos().then(setSalvos); }, []);
  useEffect(() => { if (localizacao && !origem) { setOrigem({ ...localizacao, nome: "Minha localização" }); setTexto((t) => ({ ...t, origem: "Minha localização" })); } }, [localizacao]); // eslint-disable-line

  const rotaAtual = rotas[selecionada] ?? null;
  useEffect(() => {
    const pontos = [origem, destino].filter(Boolean) as PontoRota[];
    aoDesenhar(desenhoDaRota(rotaAtual, origem, destino), pontos,
      (rotaAtual?.pernas ?? []).map((p) => p.linhaCodigo ?? "").filter(Boolean), apenasProximos);
  }, [rotaAtual, origem, destino, apenasProximos]); // eslint-disable-line

  const digitar = (qual: "origem" | "destino", valor: string) => {
    setTexto((t) => ({ ...t, [qual]: valor })); setCampo(qual);
    if (qual === "origem") setOrigem(null); else setDestino(null);
    clearTimeout(timer.current);
    if (valor.trim().length < 3) { setSugestoes([]); return; }
    timer.current = setTimeout(() => { void buscarLugares(valor.trim()).then(setSugestoes); }, 350);
  };
  const escolher = (lugar: PontoRota) => {
    if (!campo) return;
    if (campo === "origem") setOrigem(lugar); else setDestino(lugar);
    setTexto((t) => ({ ...t, [campo]: lugar.nome })); setSugestoes([]); setCampo(null);
  };
  const buscar = async () => {
    if (!origem || !destino) { setErro("Escolha origem e destino nas sugestões."); return; }
    setBuscando(true); setMapeando(true); setErro(null); setRotas([]); setSelecionada(0);
    try {
      const r = await buscarRotas({ origem, destino, modaisPermitidos: modais, ordenacao,
        maximoBaldeacoes: baldeacoes, limite: 10,
        linhasForcadas: forcadas.split(/[+,\s]+/).filter(Boolean).slice(0, 3),
        linhasPreferidas: costume.split(/[+,\s]+/).filter(Boolean).slice(0, 6) },
        (parciais, ainda) => { setRotas(parciais); setMapeando(ainda); });
      setRotas(r.rotas); if (!r.rotas.length) setErro(r.motivoSemRota ?? "Nenhuma rota encontrada com esses filtros.");
    } catch (e: any) { setErro(e?.message ?? "Não foi possível buscar rotas agora."); }
    finally { setBuscando(false); setMapeando(false); }
  };

  const campoBusca = (qual: "origem" | "destino", rotulo: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: qual === "origem" ? cores.sucesso : cores.perigo }} />
      <TextInput value={texto[qual]} onChangeText={(v) => digitar(qual, v)} onFocus={() => setCampo(qual)}
        placeholder={rotulo} placeholderTextColor={cores.textoSecundario} accessibilityLabel={rotulo}
        style={{ flex: 1, minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: cores.fundoSecundario, color: cores.textoPrimario, fontSize: 15 }} />
      {(qual === "origem" ? origem : destino) && (
        <Pressable accessibilityLabel={`Salvar ${rotulo.toLowerCase()}`} hitSlop={8} style={{ minHeight: 48, justifyContent: "center" }}
          onPress={() => { setSalvando(qual); setNomeSalvar((qual === "origem" ? origem : destino)?.nome ?? ""); }}>
          <Star size={20} color={cores.iconePrimario} /></Pressable>)}
    </View>
  );

  return (
    <View style={{ position: "absolute", top: insets.top + 10, left: 12, right: 12, zIndex: 30,
      maxHeight: "82%", borderRadius: 20, backgroundColor: cores.fundoPainel, borderWidth: 1,
      borderColor: cores.bordaSuave, shadowColor: cores.sombra, shadowOpacity: 0.18, shadowRadius: 14, elevation: 10 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Navigation size={20} color={cores.iconePrimario} />
          <Text style={{ flex: 1, fontSize: 17, fontWeight: "800", color: cores.textoPrimario }}>Como chegar</Text>
          <Pressable onPress={aoFechar} accessibilityLabel="Fechar modo rotas" hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
            <X size={20} color={cores.textoPrimario} /></Pressable>
        </View>
        {campoBusca("origem", "Origem")}
        <Pressable accessibilityLabel="Inverter origem e destino" hitSlop={8} style={{ alignSelf: "flex-end", minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6 }}
          onPress={() => { setOrigem(destino); setDestino(origem); setTexto({ origem: texto.destino, destino: texto.origem }); }}>
          <ArrowUpDown size={16} color={cores.textoDestaque} /><Text style={{ color: cores.textoDestaque, fontWeight: "700", fontSize: 13 }}>Inverter</Text></Pressable>
        {campoBusca("destino", "Para onde você vai?")}
        {campo && sugestoes.length > 0 && (
          <View style={{ borderRadius: 14, borderWidth: 1, borderColor: cores.bordaSuave, overflow: "hidden" }}>
            {sugestoes.slice(0, 8).map((s, i) => (
              <Pressable key={`${s.nome}-${i}`} onPress={() => escolher(s)} style={{ minHeight: 52, paddingHorizontal: 12, justifyContent: "center", borderTopWidth: i ? 1 : 0, borderTopColor: cores.bordaSuave }}>
                <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 14 }}>{s.nome}</Text>
                {!!s.detalhe && <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontSize: 12 }}>{s.detalhe}</Text>}
              </Pressable>))}
          </View>)}
        {salvos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {salvos.map((s) => { const Icon = iconeDe(s.icone); return (
              <Pressable key={s.id} onPress={() => { setDestino(s); setTexto((t) => ({ ...t, destino: s.nome })); }}
                onLongPress={() => void removerEndereco(s.id).then(setSalvos)}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: cores.fundoSecundario }}>
                <Icon size={17} color={cores.iconePrimario} /><Text style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 13 }}>{s.nome}</Text>
              </Pressable>); })}
          </ScrollView>)}
        {salvando && (
          <View style={{ gap: 8, padding: 10, borderRadius: 14, backgroundColor: cores.fundoSecundario }}>
            <TextInput value={nomeSalvar} onChangeText={setNomeSalvar} placeholder="Nome: Casa, Trabalho, Faculdade…"
              placeholderTextColor={cores.textoSecundario} accessibilityLabel="Nome do endereço salvo"
              style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: cores.fundoCard, color: cores.textoPrimario }} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {ICONES.map(({ id, rotulo, Icon }) => (
                <Pressable key={id} onPress={() => setIconeSalvar(id)} accessibilityLabel={rotulo}
                  style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderRadius: 999,
                    backgroundColor: iconeSalvar === id ? cores.fundoPrimario : cores.fundoCard }}>
                  <Icon size={16} color={iconeSalvar === id ? cores.textoSobrePrimario : cores.iconePrimario} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: iconeSalvar === id ? cores.textoSobrePrimario : cores.textoPrimario }}>{rotulo}</Text>
                </Pressable>))}
            </View>
            <PressablePadrao onPress={() => { const ponto = salvando === "origem" ? origem : destino; if (!ponto || !nomeSalvar.trim()) return;
              void salvarEndereco({ nome: nomeSalvar.trim(), icone: iconeSalvar, latitude: ponto.latitude, longitude: ponto.longitude }).then(setSalvos); setSalvando(null); }}
              style={{ minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPrimario }}>
              <Text style={{ color: cores.textoSobrePrimario, fontWeight: "800" }}>Salvar endereço</Text></PressablePadrao>
          </View>)}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {MODAIS_ROTA.map((m) => { const ligado = modais.includes(m.id); return (
            <Pressable key={m.id} accessibilityLabel={`Modal ${m.rotulo}`} accessibilityState={{ selected: ligado }}
              onPress={() => setModais((atual) => ligado ? (atual.length > 1 ? atual.filter((x) => x !== m.id) : atual) : [...atual, m.id])}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999,
                backgroundColor: ligado ? cores.fundoPrimario : cores.fundoSecundario }}>
              <Text style={{ fontWeight: "800", fontSize: 13, color: ligado ? cores.textoSobrePrimario : cores.textoSecundario }}>{m.rotulo}</Text>
            </Pressable>); })}
          <Pressable onPress={() => setFiltros((f) => !f)} accessibilityLabel="Filtros da rota"
            style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: cores.fundoSecundario }}>
            <SlidersHorizontal size={16} color={cores.iconePrimario} /><Text style={{ fontWeight: "800", fontSize: 13, color: cores.textoPrimario }}>Filtros</Text>
          </Pressable>
        </ScrollView>
        {filtros && (
          <View style={{ gap: 10 }}>
            <Text style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "700" }}>Ordenar por</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {([["tempo", "Menor tempo"], ["caminhada", "Menor caminhada"], ["valor", "Menor valor"], ["trocas", "Menos trocas"]] as [OrdenacaoRotas, string][]).map(([id, rotulo]) => (
                <Pressable key={id} onPress={() => setOrdenacao(id)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, backgroundColor: ordenacao === id ? cores.fundoPrimario : cores.fundoSecundario }}>
                  <Text style={{ fontWeight: "700", fontSize: 13, color: ordenacao === id ? cores.textoSobrePrimario : cores.textoPrimario }}>{rotulo}</Text></Pressable>))}
            </View>
            <Text style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "700" }}>Baldeações no máximo</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[0, 1, 2].map((n) => (
                <Pressable key={n} onPress={() => setBaldeacoes(n as 0 | 1 | 2)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, backgroundColor: baldeacoes === n ? cores.fundoPrimario : cores.fundoSecundario }}>
                  <Text style={{ fontWeight: "700", fontSize: 13, color: baldeacoes === n ? cores.textoSobrePrimario : cores.textoPrimario }}>{n === 0 ? "Direta" : `${n} troca${n > 1 ? "s" : ""}`}</Text></Pressable>))}
            </View>
            <TextInput value={forcadas} onChangeText={setForcadas} placeholder="Usar estas linhas, nesta ordem (ex.: 22 + metrô 1)"
              placeholderTextColor={cores.textoSecundario} accessibilityLabel="Linhas que a rota deve usar"
              style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: cores.fundoSecundario, color: cores.textoPrimario }} />
            <TextInput value={costume} onChangeText={setCostume} placeholder="Linhas que você costuma pegar (preferir)"
              placeholderTextColor={cores.textoSecundario} accessibilityLabel="Linhas de costume"
              style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: cores.fundoSecundario, color: cores.textoPrimario }} />
          </View>)}
        <PressablePadrao onPress={() => void buscar()} disabled={buscando} accessibilityLabel="Buscar rotas"
          style={{ minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPrimario, opacity: buscando ? 0.6 : 1 }}>
          <Text style={{ color: cores.textoSobrePrimario, fontWeight: "800", fontSize: 15 }}>{buscando ? "Buscando…" : "Buscar rotas"}</Text>
        </PressablePadrao>
        {mapeando && <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ActivityIndicator size="small" color={cores.iconePrimario} />
          <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>Mapeando outras rotas…</Text></View>}
        {!!erro && <Text style={{ color: cores.perigo, fontSize: 13 }}>{erro}</Text>}
        {rotas.map((rota, i) => (
          <Pressable key={i} onPress={() => setSelecionada(i)} accessibilityLabel={`Opção ${i + 1}`}
            style={{ padding: 12, borderRadius: 16, borderWidth: selecionada === i ? 2 : 1,
              borderColor: selecionada === i ? cores.fundoPrimario : cores.bordaSuave, backgroundColor: cores.fundoCard, gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: cores.textoPrimario }}>{fmtTempo(rota.tempoTotalMinutos)}</Text>
              <Text style={{ fontSize: 12, color: cores.textoSecundario }}>chega ~{chegada(rota.tempoTotalMinutos)} · {fmtReal(rota.tarifa)}</Text>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(rota.pernas ?? []).map((p, j) => (
                <View key={j} style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: CORES_PERNA[j % CORES_PERNA.length] }}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: "#1E1E1E" }}>{p.linhaCodigo ?? p.modal ?? "Trecho"}</Text></View>))}
            </View>
            <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
              {(rota.baldeacoes ?? Math.max(0, (rota.pernas?.length ?? 1) - 1)) === 0 ? "Direta" : `${rota.baldeacoes ?? (rota.pernas!.length - 1)} baldeação(ões)`}
              {rota.tempoCaminhadaMinutos != null ? ` · caminhada ${fmtTempo(rota.tempoCaminhadaMinutos)}` : ""}
              {rota.tempoEsperaMinutos != null ? ` · espera ${fmtTempo(rota.tempoEsperaMinutos)}` : ""}
            </Text>
            {selecionada === i && (
              <View style={{ gap: 8, marginTop: 4 }}>
                {(rota.etapas ?? []).map((e, j) => (
                  <View key={j} style={{ flexDirection: "row", gap: 8 }}>
                    {e.tipo === "caminhada" ? <Footprints size={16} color={cores.iconeSecundario} /> : <MapPin size={16} color={cores.iconePrimario} />}
                    <Text style={{ flex: 1, fontSize: 13, color: cores.textoPrimario }}>
                      {e.rotulo ?? e.descricao ?? e.tipo}{e.tempoMinutos != null ? ` · ${fmtTempo(e.tempoMinutos)}` : ""}</Text>
                  </View>))}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, fontSize: 13, color: cores.textoPrimario }}>Mostrar só veículos próximos do embarque</Text>
                  <Switch value={apenasProximos} onValueChange={setApenasProximos} accessibilityLabel="Mostrar só veículos próximos" />
                </View>
              </View>)}
          </Pressable>))}
      </ScrollView>
    </View>
  );
}
