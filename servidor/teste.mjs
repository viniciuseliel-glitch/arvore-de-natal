// Testes da lógica das árvores (sem rede): node teste.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Arvores, limparItem, limparMeta } from './arvores.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvore-teste-'));
const arv = new Arvores(dir);
let ok = 0;
const t = (nome, fn) => { fn(); ok++; console.log('✓', nome); };

t('item válido passa e campos estranhos caem', () => {
  const it = limparItem({ id: 'abc123def', kind: 'ornament', type: 'bola', p: [0.1, 1.2, 0.3], hack: '<script>', msg: 'x'.repeat(900) });
  assert.equal(it.type, 'bola');
  assert.equal(it.hack, undefined);
  assert.equal(it.msg.length, 400);
});
t('item inválido é recusado', () => {
  assert.equal(limparItem({ id: 'abc123def', kind: 'virus', p: [0, 0, 0] }), null);
  assert.equal(limparItem({ id: '../x', kind: 'ornament', p: [0, 0, 0] }), null);
  assert.equal(limparItem({ id: 'abc123def', kind: 'ornament', p: [0, 99, 0] }), null);
  assert.equal(limparItem({ id: 'abc123def', kind: 'photo', p: [0, 1, 0] }), null);
  assert.equal(limparItem({ id: 'abc123def', kind: 'mural', p: [0, 0, 0] }), null); // foto do mural sem foto
  assert.equal(limparItem({ id: 'abc123def', kind: 'mural', photoId: 'foto12345', caption: 'Ceia', p: [0, 0, 0] })?.kind, 'mural');
  assert.equal(limparItem({ id: 'abc123def', kind: 'mural', msg: 'Feliz Natal!', card: 'vermelho', p: [0, 0, 0] })?.card, 'vermelho'); // recado do telão
  assert.equal(limparItem({ id: 'abc123def', kind: 'photo', p: [0, 0, 0] }), null);
});
t('meta só aceita título e estrela conhecidos', () => {
  assert.deepEqual(limparMeta({ title: 'Família Silva', topper: 'dourada', x: 1 }), { title: 'Família Silva', topper: 'dourada' });
  assert.deepEqual(limparMeta({ topper: 'bomba' }), {});
});
t('id de árvore inválido não abre', () => {
  assert.equal(arv.abrir('../etc'), null);
  assert.equal(arv.abrir('A B'), null);
});
t('adicionar, atualizar, tirar e persistir', () => {
  const a = arv.abrir('familia');
  const add = arv.add(a, { id: 'item000001', kind: 'gift', p: [0.5, 0, 0.5], to: 'Mãe', from: 'Vini' });
  assert.equal(add.t, 'add');
  const upd = arv.upd(a, 'item000001', { msg: 'Te amo' });
  assert.equal(upd.patch.msg, 'Te amo');
  arv.add(a, { id: 'item000002', kind: 'ornament', type: 'sino', p: [0, 1, 0.4] });
  arv.meta(a, { title: 'Nossa árvore' });
  arv.salvar(a, true);
  const outro = new Arvores(dir).abrir('familia');
  assert.equal(Object.keys(outro.estado.itens).length, 2);
  assert.equal(outro.estado.meta.title, 'Nossa árvore');
  assert.equal(arv.del(a, 'item000002').t, 'del');
  assert.equal(arv.del(a, 'nao-existe'), null);
  assert.ok(fs.readdirSync(a.dir).some((f) => f.startsWith('backup-')));
});
t('fotos: grava JPEG, recusa outra coisa, lê de volta', () => {
  const a = arv.abrir('familia');
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  assert.equal(arv.gravarFoto(a, 'foto000001', jpeg), true);
  assert.equal(arv.lerFoto(a, 'foto000001'), jpeg);
  assert.equal(arv.gravarFoto(a, 'foto000002', 'data:image/png;base64,AAAA'), false);
  assert.equal(arv.gravarFoto(a, '../../x', jpeg), false);
  assert.equal(arv.gravarFoto(a, 'foto000003', 'data:image/jpeg;base64,' + 'A'.repeat(1_000_000)), false);
});
t('faxina apaga só fotos sem uso e antigas', () => {
  const a = arv.abrir('familia');
  arv.add(a, { id: 'item000003', kind: 'photo', photoId: 'foto000001', p: [0, 1, 0.5] });
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 9]).toString('base64');
  arv.gravarFoto(a, 'foto000009', jpeg);
  assert.equal(arv.limparFotos(a, 60_000), 0); // recente: fica
  assert.equal(arv.limparFotos(a, -1), 1);     // sem uso: sai; a usada fica
  assert.ok(arv.lerFoto(a, 'foto000001'));
});
// ---- vídeo (precisa do video-cena.js ao lado: o instalador copia de ../js) ----
if (fs.existsSync(new URL('./video-cena.js', import.meta.url))) {
  const { Videos, limparInscricao } = await import('./videos.js');
  const keys = { p256dh: 'abc', auth: 'def' };
  t('notificação: só aceita endereço dos navegadores', () => {
    assert.ok(limparInscricao({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys }));
    assert.equal(limparInscricao({ endpoint: 'http://192.168.100.35:8095/x', keys }), null);
    assert.equal(limparInscricao({ endpoint: 'https://fcm.googleapis.com.mal.com/x', keys }), null);
    assert.equal(limparInscricao(null), null);
  });
  const roteiro = (nome, js) => { const f = path.join(dir, nome); fs.writeFileSync(f, js); return f; };
  const bom = roteiro('bom.mjs', `import fs from 'node:fs'; const j = JSON.parse(fs.readFileSync(process.argv[2])); console.log('{"pct":50}'); fs.writeFileSync(j.saida, 'video ' + j.fotos.length); console.log(JSON.stringify({ pronto: true, seg: 9, fotos: j.fotos.length }));`);
  const ruim = roteiro('ruim.mjs', `console.log('{"erro":"deu ruim"}'); process.exit(2);`);
  const a = arv.abrir('filme'), msgs = [], pushes = [];
  const espera = () => new Promise((r) => { const i = setInterval(() => { if (!v.dados(a).pedido) { clearInterval(i); r(); } }, 20); });
  const v = new Videos({ arvores: arv, avisar: (_, m) => msgs.push(m), push: { chave: 'k', enviar: (s, d) => pushes.push(d) }, gerador: bom });
  assert.equal(v.pedir(a, {}, 'Vini'), 'sem-fotos');
  arv.add(a, { id: 'item000010', kind: 'mural', photoId: 'foto000010', p: [0, 0, 0] });
  assert.equal(v.pedir(a, { fmt: 'cel', push: { endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys } }, 'Vini'), 'ok');
  assert.equal(v.pedir(a, { push: { endpoint: 'https://fcm.googleapis.com/fcm/send/2', keys } }, 'Ana'), 'ja');
  await espera();
  t('vídeo: fica pronto, guarda e avisa quem pediu', () => {
    const e = v.estado(a);
    assert.equal(e.pronto.fotos, 1); assert.equal(e.pronto.fmt, 'cel'); assert.equal(e.fazendo, null);
    assert.equal(pushes.length, 2); assert.equal(msgs.at(-1).agora, 'pronto');
    assert.equal(JSON.stringify(e).includes('fcm'), false); // endereços de notificação não vazam
    assert.equal(fs.readFileSync(path.join(a.dir, 'video.mp4'), 'utf8'), 'video 1');
  });
  const antes = v.estado(a).pronto.id;
  v.gerador = ruim; v.pedir(a, {}, 'Vini'); await espera();
  t('vídeo: se o novo falha, o antigo continua', () => { assert.equal(v.estado(a).pronto.id, antes); assert.equal(v.estado(a).erro, 'deu ruim'); });
  t('vídeo: baixa em pedaços e continua de onde parou', () => {
    const bin = [], txt = []; const c = { aberto: true, enviar: (m) => txt.push(m), enviarBin: (b) => bin.push(b), pendente: () => 0 };
    v.baixar(a, c, { id: antes, de: 3 });
    assert.equal(Buffer.concat(bin).toString(), 'eo 1'); assert.equal(txt.at(-1).t, 'video-fim');
    v.baixar(a, c, { id: 'outro' }); assert.equal(txt.at(-1).t, 'video-falta');
  });
}
arv.salvarTudo();
fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${ok} testes passaram`);
