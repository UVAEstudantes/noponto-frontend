import { useTema } from "@/src/hooks/useTema";
import {
  buscarGradeBarca,
  formatarHoraLocal,
  indiceProximaSaida,
  type GradeHorarios as Grade,
} from "@/src/services/gradeHorarios";
import { formatarTempoEspera } from "@/src/services/tempoEspera";
import { CalendarClock, ChevronDown } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";

interface Props {
  modal?: string | null;
  codigoLinha?: string | null;
  origemParadaCodigo?: string | null;
  origemNome?: string | null;
}

const ROTULO_DIA: Record<string, string> = {
  util: "dia útil",
  sabado: "sábado",
  domingo: "domingo",
};

// Grade do dia de modal de horario programado: todos os horarios para
// olhar, passados apagados, proxima saida em destaque com a espera e a
// faixa rolando sozinha ate ela. Recolhida por padrao para nao empurrar
// tarifa e POIs para longe.
export default function GradeHorarios({ modal, codigoLinha, origemParadaCodigo, origemNome }: Props) {
  const { cores } = useTema();
  const [grade, setGrade] = useState<Grade | null>(null);
  const [aberta, setAberta] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const faixa = useRef<ScrollView>(null);

  useEffect(() => {
    setGrade(null);
    setAberta(false);
    if (modal !== "barca" || !codigoLinha || !origemParadaCodigo) return;
    let ativo = true;
    buscarGradeBarca(codigoLinha, origemParadaCodigo)
      .then((resultado) => { if (ativo) setGrade(resultado); })
      .catch(() => { if (ativo) setGrade(null); });
    return () => { ativo = false; };
  }, [modal, codigoLinha, origemParadaCodigo]);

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

  useEffect(() => {
    if (!aberta || proxima <= 0) return;
    // Cada horario ocupa 76px com o respiro; centra a proxima saida.
    const destino = Math.max(0, proxima * 76 - 110);
    const timer = setTimeout(() => faixa.current?.scrollTo({ x: destino, animated: true }), 80);
    return () => clearTimeout(timer);
  }, [aberta, proxima]);

  if (!grade) return null;
  const espera = proxima >= 0
    ? formatarTempoEspera(Math.max(0, Math.round((Date.parse(grade.saidasUtc[proxima]) - agora) / 1000)))
    : null;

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
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text className="font-semibold" style={{ color: cores.textoPrimario }}>
            Grade de horários
          </Text>
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
            {ROTULO_DIA[grade.tipoDia] ?? grade.tipoDia}
            {origemNome ? ` · saindo de ${origemNome}` : ""}
            {proxima >= 0 ? ` · próxima ${formatarHoraLocal(grade.saidasUtc[proxima])}` : " · sem mais saídas hoje"}
          </Text>
        </View>
        <ChevronDown
          size={18}
          color={cores.textoSecundario}
          style={{ transform: [{ rotate: aberta ? "180deg" : "0deg" }] }}
        />
      </PressablePadrao>

      {aberta && (
        <View style={{ borderTopColor: cores.bordaSuave, borderTopWidth: 1, paddingVertical: 14 }}>
          <ScrollView
            ref={faixa}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {grade.saidasUtc.map((saida, indice) => {
              const ehProxima = indice === proxima;
              const passou = proxima === -1 || indice < proxima;
              return (
                <View
                  key={saida}
                  style={{
                    width: 68,
                    paddingVertical: 10,
                    borderRadius: 14,
                    alignItems: "center",
                    backgroundColor: ehProxima ? cores.textoDestaque : cores.fundoSecundario,
                    opacity: passou ? 0.45 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "800",
                      color: ehProxima ? cores.fundoCard : cores.textoPrimario,
                    }}
                  >
                    {formatarHoraLocal(saida)}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: "700",
                      color: ehProxima ? cores.fundoCard : cores.textoSecundario,
                    }}
                  >
                    {ehProxima ? `em ${espera ?? ""}` : passou ? "já saiu" : "programado"}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
          <Text style={{ paddingHorizontal: 16, paddingTop: 12, fontSize: 12, color: cores.textoSecundario }}>
            Horário programado da operadora, sem posição em tempo real. Pode mudar em mau tempo ou grade especial.
          </Text>
        </View>
      )}
    </View>
  );
}
