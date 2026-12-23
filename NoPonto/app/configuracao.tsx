import { alturaTotalNavBar } from "@/src/constants/navegacao";
import { GatewayFooter } from '../src/components/GatewayStatus';
import { useTutorial } from '@/src/components/tutorial/TutorialProvider';
import { useTema } from "@/src/hooks/useTema";
import React, { useEffect, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import Interruptor from "@/src/components/ui/Interruptor";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import {
  BookOpen,
  Bell,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Hand,
  Map as MapIcon,
  Monitor,
  Moon,
  Palette,
  Radar,
  Sun,
  Volume2,
  MessageSquareWarning,
} from "lucide-react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import IndicadoresConfiguracao from "@/src/components/indicadoresConfiguracao";
import { AtualizacaoConfiguracao } from "@/src/components/AtualizacaoConfiguracao";
import { FormularioReporte } from "@/src/components/FormularioReporte";
import { carregarModoTecladoPesquisa, salvarModoTecladoPesquisa, carregarPreferenciasMapa, salvarPreferenciasMapa, type ModoTecladoPesquisa } from "@/src/services/storage";
import { PREFERENCIAS_MAPA_PADRAO, type PreferenciasMapa } from "@/src/constants/estilosMapa";

const Configuracao = () => {
  const tutorial = useTutorial();
  const insets = useSafeAreaInsets();
  const [tutorialAberto, setTutorialAberto] = useState(false);
  const [reporteAberto, setReporteAberto] = useState(false);
  const [modoTeclado, setModoTeclado] = useState<ModoTecladoPesquisa>("noponto");
  useEffect(() => { carregarModoTecladoPesquisa().then(setModoTeclado); }, []);
  const [preferenciasMapa, setPreferenciasMapa] = useState<PreferenciasMapa>(PREFERENCIAS_MAPA_PADRAO);
  useEffect(() => { carregarPreferenciasMapa().then(setPreferenciasMapa); }, []);
  const atualizarMapa = (mudanca: Partial<PreferenciasMapa>) => {
    const proximas = { ...preferenciasMapa, ...mudanca };
    setPreferenciasMapa(proximas);
    void salvarPreferenciasMapa(proximas).catch(() => mostrarToast({ tipo: "erro", titulo: "Não foi possível salvar", descricao: "Tente novamente." }));
  };
  const escolherTeclado = (modo: ModoTecladoPesquisa) => {
    setModoTeclado(modo);
    void salvarModoTecladoPesquisa(modo).catch(() => mostrarToast({ tipo: "erro", titulo: "Não foi possível salvar", descricao: "Tente novamente." }));
  };
  const {
    temaAtual,
    preferenciaTema,
    definirPreferenciaTema,
    preferenciaLateralidade,
    definirPreferenciaLateralidade,
    cores,
    animacaoAbertura,
    carregandoAbertura,
    salvandoAbertura,
    definirAnimacaoAbertura,
  } = useTema();

  const opcoesTema = [
    {
      id: "sistema" as const,
      titulo: "Sistema",
      Icon: Monitor,
    },
    {
      id: "claro" as const,
      titulo: "Claro",
      Icon: Sun,
    },
    {
      id: "escuro" as const,
      titulo: "Escuro",
      Icon: Moon,
    },
  ];

  const resumoTemaAtual =
    temaAtual === "escuro" ? "modo escuro ativo" : "modo claro ativo";

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      className="flex-1"
      style={{ backgroundColor: cores.fundoApp }}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: alturaTotalNavBar(insets.bottom) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text
          className="text-3xl font-bold"
          style={{ color: cores.textoPrimario }}
        >
          Configurações
        </Text>

        <Text
          className="mt-2 text-base"
          style={{ color: cores.textoSecundario }}
        >
          Preferências visuais
        </Text>

        <View className="mt-5 rounded-2xl p-4" style={{ backgroundColor: cores.fundoCard, borderColor: cores.borda, borderWidth: 1 }}>
          <View className="flex-row items-center">
            <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: cores.fundoSecundario }}><Monitor size={20} color={cores.iconeSecundario} /></View>
            <View className="ml-3 flex-1"><Text className="text-base font-semibold" style={{ color: cores.textoPrimario }}>Teclado de pesquisa</Text><Text className="text-sm" style={{ color: cores.textoSecundario }}>Escolha como digitar nas buscas do mapa.</Text></View>
          </View>
          <View className="mt-4 flex-row gap-2">
            {([{ id: "noponto", titulo: "NoPonto" }, { id: "sistema", titulo: "Do sistema" }] as const).map((item) => {
              const selecionado = modoTeclado === item.id;
              return <PressablePadrao key={item.id} accessibilityRole="radio" accessibilityState={{ selected: selecionado }} onPress={() => escolherTeclado(item.id)} className="h-12 flex-1 items-center justify-center rounded-xl" style={{ backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoPainel, borderColor: selecionado ? cores.fundoPrimario : cores.borda, borderWidth: 1 }}><Text className="text-sm font-semibold" style={{ color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario }}>{item.titulo}</Text></PressablePadrao>;
            })}
          </View>
          <Text className="mt-3 text-sm" style={{ color: cores.textoSecundario }}>{modoTeclado === "noponto" ? "Teclas integradas à busca, sem abrir o teclado do aparelho." : "Usa o teclado instalado no aparelho, como Gboard ou SwiftKey."}</Text>
        </View>

        <View
          className="mt-6 rounded-2xl p-4"
          style={{
            backgroundColor: cores.fundoCard,
            borderColor: cores.borda,
            borderWidth: 1,
          }}
        >
          <View className="flex-row items-center">
            <View
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: cores.fundoSecundario }}
            >
              <Palette size={20} color={cores.iconeSecundario} />
            </View>

            <View className="ml-3 flex-1">
              <Text
                className="text-base font-semibold"
                style={{ color: cores.textoPrimario }}
              >
                Tema
              </Text>
              <Text
                className="text-sm"
                style={{ color: cores.textoSecundario }}
              >
                Escolha como o app define o tema
              </Text>
            </View>
          </View>

          <View className="mt-4 flex-row">
            {opcoesTema.map((opcao, index) => {
              const selecionado = preferenciaTema === opcao.id;
              const corSelecionado = cores.textoSobrePrimario;
              const fundoSelecionado = cores.fundoPrimario;

              return (
                <PressablePadrao
                  key={opcao.id}
                  className="h-14 flex-1 items-center justify-center rounded-xl"
                  style={{
                    marginRight: index === opcoesTema.length - 1 ? 0 : 8,
                    backgroundColor: selecionado
                      ? fundoSelecionado
                      : cores.fundoPainel,
                    borderColor: selecionado ? fundoSelecionado : cores.borda,
                    borderWidth: 1,
                  }}
                  onPress={() => { void definirPreferenciaTema(opcao.id).catch(() => mostrarToast({ tipo: "erro", titulo: "Não foi possível salvar", descricao: "Tente novamente." })); }}
                  accessibilityRole="radio"
                  accessibilityLabel={`Tema ${opcao.titulo.toLowerCase()}`}
                  accessibilityState={{ selected: selecionado }}
                >
                  <opcao.Icon
                    size={16}
                    color={selecionado ? corSelecionado : cores.iconeSecundario}
                  />
                  <Text
                    className="mt-1 text-xs font-semibold"
                    style={{
                      color: selecionado
                        ? corSelecionado
                        : cores.textoSecundario,
                    }}
                  >
                    {opcao.titulo}
                  </Text>
                </PressablePadrao>
              );
            })}
          </View>

          <Text
            className="mt-3 text-sm"
            style={{ color: cores.textoSecundario }}
          >
            {preferenciaTema === "sistema"
              ? `Seguindo o sistema: ${resumoTemaAtual}`
              : `Tema manual: ${resumoTemaAtual}`}
          </Text>
        </View>

        <View
          className="mt-4 rounded-2xl p-4"
          style={{
            backgroundColor: cores.fundoCard,
            borderColor: cores.borda,
            borderWidth: 1,
          }}
        >
          <View className="flex-row items-center">
            <View
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: cores.fundoSecundario }}
            >
              <Hand size={20} color={cores.iconeSecundario} />
            </View>
            <View className="ml-3 flex-1">
              <Text
                className="text-base font-semibold"
                style={{ color: cores.textoPrimario }}
              >
                Lateralidade
              </Text>
              <Text
                className="text-sm"
                style={{ color: cores.textoSecundario }}
              >
                Define o lado dos controles do mapa
              </Text>
            </View>
          </View>
          <View className="mt-4 flex-row">
            {(["canhoto", "destro"] as const).map((opcao, index) => {
              const selecionado = preferenciaLateralidade === opcao;
              return (
                <PressablePadrao
                  key={opcao}
                  className="h-12 flex-1 items-center justify-center rounded-xl"
                  style={{
                    marginRight: index === 0 ? 8 : 0,
                    backgroundColor: selecionado
                      ? cores.fundoPrimario
                      : cores.fundoPainel,
                    borderColor: selecionado
                      ? cores.fundoPrimario
                      : cores.borda,
                    borderWidth: 1,
                  }}
                  onPress={() => { void definirPreferenciaLateralidade(opcao).catch(() => mostrarToast({ tipo: "erro", titulo: "Não foi possível salvar", descricao: "Tente novamente." })); }}
                  accessibilityRole="radio"
                  accessibilityLabel={`Usar controles no lado ${opcao}`}
                  accessibilityState={{ selected: selecionado }}
                >
                  <Text
                    className="text-sm font-semibold"
                    style={{
                      color: selecionado
                        ? cores.textoSobrePrimario
                        : cores.textoSecundario,
                    }}
                  >
                    {opcao === "destro" ? "Destro" : "Canhoto"}
                  </Text>
                </PressablePadrao>
              );
            })}
          </View>
        </View>

        <View className="mt-4 rounded-2xl p-4" style={{ backgroundColor: cores.fundoCard, borderColor: cores.borda, borderWidth: 1 }}>
          <View className="flex-row items-center">
            <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: cores.fundoSecundario }}><MapIcon size={20} color={cores.iconeSecundario} /></View>
            <View className="ml-3 flex-1"><Text className="text-base font-semibold" style={{ color: cores.textoPrimario }}>Mapa</Text><Text className="text-sm" style={{ color: cores.textoSecundario }}>Estilo e camadas do mapa, aplicados na hora.</Text></View>
          </View>
          <View className="mt-4 flex-row gap-2">
            {([{ id: "padrao", titulo: "Padrão" }, { id: "minimalista", titulo: "Minimalista" }] as const).map((item) => {
              const selecionado = preferenciasMapa.estilo === item.id;
              return <PressablePadrao key={item.id} accessibilityRole="radio" accessibilityState={{ selected: selecionado }} onPress={() => atualizarMapa({ estilo: item.id })} className="h-12 flex-1 items-center justify-center rounded-xl" style={{ backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoPainel, borderColor: selecionado ? cores.fundoPrimario : cores.borda, borderWidth: 1 }}><Text className="text-sm font-semibold" style={{ color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario }}>{item.titulo}</Text></PressablePadrao>;
            })}
          </View>
          <Text className="mt-3 text-sm" style={{ color: cores.textoSecundario }}>{preferenciasMapa.estilo === "minimalista" ? "Claro mais limpo, com menos cor. No tema escuro o mapa continua o mesmo." : "Claro colorido, como hoje. No tema escuro o mapa continua o mesmo."}</Text>
          {([
            { chave: "rotulos", titulo: "Nomes de ruas e bairros", descricao: "Rótulos do mapa nos dois temas." },
            { chave: "pontosInteresse", titulo: "Pontos de interesse", descricao: "Lugares como parques, escolas e hospitais." },
          ] as const).map((item) => (
            <PressablePadrao key={item.chave} accessibilityRole="switch" accessibilityLabel={item.titulo}
              accessibilityState={{ checked: preferenciasMapa[item.chave] }}
              onPress={() => atualizarMapa({ [item.chave]: !preferenciasMapa[item.chave] })}
              className="mt-4 flex-row items-center" style={{ minHeight: 48 }}>
              <View className="flex-1 pr-3"><Text className="text-base font-semibold" style={{ color: cores.textoPrimario }}>{item.titulo}</Text><Text className="text-sm" style={{ color: cores.textoSecundario }}>{item.descricao}</Text></View>
              <Interruptor somenteVisual compacto valor={preferenciasMapa[item.chave]} rotulo={item.titulo} />
            </PressablePadrao>
          ))}
          <View className="mt-5" style={{ borderTopWidth: 1, borderTopColor: cores.bordaSuave, paddingTop: 16 }}>
            <Text className="text-base font-semibold" style={{ color: cores.textoPrimario }}>Créditos do mapa</Text>
            <Text className="mt-1 text-sm" style={{ color: cores.textoSecundario }}>Mapa base da CARTO sobre dados do OpenStreetMap. A linha curta na parte inferior do mapa é exigida pelos termos da CARTO.</Text>
            {([
              { titulo: "© OpenStreetMap contributors", descricao: "Dados sob a Open Database License (ODbL).", url: "https://www.openstreetmap.org/copyright", rotulo: "Abrir créditos e licença do OpenStreetMap" },
              { titulo: "© CARTO", descricao: "Estilos Voyager, Positron e Dark Matter.", url: "https://carto.com/attribution/", rotulo: "Abrir créditos da CARTO" },
            ] as const).map((credito) => (
              <PressablePadrao key={credito.url} accessibilityRole="link" accessibilityLabel={credito.rotulo}
                onPress={() => { void Linking.openURL(credito.url).catch(() => mostrarToast({ tipo: "erro", titulo: "Não foi possível abrir o link", descricao: "Tente novamente em instantes." })); }}
                style={{ minHeight: 48, marginTop: 8, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View className="flex-1">
                  <Text className="text-sm font-semibold" style={{ color: cores.textoPrimario, textDecorationLine: "underline" }}>{credito.titulo}</Text>
                  <Text className="text-sm" style={{ color: cores.textoSecundario }}>{credito.descricao}</Text>
                </View>
                <ArrowRight size={16} color={cores.iconeSecundario} />
              </PressablePadrao>
            ))}
          </View>
        </View>

        <View style={{ marginTop: 24, gap: 8 }}>
          <Text accessibilityRole="header" style={{ color: cores.textoPrimario, fontSize: 21, fontWeight: "700" }}>Ajuda e tutoriais</Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 14 }}>Aprenda a aproveitar o NoPonto.</Text>
          <PressablePadrao accessibilityRole="button"
            accessibilityLabel="Primeiros passos, etapas do tutorial"
            accessibilityState={{ expanded: tutorialAberto }}
            onPress={() => setTutorialAberto(!tutorialAberto)}
            style={{ marginTop: 6, padding: 16, gap: 14, borderRadius: 20, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: "#FFC10720" }}><BookOpen size={23} color={temaAtual === "escuro" ? "#FFC107" : "#916500"} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: cores.textoPrimario, fontSize: 17, fontWeight: "700" }}>Primeiros passos</Text>
                <Text style={{ color: cores.textoSecundario, fontSize: 14 }}>Conheça a busca, o mapa e os recursos do NoPonto.</Text>
                <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>Sete capítulos · no seu ritmo</Text>
              </View>
              {tutorialAberto ? <ChevronUp size={18} color={cores.iconeSecundario} /> : <ChevronDown size={18} color={cores.iconeSecundario} />}
            </View>
          </PressablePadrao>
          {tutorialAberto && <View style={{ gap: 8 }}>
            {([{ id: 1, title: 'Buscar e visualizar linhas' }, { id: 2, title: 'Veículos em tempo real' }, { id: 3, title: 'Paradas, estações e terminais' }, { id: 4, title: 'Suas linhas, do seu jeito' }, { id: 5, title: 'Radar de Espera, notificações e voz' }, { id: 6, title: 'Conhecendo outros transportes' }, { id: 7, title: 'Radar Programado, feedback, Rotinas e Perfil' }] as const).map(chapter => <PressablePadrao key={chapter.id} accessibilityRole="button"
              onPress={() => tutorial.replay(chapter.id)} style={{ minHeight: 54, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}><Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: '700' }}>{chapter.id}</Text></View>
              <Text style={{ color: cores.textoPrimario, fontSize: 14, flex: 1 }}>{chapter.title}</Text>

              <ArrowRight size={16} color={cores.textoSecundario} />
            </PressablePadrao>)}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([
                { id: '5A', title: 'Radar', Icon: Radar },
                { id: '5B', title: 'Notificações', Icon: Bell },
                { id: '5C', title: 'Voz', Icon: Volume2 },
              ] as const).map(({ id, title, Icon }) => <PressablePadrao key={id}
                accessibilityRole="button" accessibilityLabel={`Tutorial: ${title}`}
                onPress={() => tutorial.replay(5, id)}
                style={{ flex: 1, minHeight: 52, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
                <Icon size={18} color={cores.iconeSecundario} /><Text style={{ color: cores.textoPrimario, fontSize: 12, fontWeight: '600' }}>{title}</Text>
              </PressablePadrao>)}
            </View>
          </View>}
          <PressablePadrao accessibilityRole="button" onPress={() => tutorial.replay()} style={{ minHeight: 46, padding: 12, gap: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#FFC107" }}>
              <Text style={{ color: "#222222", fontSize: 15, fontWeight: "700" }}>Assistir tutorial completo</Text><ArrowRight size={17} color="#222222" />
            </PressablePadrao>
          <PressablePadrao accessibilityRole="button" accessibilityLabel="Reportar problema"
            onPress={() => setReporteAberto(true)}
            style={{ padding: 16, gap: 14, borderRadius: 20, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: "#FFC10720" }}><MessageSquareWarning size={23} color={temaAtual === "escuro" ? "#FFC107" : "#916500"} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: cores.textoPrimario, fontSize: 17, fontWeight: "700" }}>Reportar problema</Text>
                <Text style={{ color: cores.textoSecundario, fontSize: 14 }}>Algo não funcionou? Conte pra gente direto pelo app.</Text>
              </View>
              <ArrowRight size={18} color={cores.iconeSecundario} />
            </View>
          </PressablePadrao>
        </View>
        <IndicadoresConfiguracao />

        <View
          className="mt-4 rounded-2xl p-4 flex-row items-center"
          style={{
            backgroundColor: cores.fundoCard,
            borderColor: cores.borda,
            borderWidth: 1,
          }}
        >
          <View className="flex-1 pr-3">
            <Text
              className="text-base font-semibold"
              style={{ color: cores.textoPrimario }}
            >
              Animação de abertura
            </Text>
            <Text className="text-sm" style={{ color: cores.textoSecundario }}>
              Exibir animação ao iniciar o aplicativo.
            </Text>
            <Text
              className="mt-2 text-xs"
              style={{ color: cores.textoSecundario }}
            >
              Válido na próxima inicialização.
            </Text>
          </View>
          <Interruptor
            compacto
            valor={animacaoAbertura}
            desabilitado={carregandoAbertura}
            rotulo="Animação de abertura"
            dica="Exibir animação ao iniciar o aplicativo. Válido na próxima inicialização."
            onAlternar={(ativada) => {
              void definirAnimacaoAbertura(ativada).then(() => {
                mostrarToast({
                  tipo: ativada ? "sucesso" : "neutro",
                  titulo: ativada ? "Animação de abertura ativada" : "Animação de abertura desativada",
                  descricao: "Vale na próxima abertura do app.",
                });
              }).catch((error) => {
                console.warn("Erro ao salvar animação de abertura:", error);
                mostrarToast({ tipo: "erro", titulo: "Não foi possível salvar", descricao: "Tente alterar a opção novamente." });
              });
            }}
          />
        </View>

        <AtualizacaoConfiguracao />

      <GatewayFooter />
      <FormularioReporte visivel={reporteAberto} aoFechar={() => setReporteAberto(false)} />
      </ScrollView>
    </SafeAreaView>
  );
};

export default Configuracao;
