import { useTema } from "@/src/hooks/useTema";
import {
  buscarGradeBarca,
  formatarHoraLocal,
  indiceProximaSaida,
  intervaloDaGrade,
  type GradeHorarios as Grade,
} from "@/src/services/gradeHorarios";
import { formatarTempoEspera } from "@/src/services/tempoEspera";
import { CalendarClock, ChevronDown, ChevronUp } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";

interface Props {
  modal?: string | null;
  codigoLinha?: string | null;
  origemParadaCodigo?: string | null;
  origemNome?: string | null;
  /** Intervalo calculado da grade, para a linha de Intervalo do card. */
  onIntervaloGrade?: (intervalo: string | null) => void;
}

const ROTULO_DIA: Record<string, string> = {
  util: "dia útil",
  sabado: "sábado",
  domingo: "domingo",
};

// Grade do dia de modal de horario programado. Aberta, a proxima saida
// ganha destaque no topo com a espera, e os horarios vem em malha
// legivel: passados apagados, futuros normais. Com grade longa, a
// janela inicial mostra o entorno da proxima e o resto abre no botao.
export default function GradeHorarios({ modal, codigoLinha, origemParadaCodigo, origemNome, onIntervaloGrade }: Props) {
  const { cores } = useTema();
  const [grade, setGrade] = useState<Grade | null>(null);
  const [aberta, setAberta] = useState(true);
  const [completa, setCompleta] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    setGrade(null);
    setAberta(true);
    setCompleta(false);
    if (modal !== "barca" || !codigoLinha || !origemParadaCodigo) return;
    let ativo = true;
    buscarGradeBarca(codigoLinha, origemParadaCodigo)
      .then((resultado) => { if (ativo) setGrade(resultado); })
      .catch(() => { if (ativo) setGrade(null); });
    return () => { ativo = false; };
  }, [modal, codigoLinha, origemParadaCodigo]);

  useEffect(() => {
    onIntervaloGrade?.(grade ? intervaloDaGrade(grade.saidasUtc) : null);
  }, [grade, onIntervaloGrade]);

  useEffect(() => {
    if (!aberta) return;
    setAgora(Date.now());
    const relogio = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(relogio);
  }, [aberta]);

  const proxima = useMemo(
    () => (grade ? indiceProximaSaida(grade.saidasUtc, agora) : -1),
    [grade, agora],
  );

  if (!grade) return null;
  const espera = proxima >= 0
    ? formatarTempoEspera(Math.max(0, Math.round((Date.parse(grade.saidasUtc[proxima]) - agora) / 1000)))
    : null;
  const total = grade.saidasUtc.length;
  // Janela inicial: 4 passadas para contexto e as proximas 12.
  const inicio = completa || proxima < 0 ? 0 : Math.max(0, proxima - 4);
  const fim = completa ? total : Math.min(total, inicio + 16);
  const visiveis = grade.saidasUtc.slice(inicio, fim);
  const temMais = fim - inicio < total;

  return (
    <View
      className="m-5 mt-0 rounded-2xl shadow-md overflow-hidden"
      style={{ backgroundColor: cores.fundoCard, borderColor: cores.borda, borderWidth: 1 }}
    >
      <PressablePadrao
        semEscala
        accessibilityRole="button"
        accessibilityState={{ expanded: aberta }}
        accessibilityLabel={`Grade de horários${origemNome ? ` saindo de ${origemNome}` : ""}`}
        onPress={() => setAberta(!aberta)}
        style={{ flexDirection: "row", alignItems: "center", padding: 16, minHeight: 56 }}
      >
        <CalendarClock color={cores.iconeSecundario} size={20} />
        <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
          <Text className="font-semibold" style={{ color: cores.textoPrimario }}>
            Grade de horários
          </Text>
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
            {ROTULO_DIA[grade.tipoDia] ?? grade.tipoDia}
            {origemNome ? ` · saindo de ${origemNome}` : ""}
          </Text>
        </View>
        <ChevronDown
          size={18}
          color={cores.textoSecundario}
          style={{ transform: [{ rotate: aberta ? "180deg" : "0deg" }] }}
        />
      </PressablePadrao>

      {aberta && (
        <View style={{ borderTopColor: cores.bordaSuave, borderTopWidth: 1, padding: 16, paddingTop: 14 }}>
          {proxima >= 0 ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 14,
                borderRadius: 16,
                backgroundColor: cores.fundoPrimario,
                marginBottom: 14,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 0.6, color: cores.textoSobrePrimario, opacity: 0.75 }}>
                  PRÓXIMA SAÍDA
                </Text>
                <Text style={{ fontSize: 13, fontWeight: "600", color: cores.textoSobrePrimario }}>
                  {origemNome ? `de ${origemNome}` : "pela grade"}
                  {grade.duracaoMinutos ? ` · travessia de ${grade.duracaoMinutos} min` : ""}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", flexShrink: 0 }}>
                <Text style={{ fontSize: 28, fontWeight: "900", color: cores.textoSobrePrimario }}>
                  {formatarHoraLocal(grade.saidasUtc[proxima])}
                </Text>
                {espera && (
                  <Text style={{ fontSize: 12, fontWeight: "800", color: cores.textoSobrePrimario, opacity: 0.8 }}>
                    em {espera}
                  </Text>
                )}
              </View>
            </View>
          ) : (
            <Text style={{ fontSize: 13, fontWeight: "600", color: cores.textoSecundario, marginBottom: 14 }}>
              Sem mais saídas hoje neste sentido.
            </Text>
          )}

          {completa && temMais && (
            <PressablePadrao
              semEscala
              accessibilityRole="button"
              accessibilityState={{ expanded: true }}
              onPress={() => setCompleta(false)}
              style={{
                marginBottom: 14,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: cores.borda,
                flexDirection: "row",
                gap: 6,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
                Recolher grade completa
              </Text>
              <ChevronUp size={16} color={cores.textoSecundario} />
            </PressablePadrao>
          )}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {visiveis.map((saida, deslocamento) => {
              const indice = inicio + deslocamento;
              const ehProxima = indice === proxima;
              const passou = proxima === -1 || indice < proxima;
              return (
                <View
                  key={saida}
                  accessibilityLabel={`${formatarHoraLocal(saida)}${ehProxima ? ", próxima saída" : passou ? ", já saiu" : ""}`}
                  style={{
                    width: "22.5%",
                    paddingVertical: 9,
                    borderRadius: 12,
                    alignItems: "center",
                    borderWidth: ehProxima ? 2 : 1,
                    borderColor: ehProxima ? cores.fundoPrimario : cores.bordaSuave,
                    backgroundColor: ehProxima ? cores.fundoPrimarioSuave : cores.fundoSecundario,
                    opacity: passou ? 0.42 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: "800",
                      color: cores.textoPrimario,
                      textDecorationLine: passou ? "line-through" : "none",
                    }}
                  >
                    {formatarHoraLocal(saida)}
                  </Text>
                  {ehProxima && (
                    <Text style={{ fontSize: 9, fontWeight: "900", letterSpacing: 0.5, color: cores.textoPrimario }}>
                      PRÓXIMA
                    </Text>
                  )}
                </View>
              );
            })}
          </View>

          {temMais && (
            <PressablePadrao
              semEscala
              accessibilityRole="button"
              accessibilityState={{ expanded: completa }}
              onPress={() => setCompleta(!completa)}
              style={{
                marginTop: 14,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: cores.borda,
                flexDirection: "row",
                gap: 6,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
                {completa ? "Recolher grade completa" : `Ver grade completa (${total} saídas)`}
              </Text>
              {completa
                ? <ChevronUp size={16} color={cores.textoSecundario} />
                : <ChevronDown size={16} color={cores.textoSecundario} />}
            </PressablePadrao>
          )}

          <Text style={{ paddingTop: 12, fontSize: 12, lineHeight: 17, color: cores.textoSecundario }}>
            Horário programado da operadora, sem posição em tempo real. Pode mudar em mau tempo ou grade especial.
          </Text>
        </View>
      )}
    </View>
  );
}
