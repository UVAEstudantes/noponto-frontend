import React, { memo } from 'react';
import { Text, View } from 'react-native';
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Interruptor from "@/src/components/ui/Interruptor";
import { Copy, MapPin, MoreVertical, Pencil, Star, Trash2, type LucideIcon } from 'lucide-react-native';
import { useTema } from '../../../hooks/useTema';
import { apresentacaoOcorrencia, type RadarProgramacao } from '../../../services/radarProgramacoes';
import { DIAS_SEMANA } from './repeticao';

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
  onEstender?: (programacao: RadarProgramacao) => void;
  estendendo?: boolean;
}

const ROTULOS_ESTADO: Record<string, string> = {
  ativa: 'Ativa',
  pausada: 'Pausada',
  erro: 'Erro',
  concluida: 'Concluída',
};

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
  onEstender,
  estendendo = false,
}: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const ativa = p.estado === 'ativa';
  const alternavel = ativa || p.estado === 'pausada';
  // Estado de verdade da ocorrencia (rodando, aguardando, ultima e
  // proxima); a lista reconcilia em foco e ao voltar ao primeiro plano.
  const ocorrencia = apresentacaoOcorrencia(p);
  // Chip mostra so o codigo da linha; o nome completo fica na edicao.
  const codigoLinha = (nome: string) => nome.split('·')[0].trim().split(' ')[0];

  // Acao do menu nunca fica disabled: toque em controle desabilitado
  // atravessa para o card e abre a edicao. Ocupado so ignora a acao.
  const acao = (rotulo: string, Icone: LucideIcon, executar: () => void, destrutiva = false) => (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: ocupado }}
      onPress={() => { if (!ocupado) executar(); }}
      android_ripple={{ color: 'rgba(128,128,128,.15)' }}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54,
        paddingHorizontal: 18, borderRadius: 0, opacity: ocupado ? 0.45 : 1,
      }}
    >
      <Icone size={21} color={destrutiva ? cores.perigo : cores.textoSecundario} />
      <Text style={{ color: destrutiva ? cores.perigo : cores.textoPrimario, fontSize: 16, fontWeight: '600' }}>
        {rotulo}
      </Text>
    </PressablePadrao>
  );

  return (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={`Editar programação ${p.nome}`}
      accessibilityState={{ disabled: ocupado }}
      onPress={() => { if (!ocupado) onEditar(p); }}
      android_ripple={{ color: 'rgba(128,128,128,.12)' }}
      style={{
        backgroundColor: cores.fundoPainel,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
        // Sem opacity na raiz: ela compoe a subarvore inteira e deixaria
        // o menu flutuante translucido. O esmaecimento de card nao ativo
        // fica so no conteudo, abaixo.
        zIndex: menuAberto ? 20 : 1,
        elevation: menuAberto ? 12 : 0,
      }}
    >
      <View style={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, gap: 10, opacity: ativa ? 1 : 0.82 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 18, fontWeight: '800' }}>
            {p.nome}
          </Text>
          <View style={{
            flexDirection: 'row', alignItems: 'center', gap: 5,
            borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4,
            backgroundColor: ocorrencia.executando || ativa ? (temaAtual === 'escuro' ? '#1E2B1A' : '#E4F2DF') : cores.fundoSecundario,
          }}>
            {(ocorrencia.executando || ativa) && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: temaAtual === 'escuro' ? '#9BD48A' : '#2E6B1E' }} />}
            <Text style={{
              color: ocorrencia.executando || ativa ? (temaAtual === 'escuro' ? '#9BD48A' : '#2E6B1E') : cores.textoSecundario,
              fontSize: 12, fontWeight: '700',
            }}>
              {ocorrencia.rotuloChip ?? ROTULOS_ESTADO[p.estado] ?? p.estado}
            </Text>
          </View>
          {/* Interruptor desenhado, sem Switch nativo capturando o
              toque. Alternando nao bloqueia: a troca nova entra na fila
              do pai. Ocupado (salvando) desabilita com o visual apagado,
              para o toque nao parecer morto sem explicacao. */}
          <View style={{ opacity: alternando ? 0.75 : 1 }}>
            <Interruptor
              valor={ativa}
              rotulo={`${ativa ? 'Desativar' : 'Ativar'} programação ${p.nome}`}
              desabilitado={ocupado || !alternavel}
              onAlternar={(valor) => onAlternar(p, valor)}
            />
          </View>
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel={`Ações de ${p.nome}`}
            accessibilityState={{ expanded: menuAberto }}
            onPress={() => onMenu(p.id)}
            android_ripple={{ color: 'rgba(128,128,128,.15)' }}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}
          >
            <MoreVertical size={22} color={cores.textoSecundario} />
          </PressablePadrao>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 7 }}>
          <Text style={{ color: cores.textoPrimario, fontSize: 34, fontWeight: '800', letterSpacing: -0.8 }}>
            {p.horaLocal.slice(0, 5)}
          </Text>
          <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>
            até {fim(p.horaLocal)} · {p.configuracao.antecedenciaMinutos} min antes
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <View style={{ paddingTop: 2 }}><MapPin size={15} color={cores.textoSecundario} /></View>
          <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13 }}>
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
                  {codigoLinha(linha.nome)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={{
        opacity: ativa ? 1 : 0.82,
        marginHorizontal: 18,
        paddingTop: 12,
        paddingBottom: 14,
        borderTopWidth: 1,
        borderColor: cores.bordaSuave,
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 8,
      }}>
        {p.dataLocal ? (
          <Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: '700' }}>
            {p.dataLocal.split('-').reverse().join('/')}
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {DIAS_SEMANA.map((dia, i) => {
              const selecionado = p.dias.includes(i);
              return (
                <View
                  key={dia}
                  accessibilityLabel={`${dia}${selecionado ? ', selecionado' : ''}`}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selecionado ? cores.fundoSecundario : 'transparent',
                  }}
                >
                  <Text style={{
                    fontSize: 13,
                    fontWeight: selecionado ? '800' : '500',
                    color: selecionado ? cores.textoPrimario : cores.textoSecundario,
                    opacity: selecionado ? 1 : 0.65,
                  }}>
                    {dia[0]}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
        <Text style={{
          color: ocorrencia.atencao ? cores.perigo : ativa || ocorrencia.executando ? destaque : cores.textoSecundario,
          fontSize: 13,
          fontWeight: '800',
        }}>
          {ocorrencia.principal}
        </Text>
        {ocorrencia.executando && onEstender && (
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel={`Estender acompanhamento de ${p.nome} por 30 minutos`}
            accessibilityState={{ disabled: ocupado || estendendo, busy: estendendo }}
            onPress={() => { if (!ocupado && !estendendo) onEstender(p); }}
            android_ripple={{ color: 'rgba(128,128,128,.15)' }}
            style={{
              minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: cores.fundoSecundario, opacity: ocupado || estendendo ? 0.55 : 1,
            }}
          >
            <Text style={{ color: cores.textoPrimario, fontSize: 14, fontWeight: '800' }}>
              {estendendo ? 'Estendendo…' : 'Estender 30 min'}
            </Text>
          </PressablePadrao>
        )}
        {!!ocorrencia.secundaria && (
          <Text style={{ color: cores.textoSecundario, fontSize: 13, fontWeight: '600' }}>
            {ocorrencia.secundaria}
          </Text>
        )}
      </View>

      {menuAberto && (
        <View
          accessibilityLabel={`Opções de ${p.nome}`}
          style={{
            position: 'absolute',
            top: 64,
            right: 14,
            width: 224,
            borderRadius: 22,
            borderWidth: 1,
            // Fundo opaco do tema e borda mais forte que a do card: o
            // menu flutua sobre o conteudo e nao pode vazar o que esta
            // atras, em tema claro nem escuro.
            borderColor: cores.borda,
            backgroundColor: cores.fundoPainel,
            overflow: 'hidden',
            zIndex: 30,
            elevation: 16,
            shadowColor: cores.sombra,
            shadowOpacity: temaAtual === 'escuro' ? 0.45 : 0.18,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
          }}
        >
          {acao('Editar', Pencil, () => onEditar(p))}
          {acao('Duplicar', Copy, () => onDuplicar(p))}
          <View style={{ height: 1, backgroundColor: cores.bordaSuave }} />
          {acao('Excluir', Trash2, () => onExcluir(p), true)}
        </View>
      )}
    </PressablePadrao>
  );
}

export default memo(CardProgramacao);
