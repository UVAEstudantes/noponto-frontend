// Logica pura do reporte: tipos, categorias, validacao e payload.
// Sem contato: nao coletamos dado pessoal no reporte. O contexto de
// linha/parada so vai quando o usuario ve a previa e nao desliga.

export const LIMITE_TITULO_REPORTE = 120;
export const LIMITE_TEXTO_REPORTE = 1000;

export type TipoReporte =
  | 'problema'
  | 'sugestao'
  | 'pergunta'
  | 'linha_faltando'
  | 'outro';

export const TIPOS_REPORTE: { valor: TipoReporte; rotulo: string }[] = [
  { valor: 'problema', rotulo: 'Problema' },
  { valor: 'pergunta', rotulo: 'Pergunta' },
  { valor: 'linha_faltando', rotulo: 'Linha ou parada faltando' },
  { valor: 'sugestao', rotulo: 'Sugestão' },
  { valor: 'outro', rotulo: 'Outro' },
];

export type QuandoReporte = 'agora' | 'hoje' | 'outro_dia';
export type FrequenciaReporte = 'uma_vez' | 'as_vezes' | 'sempre';
export type ImpactoReporte = 'impede' | 'atrapalha' | 'detalhe';

export const OPCOES_QUANDO: { valor: QuandoReporte; rotulo: string }[] = [
  { valor: 'agora', rotulo: 'Agora' },
  { valor: 'hoje', rotulo: 'Hoje, mais cedo' },
  { valor: 'outro_dia', rotulo: 'Outro dia' },
];
export const OPCOES_FREQUENCIA: { valor: FrequenciaReporte; rotulo: string }[] = [
  { valor: 'uma_vez', rotulo: 'Uma vez' },
  { valor: 'as_vezes', rotulo: 'Às vezes' },
  { valor: 'sempre', rotulo: 'Sempre' },
];
export const OPCOES_IMPACTO: { valor: ImpactoReporte; rotulo: string }[] = [
  { valor: 'impede', rotulo: 'Impede de usar' },
  { valor: 'atrapalha', rotulo: 'Atrapalha' },
  { valor: 'detalhe', rotulo: 'Só um detalhe' },
];

export interface CategoriaReporte { valor: string; rotulo: string; placeholder: string }

// Categorias guiadas por tipo: chip escolhido vira o campo categoria do
// backend e o titulo gerado quando o usuario nao escreve um.
export const CATEGORIAS_REPORTE: Record<TipoReporte, CategoriaReporte[]> = {
  problema: [
    { valor: 'horario_eta', rotulo: 'Horário / previsão', placeholder: 'Qual linha e parada? O que a previsão mostrava e o que aconteceu de verdade?' },
    { valor: 'veiculo_nao_passou', rotulo: 'Veículo não passou', placeholder: 'Qual linha, parada e sentido? Quanto tempo você esperou?' },
    { valor: 'parada_linha_errada', rotulo: 'Parada ou linha errada', placeholder: 'O que está errado: nome, lugar no mapa, sentido ou linhas da parada?' },
    { valor: 'tarifa_pagamento', rotulo: 'Tarifa / pagamento', placeholder: 'Qual linha ou modal? Qual valor ou forma de pagamento está errado?' },
    { valor: 'radar_notificacao', rotulo: 'Radar / notificação', placeholder: 'O alerta não chegou, chegou atrasado ou avisou errado? De qual linha e parada?' },
    { valor: 'mapa', rotulo: 'Mapa', placeholder: 'O que o mapa mostrou de errado ou deixou de mostrar?' },
    { valor: 'travou_fechou', rotulo: 'Travou ou fechou', placeholder: 'O que você estava fazendo quando travou ou fechou?' },
    { valor: 'outro', rotulo: 'Outro problema', placeholder: 'O que aconteceu, onde e quando? Quanto mais detalhe, melhor.' },
  ],
  pergunta: [
    { valor: 'como_usar', rotulo: 'Como usar', placeholder: 'O que você quer fazer no app e onde travou?' },
    { valor: 'linha_horario', rotulo: 'Linha ou horário', placeholder: 'Qual linha, parada ou horário você quer saber?' },
    { valor: 'pagamento', rotulo: 'Pagamento', placeholder: 'Qual é a sua dúvida sobre tarifa ou pagamento?' },
    { valor: 'outro', rotulo: 'Outra dúvida', placeholder: 'Escreva sua pergunta.' },
  ],
  linha_faltando: [
    { valor: 'linha', rotulo: 'Falta uma linha', placeholder: 'Qual linha falta? Se souber, diga o sentido e o bairro ou parada onde ela passa.' },
    { valor: 'parada', rotulo: 'Falta uma parada', placeholder: 'Onde fica a parada que falta? Bairro, rua ou ponto de referência e quais linhas param nela.' },
    { valor: 'modal', rotulo: 'Falta um transporte', placeholder: 'Qual transporte falta no app? Onde você usa ele?' },
  ],
  sugestao: [
    { valor: 'melhoria', rotulo: 'Melhoria', placeholder: 'O que ficaria melhor e como você imagina?' },
    { valor: 'nova_funcao', rotulo: 'Nova função', placeholder: 'Que função você sente falta? Em que situação ela ajudaria?' },
    { valor: 'visual', rotulo: 'Visual', placeholder: 'Qual tela e o que mudaria nela?' },
    { valor: 'outro', rotulo: 'Outra ideia', placeholder: 'Conte sua ideia.' },
  ],
  outro: [
    { valor: 'outro', rotulo: 'Outro', placeholder: 'Escreva sua mensagem.' },
  ],
};

export function categoriasDoTipo(tipo: TipoReporte): CategoriaReporte[] {
  return CATEGORIAS_REPORTE[tipo] ?? CATEGORIAS_REPORTE.outro;
}

export function rotuloCategoria(tipo: TipoReporte, categoria?: string): string | undefined {
  return categoriasDoTipo(tipo).find(c => c.valor === categoria)?.rotulo;
}

// Quando/frequencia/impacto so fazem sentido para problema e linha
// faltando; nota so para sugestao e pergunta.
export function pedeDetalhesOcorrencia(tipo: TipoReporte): boolean {
  return tipo === 'problema' || tipo === 'linha_faltando';
}
export function pedeNota(tipo: TipoReporte): boolean {
  return tipo === 'sugestao' || tipo === 'pergunta';
}

export interface ContextoEstruturadoReporte {
  origem?: string;
  modal?: string;
  linhaCodigo?: string;
  linhaNome?: string;
  paradaId?: string;
  paradaNome?: string;
  sentido?: string;
}

export interface EventoLogReporte {
  em: string;
  categoria: string;
  mensagem: string;
}

// Diagnostico versionado: campo novo entra aqui sem migration nova.
export interface DiagnosticoV2Reporte {
  versao: 2;
  runtimeVersion?: string;
  canalOta?: string;
  updateIdOta?: string;
  buildNativo?: string;
  fabricante?: string;
  apiAndroid?: number;
  permissaoLocalizacao?: string;
  fontes?: Record<string, string>;
  log?: EventoLogReporte[];
}

export interface ReportePayload {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
  instalacaoId?: string;
  chaveIdempotencia?: string;
  modeloAparelho?: string;
  versaoSistema?: string;
  tipoRede?: string;
  ultimaFuncionalidade?: string;
  fluxoLogs?: string;
  permissaoNotificacao?: string;
  tema?: string;
  escalaFonte?: number;
  tamanhoTela?: string;
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
  categoria?: string;
  quando?: QuandoReporte;
  frequencia?: FrequenciaReporte;
  impacto?: ImpactoReporte;
  nota?: number;
  ocorridoEm?: string;
  incluirDiagnostico?: boolean;
  contextoEstruturado?: ContextoEstruturadoReporte;
  diagnostico?: DiagnosticoV2Reporte;
}

export type ValidacaoReporte =
  | { valido: true }
  | { valido: false; erro: string };

const QUANDO = new Set(['agora', 'hoje', 'outro_dia']);
const FREQUENCIA = new Set(['uma_vez', 'as_vezes', 'sempre']);
const IMPACTO = new Set(['impede', 'atrapalha', 'detalhe']);

// Titulo opcional: sem ele, gera de categoria + contexto. Descricao
// segue obrigatoria, e o minimo: o resto e toque em chip.
export function validarReporte(entrada: {
  tipo: string;
  titulo?: string;
  texto: string;
  categoria?: string;
  quando?: string;
  frequencia?: string;
  impacto?: string;
  nota?: number;
}): ValidacaoReporte {
  if (!TIPOS_REPORTE.some(tipo => tipo.valor === entrada.tipo))
    return { valido: false, erro: 'Escolha o tipo do reporte.' };
  const titulo = (entrada.titulo ?? '').trim();
  if (titulo.length > LIMITE_TITULO_REPORTE)
    return { valido: false, erro: `O título pode ter no máximo ${LIMITE_TITULO_REPORTE} caracteres.` };
  const texto = entrada.texto.trim();
  if (!texto) return { valido: false, erro: 'Descreva com mais detalhes antes de enviar.' };
  if (texto.length > LIMITE_TEXTO_REPORTE)
    return { valido: false, erro: `A descrição pode ter no máximo ${LIMITE_TEXTO_REPORTE} caracteres.` };
  if (entrada.categoria
    && !categoriasDoTipo(entrada.tipo as TipoReporte).some(c => c.valor === entrada.categoria))
    return { valido: false, erro: 'Escolha uma categoria válida.' };
  if (entrada.quando && !QUANDO.has(entrada.quando))
    return { valido: false, erro: 'Escolha quando aconteceu.' };
  if (entrada.frequencia && !FREQUENCIA.has(entrada.frequencia))
    return { valido: false, erro: 'Escolha com que frequência acontece.' };
  if (entrada.impacto && !IMPACTO.has(entrada.impacto))
    return { valido: false, erro: 'Escolha o impacto.' };
  if (entrada.nota !== undefined
    && (!Number.isInteger(entrada.nota) || entrada.nota < 1 || entrada.nota > 5))
    return { valido: false, erro: 'A nota vai de 1 a 5.' };
  return { valido: true };
}

// Titulo gerado: categoria + linha/parada do contexto, sem inventar
// dado que o usuario nao viu na previa.
export function gerarTituloReporte(entrada: {
  tipo: TipoReporte;
  categoria?: string;
  contextoEstruturado?: ContextoEstruturadoReporte;
  linhaInformada?: string;
}): string {
  const base = rotuloCategoria(entrada.tipo, entrada.categoria)
    ?? TIPOS_REPORTE.find(t => t.valor === entrada.tipo)?.rotulo
    ?? 'Reporte';
  const ctx = entrada.contextoEstruturado;
  const linha = entrada.linhaInformada?.trim() || ctx?.linhaCodigo?.trim();
  const partes = [base];
  if (linha) partes.push(`linha ${linha}`);
  if (ctx?.paradaNome?.trim()) partes.push(ctx.paradaNome.trim());
  return partes.join(' · ').slice(0, LIMITE_TITULO_REPORTE);
}

function textoLimpo(valor?: string, limite = 120): string | undefined {
  const limpo = valor?.replace(/\s+/g, ' ').trim().slice(0, limite);
  return limpo ? limpo : undefined;
}

export function limparContextoEstruturado(
  ctx?: ContextoEstruturadoReporte,
): ContextoEstruturadoReporte | undefined {
  if (!ctx) return undefined;
  const limpo: ContextoEstruturadoReporte = {
    ...(textoLimpo(ctx.origem, 40) ? { origem: textoLimpo(ctx.origem, 40) } : {}),
    ...(textoLimpo(ctx.modal, 20) ? { modal: textoLimpo(ctx.modal, 20) } : {}),
    ...(textoLimpo(ctx.linhaCodigo, 30) ? { linhaCodigo: textoLimpo(ctx.linhaCodigo, 30) } : {}),
    ...(textoLimpo(ctx.linhaNome) ? { linhaNome: textoLimpo(ctx.linhaNome) } : {}),
    ...(textoLimpo(ctx.paradaId, 64) ? { paradaId: textoLimpo(ctx.paradaId, 64) } : {}),
    ...(textoLimpo(ctx.paradaNome) ? { paradaNome: textoLimpo(ctx.paradaNome) } : {}),
    ...(textoLimpo(ctx.sentido) ? { sentido: textoLimpo(ctx.sentido) } : {}),
  };
  return Object.keys(limpo).length ? limpo : undefined;
}

export function montarPayloadReporte(entrada: {
  tipo: TipoReporte;
  titulo?: string;
  texto: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
  instalacaoId?: string;
  chaveIdempotencia?: string;
  modeloAparelho?: string;
  versaoSistema?: string;
  tipoRede?: string;
  ultimaFuncionalidade?: string;
  fluxoLogs?: string;
  permissaoNotificacao?: string;
  tema?: string;
  escalaFonte?: number;
  tamanhoTela?: string;
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
  categoria?: string;
  quando?: QuandoReporte;
  frequencia?: FrequenciaReporte;
  impacto?: ImpactoReporte;
  nota?: number;
  ocorridoEm?: string;
  incluirDiagnostico?: boolean;
  contextoEstruturado?: ContextoEstruturadoReporte;
  diagnostico?: DiagnosticoV2Reporte;
  linhaInformada?: string;
}): ReportePayload {
  const contexto = entrada.contexto?.trim();
  const contextoEstruturado = entrada.incluirDiagnostico === false
    ? undefined
    : limparContextoEstruturado(entrada.contextoEstruturado);
  const titulo = entrada.titulo?.trim()
    || gerarTituloReporte({
      tipo: entrada.tipo,
      categoria: entrada.categoria,
      contextoEstruturado,
      linhaInformada: entrada.linhaInformada,
    });
  const detalhes = pedeDetalhesOcorrencia(entrada.tipo);
  return {
    tipo: entrada.tipo,
    titulo: titulo.slice(0, LIMITE_TITULO_REPORTE),
    texto: entrada.texto.trim(),
    versaoApp: entrada.versaoApp,
    plataforma: entrada.plataforma,
    ...(contexto ? { contexto } : {}),
    ...(entrada.instalacaoId ? { instalacaoId: entrada.instalacaoId } : {}),
    ...(entrada.chaveIdempotencia?.trim() ? { chaveIdempotencia: entrada.chaveIdempotencia.trim() } : {}),
    ...(entrada.modeloAparelho?.trim() ? { modeloAparelho: entrada.modeloAparelho.trim() } : {}),
    ...(entrada.versaoSistema?.trim() ? { versaoSistema: entrada.versaoSistema.trim() } : {}),
    ...(entrada.tipoRede?.trim() ? { tipoRede: entrada.tipoRede.trim() } : {}),
    ...(entrada.ultimaFuncionalidade?.trim() ? { ultimaFuncionalidade: entrada.ultimaFuncionalidade.trim() } : {}),
    ...(entrada.incluirDiagnostico !== false && entrada.fluxoLogs?.trim()
      ? { fluxoLogs: entrada.fluxoLogs.trim() } : {}),
    ...(entrada.permissaoNotificacao?.trim() ? { permissaoNotificacao: entrada.permissaoNotificacao.trim() } : {}),
    ...(entrada.tema?.trim() ? { tema: entrada.tema.trim() } : {}),
    ...(typeof entrada.escalaFonte === 'number' && Number.isFinite(entrada.escalaFonte) ? { escalaFonte: entrada.escalaFonte } : {}),
    ...(entrada.tamanhoTela?.trim() ? { tamanhoTela: entrada.tamanhoTela.trim() } : {}),
    ...(typeof entrada.bateriaPercentual === 'number' && Number.isFinite(entrada.bateriaPercentual) ? { bateriaPercentual: Math.min(100, Math.max(0, Math.round(entrada.bateriaPercentual))) } : {}),
    ...(typeof entrada.bateriaCarregando === 'boolean' ? { bateriaCarregando: entrada.bateriaCarregando } : {}),
    ...(typeof entrada.modoEconomiaBateria === 'boolean' ? { modoEconomiaBateria: entrada.modoEconomiaBateria } : {}),
    ...(entrada.categoria ? { categoria: entrada.categoria } : {}),
    ...(detalhes && entrada.quando ? { quando: entrada.quando } : {}),
    ...(detalhes && entrada.frequencia ? { frequencia: entrada.frequencia } : {}),
    ...(detalhes && entrada.impacto ? { impacto: entrada.impacto } : {}),
    ...(pedeNota(entrada.tipo) && entrada.nota ? { nota: entrada.nota } : {}),
    ...(entrada.ocorridoEm ? { ocorridoEm: entrada.ocorridoEm } : {}),
    ...(typeof entrada.incluirDiagnostico === 'boolean'
      ? { incluirDiagnostico: entrada.incluirDiagnostico } : {}),
    ...(contextoEstruturado ? { contextoEstruturado } : {}),
    ...(entrada.incluirDiagnostico !== false && entrada.diagnostico
      ? { diagnostico: entrada.diagnostico } : {}),
  };
}
