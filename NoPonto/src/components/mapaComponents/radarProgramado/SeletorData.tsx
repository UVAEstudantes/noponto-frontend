import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTema } from '../../../hooks/useTema';
import { DIAS_SEMANA } from './repeticao';
import { dataPassada, deslocarMes, formatarDataLocal, gradeDoMes, partesData } from './seletores';

type Props = {
  visivel: boolean;
  dataLocal: string | null;
  onCancelar: () => void;
  onConfirmar: (dataLocal: string) => void;
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Seletor de data proprio, em calendario mensal, no tema do app.
export default function SeletorData({ visivel, dataLocal, onCancelar, onConfirmar }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const hoje = new Date();
  const [ano, definirAno] = useState(hoje.getFullYear());
  const [mes, definirMes] = useState(hoje.getMonth());
  const [dia, definirDia] = useState(hoje.getDate());

  useEffect(() => {
    if (!visivel) return;
    const partes = partesData(dataLocal, new Date());
    definirAno(partes.ano);
    definirMes(partes.mes);
    definirDia(partes.dia);
  }, [visivel, dataLocal]);

  function navegar(delta: number) {
    const destino = deslocarMes(ano, mes, delta);
    definirAno(destino.ano);
    definirMes(destino.mes);
  }

  const grade = gradeDoMes(ano, mes);
  const semanas = Array.from({ length: grade.length / 7 }, (_, i) => grade.slice(i * 7, i * 7 + 7));
  const podeVoltar = deslocarMes(ano, mes, -1).ano > hoje.getFullYear()
    || (deslocarMes(ano, mes, -1).ano === hoje.getFullYear() && deslocarMes(ano, mes, -1).mes >= hoje.getMonth());

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onCancelar}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: cores.overlay }}>
        <View style={{ borderRadius: 24, padding: 20, gap: 14, backgroundColor: cores.fundoPainel }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mês anterior"
              accessibilityState={{ disabled: !podeVoltar }}
              disabled={!podeVoltar}
              onPress={() => navegar(-1)}
              style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario, opacity: podeVoltar ? 1 : 0.35 }}
            >
              <ChevronLeft size={20} color={cores.textoPrimario} />
            </Pressable>
            <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: cores.textoPrimario }}>
              {MESES[mes]} de {ano}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Próximo mês"
              onPress={() => navegar(1)}
              style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}
            >
              <ChevronRight size={20} color={cores.textoPrimario} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row' }}>
            {DIAS_SEMANA.map((diaSemana) => (
              <Text key={diaSemana} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: cores.textoSecundario }}>
                {diaSemana}
              </Text>
            ))}
          </View>

          {semanas.map((semana, indiceSemana) => (
            <View key={indiceSemana} style={{ flexDirection: 'row' }}>
              {semana.map((diaMes, indiceDia) => {
                if (diaMes === null) return <View key={indiceDia} style={{ flex: 1, height: 44 }} />;
                const passado = dataPassada(ano, mes, diaMes, hoje);
                const selecionado = diaMes === dia;
                const ehHoje = ano === hoje.getFullYear() && mes === hoje.getMonth() && diaMes === hoje.getDate();
                return (
                  <Pressable
                    key={indiceDia}
                    accessibilityRole="radio"
                    accessibilityLabel={`Dia ${diaMes}`}
                    accessibilityState={{ selected: selecionado, disabled: passado }}
                    disabled={passado}
                    onPress={() => definirDia(diaMes)}
                    style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', opacity: passado ? 0.3 : 1 }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: selecionado ? '#FFC107' : 'transparent',
                        borderWidth: ehHoje && !selecionado ? 1 : 0,
                        borderColor: destaque,
                      }}
                    >
                      <Text style={{ fontSize: 15, fontWeight: selecionado || ehHoje ? '800' : '500', color: selecionado ? '#302600' : cores.textoPrimario }}>
                        {diaMes}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar data"
              onPress={onCancelar}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: cores.textoPrimario }}>Cancelar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirmar data"
              onPress={() => onConfirmar(formatarDataLocal(ano, mes, dia))}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC107' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#302600' }}>Confirmar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
