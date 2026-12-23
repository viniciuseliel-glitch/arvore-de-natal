# Árvore de Natal 3D — guia do projeto (para pessoas e agentes)

Árvore de Natal 3D realista para a família enfeitar junto pela internet: pisca-pisca, enfeites, fotos em polaroides, presentes com etiqueta, recados, céu de inverno com neve e aurora, e músicas de Natal tocando. Site estático publicado no GitHub Pages, instalável como app no PC e no celular (PWA).

## Agentes (em `../.claude/agents/`)
| Agente | Cuida de |
|---|---|
| `arvore-planejador` | plano, ordem das tarefas, `PROGRESSO.md`, retomar o trabalho |
| `arvore-3d` | cena three.js: árvore, luzes, enfeites, presentes, céu, neve, desempenho |
| `arvore-interface` | HTML/CSS, barra e gavetas, colocar/remover enfeites, galeria, PWA |
| `arvore-colaboracao` | dados, sincronização (servidor no minipc / local), presença, fotos |
| `arvore-audio` | músicas sintetizadas e efeitos sonoros |
| `arvore-qa` | testes no navegador e auditoria (só reporta) |
| `arvore-publicacao` | git, GitHub Pages, serviço `arvore-natal` no minipc |

## Decisões
- **Sem build**: HTML + CSS + ES modules. three.js 0.170 via import map (jsDelivr). PeerJS 1.5.4 carregado sob demanda.
- **Tudo procedural**: geometrias e texturas geradas em código/canvas (sem modelos nem imagens baixadas).
- **Músicas**: só composições de domínio público, arranjadas e sintetizadas com Web Audio (sem gravações).
- **Servidor no minipc** (pedido do usuário): serviço `arvore-natal` em `/opt/arvore-natal` (Node 20 + node-datachannel), alcançado de qualquer lugar via PeerJS com ID fixo `arvore-natal-srv-q4m8xz` (mesmo esquema do `jogos-ao-vivo`, sem abrir porta no roteador). Dados em `/opt/arvore-natal/dados/<arvore>/estado.json` + `fotos/*.jpg`, backup diário (10 dias). Fotos comprimidas no navegador (≤ 720 px, ~170 KB; as do telão mandadas pela festa.html ≤ 1280 px, ~300 KB) e enviadas em pedaços de 12 KB.
- **Offline**: o navegador guarda o último estado (IndexedDB) e uma fila do que foi feito sem conexão; envia quando volta. `?local=1` usa modo local (localStorage/IndexedDB + BroadcastChannel) para desenvolvimento.
- **Uma árvore por link**: `?arvore=<id>`; sem parâmetro usa `DEFAULT_TREE` de `js/config.js`.

## Mapa dos arquivos
| Arquivo | O quê |
|---|---|
| `index.html` | estrutura, import map, telas e gavetas |
| `css/style.css` | visual (vidro fosco, dourado, responsivo) |
| `js/main.js` | inicialização e ligação entre módulos |
| `js/scene.js` | renderer, câmera, controles, bloom, qualidade, laço |
| `js/environment.js` | céu, estrelas, aurora, lua, neve, chão, floresta, mapa de ambiente |
| `js/tree.js` | árvore procedural + casca de placement |
| `js/lights.js` | pisca-pisca e modos |
| `js/ornaments.js` | catálogo e fábrica de enfeites, estrela do topo |
| `js/gifts.js` | presentes |
| `js/placement.js` | raycast, fantasma, colocar e selecionar |
| `js/ui.js` | gavetas, toasts, cartões, galeria |
| `js/store.js` | estado + eventos + desfazer |
| `js/sync-local.js` / `js/sync-peer.js` | backends (local / servidor no minipc) |
| `js/decor.js` | itens do store ↔ objetos 3D, animações, estrela do topo; **fotos do mural são penduradas sozinhas na árvore** (só no desenho, sem mudar o item: `slotPos` espalha, `MURAL_MAX` limita por qualidade, malha leve `makePhotoLite`) |
| `js/mural.js` | mural da família: quadro de cortiça 3D no cenário + tela do mural (fotos e recados), visualizador, apresentação, pôr fotos direto no mural (item `kind: 'mural'`; aparece na árvore sozinha) |
| `js/ar.js` | realidade aumentada (WebXR immersive-ar + hit-test, Android/Chrome): leva árvore, luzes e enfeites para uma âncora na sala, só árvore e enfeites (sem neve), modo leve: sem luzes pontuais, sombras e enchimento interno |
| `js/tv.js` | ver na TV: Chromecast/Android TV (Presentation API no PC; Google Home "Transmitir minha tela" no celular), modo TV (`?tv=1`, identidade própria `arvore:eu-tv`) |
| `tv.html` + `js/tv-page.js` + `css/tv.css` | **Telão da Festa** (para a TV, sem 3D, leve): apresentação de fotos (grandes: até 71% da altura, tamanho calculado pelo formato da foto; fotos em pé/quadradas seguidas aparecem 2-3 lado a lado, inclusive as novas que chegam juntas), presentes, recados e cartões; novidades aparecem na hora com aviso; QR pequeno fixo no canto → `festa.html`; sem música; modo econômico automático (direto no Chromecast, `CrKey`; sem neve, pisca-pisca nem barrinha de tempo); tela acesa; baixa as próximas fotos com antecedência; versão no `<meta name="versao">` + `?v=` do script + `#ver` (suba os três juntos): a TV ligada confere a cada 10 min e recarrega sozinha. `?tv=1` no index redireciona para cá |
| `festa.html` + `js/festa.js` + `css/festa.css` | página dos convidados (celular, sem 3D): manda foto (item `mural` com `photoId`; dá para recortar antes com `js/cropper.js`: livre, 16:9 da TV, quadrada, em pé) e recado de Natal (item `mural` só com `msg` + `card`: vermelho/verde/dourado/azul/neve); tocar numa foto das listas abre o editor (recortar de novo a foto guardada → foto nova `photoId` + `aspect`; mudar legenda) via `updateItem`, e o telão mostra a foto editada na hora sem selo "Novo!" e a árvore 3D refaz o porta-retrato; apagar o que mandou e, em "Tudo que está no telão", qualquer item mostrado (confirma; avisa se também sai da árvore 3D) |
| `js/video.js` | **Vídeo de Natal** (botão 🎬 no mural): pedir, acompanhar e baixar; inscreve o aparelho no Web Push; o download chega em pedaços binários pelo canal e continua de onde parou |
| `js/video-cena.js` | roteiro e desenho de cada quadro do vídeo; **roda no minipc** (o instalador copia para `/opt/arvore-natal`), o navegador só usa para estimar a duração |
| `servidor/videos.js`, `gerar-video.mjs`, `avisos.js`, `musicas/` | fila de vídeos (um por vez, `nice 15`, retoma após reinício), montagem em 3 processos com @napi-rs/canvas + FFmpeg (~25 quadros/s), notificações (chaves em `dados/push.json`, nunca publicar), trilhas prontas geradas por `renderSoundtrack`. Um vídeo por árvore em `dados/<arvore>/video.mp4`, trocado só quando o novo termina |
| `js/idb.js`, `js/qr.js` | IndexedDB e QR code do link |
| `servidor/` | servidor do minipc: `server.js`, `arvores.js` (lógica + validação), `rede.js` (ponte PeerJS), `teste.mjs`, `instalar-minipc.sh` |
| `js/photos.js` | redimensionar/comprimir fotos |
| `js/music.js` / `js/sfx.js` | áudio |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA |

## Rodar localmente
`python -m http.server 5610 -d arvore-natal` e abrir http://localhost:5610 (configuração `arvore-natal` em `.claude/launch.json`).

## Servidor no minipc
- Instalar/atualizar: `bash arvore-natal/servidor/instalar-minipc.sh` (nunca apaga `dados/`).
- Ver: `ssh -i ~/.ssh/id_ed25519_orangepi root@192.168.100.35 'systemctl status arvore-natal; journalctl -u arvore-natal -n 30'`.
- Testes da lógica: `node arvore-natal/servidor/teste.mjs`.

## Depuração
`window.__arvore` expõe `{ store, scene, stats }`.
