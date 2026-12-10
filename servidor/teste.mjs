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
arv.salvarTudo();
fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${ok} testes passaram`);
