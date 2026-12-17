import { startupLog } from "@/src/components/startup/startupDiagnostics";
import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useColorScheme as useEsquemaSistema } from "react-native";
import {
  ESTILO_MAPA_PADRAO,
  EstiloMapaId,
  validarEstiloMapa,
} from "@/src/constants/estilosMapa";
import { NomeTema, temas } from "@/src/constants/tema";
import {
  PreferenciaTema,
  carregarEstiloMapa,
  carregarAnimacaoAbertura,
  salvarAnimacaoAbertura,
  carregarPreferenciaLateralidade,
  carregarPreferenciaTema,
  PreferenciaLateralidade,
  salvarEstiloMapa,
  salvarPreferenciaLateralidade,
  salvarPreferenciaTema,
} from "@/src/services/storage";

type TemaContexto = {
  animacaoAbertura: boolean;
  carregandoAbertura: boolean;
  salvandoAbertura: boolean;
  definirAnimacaoAbertura: (ativada: boolean) => Promise<void>;
  temaAtual: NomeTema;
  preferenciaTema: PreferenciaTema;
  definirPreferenciaTema: (preferencia: PreferenciaTema) => Promise<void>;
  alternarTema: () => Promise<void>;
  definirTema: (tema: NomeTema) => Promise<void>;
  estiloMapaAtual: EstiloMapaId;
  definirEstiloMapa: (estiloMapa: EstiloMapaId) => Promise<void>;
  preferenciaLateralidade: PreferenciaLateralidade;
  definirPreferenciaLateralidade: (
    preferencia: PreferenciaLateralidade,
  ) => Promise<void>;
  carregandoTema: boolean;
};

export const TemaContext = createContext<TemaContexto | undefined>(undefined);

export function ProvedorTema({ children }: PropsWithChildren) {
  const [animacaoAbertura, setAnimacaoAbertura] = useState(true);
  const [carregandoAbertura, setCarregandoAbertura] = useState(true);
  const [salvandoAbertura, setSalvandoAbertura] = useState(false);
  useEffect(() => {
    let ativo = true;
    const aplicar = (valor: boolean) => {
      if (!ativo) return;
      startupLog("preference.loaded", { animated: valor });
      setAnimacaoAbertura(valor);
      setCarregandoAbertura(false);
    };
    // Recovery for storage that never settles; not a minimum display duration.
    const limite = setTimeout(() => {
      console.warn("[Startup] Limite de leitura da preferência excedido");
      aplicar(true);
      ativo = false;
    }, 8000);
    void carregarAnimacaoAbertura().then((valor) => {
      clearTimeout(limite);
      aplicar(valor);
    });
    return () => {
      ativo = false;
      clearTimeout(limite);
    };
  }, []);
  const definirAnimacaoAbertura = useCallback(async (ativada: boolean) => {
    // Otimista: switch responde na hora, grava em segundo plano e
    // reverte se a gravacao local falhar.
    setAnimacaoAbertura(ativada);
    setSalvandoAbertura(true);
    try {
      await salvarAnimacaoAbertura(ativada);
    } catch (e) {
      setAnimacaoAbertura(!ativada);
      throw e;
    } finally {
      setSalvandoAbertura(false);
    }
  }, []);
  const esquemaSistema = useEsquemaSistema();
  const [preferenciaTema, setPreferenciaTema] =
    useState<PreferenciaTema>("claro");
  const [estiloMapaAtual, setEstiloMapaAtual] =
    useState<EstiloMapaId>(ESTILO_MAPA_PADRAO);
  const [preferenciaLateralidade, setPreferenciaLateralidade] =
    useState<PreferenciaLateralidade>("destro");
  const [carregandoTema, setCarregandoTema] = useState(true);

  const temaSistema: NomeTema = esquemaSistema === "dark" ? "escuro" : "claro";

  const temaAtual = useMemo<NomeTema>(() => {
    if (preferenciaTema === "sistema") {
      return temaSistema;
    }

    return preferenciaTema;
  }, [preferenciaTema, temaSistema]);

  useEffect(() => {
    let ativo = true;

    const iniciar = async () => {
      const [preferenciaSalva, estiloSalvo, lateralidadeSalva] =
        await Promise.all([
          carregarPreferenciaTema(),
          carregarEstiloMapa(),
          carregarPreferenciaLateralidade(),
        ]);

      if (!ativo) {
        return;
      }

      if (preferenciaSalva) {
        setPreferenciaTema(preferenciaSalva);
      }

      setEstiloMapaAtual(validarEstiloMapa(estiloSalvo));
      setPreferenciaLateralidade(lateralidadeSalva);

      setCarregandoTema(false);
    };

    iniciar();

    return () => {
      ativo = false;
    };
  }, []);

  const definirPreferenciaTema = useCallback(
    async (preferencia: PreferenciaTema) => {
      setPreferenciaTema(preferencia);
      await salvarPreferenciaTema(preferencia);
    },
    [],
  );

  const definirTema = useCallback(
    async (tema: NomeTema) => {
      await definirPreferenciaTema(tema);
    },
    [definirPreferenciaTema],
  );

  const definirEstiloMapa = useCallback(async (estiloMapa: EstiloMapaId) => {
    const estiloValidado = validarEstiloMapa(estiloMapa);
    setEstiloMapaAtual(estiloValidado);
    await salvarEstiloMapa(estiloValidado);
  }, []);

  const definirPreferenciaLateralidade = useCallback(
    async (preferencia: PreferenciaLateralidade) => {
      setPreferenciaLateralidade(preferencia);
      await salvarPreferenciaLateralidade(preferencia);
    },
    [],
  );

  const alternarTema = useCallback(async () => {
    const proximoTema: NomeTema = temaAtual === "claro" ? "escuro" : "claro";
    await definirPreferenciaTema(proximoTema);
  }, [temaAtual, definirPreferenciaTema]);

  const valor = useMemo(
    () => ({
      animacaoAbertura,
      carregandoAbertura,
      salvandoAbertura,
      definirAnimacaoAbertura,
      temaAtual,
      preferenciaTema,
      definirPreferenciaTema,
      alternarTema,
      definirTema,
      estiloMapaAtual,
      definirEstiloMapa,
      preferenciaLateralidade,
      definirPreferenciaLateralidade,
      carregandoTema,
    }),
    [
      animacaoAbertura,
      carregandoAbertura,
      salvandoAbertura,
      definirAnimacaoAbertura,
      temaAtual,
      preferenciaTema,
      definirPreferenciaTema,
      alternarTema,
      definirTema,
      estiloMapaAtual,
      definirEstiloMapa,
      preferenciaLateralidade,
      definirPreferenciaLateralidade,
      carregandoTema,
    ],
  );

  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>;
}

export function useTema() {
  const contexto = useContext(TemaContext);

  if (!contexto) {
    throw new Error("useTema deve ser usado dentro de ProvedorTema");
  }

  const tema = temas[contexto.temaAtual];

  return {
    ...contexto,
    tema,
    cores: tema.cores,
  };
}
