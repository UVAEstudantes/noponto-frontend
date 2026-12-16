import React, { memo } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { CalendarClock, Copy, MapPin, MoreHorizontal, Pencil, Star, Trash2, type LucideIcon } from 'lucide-react-native';
import { useTema } from '../../../hooks/useTema';
import type { RadarProgramacao } from '../../../services/radarProgramacoes';
import { resumoRepeticao } from './repeticao';

export interface LinhaCardProgramacao {
  id: string;
  nome: string;
  prioritaria: boolean;
}

interface Props {
  programacao: RadarProgramacao;
  paradaNome: string;
  linhas: LinhaCardProgramacao[];
  menuAberto: boolean;
  alternando: boolean;
  ocupado: boolean;
  onAlternar: (programacao: RadarProgramacao, ativa: boolean) => void;
  onMenu: (id: string) => void;
  onEditar: (programacao: RadarProgramacao) => void;
  onDuplicar: (programacao: RadarProgramacao) => void;
  onExcluir: (programacao: RadarProgramacao) => void;
}

const fim = (hora: string) =>
  `${String((Number(hora.slice(0, 2)) + 1) % 24).padStart(2, '0')}:${hora.slice(3, 5)}`;

// Card isolado e memoizado: alternar uma programacao nao redesenha as outras.
function CardProgramacao({
  programacao: p,
  paradaNome,
  linhas,
  menuAberto,
  alternando,
  ocupado,
  onAlternar,
  onMenu,
  onEditar,
  onDuplicar,
  onExcluir,
}: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const ativa = p.estado === 'ativa';
  const alternavel = ativa || p.estado === 'pausada';
  const proxima = p.proximaExecucaoUtc
    ? `Próxima · ${new Date(p.proximaExecucaoUtc).toLocaleString('pt-BR', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    })}`
    : p.estado === 'pausada'
      ? 'Pausada por você'
      : p.estado === 'erro'
        ? 'Precisa de atenção'
        : 'Sem próxima ativação';

  const acao = (rotulo: string, Icone: LucideIcon, executar: () => void, destrutiva = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      disabled={ocupado}
      onPress={executar}
      android_ripple={{ color: 'rgba(128,128,128,.15)' }}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42,
        paddingHorizontal: 10, borderRadius: 11, opacity: ocupado ? 0.45 : 1,
      }}
    >
      <Icone size={16} color={destrutiva ? cores.perigo : cores.textoSecundario} />
      <Text style={{ color: destrutiva ? cores.perigo : cores.textoPrimario, fontSize: 13, fontWeight: '600' }}>
        {rotulo}
      </Text>
    </Pressable>
  );

  return (
    <View style={{
      backgroundColor: cores.fundoPainel,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: cores.bordaSuave,
      overflow: 'hidden',
      opacity: ativa ? 1 : 0.78,
    }}>
      <View style={{ paddingHorizontal: 15, paddingTop: 13, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontSize: 16, fontWeight: '800' }}>
              {p.nome}
            </Text>
            <Text style={{ color: ativa ? destaque : cores.textoSecundario, fontSize: 11, fontWeight: '700' }}>
              {ativa ? 'Ativa' : p.estado === 'pausada' ? 'Pausada' : p.estado}
            </Text>
          </View>
          <Switch
            accessibilityLabel={`${ativa ? 'Desativar' : 'Ativar'} programação ${p.nome}`}
            accessibilityState={{ checked: ativa, disabled: ocupado || alternando || !alternavel }}
            value={ativa}
            disabled={ocupado || alternando || !alternavel}
            onValueChange={valor => onAlternar(p, valor)}
            trackColor={{ false: cores.fundoSecundario, true: '#FFC107' }}
            thumbColor={ativa ? '#302600' : cores.textoSecundario}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ações de ${p.nome}`}
            accessibilityState={{ expanded: menuAberto }}
            onPress={() => onMenu(p.id)}
            android_ripple={{ color: 'rgba(128,128,128,.15)' }}
            style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
          >
            <MoreHorizontal size={20} color={cores.textoSecundario} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 7 }}>
          <Text style={{ color: cores.textoPrimario, fontSize: 27, fontWeight: '800', letterSpacing: -0.8 }}>
            {p.horaLocal.slice(0, 5)}
          </Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>até {fim(p.horaLocal)}</Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 13, fontWeight: '600' }}>
            · {resumoRepeticao(p.dias, p.dataLocal)}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <MapPin size={15} color={cores.textoSecundario} />
          <Text numberOfLines={1} style={{ flex: 1, color: cores.textoPrimario, fontSize: 13 }}>
            {paradaNome}
          </Text>
        </View>

        {!!linhas.length && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {linhas.map(linha => (
              <View
                key={linha.id}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%',
                  borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8,
                  backgroundColor: cores.fundoSecundario,
                }}
              >
                {linha.prioritaria && <Star size={11} color={destaque} fill="#FFC107" />}
                <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontSize: 12 }}>
                  {linha.nome}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={{
        paddingHorizontal: 15, paddingVertical: 9, borderTopWidth: 1, borderColor: cores.bordaSuave,
        flexDirection: 'row', alignItems: 'center', gap: 7,
      }}>
        <CalendarClock size={15} color={ativa ? destaque : cores.textoSecundario} />
        <Text style={{
          color: ativa ? destaque : cores.textoSecundario,
          fontSize: 12, fontWeight: '700',
        }}>
          {proxima}
        </Text>
      </View>

      {menuAberto && (
        <View style={{
          paddingHorizontal: 6, paddingVertical: 4, flexDirection: 'row', flexWrap: 'wrap',
          borderTopWidth: 1, borderColor: cores.bordaSuave,
        }}>
          {acao('Editar', Pencil, () => onEditar(p))}
          {acao('Duplicar', Copy, () => onDuplicar(p))}
          {acao('Excluir', Trash2, () => onExcluir(p), true)}
        </View>
      )}
    </View>
  );
}

export default memo(CardProgramacao);
