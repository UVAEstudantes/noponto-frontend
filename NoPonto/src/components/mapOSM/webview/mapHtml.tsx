import {
  URL_ESTILO_MAPA_CLARO,
  URL_ESTILO_MAPA_CLARO_MINIMALISTA,
  URL_ESTILO_MAPA_ESCURO,
} from "@/src/constants/estilosMapa";
import { MAP_WEBVIEW_STYLES } from "./mapStyles";
import { buildMapWebViewScript } from "./mapScript";

// Versoes fixas do CDN: atualizar e uma decisao explicita, nao surpresa do
// "@latest". O MapLibre minificado tem ~760 KB; embutir no bundle inflaria o
// app e o HTML de cada mapa, entao ele segue no CDN com erro visivel e retry.
export const MAPLIBRE_VERSAO = "3.6.1";
export const LUCIDE_VERSAO = "0.553.0";

// Responsabilidade: montar o HTML completo da WebView do mapa.
// Centralizar aqui evita que mapOSM.tsx acumule HTML/CSS/JS inline gigantes.
export function buildMapHtml(params: {
  latInicial: number;
  lngInicial: number;
  escuroInicial?: boolean;
  posicaoCreditoMapa?: "acima-navbar" | "acima-navbar-direita" | "separacao-infos";
}) {
  const script = buildMapWebViewScript({
    ...params,
    urlEstiloClaro: URL_ESTILO_MAPA_CLARO,
    urlEstiloClaroMinimalista: URL_ESTILO_MAPA_CLARO_MINIMALISTA,
    urlEstiloEscuro: URL_ESTILO_MAPA_ESCURO,
  });

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
  <link href="https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSAO}/dist/maplibre-gl.css" rel="stylesheet"/>
  <script src="https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSAO}/dist/maplibre-gl.js" onerror="window.__mapaCdnFalhou=true"></script>
  <script src="https://unpkg.com/lucide@${LUCIDE_VERSAO}/dist/umd/lucide.min.js"></script>
  <style>${MAP_WEBVIEW_STYLES}</style>
</head>
<body>
  <div id="map"></div>
  <div id="mapa-erro" hidden>
    <p class="mapa-erro-titulo">O mapa não carregou</p>
    <p class="mapa-erro-texto">Verifique sua conexão e tente de novo.</p>
    <button type="button" class="mapa-erro-botao" onclick="if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage('map_retry')">Tentar novamente</button>
  </div>
  <script>${script}</script>
</body>
</html>`;
}
