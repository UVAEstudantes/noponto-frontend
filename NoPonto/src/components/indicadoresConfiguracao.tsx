import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Interruptor from "./ui/Interruptor";
import PressablePadrao from "./ui/PressablePadrao";
import { ChevronDown, ChevronUp, MapPin } from "lucide-react-native";
import CheckSelecao from "./ui/CheckSelecao";
import { SvgXml } from "react-native-svg";
import { useTema } from "../hooks/useTema";
import { useIndicadores } from "../context/ProvedorIndicadores";
import {
  estilosIndicadores,
  familiasIndicadores,
  modaisIndicadores,
  type ModalIndicador,
} from "../constants/indicadores";
import { renderizarIndicador } from "../services/apresentacaoIndicadores";
import {
  IconeBarca,
  IconeBrt,
  IconeMetro,
  IconeOnibus,
  IconeTrem,
  IconeVlt,
} from "./iconesModais";

const iconesModais = {
  onibus: IconeOnibus,
  brt: IconeBrt,
  trem: IconeTrem,
  metro: IconeMetro,
  vlt: IconeVlt,
  barca: IconeBarca,
};

export default function IndicadoresConfiguracao() {
  const { cores } = useTema();
  const { preferencias, carregando, erro, atualizar } = useIndicadores();
  const [aberto, setAberto] = useState(false);
  const [modal, setModal] = useState<ModalIndicador>("onibus");
  const selecionado = preferencias.global
    ? preferencias.estiloGlobal
    : preferencias.individuais[modal];
  const modaisPrevia = preferencias.global
    ? modaisIndicadores
    : modaisIndicadores.filter((m) => m.id === modal);
  // Raio, margem e padding no style, igual aos cartoes irmaos das
  // configuracoes: via className com valor arbitrario o card e o selo
  // do icone saiam quadrados.
  return (
    <View
      style={{
        marginTop: 10,
        borderRadius: 20,
        padding: 16,
        overflow: "hidden",
        backgroundColor: cores.fundoCard,
        borderColor: cores.bordaSuave,
        borderWidth: 1,
      }}
    >
      <PressablePadrao
        semEscala
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        onPress={() => setAberto(!aberto)}
        className="flex-row items-center"
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: cores.fundoPrimarioSuave,
            flexShrink: 0,
          }}
        >
          <MapPin size={20} color={cores.textoDestaque} />
        </View>
        <View className="ml-3 flex-1 pr-2">
          <Text
            style={{
              color: cores.textoPrimario,
              fontSize: 16,
              lineHeight: 21,
              fontWeight: "700",
            }}
          >
            Indicadores dos veículos
          </Text>
          <Text
            style={{
              marginTop: 2,
              color: cores.textoSecundario,
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            Aparência dos veículos no mapa.
          </Text>
        </View>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: cores.fundoSecundario,
            flexShrink: 0,
          }}
        >
          {aberto ? (
            <ChevronUp size={18} color={cores.iconeSecundario} />
          ) : (
            <ChevronDown size={18} color={cores.iconeSecundario} />
          )}
        </View>
      </PressablePadrao>
      <View
        className="flex-row items-center"
        style={{
          marginTop: 14,
          paddingTop: 14,
          borderTopWidth: 1,
          borderTopColor: cores.bordaSuave,
        }}
      >
        <View className="flex-1 pr-3" style={{ minWidth: 0 }}>
          <Text
            style={{
              color: cores.textoPrimario,
              fontSize: 15,
              lineHeight: 20,
              fontWeight: "600",
            }}
          >
            Mostrar direção dos veículos
          </Text>
          <Text
            style={{
              marginTop: 2,
              color: cores.textoSecundario,
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            Seta no sentido do veículo.
          </Text>
        </View>
        <Interruptor compacto valor={preferencias.mostrarDirecao} desabilitado={carregando}
          rotulo="Mostrar direção dos veículos"
          onAlternar={(mostrarDirecao) => atualizar({ mostrarDirecao })} />
      </View>
      {aberto && (
        <View className="mt-1">
          <View className="flex-row items-center mb-3">
            <Text
              className="flex-1 text-sm font-semibold pr-3"
              style={{ color: cores.textoPrimario }}
            >
              Usar mesmo estilo para todos
            </Text>
            <Interruptor
              compacto
              valor={preferencias.global}
              desabilitado={carregando}
              onAlternar={(global) => atualizar({ global })}
              rotulo="Usar mesmo estilo para todos os veículos"
            />
          </View>
          <Text
            className="text-sm mb-4"
            style={{ color: cores.textoSecundario }}
          >
            {preferencias.global
              ? "O estilo selecionado vale para todos os modais."
              : "Escolha um modal para personalizar seu indicador."}
          </Text>
          {!preferencias.global && (
            <View
              className="mb-3 flex-row flex-wrap"
              style={{ gap: 8 }}
              accessibilityRole="radiogroup"
            >
              {modaisIndicadores.map((item) => {
                const ativo = modal === item.id;
                const Icone = iconesModais[item.id];
                return (
                  <Pressable
                    key={item.id}
                    disabled={carregando}
                    accessibilityRole="radio"
                    accessibilityLabel={`${item.nome}: ${familiasIndicadores[preferencias.individuais[item.id]].nome}`}
                    accessibilityState={{ selected: ativo }}
                    onPress={() => setModal(item.id)}
                    className="rounded-2xl px-2 py-3 items-center"
                    style={{
                      flexBasis: "31%",
                      flexGrow: 1,
                      backgroundColor: ativo
                        ? cores.fundoSecundario
                        : cores.fundoPainel,
                      borderWidth: 1,
                      borderColor: ativo ? cores.fundoPrimario : cores.borda,
                    }}
                  >
                    <Icone
                      size={22}
                      color={ativo ? cores.fundoPrimario : cores.iconeSecundario}
                    />
                    <Text
                      numberOfLines={1}
                      className="text-sm font-semibold mt-1"
                      style={{ color: cores.textoPrimario }}
                    >
                      {item.nome}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs"
                      style={{ color: cores.textoSecundario }}
                    >
                      {familiasIndicadores[preferencias.individuais[item.id]].nome}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {estilosIndicadores.map((estilo) => {
            const ativo = selecionado === estilo.id;
            return (
              <Pressable
                key={estilo.id}
                disabled={carregando}
                accessibilityRole="radio"
                accessibilityLabel={`${preferencias.global ? "Todos os veículos" : modaisIndicadores.find((m) => m.id === modal)?.nome}: ${estilo.nome}`}
                accessibilityState={{ selected: ativo, disabled: carregando }}
                onPress={() =>
                  atualizar(
                    preferencias.global
                      ? { estiloGlobal: estilo.id }
                      : {
                          individuais: {
                            ...preferencias.individuais,
                            [modal]: estilo.id,
                          },
                        },
                  )
                }
                className="rounded-2xl p-3 mb-2"
                style={{
                  backgroundColor: ativo
                    ? cores.fundoSecundario
                    : cores.fundoPainel,
                  borderColor: ativo ? cores.fundoPrimario : cores.bordaSuave,
                  borderWidth: 1,
                }}
              >
                <View className="flex-row items-center justify-between mb-2">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-semibold"
                    style={{ color: cores.textoPrimario }}
                  >
                    {estilo.nome}
                  </Text>
                  <CheckSelecao selecionado={ativo} tamanho={20} mostrarVazio={false} />
                </View>
                <View
                  className="flex-row flex-wrap"
                  style={{ gap: 4 }}
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {modaisPrevia.map((item) => {
                    const previa = renderizarIndicador(
                      estilo.id,
                      item.id,
                      "#FFC400",
                    );
                    return (
                      <View
                        key={item.id}
                        style={{
                          flexBasis: preferencias.global ? "31%" : "100%",
                          flexGrow: 1,
                          alignItems: "center",
                          paddingVertical: 4,
                        }}
                      >
                        <View
                          style={{
                            height: 64,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <SvgXml
                            xml={previa.svg}
                            width={previa.largura * 1.4}
                            height={previa.altura * 1.4}
                          />
                        </View>
                        <Text
                          numberOfLines={1}
                          className="text-xs mt-1"
                          style={{ color: cores.textoSecundario }}
                        >
                          {item.nome}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Pressable>
            );
          })}
          <Text
            className="mt-1 text-xs"
            accessibilityLiveRegion="polite"
            style={{ color: cores.textoSecundario }}
          >
            {carregando
              ? "Carregando preferências…"
              : (erro ?? "As preferências são salvas automaticamente.")}
          </Text>
        </View>
      )}
    </View>
  );
}
