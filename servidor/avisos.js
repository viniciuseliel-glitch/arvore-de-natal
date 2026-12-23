// Notificações (Web Push) para o celular/PC de quem pediu, mesmo com o app fechado.
// As chaves são criadas na primeira vez e ficam em dados/push.json (só o root lê).
import fs from 'node:fs';
import path from 'node:path';

export async function criarAvisos(pasta, log) {
  let wp;
  try { wp = (await import('web-push')).default; } catch (e) { log('sem web-push:', e.message); return null; }
  const arq = path.join(pasta, 'push.json');
  let k;
  try { k = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { k = wp.generateVAPIDKeys(); fs.writeFileSync(arq, JSON.stringify(k), { mode: 0o600 }); }
  wp.setVapidDetails('https://viniciuseliel-glitch.github.io/arvore-de-natal/', k.publicKey, k.privateKey);
  return {
    chave: k.publicKey,
    enviar: (insc, dados) => wp.sendNotification(insc, JSON.stringify(dados), { TTL: 86400, urgency: 'high', timeout: 15000 })
      .then(() => log('  notificação enviada'), (e) => log('  notificação não entregue:', e.statusCode || e.message)),
  };
}
