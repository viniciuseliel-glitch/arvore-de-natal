# Progresso da Árvore de Natal 3D

Legenda: `[x]` feito · `[ ]` pendente · `[!]` travado (com motivo). O `arvore-planejador` pega a primeira `[ ]` de cima para baixo.

## Plano (2026-12-09)
### Fase 1 — base
- [x] (planejador) agentes, CLAUDE.md, plano
- [x] (3d) cena: renderer, câmera, OrbitControls, bloom, qualidade automática (alto/médio/leve)
- [x] (3d) ambiente: céu com estrelas, aurora e lua; neve caindo; chão de neve com brilho; floresta, cabana, poste e boneco de neve
- [x] (3d) árvore procedural realista: tronco, verticilos de galhos que caem nas pontas, raminhos com agulhas, cor variada, casca de placement medida
- [x] (3d) pisca-pisca em espiral com 8 modos + luzes pontuais que iluminam os enfeites
- [x] (3d) estrela do topo (5 modelos) com brilho
### Fase 2 — enfeitar
- [x] (colaboracao) store com eventos, desfazer, modo local entre abas
- [x] (3d) catálogo de 12 enfeites × 6 acabamentos × cores × 3 tamanhos, com reflexo
- [x] (interface) colocar enfeite com fantasma, balanço ao pendurar, selecionar/remover, recado e autor
- [x] (colaboracao+3d) fotos em polaroide (compressão no navegador) + galeria
- [x] (3d+interface) presentes NO CHÃO em volta da árvore, com etiqueta "Para/De" e abrir presente
### Fase 3 — clima
- [x] (audio) 6 músicas de domínio público sintetizadas (caixinha, celesta, sinos, harpa, cordas, guizos, reverb) + efeitos
- [x] (interface) tela de entrada, barra, gavetas, celular e PC, atalhos, captura de tela, passeio de câmera, QR code
- [x] (interface) PWA instalável (manifest, service worker, ícones)
### Fase 4 — compartilhar e publicar
- [x] (colaboracao) servidor no minipc (`servidor/`, PeerJS `arvore-natal-srv-q4m8xz`): itens, fotos, presença, validação, backup; fila offline no navegador
- [x] (publicacao) serviço `arvore-natal` instalado e ativo no minipc
- [x] (qa) dois navegadores contra o servidor real: presença, enfeite, foto inteira, remoção
- [x] (publicacao) repositório no GitHub + GitHub Pages: https://viniciuseliel-glitch.github.io/arvore-de-natal/
- [x] (qa) site publicado (https) testado com dois navegadores contra o minipc: tudo ok, sem erros no console
### Fase 5 — pedidos depois de publicar
- [x] (3d) agulhas em alta resolução e raminhos com volume; floresta de pinheiros de verdade e cordilheira ao fundo
- [x] (interface+3d+colaboracao) Mural da família: quadro 3D no cenário + tela com todas as fotos, recados, visualizador, apresentação, baixar foto, pôr fotos direto no mural (servidor aceita `mural`)
- [x] (3d+interface) Realidade aumentada: árvore na sala pelo celular (Android/Chrome); explicação no iPhone/PC
- [x] (interface) Ver na TV: Chromecast pelo Chrome, espelhamento (Smart View/AirPlay), modo TV com passeio, fotos do mural e quem está online
- [ ] (qa) testar a realidade aumentada num Android de verdade (não dá para simular aqui)
- [x] (interface) Telão da Festa (tv.html, sem 3D) + página dos convidados (festa.html) com QR na TV; servidor aceita recado só de texto no mural
- [x] (interface) Recortar foto antes de mandar (festa.html) e fotos bem maiores no telão; QR do canto em pé
- [x] (interface) Telão: fotos em pé/quadradas aparecem 2-3 lado a lado (também as novas que chegam juntas)
- [x] (interface) Telão baixa as próximas fotos antes, mostra a versão no canto e recarrega sozinho quando sai versão nova
- [x] (interface) Editar foto já mandada pelo celular: recortar de novo e mudar a legenda (telão e árvore 3D atualizam)
- [x] (interface) Telão no Chromecast clássico (testado no aparelho, Chrome 90): modo econômico direto e sem barrinha de tempo (16 → 30 quadros/s); aberto pelo receptor DashCast a partir do PC
- [x] (interface+audio) Botão 🎬 Criar vídeo no mural: MP4 com todas as fotos, animações e músicas de Natal, feito no aparelho (testado no Chrome do PC com as 98 fotos: 3:54 em ~1min20)
- [x] (colaboracao+interface) Vídeo montado no minipc em segundo plano: pede e pode fechar o app, notificação quando fica pronto, um vídeo guardado para baixar até pedir outro
- [x] (3d) Fotos do mural penduradas sozinhas na árvore
- [ ] (qa) testar vídeo e notificação num celular de verdade
