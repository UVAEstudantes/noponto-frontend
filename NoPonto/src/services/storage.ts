import AsyncStorage from "@react-native-async-storage/async-storage";
import { DeviceEventEmitter } from "react-native";
import { NomeTema } from "@/src/constants/tema";
import { normalizarPreferenciasRadar, type PreferenciasRadarEspera } from './preferenciasRadarEspera';
import { normalizarPreferenciasMapa, type PreferenciasMapa } from "@/src/constants/estilosMapa";

const CHAVE_RADAR_ESPERA = '@radarEsperaPreferencias';
export async function carregarPreferenciasRadarEspera(): Promise<PreferenciasRadarEspera> {
  try { return normalizarPreferenciasRadar(JSON.parse(await AsyncStorage.getItem(CHAVE_RADAR_ESPERA) ?? 'null')); }
  catch { return normalizarPreferenciasRadar(null); }
}
/** Whitelist: jamais grava sessão ativa, parada ou conteúdo de notificação. */
export async function salvarPreferenciasRadarEspera(preferencias: PreferenciasRadarEspera) {
  await AsyncStorage.setItem(CHAVE_RADAR_ESPERA, JSON.stringify(normalizarPreferenciasRadar(preferencias)));
}

export type PreferenciaTema = NomeTema | "sistema";
export type PreferenciaLateralidade = "destro" | "canhoto";

const CHAVE_TEMA = "@temaSelecionado";
const CHAVE_PREFERENCIA_TEMA = "@preferenciaTema";
const CHAVE_ESTILO_MAPA = "@estiloMapaSelecionado";
const CHAVE_PREFERENCIAS_MAPA = "@preferenciasMapa";
const CHAVE_MODAL_SELECIONADO = "@modalSelecionado";
const CHAVE_LATERALIDADE = "@preferenciaLateralidade";
const CHAVE_ANIMACAO_ABERTURA = "@animacaoAbertura";
const CHAVE_TECLADO_PESQUISA = "@tecladoPesquisa";
export type ModoTecladoPesquisa = "noponto" | "sistema";
export const carregarModoTecladoPesquisa = async (): Promise<ModoTecladoPesquisa> => {
  try { return (await AsyncStorage.getItem(CHAVE_TECLADO_PESQUISA)) === "sistema" ? "sistema" : "noponto"; }
  catch { return "noponto"; }
};
export const salvarModoTecladoPesquisa = (modo: ModoTecladoPesquisa): Promise<void> =>
  AsyncStorage.setItem(CHAVE_TECLADO_PESQUISA, modo).then(() => { DeviceEventEmitter.emit("noponto:modo-teclado-pesquisa", modo); });

// Personalizacao do mapa: emite na hora para o mapa aplicar sem reiniciar.
export const carregarPreferenciasMapa = async (): Promise<PreferenciasMapa> => {
  try { return normalizarPreferenciasMapa(JSON.parse(await AsyncStorage.getItem(CHAVE_PREFERENCIAS_MAPA) ?? "null")); }
  catch { return normalizarPreferenciasMapa(null); }
};
export const salvarPreferenciasMapa = (preferencias: PreferenciasMapa): Promise<void> => {
  const normalizadas = normalizarPreferenciasMapa(preferencias);
  DeviceEventEmitter.emit("noponto:preferencias-mapa", normalizadas);
  return AsyncStorage.setItem(CHAVE_PREFERENCIAS_MAPA, JSON.stringify(normalizadas));
};

export const carregarAnimacaoAbertura = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(CHAVE_ANIMACAO_ABERTURA)) !== "false";
  } catch (error) {
    console.warn("Erro ao carregar animação de abertura:", error);
    return true;
  }
};

// Let the caller report write failures instead of claiming the setting was saved.
export const salvarAnimacaoAbertura = (ativada: boolean): Promise<void> =>
  AsyncStorage.setItem(CHAVE_ANIMACAO_ABERTURA, String(ativada));

const ehPreferenciaTemaValida = (
  valor: string | null,
): valor is PreferenciaTema => {
  return valor === "sistema" || valor === "claro" || valor === "escuro";
};

export const salvarLinhas = async (linha: any[]) => {
  try {
    await AsyncStorage.setItem("@linhasSelecionadas", JSON.stringify(linha));
  } catch (error) {
    console.error("Erro ao salvar a linha:", error);
  }
};

export const carregarLinhasSalvas = async () => {
  try {
    const linhaString = await AsyncStorage.getItem("@linhasSelecionadas");
    return linhaString ? JSON.parse(linhaString) : [];
  } catch (error) {
    console.error("Erro ao carregar a linha:", error);
    return [];
  }
};

export const salvarPreferenciaTema = async (preferencia: PreferenciaTema) => {
  try {
    await AsyncStorage.setItem(CHAVE_PREFERENCIA_TEMA, preferencia);

    if (preferencia === "claro" || preferencia === "escuro") {
      await AsyncStorage.setItem(CHAVE_TEMA, preferencia);
    } else {
      await AsyncStorage.removeItem(CHAVE_TEMA);
    }
  } catch (error) {
    console.error("Erro ao salvar preferencia de tema:", error);
  }
};

export const carregarPreferenciaTema =
  async (): Promise<PreferenciaTema | null> => {
    try {
      const preferenciaSalva = await AsyncStorage.getItem(
        CHAVE_PREFERENCIA_TEMA,
      );

      if (ehPreferenciaTemaValida(preferenciaSalva)) {
        return preferenciaSalva;
      }

      return null;
    } catch (error) {
      console.error("Erro ao carregar preferencia de tema:", error);
      return null;
    }
  };

export const salvarTema = async (tema: NomeTema) => {
  await salvarPreferenciaTema(tema);
};

export const carregarTema = async (): Promise<NomeTema | null> => {
  const preferencia = await carregarPreferenciaTema();

  if (preferencia === "claro" || preferencia === "escuro") {
    return preferencia;
  }

  return null;
};

export const alternarTema = async (temaAtual: NomeTema) => {
  const proximoTema: NomeTema = temaAtual === "claro" ? "escuro" : "claro";
  await salvarPreferenciaTema(proximoTema);
  return proximoTema;
};

// A opcao de estilo do mapa saiu das configuracoes; limpa a preferencia
// antiga para nao deixar chave orfa no aparelho.
export const removerEstiloMapaLegado = async () => {
  try {
    await AsyncStorage.removeItem(CHAVE_ESTILO_MAPA);
  } catch {
    // Limpeza best-effort: chave orfa nao afeta o app.
  }
};

export const salvarPreferenciaLateralidade = async (
  preferencia: PreferenciaLateralidade,
) => {
  try {
    await AsyncStorage.setItem(CHAVE_LATERALIDADE, preferencia);
  } catch (error) {
    console.error("Erro ao salvar preferencia de lateralidade:", error);
  }
};

export const carregarPreferenciaLateralidade =
  async (): Promise<PreferenciaLateralidade> => {
    try {
      return (await AsyncStorage.getItem(CHAVE_LATERALIDADE)) === "canhoto"
        ? "canhoto"
        : "destro";
    } catch (error) {
      console.error("Erro ao carregar preferencia de lateralidade:", error);
      return "destro";
    }
  };

export const salvarModalSelecionado = async (modalId: string) => {
  try {
    await AsyncStorage.setItem(CHAVE_MODAL_SELECIONADO, modalId);
  } catch (error) {
    console.error("Erro ao salvar modal selecionado:", error);
  }
};

export const carregarModalSelecionado = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(CHAVE_MODAL_SELECIONADO);
  } catch (error) {
    console.error("Erro ao carregar modal selecionado:", error);
    return null;
  }
};

// export const limparLinhasSalvas = async () => {
//     try {
//         await AsyncStorage.removeItem('@linhasSelecionadas');
//     } catch (error) {
//         console.error('Erro ao limpar as linhas salvas:', error);
//     }
// };

// export const salvarFiltro = async (filtro: string) => {
//     try{
//         await AsyncStorage.setItem('@filtroBusca', filtro);
//     } catch (error) {
//         console.error('Erro ao salvar o filtro:', error);
//     }
// };

// export const carregarFiltro = async () => {
//     try {
//         const filtro = await AsyncStorage.getItem('@filtroBusca');
//         return filtro || '';
//     } catch (error) {
//         console.error('Erro ao carregar o filtro:', error);
//         return '';
//     }
// };
