import {
  atualizarInscricoesGps,
  reconciliarInscricoesGps,
  conectarGpsHub,
  iniciarGpsHub,
  removerGpsHubListener,
} from "@/src/services/gpsHub";
import { construirLinhasDisponiveis } from "@/src/services/mobilidadeRio";
import { GpsSnapshotGuard, normalizarCodigoLinha } from "@/src/services/gpsSnapshotGuard";
import {
  listarPadroesV2,
  listarSentidosV2,
  obterItinerarioPadraoVersaoV2,
  obterTerminaisOficiaisV2,
} from "@/src/services/estruturaV2";
import { rotuloPadraoV2 } from "@/src/types/estruturaV2";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  lerMapaItinerarioLinha,
  montarItinerarioLinha,
  salvarMapaItinerarioLinha,
  type MapaItinerarioLinha,
} from "@/src/services/itinerarioPersistido";
import type { ItinerarioPadraoVersaoV2 } from "@/src/types/estruturaV2";
import { filtrarVeiculosPorPadroesVisiveis, reconciliarSnapshotsRodoviarios } from "@/src/services/veiculosMapa";
import { buscarVeiculosBarca, INTERVALO_VEICULOS_BARCA_MS } from "@/src/services/barcasVeiculos";
import { ROAD_PRESENCE_ENABLED, projectRoadPresence, RETENTION_MS, LEGACY_RETENTION_MS, type RoadEvidence } from '@/src/services/roadPresence';
import { discoverRoadTerminal, traceRoadFilter, traceRoadPresence, traceRoadReconciliation, tracesRoadVehicle } from '@/src/services/roadPresenceDiagnostics';
import { AppState } from "react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  ItinerarioLinha,
  LinhaTempoReal,
  ModalApiTransporte,
  ModoSentido,
  VeiculoTempoReal,
} from "@/src/types/transporte";

export interface LinhaSelecionadaInfo {
  /** linhaId — UUID da linha no banco */
  linhaId: string;
  /** Código da linha, ex: "838" */
  linhaCodigo: string;
  /** Nome de exibição, ex: "838 - Terminal Campo Grande" */
  nomeExibicao: string;
  /** Subtítulo público canônico, igual ao resultado da busca. */
  subtitulo?: string;
  modal: ModalApiTransporte;
  cor: string;
  ativa: boolean;
  modoSentido: ModoSentido;
  mostrarParadas: boolean;
}

export function useMobilidadeRio({ enabled = true, linhasRealtime }: {
  enabled?: boolean; linhasRealtime?: readonly Pick<LinhaSelecionadaInfo, "linhaId" | "linhaCodigo" | "modal">[];
} = {}) {
  const donoInscricoes = useRef(Symbol("mobilidade"));
  const [veiculos, setVeiculos] = useState<VeiculoTempoReal[]>([]);
  const [presenceNow,setPresenceNow] = useState(Date.now);
  const presenceEvidence = useRef(new Map<string,RoadEvidence>());
  const consumerGuard = useRef(new GpsSnapshotGuard('consumer_gps_guard'));
  const lastPresenceDiagnostic = useRef(0);
  const codigosVisiveisRef = useRef(new Set<string>());
  const veiculosRef = useRef<VeiculoTempoReal[]>([]);
  useEffect(() => { veiculosRef.current = veiculos; }, [veiculos]);
  useEffect(()=>{
    if (!enabled) return;
    const expirar = () => {
      if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      const now = Date.now();
      // Sem veiculos nao ha idade para atualizar: tickar presenceNow so
      // re-renderizaria a tela raiz a cada segundo.
      if (ROAD_PRESENCE_ENABLED && veiculosRef.current.length > 0)
        setPresenceNow(now);
      setVeiculos(prev => {
        if (prev.length === 0) return prev;
        const recentes = reconciliarSnapshotsRodoviarios(prev, [], {enabled:true,now,
          retentionMs:ROAD_PRESENCE_ENABLED ? RETENTION_MS : LEGACY_RETENTION_MS});
        traceRoadReconciliation(prev,recentes,[],[...codigosVisiveisRef.current].sort().join(','),true);
        return recentes.length === prev.length ? prev : recentes;
      });
    };
    // Snapshots do SignalR ja atualizam presenceNow ao chegar; este tick e
    // so a expiracao quando o fluxo para. 1s re-renderizava a tela raiz sem
    // mudar idade exibida (o WebView tem o proprio relogio de idade).
    const timer=setInterval(expirar, ROAD_PRESENCE_ENABLED ? 5000 : 15000);
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')expirar();});
    return ()=>{clearInterval(timer);subscription.remove();};
  },[enabled]);
  const [estruturasRealtimePorVersao, setEstruturasRealtimePorVersao] = useState<
    Record<string, ItinerarioPadraoVersaoV2>
  >({});
  const [linhasDisponiveis, setLinhasDisponiveis] = useState<LinhaTempoReal[]>(
    [],
  );

  /** Cache de itinerários: linhaId → ItinerarioLinha | null */
  const [itinerariosPorId, setItinerariosPorId] = useState<
    Record<string, ItinerarioLinha | null>
  >({});

  const montadoRef = useRef(true);
  const [estadosItinerarios, setEstadosItinerarios] = useState<Record<string,
    { estado: "carregando" | "pronto" | "indisponivel" | "erro"; mensagem?: string }>>({});
  const pedidosRef = useRef(new Map<string, { codigo: string; modal: ModalApiTransporte; paradas: boolean }>());
  // Espelho reativo dos pedidos: a inscrição no hub nasce do pedido
  // (linha salva/selecionada), não do itinerário pronto — veículo
  // chega primeiro, rota confirma depois.
  const [pedidosVisiveis, setPedidosVisiveis] = useState<
    Record<string, { codigo: string; modal: ModalApiTransporte }>
  >({});
  const estadosRef = useRef(estadosItinerarios);
  const registrarEstado = useCallback((id: string, estado: typeof estadosItinerarios[string]) => {
    estadosRef.current = { ...estadosRef.current, [id]: estado };
    if (montadoRef.current) setEstadosItinerarios(estadosRef.current);
  }, []);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  // Espelhos para nao chamar setState a cada snapshot do SignalR (~2s)
  // quando o valor nao muda.
  const carregandoRef = useRef(true);
  const erroRef = useRef<string | null>(null);
  const marcarPronto = useCallback(() => {
    if (erroRef.current !== null) { erroRef.current = null; setErro(null); }
    if (carregandoRef.current) { carregandoRef.current = false; setCarregando(false); }
  }, []);

  const itinerariosRef = useRef<Record<string, ItinerarioLinha | null>>({});
  const emAndamentoRef = useRef<
    Partial<Record<string, Promise<ItinerarioLinha | null>>>
  >({});
  // Atualização em segundo plano depois de servir o cache local:
  // uma por linha, sem segurar quem chamou garantirItinerario.
  const atualizacoesRef = useRef<Partial<Record<string, Promise<void>>>>({});

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  // ─── SignalR ──────────────────────────────────────────────────────────────

  const handleRealtime = useCallback((listaVeiculos: VeiculoTempoReal[]) => {
    if (!montadoRef.current) return;
    if (!Array.isArray(listaVeiculos)) return;
    const observados = consumerGuard.current.filtrarSnapshot(listaVeiculos);
    listaVeiculos = observados.filter(v => codigosVisiveisRef.current.has(v.linha));
    for (const v of observados) {
      if(tracesRoadVehicle(v))traceRoadPresence('hook_received','accepted_by_consumer_guard',v,
        {present:true,consumerVisible:codigosVisiveisRef.current.has(v.linha),consumerContext:[...codigosVisiveisRef.current].sort().join(',')});
      const evidence = presenceEvidence.current.get(v.idVisual);
      if (evidence && evidence.lineCode !== v.linha) presenceEvidence.current.delete(v.idVisual);
    }
    if (ROAD_PRESENCE_ENABLED && (listaVeiculos.length > 0 || veiculosRef.current.length > 0))
      setPresenceNow(Date.now());

    setVeiculos((prev) => {
      const next = reconciliarSnapshotsRodoviarios(prev, listaVeiculos,
        {enabled:ROAD_PRESENCE_ENABLED,now:Date.now()}, observados);
      traceRoadReconciliation(prev,next,observados,[...codigosVisiveisRef.current].sort().join(','));
      return next.length === prev.length && next.every((v, i) => v === prev[i]) ? prev : next;
    });

    if (listaVeiculos.length === 0) return;
    setLinhasDisponiveis((prev) => {
      const novos = construirLinhasDisponiveis(listaVeiculos);
      const codigosNovos = new Set(novos.map((l) => l.nome));
      const semEssas = prev.filter((l) => !codigosNovos.has(l.nome));
      const mescladas = [...semEssas, ...novos];
      // Mesmo conjunto de linhas: mantem a referencia e evita re-render
      // da tela inteira a cada snapshot do SignalR.
      const idsPrev = new Set(prev.map((l) => l.id));
      return mescladas.length === prev.length
        && mescladas.every((l) => idsPrev.has(l.id)) ? prev : mescladas;
    });

    marcarPronto();
  }, [marcarPronto]);

  const handleLinhaEsvaziada = useCallback((codigoLinha: string) => {
    const codigo = normalizarCodigoLinha(codigoLinha);
    if (!codigo || !montadoRef.current) return;
    consumerGuard.current.registrarVazio(codigo);
    setVeiculos(prev => prev.filter(v => v.linha !== codigo));
    setLinhasDisponiveis(prev => prev.filter(linha => normalizarCodigoLinha(linha.nome) !== codigo));
    for (const [id, evidence] of presenceEvidence.current) {
      if (evidence.lineCode === codigo) presenceEvidence.current.delete(id);
    }
    marcarPronto();
  }, [marcarPronto]);

  useEffect(() => {
    if (!enabled) return;
    const dono = donoInscricoes.current;
    iniciarGpsHub(handleRealtime, handleLinhaEsvaziada);
    conectarGpsHub();

    return () => {
      removerGpsHubListener(handleRealtime, handleLinhaEsvaziada);
      void atualizarInscricoesGps(dono, []);
    };
  }, [enabled, handleRealtime, handleLinhaEsvaziada]);

  const codigosPorFonte = useMemo(() => {
    // Sem linhasRealtime explícitas (tela Linhas), assina pelo
    // pedido registrado em garantirItinerario: o hub entrega os
    // veículos antes de o itinerário (cache ou servidor) montar.
    // No mapa, linhasRealtime já vem das linhas salvas locais.
    const linhas = linhasRealtime ?? Object.entries(pedidosVisiveis).map(([id, pedido]) =>
      ({ linhaId: id, linhaCodigo: pedido.codigo, modal: pedido.modal }));
    const codigos = (modais: readonly string[]) => [...new Set(linhas
      .filter((linha) => modais.includes(linha.modal))
      .map((linha) => normalizarCodigoLinha(linha.linhaCodigo))
      .filter((codigo): codigo is string => codigo !== null))].sort().join("\n");
    // Barca nao tem GPS e nunca entra no hub: assinar a linha la so
    // rende linha vazia. O objeto estimado vem do REST, abaixo.
    return {
      todos: codigos(["onibus", "brt", "vlt", "barca"]),
      hub: codigos(["onibus", "brt", "vlt"]),
      barca: codigos(["barca"]),
    };
  }, [linhasRealtime, pedidosVisiveis]);
  const codigosRealtime = codigosPorFonte.todos;
  codigosVisiveisRef.current = new Set(enabled && codigosRealtime ? codigosRealtime.split("\n") : []);
  const codigosAnterioresRef = useRef(new Set<string>());
  useEffect(() => {
    for (const codigo of codigosAnterioresRef.current) {
      if (!codigosVisiveisRef.current.has(codigo)) handleLinhaEsvaziada(codigo);
    }
    codigosAnterioresRef.current = codigosVisiveisRef.current;
    void atualizarInscricoesGps(donoInscricoes.current,
      enabled && codigosPorFonte.hub ? codigosPorFonte.hub.split("\n") : []);
  }, [enabled, codigosRealtime, codigosPorFonte.hub, handleLinhaEsvaziada]);

  // Objetos estimados das barcas visiveis, no mesmo estado dos veiculos
  // do hub para o mapa desenhar e mover igual. Falha de rede mantem o
  // ultimo objeto; resposta vazia limpa a linha que saiu da grade.
  useEffect(() => {
    if (!enabled || !codigosPorFonte.barca) return;
    const codigos = new Set(codigosPorFonte.barca.split("\n"));
    let ativo = true;
    const buscar = async () => {
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      const veiculosBarca = await buscarVeiculosBarca(codigos).catch(() => null);
      if (!ativo || veiculosBarca === null) return;
      const comVeiculo = new Set(veiculosBarca.map((veiculo) => veiculo.linha));
      for (const codigo of codigos) {
        if (!comVeiculo.has(codigo)
          && veiculosRef.current.some((veiculo) => veiculo.linha === codigo))
          handleLinhaEsvaziada(codigo);
      }
      if (veiculosBarca.length > 0) handleRealtime(veiculosBarca);
    };
    void buscar();
    const timer = setInterval(() => { void buscar(); }, INTERVALO_VEICULOS_BARCA_MS);
    const subscription = AppState.addEventListener("change", (estado) => {
      if (estado === "active") void buscar();
    });
    return () => { ativo = false; clearInterval(timer); subscription.remove(); };
  }, [enabled, codigosPorFonte.barca, handleLinhaEsvaziada, handleRealtime]);

  // Um veículo pode referenciar uma versão ainda não selecionada/carregada na UI.
  // O service deduplica a requisição pela chave oficial PadraoVersaoId.
  useEffect(() => {
    const idsVisiveis = linhasRealtime ? new Set(linhasRealtime.map((linha) => linha.linhaId)) : null;
    const ids = [...new Set(veiculos.filter((v) => !idsVisiveis || (v.linhaId != null && idsVisiveis.has(v.linhaId))).map((v) => v.padraoVersaoId))]
      .filter((id): id is string => id !== null)
      .filter((id) => !estruturasRealtimePorVersao[id]);
    if (ids.length === 0) return;
    let active = true;
    Promise.all(ids.map(async (id) => [id, await obterItinerarioPadraoVersaoV2(id)] as const))
      .then((items) => {
        if (!active) return;
        const loaded = items.filter(
          (item): item is readonly [string, ItinerarioPadraoVersaoV2] =>
            item[1] !== null,
        );
        if (loaded.length === 0) return;
        setEstruturasRealtimePorVersao((current) => {
          const next = { ...current };
          loaded.forEach(([id, estrutura]) => { next[id] = estrutura; });
          return next;
        });
      });
    return () => { active = false; };
  }, [veiculos, estruturasRealtimePorVersao, linhasRealtime]);

  // ─── Itinerários ──────────────────────────────────────────────────────────

  /**
   * Carrega todos os padrões publicados da linha pela estrutura V2.
   * Cache local primeiro: o mapa da linha (descoberta guardada) e as
   * geometrias por PadraoVersaoId montam o itinerário das linhas
   * salvas sem rede, e a descoberta no servidor roda em segundo
   * plano para atualizar mapa e rota se algo mudou
   * (stale-while-revalidate). Sem cache, vale a descoberta de
   * sempre e o resultado alimenta o cache. Inscrições SignalR são
   * controladas separadamente pelas linhas rodoviárias visíveis e
   * não esperam este carregamento.
   */
  const garantirItinerario = useCallback(
    async (
      linhaId: string,
      linhaCodigo: string,
      modal: ModalApiTransporte,
      incluirParadas: boolean = false,
      // Puxar para atualizar em Linhas: relê da rede mesmo com o
      // itinerario em cache, sem apagar o que esta na tela se a
      // releitura falhar.
      opcoes?: { forcar?: boolean },
    ): Promise<ItinerarioLinha | null> => {
      pedidosRef.current.set(linhaId, { codigo: linhaCodigo, modal, paradas: incluirParadas });
      setPedidosVisiveis((prev) => prev[linhaId]?.codigo === linhaCodigo && prev[linhaId]?.modal === modal
        ? prev
        : { ...prev, [linhaId]: { codigo: linhaCodigo, modal } });
      const carregado = itinerariosRef.current[linhaId];
      if (carregado?.incluiParadas && !opcoes?.forcar) return carregado;
      // Uma falha compartilhada termina a tentativa; não dispara um segundo pedido em cascata.
      if (emAndamentoRef.current[linhaId]) return emAndamentoRef.current[linhaId]!;
      if (!carregado) registrarEstado(linhaId, { estado: "carregando" });

      const publicar = (itinerario: ItinerarioLinha | null) => {
        if (!montadoRef.current || !pedidosRef.current.has(linhaId)) return;
        registrarEstado(linhaId, {
          estado: itinerario || itinerariosRef.current[linhaId]
            ? "pronto"
            : "indisponivel",
        });
        if (itinerario) itinerariosRef.current[linhaId] = itinerario;
        setItinerariosPorId((prev) => {
          if (!itinerario && prev[linhaId]) return prev;
          return { ...prev, [linhaId]: itinerario };
        });
      };

      // Descoberta completa no servidor; sucesso regrava o mapa
      // local para a próxima abertura sair do aparelho.
      const carregarDoServidor = async (): Promise<ItinerarioLinha | null> => {
        const terminaisOficiais = await obterTerminaisOficiaisV2(linhaCodigo, linhaId).catch(() => []);
        const sentidos = await listarSentidosV2(linhaCodigo);
        const padroesPorSentido = await Promise.all(
          sentidos.map(async (sentido) => ({
            sentido,
            padroes: await listarPadroesV2(sentido.id),
          })),
        );
        const mapa: MapaItinerarioLinha = {
          linhaId,
          codigo: linhaCodigo,
          modal,
          terminaisOficiais,
          salvoEm: Date.now(),
          escolhas: padroesPorSentido.flatMap(({ sentido, padroes }) =>
            padroes
              .filter((padrao) => Boolean(padrao.versaoAtualId))
              .map((padrao) => ({
                sentidoId: sentido.id,
                padraoOperacionalId: padrao.id,
                padraoVersaoId: padrao.versaoAtualId!,
                rotulo: rotuloPadraoV2(padrao),
              })),
          ),
        };
        if (mapa.escolhas.length === 0) return null;
        const estruturas = await Promise.all(
          mapa.escolhas.map((escolha) => obterItinerarioPadraoVersaoV2(escolha.padraoVersaoId)),
        );
        const itinerario = montarItinerarioLinha(mapa, estruturas);
        if (!itinerario)
          throw new Error("Itinerário V2 temporariamente indisponível ou incompleto.");
        void salvarMapaItinerarioLinha(AsyncStorage, mapa);
        return itinerario;
      };

      // Só aparelho: mapa guardado + geometrias por versão. Se a
      // geometria saiu do cache, obterItinerarioPadraoVersaoV2
      // busca só ela na rede; sem rede, volta null e a descoberta
      // completa assume (e falha como antes, sem rota parcial).
      const carregarDoCacheLocal = async (): Promise<ItinerarioLinha | null> => {
        const mapa = await lerMapaItinerarioLinha(AsyncStorage, linhaId, linhaCodigo, modal);
        if (!mapa) return null;
        const estruturas = await Promise.all(
          mapa.escolhas.map((escolha) => obterItinerarioPadraoVersaoV2(escolha.padraoVersaoId)),
        );
        return montarItinerarioLinha(mapa, estruturas);
      };

      // Depois de servir o cache, confirma no servidor sem segurar
      // a tela: rota nova substitui, falha mantém a do aparelho.
      const atualizarDoServidor = () => {
        if (atualizacoesRef.current[linhaId]) return;
        atualizacoesRef.current[linhaId] = carregarDoServidor()
          .then((itinerario) => {
            if (!itinerario) return;
            // Servidor confirmou o mesmo mapa: não republica para
            // não redesenhar a rota que já está na tela.
            const atual = itinerariosRef.current[linhaId];
            const versoes = (item: ItinerarioLinha | null | undefined) =>
              item?.padroesV2?.map((padrao) => padrao.padraoVersaoId).join("\n");
            if (atual && versoes(atual) === versoes(itinerario)
              && JSON.stringify(atual.terminaisOficiais ?? [])
                === JSON.stringify(itinerario.terminaisOficiais ?? [])) return;
            publicar(itinerario);
          })
          .catch((err) => {
            console.warn(`Atualização do itinerário ${linhaId} falhou; mantido o cache local.`, err);
          })
          .finally(() => { delete atualizacoesRef.current[linhaId]; });
      };

      const promessa = (async (): Promise<ItinerarioLinha | null> => {
        if (!opcoes?.forcar) {
          const doCache = await carregarDoCacheLocal().catch(() => null);
          if (doCache) {
            publicar(doCache);
            atualizarDoServidor();
            return doCache;
          }
        }
        const doServidor = await carregarDoServidor();
        publicar(doServidor);
        return doServidor;
      })()
        .catch((err) => {
          console.error(`Erro ao carregar itinerário ${linhaId}:`, err);
          // Releitura forcada que falhou nao derruba o itinerario
          // que ja estava na tela.
          if (pedidosRef.current.has(linhaId)) registrarEstado(linhaId,
            itinerariosRef.current[linhaId]
              ? { estado: "pronto" }
              : { estado: "erro", mensagem: "Itinerário temporariamente indisponível." });
          return itinerariosRef.current[linhaId] ?? null;
        })
        .finally(() => {
          delete emAndamentoRef.current[linhaId];
        });

      emAndamentoRef.current[linhaId] = promessa;
      return promessa;
    },
    [registrarEstado],
  );

  const tentarNovamenteItinerarios = useCallback(() => {
    pedidosRef.current.forEach((pedido, id) => {
      if (estadosRef.current[id]?.estado === "erro") {
        void garantirItinerario(id, pedido.codigo, pedido.modal, pedido.paradas);
      }
    });
  }, [garantirItinerario]);

  useEffect(() => {
    if (!enabled) return;
    const recuperar = () => {
      if (AppState.currentState !== "active") return;
      tentarNovamenteItinerarios();
      void reconciliarInscricoesGps();
    };
    recuperar();
    const subscription = AppState.addEventListener("change", (estado) => {
      if (estado === "active") recuperar();
    });
    // Recuperação de falhas/offline; não é espera para a inicialização nem polling de ETA.
    const retry = setInterval(recuperar, 30000);
    return () => { subscription.remove(); clearInterval(retry); };
  }, [enabled, tentarNovamenteItinerarios]);

  /**
   * Remove o itinerário do cache e cancela a inscrição no hub.
   */
  const removerItinerario = useCallback(
    (linhaId: string, linhaCodigo: string) => {
      setItinerariosPorId((prev) => {
        const next = { ...prev };
        delete next[linhaId];
        return next;
      });
      delete itinerariosRef.current[linhaId];
      pedidosRef.current.delete(linhaId);
      setPedidosVisiveis((prev) => {
        if (!prev[linhaId]) return prev;
        const next = { ...prev };
        delete next[linhaId];
        return next;
      });
      // As inscrições são reconciliadas pelo conjunto visível, independentemente do cache.
    },
    [],
  );

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /**
   * Filtra veículos pelo código da linha.
   * Opcionalmente filtra pela versão estrutural oficial visível na UI.
   */
  const getVeiculosPorCodigo = useCallback(
    (linhaCodigo: string, padroesVersoesVisiveis?: ReadonlySet<string> | null, presenceLineId?: string): VeiculoTempoReal[] => {
      if (!Array.isArray(veiculos)) return [];
      const codigo = linhaCodigo.trim().toUpperCase();
      let filtrados = veiculos.filter((v) => v.linha === codigo);
      const observacoesNaLinha = filtrados;
      const knownVersions=new Set(Object.keys(estruturasRealtimePorVersao));
      const visibleDirections=new Set([...(padroesVersoesVisiveis ?? [])]
        .map(id=>estruturasRealtimePorVersao[id]?.sentidoId).filter((id):id is string=>!!id));

      if (padroesVersoesVisiveis || (ROAD_PRESENCE_ENABLED && presenceLineId)) {
        filtrados = filtrarVeiculosPorPadroesVisiveis(
          filtrados,
          padroesVersoesVisiveis,
          presenceLineId ? {enabled:ROAD_PRESENCE_ENABLED,now:presenceNow,lineCode:codigo,lineId:presenceLineId,
            knownVersions,visibleDirections} : undefined,
        );
      }

      if (ROAD_PRESENCE_ENABLED && presenceLineId) {
        discoverRoadTerminal(observacoesNaLinha,estruturasRealtimePorVersao,presenceNow);
        observacoesNaLinha.forEach(v=>{if(tracesRoadVehicle(v))traceRoadFilter(v,{lineCode:codigo,lineId:presenceLineId,now:presenceNow},
          padroesVersoesVisiveis,knownVersions,visibleDirections,filtrados.some(visible=>visible.idVisual===v.idVisual));});
        for(const [id,evidence] of presenceEvidence.current) {
          if(presenceNow-evidence.timestamp>RETENTION_MS)presenceEvidence.current.delete(id);
        }
        filtrados=filtrados.flatMap(v=>{
          const projected=projectRoadPresence(v,v.padraoVersaoId ? estruturasRealtimePorVersao[v.padraoVersaoId] : undefined,
            presenceEvidence.current.get(v.idVisual),presenceNow,tracesRoadVehicle(v)?facts=>
              traceRoadPresence('classifier',String(facts.reason),v,facts):undefined);
          if(!projected)return [];
          if(presenceEvidence.current.size<5000 || presenceEvidence.current.has(v.idVisual))
            presenceEvidence.current.set(v.idVisual,projected.evidence);
          return [{...v,...projected.presentation}];
        });
        // One compact sample at most every 30s across this consumer; never log raw payloads.
        if (__DEV__ && observacoesNaLinha.length && presenceNow-lastPresenceDiagnostic.current>=30_000) {
          lastPresenceDiagnostic.current=presenceNow;
          console.debug('[RoadPresence]',{linha:codigo,recebidos:observacoesNaLinha.length,total:filtrados.length,
            origemContagem:'estado_reconciliado_do_hook',
            semVersao:observacoesNaLinha.filter(v=>!v.padraoVersaoId).length,
            semSentido:observacoesNaLinha.filter(v=>!v.sentidoId).length,
            semProgresso:observacoesNaLinha.filter(v=>v.posicaoNaRota==null).length,
            amostra:filtrados.slice(0,5).map(v=>({id:v.idVisual,gpsEm:v.atualizadoEm,
              idadeSegundos:v.presencaIdadeSegundos,atrasado:v.gpsAtrasado,estado:v.presencaEstado}))});
        }
      }

      return filtrados;
    },
    [veiculos,presenceNow,estruturasRealtimePorVersao],
  );

  const linhasOrdenadas = useMemo(
    () => linhasDisponiveis ?? [],
    [linhasDisponiveis],
  );

  return {
    carregando,
    erro,
    veiculos,
    linhasDisponiveis: linhasOrdenadas,
    itinerariosPorId,
    estadosItinerarios,
    tentarNovamenteItinerarios,
    estruturasRealtimePorVersao,
    garantirItinerario,
    removerItinerario,
    getVeiculosPorCodigo,
  };
}
