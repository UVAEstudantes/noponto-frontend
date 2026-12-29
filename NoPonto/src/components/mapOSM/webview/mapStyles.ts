// Responsabilidade: CSS do mapa renderizado dentro da WebView.
// Mantemos este bloco isolado para facilitar ajustes visuais sem tocar na lógica JS do mapa.
export const MAP_WEBVIEW_STYLES = `
    .tutorial-vehicle-focus{outline:2px solid #FFC107;outline-offset:4px}
    /* R28: content only; marker anchoring and popup positioning stay unchanged. */
    .popup-card[data-road]{max-height:min(48vh,270px);overflow-y:auto;overscroll-behavior:contain;gap:7px}
    .popup-card[data-road] .popup-title-row{flex-wrap:nowrap}
    .popup-card[data-road] .popup-vehicle{min-width:0;max-width:110px;overflow:hidden;text-overflow:ellipsis}
    .gps-freshness{margin-left:auto;flex:0 0 22px;width:22px;height:22px}
    .gps-freshness summary{position:relative;width:22px;height:22px;cursor:pointer;list-style:none;border-radius:6px}
    .gps-freshness summary::-webkit-details-marker{display:none}
    .gps-freshness summary:focus-visible{outline:2px solid currentColor}
    .gps-freshness summary svg{position:absolute;inset:0;width:22px;height:22px}
    .gps-bars-off{color:#a3a3a3}.gps-bars-on{color:inherit}
    .gps-freshness-help{position:absolute;z-index:5;left:10px;right:10px;top:52px;padding:12px;border:1px solid var(--popup-border);border-radius:12px;background:var(--popup-surface);color:var(--popup-fg);box-shadow:0 6px 18px #0003;font-size:12px;font-weight:400}
    .gps-freshness-help p{margin:8px 0 0;line-height:1.45}
    .gps-freshness-reading{display:flex;align-items:center;gap:10px;margin-top:10px;line-height:1.5}
    .gps-freshness-signal{width:24px;height:24px;flex-shrink:0}.gps-freshness-signal svg{width:24px;height:24px}
    .gps-freshness-note{color:var(--popup-muted);font-size:11px}
    .popup-card[data-road] .popup-sub{white-space:normal;overflow-wrap:break-word;max-width:100%}
    .popup-card[data-road] .popup-details.open{max-height:min(30vh,150px);overflow-y:auto}
    .popup-card[data-road][data-empty-details="true"] .popup-toggle,.popup-card[data-road][data-empty-details="true"] .popup-details{display:none}
    .popup-card[data-road] .popup-stat-value{white-space:normal;overflow-wrap:break-word}
    /* Grade do veiculo rodoviario: duas colunas reais (velocidade e
       distancia), sem a terceira coluna vazia que o auto-fit criava ao
       lado; a proxima parada ocupa a linha inteira abaixo. */
    .popup-card[data-road] .popup-stats{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:0}
    .popup-card[data-road] .popup-stats[data-stat-count="1"]{grid-template-columns:minmax(0,1fr)}
    .popup-card[data-road] .popup-stat{padding:1px 10px}
    .popup-card[data-road] .popup-stat:nth-child(odd){padding-left:0}
    .popup-card[data-road] .popup-stat:nth-child(even){border-right:0}
    .popup-card[data-road] .popup-stat[data-field="next-stop"]{grid-column:1/-1;border-right:0;border-top:1px solid var(--popup-border);margin-top:6px;padding:7px 0 0}
    /* Card da barca: nome em ate duas linhas legiveis e meta numa
       linha so. O selo Estimado nao encolhe: quem quebra e o titulo,
       senao o selo corta no meio da palavra em linha de nome longo. */
    .popup-card-barca{max-height:none;overflow:visible}
    .popup-card-barca .popup-title{font-size:16px;line-height:1.2;flex:1 1 auto;min-width:0;overflow-wrap:break-word}
    .popup-card[data-road].popup-card-barca .popup-vehicle{flex:0 0 auto;min-width:max-content;max-width:none;overflow:visible;text-overflow:clip}
    .popup-meta-barca{flex-wrap:nowrap;white-space:nowrap}
    .popup-card[data-road] .popup-details-barca.open{max-height:none;overflow:visible}
    .popup-status[data-stale="true"]{background:#fef3c7;color:#92400e}
    .popup-status[data-stale="true"]:before{background:#b7791f}
    .gps-warning{font-size:10px;color:#92400e}.gps-warning:empty{display:none}
    html,body{height:100%;width:100%;margin:0;padding:0;background:#f0f0f0}
    #map{height:100%;width:100%;position:absolute;top:0;left:0}
    .maplibregl-canvas{outline:none}
    /* Bussola abaixo da barra de busca (64px + safe area). */
    .maplibregl-ctrl-top-right{top:calc(env(safe-area-inset-top,0px) + 64px);right:12px}
    /* Credito na parte inferior, discreto mas legivel: em Linhas fica junto
       a borda inferior do mapa, que e a separacao com o painel de infos. */
    .maplibregl-ctrl-bottom-left{left:8px;bottom:6px}
    .maplibregl-ctrl-bottom-right{right:8px;bottom:6px}
    /* Na tela principal o mapa passa por baixo da NavBar (58px + safe
       area): o credito sobe para logo acima dela, entre a NavBar e os
       botoes da tela, sem ficar por baixo de nenhum dos dois. */
    body.credito-acima-navbar .maplibregl-ctrl-bottom-left,
    body.credito-acima-navbar .maplibregl-ctrl-bottom-right{bottom:calc(env(safe-area-inset-bottom,0px) + 62px)}
    /* Credito exigido visivel no mapa: encolhido, uma linha so, sem
       sublinhado chamativo e longe dos botoes, mas legivel sem esforco
       nos dois temas e sem esconder atras de toque ou de outro elemento. */
    .maplibregl-ctrl-attrib{max-width:calc(100vw - 112px);font-size:7.2px;line-height:1.25;letter-spacing:0;white-space:nowrap;padding:1px 4px;border-radius:999px;background:rgba(255,255,255,.78);color:#1e293b;box-shadow:0 1px 3px rgba(0,0,0,.12)}
    .maplibregl-ctrl-attrib a{color:inherit;text-decoration:none;position:relative}
    .maplibregl-ctrl-attrib a:after{content:'';position:absolute;inset:-19px -2px}
    #map.dark-mode .maplibregl-ctrl-attrib{background:rgba(15,23,42,.72);color:#e2e8f0}
    .maplibregl-ctrl-group{border-radius:999px;overflow:visible;box-shadow:0 2px 8px rgba(0,0,0,.18);transition:opacity .2s ease}
    .maplibregl-ctrl-group button{width:40px;height:40px;position:relative;border-radius:999px}
    .maplibregl-ctrl-group button:after{content:'';position:absolute;inset:-4px}
    #map.dark-mode .maplibregl-ctrl-group{background:#1b1f24}
    #map.dark-mode .maplibregl-ctrl-compass .maplibregl-ctrl-icon{filter:invert(1)}
    #mapa-erro{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:24px;text-align:center;background:#f0f0f0;color:#0f172a;font-family:system-ui,sans-serif}
    #mapa-erro[hidden]{display:none}
    .mapa-erro-titulo{margin:0;font-size:16px;font-weight:700}
    .mapa-erro-texto{margin:0;font-size:13px;color:#64748b}
    .mapa-erro-botao{margin-top:10px;min-height:48px;padding:0 22px;border:0;border-radius:999px;background:#07883f;color:#fff;font-size:14px;font-weight:700;cursor:pointer}
    body.mapa-escuro #mapa-erro{background:#1a1a1a;color:#f1f5f9}
    body.mapa-escuro .mapa-erro-texto{color:#cbd5e1}
    .maplibregl-marker{cursor:pointer}
    .maplibregl-popup-content{--popup-surface:#fff;--popup-fg:#0f172a;--popup-muted:#64748b;--popup-border:#e5e7eb;font-size:12px;line-height:1.4;min-width:250px;max-width:min(330px,calc(100vw - 32px));margin:0;padding:15px;border-radius:20px;box-shadow:0 12px 32px rgba(15,23,42,.22);background:var(--popup-surface);color:var(--popup-fg)}
    .maplibregl-popup-close-button{display:none}

    /* Raiz de marcador do MapLibre: quem posiciona e ele, com
       position:absolute e transform reescrito a cada frame do mapa.
       Declarar position/transform/transition aqui sobrescreve esse
       posicionamento (nosso <style> vem depois do CSS do MapLibre):
       position:relative joga o marcador no fluxo do container, com
       deslocamento acumulado pela altura dos marcadores anteriores, e
       transition no transform faz o marcador atrasar ao mover/girar o
       mapa. Efeito visual vai no elemento interno, como em .bus-inner
       e .stop-pin. */
    .user-container{width:28px;height:28px;display:flex;align-items:center;justify-content:center;pointer-events:none}
    .user-dot{position:relative;width:12px;height:12px;background:#38bdf8;border:2.5px solid rgba(255,255,255,.95);border-radius:50%;box-shadow:0 0 0 6px rgba(56,189,248,.14),0 2px 8px rgba(0,0,0,.35);z-index:2}
    .user-dot::after{content:"";position:absolute;inset:-7px;border-radius:50%;background:rgba(56,189,248,.22);animation:user-halo 2.4s ease-out infinite;z-index:-1}
    @keyframes user-halo{0%{transform:scale(.55);opacity:.9}70%{transform:scale(1.25);opacity:0}100%{transform:scale(1.25);opacity:0}}
    @media (prefers-reduced-motion:reduce){.user-dot::after{animation:none;opacity:0}}
    .user-arrow{display:none;
      position:absolute;left:50%;top:50%;width:0;height:0;
      border-left:7px solid transparent;border-right:7px solid transparent;
      border-bottom:11px solid #38bdf8;
      transform:translate(-50%,-50%) rotate(var(--h,0deg)) translateY(-16px);
      transform-origin:50% 50%;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35));
      will-change:transform
    }

    .bus-marker{background:transparent;border:none}
    .bus-marker{width:40px;height:40px}
    .bus-inner{position:relative;width:40px;height:40px;transform:rotate(var(--h,0deg));transform-origin:20px 20px;transition:transform .2s ease-out}
    .vehicle-direction{position:absolute;left:13px;width:14px;height:13px;transform:translateY(-6px);pointer-events:none;display:none;color:var(--direction-color)}
    .vehicle-direction svg{display:block;width:14px;height:13px;overflow:visible}
    [data-direction-known="true"] .vehicle-direction{display:block}
    body.hide-vehicle-directions .vehicle-direction{display:none}
    .vehicle-art{position:absolute;display:block;pointer-events:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.25))}

    /* Area de toque maior que o desenho: o marcador continua pequeno no
       mapa, mas o dedo acerta uma caixa invisivel de 48px ao redor dele. */
    .stop-marker{width:var(--stop-hit,48px);height:var(--stop-hit,48px);display:flex;align-items:center;justify-content:center;background:transparent;border:none;opacity:var(--stop-opacity,.75);touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:10}
    .bus-marker{z-index:30}
    .train-marker{z-index:30}
    .maplibregl-popup{z-index:80!important}
    .vehicle-popup{z-index:90!important}
    .stop-train .stop-pin{width:14px;height:14px;border:2px solid #fff;box-shadow:0 0 0 3px var(--stop-color)}
    .train-marker.rail-status-estimated .vehicle-art{filter:drop-shadow(0 1px 3px rgba(0,0,0,.35))}
    .train-marker.rail-selected .bus-inner{outline:2px solid rgba(255,255,255,.9);outline-offset:2px;border-radius:12px}
    .rail-status-badge{display:inline-flex;padding:2px 6px;margin-left:5px;border-radius:999px;background:#eef2f7;color:#334155;font-size:10px;font-weight:700;vertical-align:middle}
    .rail-status-badge.live{background:#dcfce7;color:#087a3d}.rail-status-badge.estimated{background:#e0f2fe;color:#075985}.rail-status-badge.scheduled{background:#f1f5f9;color:#475569}
    .popup-rail-primary{font-size:13px;font-weight:700;color:#1f2937}
    .stop-pin{width:11px;height:11px;border-radius:50%;background:rgba(255,255,255,.9);border:1.5px solid rgba(255,255,255,.85);box-shadow:0 1px 4px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;position:relative;transform:scale(var(--stop-scale,1));transform-origin:50% 50%;transition:transform .12s ease,opacity .12s ease}
    .stop-core{width:4px;height:4px;border-radius:50%;background:var(--stop-color,#2196F3)}
    .stop-antes{z-index:12}
    .stop-antes .stop-pin{width:9px;height:9px;background:#9ca3af;border:1.5px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.3)}
    .stop-antes .stop-core{width:3px;height:3px;background:#fff}
    .stop-antes .stop-pin:after{display:none}
    .stop-rota{z-index:18}
    .stop-rota .stop-pin{width:13px;height:13px;background:var(--stop-color,#2196F3);border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.35)}
    .stop-rota .stop-core{width:4px;height:4px;background:#fff}
    .stop-embarque,.stop-desembarque,.stop-troca,.stop-final{z-index:24}
    .stop-embarque .stop-pin,.stop-desembarque .stop-pin,.stop-troca .stop-pin,.stop-final .stop-pin{width:19px;height:19px;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4)}
    .stop-embarque .stop-pin{background:#16a34a}
    .stop-troca .stop-pin{background:#f59e0b}
    .stop-desembarque .stop-pin,.stop-final .stop-pin{background:#dc2626}
    .stop-final .stop-pin{width:22px;height:22px}
    .stop-embarque .stop-core,.stop-desembarque .stop-core,.stop-troca .stop-core,.stop-final .stop-core{width:6px;height:6px;background:#fff}
    .stop-embarque .stop-pin:after,.stop-desembarque .stop-pin:after,.stop-troca .stop-pin:after,.stop-final .stop-pin:after{width:27px;height:27px;border-width:2px;opacity:.55}
    .stop-final .stop-pin:after{width:31px;height:31px}
    .stop-pin:after{content:'';position:absolute;left:50%;top:50%;width:12px;height:12px;border-radius:50%;border:1px solid var(--stop-color,#2196F3);transform:translate(-50%,-50%);opacity:.25}
    @keyframes iconPulse{0%{transform:translate(-50%,-50%) scale(.8);opacity:.5}70%{transform:translate(-50%,-50%) scale(1.9);opacity:0}100%{opacity:0}}

    .popup-card{display:flex;flex-direction:column;gap:7px}
    .popup-header{display:flex;align-items:center;gap:9px}
    .popup-indicator{width:40px;height:40px;position:relative;flex:0 0 40px;border-radius:50%;background:color-mix(in srgb,var(--c,#07883f) 15%,var(--popup-surface));color:color-mix(in srgb,var(--c,#07883f) 82%,var(--popup-fg));display:flex;align-items:center;justify-content:center}
    .popup-indicator:after{content:'';position:absolute;left:50%;top:50%;width:36px;height:36px;border-radius:50%;border:2px solid currentColor;transform:translate(-50%,-50%);opacity:.16}
    .popup-indicator svg{width:21px;height:21px;fill:currentColor}
    .popup-title-row{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
    .popup-title{font-weight:800;font-size:18px;color:var(--popup-fg);min-width:0}
    .popup-sub{font-size:12px;color:var(--popup-muted)}
    .popup-service{font-size:10px;color:#64748b}
    .popup-time{font-size:12px;color:var(--popup-muted)}
    .popup-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
    .popup-meta{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--popup-border)}
    .popup-status{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:#dcfce7;color:#087a3d;font-size:10px;font-weight:800}
    .popup-status:before{content:'';width:7px;height:7px;border-radius:50%;background:#10b981}
    .popup-meta .popup-time{padding-left:9px;border-left:1px solid var(--popup-border)}
    .popup-vehicle{padding:3px 7px;border-radius:999px;background:color-mix(in srgb,var(--c,#07883f) 14%,var(--popup-surface));color:color-mix(in srgb,var(--c,#07883f) 82%,var(--popup-fg));font-size:11px;font-weight:800;white-space:nowrap}
    .popup-platform{padding:2px 7px;border-radius:999px;background:color-mix(in srgb,var(--popup-muted) 14%,var(--popup-surface));color:var(--popup-fg);font-size:10px;font-weight:800;white-space:nowrap}
    .popup-train-code{font-size:11px;font-weight:700;color:var(--popup-muted)}
    .popup-toggle{display:flex;align-items:center;justify-content:center;gap:10px;padding:7px 12px;border-radius:12px;background:color-mix(in srgb,var(--popup-muted) 10%,var(--popup-surface));color:var(--popup-fg);font-weight:700;font-size:12px;cursor:pointer;user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .popup-toggle .toggle-chevron{width:8px;height:8px;border:2px solid currentColor;border-left:0;border-top:0;transform:rotate(45deg);transition:transform .2s ease}
    .popup-toggle.open .toggle-chevron{transform:rotate(-135deg)}
    .popup-details{max-height:0;opacity:0;overflow:hidden;border-top:1px solid var(--popup-border);padding-top:0;transition:max-height .25s ease,opacity .2s ease,padding-top .2s ease}
    .popup-details.open{max-height:150px;opacity:1;padding-top:8px}
    .popup-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0}
    /* Icone ao lado dos textos: valor e rotulo empilhados a direita dele,
       sem a linha extra que o icone ocupava em cima de cada estatistica. */
    .popup-stat{display:grid;grid-template-columns:20px minmax(0,1fr);column-gap:7px;align-items:center;padding:1px 9px;border-right:1px solid var(--popup-border);min-width:0}.popup-stat:last-child{border-right:0}
    .popup-stat>svg,.popup-stat>i{grid-row:1/3;width:18px;height:18px;stroke:var(--popup-fg)}
    .popup-stat-value{grid-column:2;font-size:13px;line-height:1.15;font-weight:800;color:var(--popup-fg);white-space:normal;overflow-wrap:break-word}
    .popup-stat-label{grid-column:2;font-size:10px;line-height:1.15;color:var(--popup-muted)}
    .popup-stat>.popup-stat-label:only-child{grid-column:1/-1}
    .popup-stat[data-field="next-station"]{grid-column:1/-1;border-right:0;border-top:1px solid var(--popup-border);margin-top:6px;padding:7px 0 0}
    .popup-row{display:flex;gap:6px;color:#555}
    .popup-label{font-weight:600;color:#333;min-width:86px}

    .stop-popup{min-width:240px;min-height:56px;display:flex;align-items:center;gap:12px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .stop-popup-icon{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,#10b981 15%,var(--popup-surface));color:color-mix(in srgb,#10b981 80%,var(--popup-fg));font-size:22px;font-weight:800}
    .stop-popup-icon svg{width:23px;height:23px;fill:currentColor}
    .stop-popup-copy{flex:1;min-width:0}
    .stop-title{font-weight:800;font-size:15px;color:var(--popup-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .stop-sub{font-size:11px;color:var(--popup-muted);margin-top:2px}
    .stop-chevron{font-size:26px;color:var(--popup-fg);line-height:1}

    /* Sem position/transform/transition na raiz: ver .user-container.
       Era isso que deslocava os POIs no escopo Linha toda (cada pin
       somava 42px de fluxo dos anteriores) e fazia os pins atrasarem
       ao mover/girar o mapa; com poucos pins da parada o erro mal
       aparecia. A escala de toque/selecao vai no pin interno. */
    .poi-marker{width:34px;height:42px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:20;filter:drop-shadow(0 4px 7px rgba(0,0,0,.35))}
    .poi-marker:active .poi-marker-inner{transform:rotate(-45deg) scale(.94)}
    .poi-marker-inner{position:absolute;left:3px;top:1px;width:28px;height:28px;border-radius:50% 50% 50% 6px;transform:rotate(-45deg);transition:transform .16s ease;background:var(--poi-fundo,#fff7ed);border:2px solid #fff;box-shadow:inset 0 0 0 1.5px var(--c,#f59e0b);display:flex;align-items:center;justify-content:center}
    .poi-marker-inner svg{width:15px;height:15px;transform:rotate(45deg);stroke:var(--c,#f59e0b);stroke-width:2.2;fill:none}
    .poi-marker:after{content:'';position:absolute;left:50%;bottom:0;width:7px;height:7px;border-radius:50%;background:var(--c,#f59e0b);border:1.5px solid #fff;transform:translateX(-50%)}
    .poi-marker-selecionado{z-index:45}
    .poi-marker-selecionado .poi-marker-inner{transform:rotate(-45deg) scale(1.14);box-shadow:0 0 0 4px color-mix(in srgb,var(--c,#f59e0b) 28%,transparent),inset 0 0 0 1.5px var(--c,#f59e0b)}
    .poi-cluster{width:40px;height:40px;z-index:20;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .poi-cluster-inner{position:absolute;left:4px;top:4px;width:32px;height:32px;border-radius:50%;background:#facc15;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.35),inset 0 0 0 1.5px #b45309;color:#422006;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center}
    .poi-cluster:active .poi-cluster-inner{transform:scale(.94)}
    .poi-distance{padding:4px 10px;border-radius:999px;background:#111;color:#fff;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.25);white-space:nowrap;display:inline-block;min-width:46px;text-align:center}

    #map.dark-mode .maplibregl-popup-content{--popup-surface:#1b1f24;--popup-fg:#f1f5f9;--popup-muted:#cbd5e1;--popup-border:#3b4047;background:var(--popup-surface);color:var(--popup-fg)}
    #map.dark-mode .maplibregl-popup-tip{border-top-color:#1b1f24}
    #map.dark-mode .popup-title{color:#f3f4f6}
    #map.dark-mode .popup-sub,#map.dark-mode .popup-time,#map.dark-mode .popup-row{color:#cbd5e1}
    #map.dark-mode .popup-label{color:#e5e7eb}
    #map.dark-mode .popup-rail-primary{color:#f3f4f6}
    #map.dark-mode .rail-status-badge.live{background:#12352d;color:#6ee7b7}
    #map.dark-mode .rail-status-badge.estimated{background:#172f46;color:#7dd3fc}
    #map.dark-mode .rail-status-badge.scheduled{background:#334155;color:#e2e8f0}
    #map.dark-mode .popup-toggle{background:#2a2f35;color:#e5e7eb}
    #map.dark-mode .popup-details{border-top-color:#3b4047}
    #map.dark-mode .popup-indicator{box-shadow:0 2px 8px rgba(0,0,0,.45)}
    #map.dark-mode .stop-title{color:#f8fafc}
    #map.dark-mode .stop-sub{color:#cbd5e1}
    #map.dark-mode .stop-hint{color:#94a3b8}
    #map.dark-mode .stop-pin{background:rgba(15,23,42,.9);border-color:rgba(148,163,184,.45);box-shadow:0 1px 6px rgba(0,0,0,.65)}
    #map.dark-mode .stop-core{background:var(--stop-color,#38bdf8)}
    #map.dark-mode .stop-pin:after{opacity:.18}
    #map.dark-mode .stop-antes .stop-pin{background:#6b7280;border-color:rgba(255,255,255,.7)}
    #map.dark-mode .stop-antes .stop-core{background:#fff}
    #map.dark-mode .user-dot{background:#7dd3fc;border-color:rgba(226,232,240,.85);box-shadow:0 0 0 7px rgba(125,211,252,.18),0 2px 10px rgba(0,0,0,.65)}
    #map.dark-mode .user-arrow{border-bottom-color:#7dd3fc;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
  `;
