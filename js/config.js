// Configuração da Árvore de Natal.
// O servidor roda no minipc de casa e é alcançado de qualquer lugar via PeerJS (WebRTC),
// sem abrir porta no roteador. Ver servidor/README.md.
export const SERVER_PEER_ID = 'arvore-natal-srv-q4m8xz';

// Árvore aberta quando o link não tem ?arvore=...
export const DEFAULT_TREE = 'familia';

// Servidores ICE (os mesmos do servidor no minipc).
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
  { urls: 'turn:us-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
];

export const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
