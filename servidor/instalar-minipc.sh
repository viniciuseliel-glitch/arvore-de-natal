#!/usr/bin/env bash
# Instala/atualiza o servidor da Árvore de Natal no minipc. Nunca apaga /opt/arvore-natal/dados.
set -euo pipefail
HOST="${MINIPC:-root@192.168.100.35}"
KEY="${MINIPC_KEY:-$HOME/.ssh/id_ed25519_orangepi}"
SSH="ssh -i $KEY -o BatchMode=yes $HOST"
cd "$(dirname "$0")"
echo "→ copiando arquivos para $HOST:/opt/arvore-natal"
$SSH 'mkdir -p /opt/arvore-natal/dados'
$SSH 'mkdir -p /opt/arvore-natal/musicas'
tar -C ../js -cf - video-cena.js | $SSH 'tar -xf - -C /opt/arvore-natal'   # desenho do vídeo, o mesmo do site
tar --exclude=dados --exclude=node_modules -cf - server.js arvores.js rede.js videos.js avisos.js gerar-video.mjs musicas package.json teste.mjs arvore-natal.service | $SSH 'tar -xf - -C /opt/arvore-natal'
echo "→ dependências"
$SSH 'cd /opt/arvore-natal && (npm install --omit=dev --no-audit --no-fund --loglevel=error || { echo "npm falhou; usando node_modules do jogos-ao-vivo"; cp -r /opt/jogos-ao-vivo/node_modules /opt/arvore-natal/; })'
echo "→ testes"
$SSH 'cd /opt/arvore-natal && node teste.mjs | tail -1'
echo "→ serviço"
$SSH 'cp /opt/arvore-natal/arvore-natal.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now arvore-natal >/dev/null 2>&1; systemctl restart arvore-natal; sleep 4; systemctl is-active arvore-natal; journalctl -u arvore-natal -n 6 --no-pager -o cat'
