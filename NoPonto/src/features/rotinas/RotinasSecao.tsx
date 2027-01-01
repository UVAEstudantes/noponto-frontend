import React, { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { MapPin, Pencil, Play, Plus, Trash2 } from "lucide-react-native";
import { useTema } from "../../hooks/useTema";
import PressablePadrao from "../../components/ui/PressablePadrao";
import Interruptor from "../../components/ui/Interruptor";
import SeletorHorario from "../../components/mapaComponents/radarProgramado/SeletorHorario";
import { DIAS_SEMANA, resumoRepeticao } from "../../components/mapaComponents/radarProgramado/repeticao";
import {
  alternarRotina,
  assinarRotinas,
  carregarRotinas,
  removerRotina,
  salvarRotina,
  solicitarAberturaRotas,
  type RotinaRota,
} from "../../services/rotinas";

// Suas rotinas na mesma tela e no mesmo desenho dos cards do Radar
// Programado: horario grande, dias e interruptor. A diferenca e o
// alvo: em vez da parada, o card guarda origem e destino, e o
// Iniciar abre o mapa ja com a rota tracada nos detalhes.
export default function RotinasSecao() {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === "escuro" ? "#FFD45C" : "#946400";
  const [lista, setLista] = useState<RotinaRota[]>([]);
  const [carregada, setCarregada] = useState(false);
  const [editando, setEditando] = useState<RotinaRota | null>(null);
  const [seletorHora, setSeletorHora] = useState(false);
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const desassinar = assinarRotinas((rotinas) => {
      setLista(rotinas);
      setCarregada(true);
    });
    void carregarRotinas().then((rotinas) => {
      setLista(rotinas);
      setCarregada(true);
    });
    return desassinar;
  }, []);

  // Criar rotina comeca no mapa em modo rotas: la a pessoa escolhe
  // origem e destino nas sugestoes e toca em Adicionar rotina.
  const novaRotina = () => {
    solicitarAberturaRotas({ criarRotina: true });
    router.navigate("/");
  };

  // Startar abre o mapa em modo rotas com as pontas preenchidas e a
  // busca disparada, caindo nos detalhes da primeira opcao.
  const iniciar = (rotina: RotinaRota) => {
    solicitarAberturaRotas({
      origem: rotina.origem,
      destino: rotina.destino,
      navegar: true,
      rotinaId: rotina.id,
    });
    router.navigate("/");
  };

  const trocarPontasNoMapa = (rotina: RotinaRota) => {
    solicitarAberturaRotas({
      origem: rotina.origem,
      destino: rotina.destino,
      criarRotina: true,
      rotinaId: rotina.id,
    });
    router.navigate("/");
  };

  const salvarEdicao = async () => {
    if (!editando) return;
    if (!editando.dias.length) {
      setErro("Selecione ao menos um dia da semana.");
      return;
    }
    try {
      await salvarRotina(editando);
      setEditando(null);
      setErro("");
    } catch {
      setErro("Não foi possível salvar a rotina neste aparelho.");
    }
  };

  const botaoPrimario = (rotulo: string, aoTocar: () => void) => (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      android_ripple={{ color: "rgba(128,128,128,.15)" }}
      style={{
        height: 52, minHeight: 52, borderRadius: 16, backgroundColor: "#FFC107",
        alignItems: "center", justifyContent: "center", flexDirection: "row",
        gap: 8, paddingHorizontal: 20,
      }}
    >
      <Plus size={19} color="#302600" />
      <Text style={{ color: "#302600", fontSize: 16, fontWeight: "800" }}>{rotulo}</Text>
    </PressablePadrao>
  );

  const diasCirculos = (rotina: RotinaRota) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      {DIAS_SEMANA.map((dia, i) => {
        const selecionado = rotina.dias.includes(i);
        return (
          <View
            key={dia}
            accessibilityLabel={`${dia}${selecionado ? ", selecionado" : ""}`}
            style={{
              width: 30, height: 30, borderRadius: 15, alignItems: "center",
              justifyContent: "center",
              backgroundColor: selecionado ? cores.fundoSecundario : "transparent",
            }}
          >
            <Text style={{
              fontSize: 13, fontWeight: selecionado ? "800" : "500",
              color: selecionado ? cores.textoPrimario : cores.textoSecundario,
              opacity: selecionado ? 1 : 0.65,
            }}>
              {dia[0]}
            </Text>
          </View>
        );
      })}
    </View>
  );

  const formulario = (rotina: RotinaRota) => (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "700", letterSpacing: 0.6 }}>
          NOME DA ROTINA
        </Text>
        <TextInput
          accessibilityLabel="Nome da rotina"
          placeholder="Ex.: Ida para a faculdade"
          placeholderTextColor={cores.textoSecundario}
          value={rotina.nome}
          maxLength={80}
          onChangeText={(nome) => setEditando({ ...rotina, nome })}
          style={{
            color: cores.textoPrimario, minHeight: 52, borderRadius: 14,
            borderWidth: 1, borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoPainel, paddingHorizontal: 14,
          }}
        />
      </View>
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel={`Horário da rotina: ${rotina.horaLocal}`}
        onPress={() => setSeletorHora(true)}
        style={{
          minHeight: 56, borderRadius: 14, borderWidth: 1,
          borderColor: cores.bordaSuave, backgroundColor: cores.fundoPainel,
          paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "700", letterSpacing: 0.6 }}>
            SAIR ÀS
          </Text>
          <Text style={{ color: cores.textoPrimario, fontSize: 24, fontWeight: "800" }}>
            {rotina.horaLocal}
          </Text>
        </View>
        <Pencil size={18} color={cores.textoSecundario} />
      </PressablePadrao>
      <View style={{ gap: 8 }}>
        <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "700", letterSpacing: 0.6 }}>
          REPETIR
        </Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {DIAS_SEMANA.map((dia, i) => {
            const selecionado = rotina.dias.includes(i);
            return (
              <PressablePadrao
                key={dia}
                accessibilityRole="checkbox"
                accessibilityLabel={dia}
                accessibilityState={{ checked: selecionado }}
                onPress={() => setEditando({
                  ...rotina,
                  dias: selecionado
                    ? rotina.dias.filter((d) => d !== i)
                    : [...rotina.dias, i].sort((a, b) => a - b),
                })}
                style={{
                  flex: 1, height: 40, borderRadius: 20, alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selecionado ? "#FFC107" : cores.fundoSecundario,
                }}
              >
                <Text style={{
                  fontSize: 13, fontWeight: "800",
                  color: selecionado ? "#302600" : cores.textoSecundario,
                }}>
                  {dia[0]}
                </Text>
              </PressablePadrao>
            );
          })}
        </View>
      </View>
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel="Trocar origem e destino no mapa"
        onPress={() => trocarPontasNoMapa(rotina)}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ color: destaque, fontSize: 14, fontWeight: "800" }}>
          Trocar origem e destino no mapa
        </Text>
      </PressablePadrao>
      {!!erro && (
        <Text accessibilityRole="alert" style={{ color: cores.perigo, fontSize: 13 }}>
          {erro}
        </Text>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Cancelar edição da rotina"
          onPress={() => { setEditando(null); setErro(""); }}
          style={{
            flex: 1, minHeight: 50, borderRadius: 14, alignItems: "center",
            justifyContent: "center", backgroundColor: cores.fundoSecundario,
          }}
        >
          <Text style={{ color: cores.textoPrimario, fontWeight: "800" }}>Cancelar</Text>
        </PressablePadrao>
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Salvar rotina"
          onPress={() => void salvarEdicao()}
          style={{
            flex: 2, minHeight: 50, borderRadius: 14, alignItems: "center",
            justifyContent: "center", backgroundColor: "#FFC107",
          }}
        >
          <Text style={{ color: "#302600", fontWeight: "800" }}>Salvar rotina</Text>
        </PressablePadrao>
      </View>
    </View>
  );

  const card = (rotina: RotinaRota) => (
    <View
      key={rotina.id}
      style={{
        backgroundColor: cores.fundoPainel, borderRadius: 24, borderWidth: 1,
        borderColor: cores.bordaSuave,
      }}
    >
      <View style={{
        paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, gap: 10,
        opacity: rotina.ativa ? 1 : 0.82,
      }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
          <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 18, fontWeight: "800" }}>
            {rotina.nome}
          </Text>
          <View style={{
            flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999,
            paddingHorizontal: 9, paddingVertical: 4,
            backgroundColor: rotina.ativa
              ? (temaAtual === "escuro" ? "#1E2B1A" : "#E4F2DF")
              : cores.fundoSecundario,
          }}>
            {rotina.ativa && (
              <View style={{
                width: 7, height: 7, borderRadius: 4,
                backgroundColor: temaAtual === "escuro" ? "#9BD48A" : "#2E6B1E",
              }} />
            )}
            <Text style={{
              color: rotina.ativa
                ? (temaAtual === "escuro" ? "#9BD48A" : "#2E6B1E")
                : cores.textoSecundario,
              fontSize: 12, fontWeight: "700",
            }}>
              {rotina.ativa ? "Ativa" : "Pausada"}
            </Text>
          </View>
          <Interruptor
            valor={rotina.ativa}
            rotulo={`${rotina.ativa ? "Pausar" : "Ativar"} rotina ${rotina.nome}`}
            onAlternar={(ativa) => void alternarRotina(rotina.id, ativa)}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 7 }}>
          <Text style={{ color: cores.textoPrimario, fontSize: 34, fontWeight: "800", letterSpacing: -0.8 }}>
            {rotina.horaLocal}
          </Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>
            {resumoRepeticao(rotina.dias, null)}
          </Text>
        </View>

        <View style={{ gap: 5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: "#22C55E" }} />
            <Text numberOfLines={1} style={{ flex: 1, color: cores.textoPrimario, fontSize: 13 }}>
              {rotina.origem.nome}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MapPin size={13} color={cores.perigo} />
            <Text numberOfLines={1} style={{ flex: 1, color: cores.textoPrimario, fontSize: 13 }}>
              {rotina.destino.nome}
            </Text>
          </View>
        </View>

        {diasCirculos(rotina)}
      </View>

      <View style={{
        marginHorizontal: 18, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1,
        borderColor: cores.bordaSuave, gap: 10,
      }}>
        {editando?.id === rotina.id ? formulario(editando) : (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel={`Iniciar rotina ${rotina.nome}`}
                onPress={() => iniciar(rotina)}
                style={{
                  flex: 2, minHeight: 50, borderRadius: 14, backgroundColor: "#FFC107",
                  flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
                }}
              >
                <Play size={18} color="#302600" />
                <Text style={{ color: "#302600", fontSize: 15, fontWeight: "800" }}>Iniciar</Text>
              </PressablePadrao>
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel={`Editar rotina ${rotina.nome}`}
                onPress={() => { setEditando({ ...rotina }); setExcluirId(null); setErro(""); }}
                style={{
                  flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: cores.fundoSecundario,
                  flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
                }}
              >
                <Pencil size={16} color={cores.textoPrimario} />
                <Text style={{ color: cores.textoPrimario, fontSize: 14, fontWeight: "800" }}>Editar</Text>
              </PressablePadrao>
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel={`Excluir rotina ${rotina.nome}`}
                onPress={() => setExcluirId(excluirId === rotina.id ? null : rotina.id)}
                style={{
                  width: 50, minHeight: 50, borderRadius: 14, backgroundColor: cores.fundoSecundario,
                  alignItems: "center", justifyContent: "center",
                }}
              >
                <Trash2 size={18} color={cores.perigo} />
              </PressablePadrao>
            </View>
            {excluirId === rotina.id && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13, fontWeight: "700" }}>
                  Excluir esta rotina?
                </Text>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar exclusão da rotina"
                  onPress={() => setExcluirId(null)}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}
                >
                  <Text style={{ color: cores.textoPrimario, fontWeight: "800" }}>Voltar</Text>
                </PressablePadrao>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Confirmar exclusão da rotina"
                  onPress={() => { setExcluirId(null); void removerRotina(rotina.id); }}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}
                >
                  <Text style={{ color: cores.perigo, fontWeight: "800" }}>Excluir</Text>
                </PressablePadrao>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 3 }}>
        <Text accessibilityRole="header" style={{ color: cores.textoPrimario, fontSize: 23, fontWeight: "800" }}>
          Suas rotinas
        </Text>
        <Text style={{ color: cores.textoSecundario, fontSize: 14, lineHeight: 20 }}>
          Origem e destino guardados. Toque em Iniciar para abrir o mapa já com a rota.
        </Text>
      </View>

      {carregada && !lista.length && (
        <View style={{
          backgroundColor: cores.fundoPainel, borderRadius: 24, borderWidth: 1,
          borderColor: cores.bordaSuave, padding: 22, gap: 8,
        }}>
          <Text style={{ color: cores.textoPrimario, fontSize: 17, fontWeight: "800" }}>
            Nenhuma rotina ainda
          </Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 14, lineHeight: 20 }}>
            Crie pelo mapa: escolha origem e destino no modo rotas e toque em
            Adicionar rotina.
          </Text>
        </View>
      )}

      {lista.map((rotina) => card(rotina))}

      {botaoPrimario("Nova rotina no mapa", novaRotina)}

      {editando && (
        <SeletorHorario
          visivel={seletorHora}
          horaLocal={editando.horaLocal}
          onCancelar={() => setSeletorHora(false)}
          onConfirmar={(horaLocal) => {
            setEditando({ ...editando, horaLocal });
            setSeletorHora(false);
          }}
        />
      )}
    </View>
  );
}
