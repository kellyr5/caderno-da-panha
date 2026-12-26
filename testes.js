// Rodar com: node --test testes.js
const { test } = require('node:test'), ok = require('node:assert/strict'), R = require('./dados.js');
function base() {
  const D = R.dadosVazios('2027-06-10');
  D.config.preco = 3000;
  D.pessoas.push({ id: 'j', nome: 'João', modo: 'medida', ativo: true });
  return { D, t: D.talhoes[0].id };
}
const colhe = (D, t, data, qtd, preco = 3000) => R.somarPanha(D, { data, pessoa: 'j', talhao: t, tipo: 'pano', qtd, preco });

test('lê números escritos do jeito brasileiro', () => {
  ok.equal(R.lerNumero('1.234,56'), 1234.56); ok.equal(R.lerNumero('1.234'), 1234); ok.equal(R.lerNumero('12.5'), 12.5);
  ok.equal(R.lerNumero('0.125'), 0.125); ok.equal(R.lerNumero('7,5'), 7.5);
  ok.ok(Number.isNaN(R.lerNumero(''))); ok.ok(Number.isNaN(R.lerNumero('abc'))); ok.ok(Number.isNaN(R.lerNumero('1,2,3')));
  ok.equal(R.lerDinheiro('R$ 1.621,00'), 162100); ok.equal(R.lerDinheiro('1,005'), 101);
});
test('setembro já conta para a safra seguinte', () => { ok.equal(R.anoDaSafra('2026-12-26'), 2027); ok.equal(R.anoDaSafra('2027-08-31'), 2027); });
test('soma no mesmo lançamento, aceita meia medida e some ao zerar', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 1); colhe(D, t, '2027-06-10', 0.5);
  ok.equal(D.panha.length, 1); ok.equal(R.valorPanha(D.panha[0]), 4500);
  colhe(D, t, '2027-06-10', -1.5); ok.equal(D.panha.length, 0);
});
test('mudar o preço padrão ou os litros não mexe no passado', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 10); D.config.preco = 5000; D.config.litrosMedida = 80;
  ok.equal(R.contaDaPessoa(D, 'j').bruto, 30000); ok.equal(R.litrosDe(D.panha), 600);
});
test('acerto desconta o vale e o caixa bate com o ganho', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 10);
  D.vales.push({ id: 'v', safra: D.safraAtiva, pessoa: 'j', data: '2027-06-10', valor: 10000, tipo: 'dinheiro' });
  const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-12', ate: '2027-06-12', forma: 'Pix' });
  ok.equal(a.liquido, 20000); ok.equal(R.resumoContas(D).saiu, 30000); ok.equal(R.contaDaPessoa(D, 'j').saldo, 0);
});
test('mínimo por dia é só um aviso, não muda o pagamento', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 1); colhe(D, t, '2027-06-11', 1);
  ok.equal(R.minimoPorDia(D), 6704); ok.equal(R.contaDaPessoa(D, 'j').falta, 13408 - 6000);
  ok.equal(R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-12', ate: '2027-06-12' }).liquido, 6000);
});
test('pagou menos: o resto fica para o próximo, e as contas fecham', () => {
  const { D, t } = base(), dia = '2027-06-12'; colhe(D, t, '2027-06-10', 10);
  const a = R.fazerAcerto(D, { pessoa: 'j', data: dia, ate: dia, pagar: 20000 });
  ok.equal(a.sobra, 10000); ok.equal(R.contaDaPessoa(D, 'j').saldo, 10000); ok.equal(R.resumoContas(D).custo, 30000); ok.equal(R.resumoContas(D).aPagar, 10000);
  ok.equal(R.acertoAtrasado(D, 'j', '2027-07-07'), true);
  const b = R.fazerAcerto(D, { pessoa: 'j', data: dia, ate: dia, pagar: 10000 });   // só o que faltava, sem serviço novo
  ok.equal(b.sobra, 0); ok.equal(R.contaDaPessoa(D, 'j').saldo, 0); ok.equal(R.resumoContas(D).saiu, 30000);
  ok.equal(R.fazerAcerto(D, { pessoa: 'j', data: dia, ate: dia, pagar: 1 }), null);
  R.desfazerAcerto(D, b.id); R.desfazerAcerto(D, a.id); ok.equal(R.contaDaPessoa(D, 'j').saldo, 30000); ok.equal(D.vales.length, 0);
});
test('pagou a mais: entra como complemento e não vira dívida', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 10);
  const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-12', ate: '2027-06-12', pagar: 35000 });
  ok.equal(a.complemento, 5000); ok.equal(a.sobra, 0); ok.equal(R.resumoContas(D).custo, 35000);
});
test('vale maior que o ganho sobra para o próximo; desfazer volta tudo', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 10);
  D.vales.push({ id: 'v', safra: D.safraAtiva, pessoa: 'j', data: '2027-06-10', valor: 50000, tipo: 'dinheiro' });
  const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-12', ate: '2027-06-12' });
  ok.equal(a.liquido, 0); ok.equal(R.contaDaPessoa(D, 'j').saldo, -20000); ok.equal(R.resumoContas(D).saiu, 50000);
  colhe(D, t, '2027-06-13', 10);
  const b = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-14', ate: '2027-06-14' });
  ok.equal(b.liquido, 10000); ok.equal(R.resumoContas(D).saiu, 60000);
  ok.equal(R.desfazerAcerto(D, a.id), false); ok.equal(R.desfazerAcerto(D, b.id), true); ok.equal(R.desfazerAcerto(D, a.id), true);
  const c = R.contaDaPessoa(D, 'j'); ok.equal(c.bruto, 60000); ok.equal(c.desconto, 50000); ok.equal(D.vales.length, 1);
});
test('acerto até uma data deixa o resto em aberto', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 10); colhe(D, t, '2027-06-15', 5);
  R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-15', ate: '2027-06-12' }); ok.equal(R.contaDaPessoa(D, 'j').bruto, 15000);
});
test('avisa pagamento depois do quinto dia útil', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 1);
  ok.equal(R.quintoDiaUtil(2027, 7), '2027-07-06'); ok.equal(R.acertoAtrasado(D, 'j', '2027-07-06'), false); ok.equal(R.acertoAtrasado(D, 'j', '2027-07-07'), true);
});
test('limite de desconto de moradia é 20% do mínimo no mês', () => {
  const { D } = base(); ok.equal(R.passaDoLimite(D, { pessoa: 'j', data: '2027-06-01', tipo: 'moradia', valor: 34860 }), 0);
  ok.equal(R.passaDoLimite(D, { pessoa: 'j', data: '2027-06-01', tipo: 'moradia', valor: 34861 }), 34860);
  ok.equal(R.passaDoLimite(D, { pessoa: 'j', data: '2027-06-01', tipo: 'dinheiro', valor: 999999 }), 0);
});
test('adubo: total com frete, preço por kg, estoque; cotação não conta', () => {
  const { D, t } = base(), s = D.safraAtiva;
  D.produtos.push({ id: 'n', nome: '20-05-20', kg: 50, n: 20, p: 5, k: 20 });
  const c = { id: 'c', safra: s, data: '2027-01-01', produto: 'n', qtd: 40, unitario: 17500, frete: 20000, pago: true };
  D.compras.push(c, { ...c, id: 'q', cotacao: true });
  D.aplicacoes.push({ id: 'x', safra: s, data: '2027-01-02', produto: 'n', talhao: t, qtd: 10 });
  ok.equal(R.totalCompra(c), 720000); ok.equal(R.precoKg(D, c), 360); ok.equal(Math.round(R.precoNutriente(D, c)), 800);
  ok.equal(R.estoque(D, 'n').saldo, 30); ok.equal(R.resumoTalhao(D, t).adubo, 180000); ok.equal(R.resumoContas(D).custo, 720000);
});
test('sacas e venda com Funrural', () => {
  const { D, t } = base(), s = D.safraAtiva; colhe(D, t, '2027-06-10', 80);
  D.lotes.push({ id: 'l', safra: s, data: '2027-07-01', litros: 4800, sacas: 9.6 });
  const v = { id: 'v', safra: s, data: '2027-07-02', sacas: 5, preco: 175000, funrural: 1.63, outros: 0, pago: true }; D.vendas.push(v);
  const r = R.resumoSacas(D); ok.equal(r.estimadas, 10); ok.equal(r.rendimento, 500); ok.equal(r.guardadas, 4.6);
  ok.equal(R.descontoVenda(v), 14263); ok.equal(R.liquidoVenda(v), 860737);
});
test('contas fecham: categorias somam o custo, no exemplo inteiro', () => {
  const D = R.dadosExemplo('2027-06-10'), c = R.resumoContas(D);
  ok.equal(c.porSaca, Math.round(c.custo / 21)); // 8 prontas + 6.500 L a 500 L
  ok.equal(c.categorias.reduce((t, x) => t + x[1], 0), c.custo); ok.equal(c.resultado, c.entrou + c.aReceber - c.saiu - c.aPagar);
});
test('cópia estragada é recusada', () => {
  ok.ok(R.backupValido(JSON.parse(JSON.stringify(R.dadosExemplo())))); ok.ok(!R.backupValido({})); ok.ok(!R.backupValido(null));
  const D = R.dadosVazios(); D.panha = [null]; ok.ok(!R.backupValido(D));
});
test('cotação: lê o quadro do Cepea, compara com o dia anterior e recusa número absurdo', async () => {
  const { lerQuadro, juntar } = await import('./buscar-cotacao.mjs');
  const q = lerQuadro('<tfoot><td>Cepea</td></tfoot><tbody><tr><td>23/12/2026</td><td><span>Café Arábica</span> <span>sc de 60kg</span></td><td>R$ <span class="maior">1.737,00</span></td></tr></tbody>');
  ok.deepEqual(q, { data: '2026-12-23', valor: 173700 }); ok.ok(!lerQuadro('<html>403</html>'));
  const l = juntar([{ data: '2026-12-22', valor: 170000 }], q, '2026-12-26');
  ok.equal(l.length, 2); ok.equal(juntar(l, q, '2026-12-26').length, 2);
  ok.throws(() => juntar(l, { data: '2026-12-24', valor: 17370000 }, '2026-12-26')); ok.throws(() => juntar(l, { data: '2026-12-24', valor: 60000 }, '2026-12-26')); ok.throws(() => juntar(l, { data: '2027-01-01', valor: 173700 }, '2026-12-26'));
  ok.equal(R.cotacaoAtual({ arabica: l }, 'arabica').varia.toFixed(2), '2.18'); ok.equal(R.cotacaoAtual({ arabica: [q] }, 'arabica').varia, null);
  ok.equal(R.cotacaoAtual(null, 'arabica'), null); ok.equal(R.cotacaoAtual({ arabica: [{ data: '<b>', valor: 1 }] }, 'arabica'), null);
});
