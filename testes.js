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
test('cotação: lê o quadro do Cepea, guarda histórico e ignora o que não serve', () => {
  const dia = '2026-12-26', l = ['\n 23/12/2026\n Café Arábica sc de 60kg\n R$ 1.737,00\n', '23/12/2026 Café Robusta sc de 60kg R$ 834,29'];
  const q = R.lerQuadro(l, dia); ok.deepEqual(q, { arabica: { data: '2026-12-23', valor: 173700 }, conilon: { data: '2026-12-23', valor: 83429 } });
  for (const ruim of [null, 'x', [null], ['<b>'], ['23/12/2026 Café Arábica R$ 1,00'], ['27/12/2026 Café Arábica R$ 1.737,00'], ['23/12/2026 Boi R$ 300,00']]) ok.deepEqual(R.lerQuadro(ruim, dia), {});
  let h = R.juntarCotacao(undefined, { data: '2026-12-22', valor: 170000 }); h = R.juntarCotacao(R.juntarCotacao(h, q.arabica), q.arabica);
  ok.equal(h.length, 2); const c = R.cotacaoAtual({ arabica: h }, 'arabica'); ok.equal(c.varia.toFixed(2), '2.18'); ok.equal(c.desde, '2026-12-22');
  ok.equal(R.cotacaoAtual({ arabica: [q.arabica] }, 'arabica').varia, null); ok.equal(R.cotacaoAtual(null, 'arabica'), null);
});
test('remédio: entra em conta separada, em litros, e segura a colheita na carência', () => {
  const { D, t } = base(), s = D.safraAtiva;
  D.produtos.push({ id: 'r', nome: 'Remédio', tipo: 'Remédio de folha', un: 'galão', kg: 5, base: 'L', carencia: 30 });
  D.compras.push({ id: 'c', safra: s, data: '2027-05-01', produto: 'r', qtd: 2, unitario: 40000, pago: true });
  D.aplicacoes.push({ id: 'x', safra: s, data: '2027-06-01', produto: 'r', talhao: t, qtd: 1 });
  ok.equal(R.precoKg(D, D.compras[0]), 8000); ok.deepEqual(R.resumoContas(D).categorias, [['Remédios', 80000]]);
  ok.equal(R.carencias(D, '2027-05-31').length, 0); ok.equal(R.carencias(D, '2027-06-30')[0].ate, '2027-07-01'); ok.equal(R.carencias(D, '2027-07-01').length, 0);
});
test('valor por extenso', () => {
  const { porExtenso: e } = require('./recibo.js');
  ok.equal(e(100), 'um real'); ok.equal(e(150001), 'mil e quinhentos reais e um centavo'); ok.equal(e(123456), 'mil duzentos e trinta e quatro reais e cinquenta e seis centavos');
  ok.equal(e(10000), 'cem reais'); ok.equal(e(210010), 'dois mil e cem reais e dez centavos'); ok.equal(e(0), 'zero real'); ok.equal(e(50), 'cinquenta centavos');
});
test('PDF do recibo aponta certo para cada parte e quebra página', () => {
  const { pdfRecibo } = require('./recibo.js');
  const b = Buffer.from(pdfRecibo({ nome: 'João (Zé) \\ 😀', pago: 'R$\u00a010,00', centavos: 1000, dia: '1/1/2027', forma: 'em dinheiro', somas: [], linhas: Array(80).fill(['01/01/2027', 'Baixada', '1 balaio', 'R$ 1,00', 'R$ 1,00']) })).toString('latin1');
  ok.ok(b.startsWith('%PDF-1.4')); ok.match(b, /\/Count [23] /); ok.ok(b.includes('João \\(Zé\\) \\\\ ?'));
  const x = +b.match(/startxref\n(\d+)/)[1]; ok.equal(b.slice(x, x + 4), 'xref');
  [...b.slice(x).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => ok.ok(b.slice(+m[1]).startsWith(`${i + 1} 0 obj`)));
});
test('diminuir tira uma medida, zera a meia que sobra e não mexe no que já foi acertado', () => {
  const { D, t } = base(), o = { data: '2027-06-10', pessoa: 'j', talhao: t, tipo: 'pano' }; colhe(D, t, o.data, 2.5);
  ok.equal(R.tirarPanha(D, o), 1); ok.equal(D.panha[0].qtd, 1.5); R.tirarPanha(D, o); ok.equal(R.tirarPanha(D, o), 0.5); ok.equal(D.panha.length, 0); ok.equal(R.tirarPanha(D, o), 0);
  colhe(D, t, o.data, 3); R.fazerAcerto(D, { pessoa: 'j', data: o.data, ate: o.data }); ok.equal(R.tirarPanha(D, o), 0); ok.equal(D.panha[0].qtd, 3);
});
test('secagem: avisa quando mede pouco e quando chega em 11%', () => {
  const x = { data: '2027-06-01', medicoes: [] };
  ok.equal(R.estadoSecagem(x, '2027-06-02').medir, false); ok.equal(R.estadoSecagem(x, '2027-06-03').medir, true);
  x.medicoes.push({ data: '2027-06-08', umidade: 11 }); const e = R.estadoSecagem(x, '2027-06-12'); ok.ok(e.seco); ok.equal(e.medir, false); ok.equal(e.dias, 11);
});
test('clima: lê a previsão e aguenta resposta estragada', () => {
  const d = R.lerClima({ daily: { time: ['2027-06-01', 'x'], weather_code: [63], precipitation_sum: [12], precipitation_probability_max: [null] } });
  ok.equal(d.length, 1); ok.equal(R.vaiChover(d[0]), false); ok.ok(R.vaiChover({ chance: 60, mm: 12 })); ok.deepEqual(R.lerClima({ error: true }), []); ok.deepEqual(R.lerClima(null), []);
});
test('comparar safras junta a passada com a atual', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 80); D.safras.push({ id: 'v', nome: 'Safra 2026', passada: { sacas: 100, custo: 5000000, entrou: 9000000 } });
  const c = R.compararSafras(D); ok.deepEqual(c.map(x => [x.nome, x.sacas, x.porSaca, x.sobra]), [['Safra 2027', 10, 24000, -240000], ['Safra 2026', 100, 50000, 4000000]]);
});
test('caderno antigo, sem secagem, continua abrindo', () => { const D = R.dadosVazios(); delete D.secagens; ok.ok(R.backupValido(R.preparar(D))); });
test('dois celulares: somam a mesma pessoa, sem um apagar o outro', () => {
  const nuvem = new Map(), copia = x => JSON.parse(JSON.stringify(x));
  const envia = (D, b) => R.pendentesDe(D, b).forEach(x => { nuvem.set(x.chave, copia({ lista: x.lista, id: x.id, dados: x.dados, apagado: x.apagado })); if (x.apagado) delete b[x.chave]; else b[x.chave] = x.marca; });
  const { D: A, t } = base(), bA = {}; envia(A, bA);
  const B = { ...R.dadosVazios(), safras: [], talhoes: [] }, bB = {}, recebe = (D, b) => R.aplicarLinhas(D, copia([...nuvem.values()]), b); recebe(B, bB);
  ok.equal(B.safraAtiva, A.safraAtiva); ok.equal(B.config.preco, 3000); ok.equal(R.pendentesDe(B, bB).length, 0);
  const o = { data: '2027-06-10', pessoa: 'j', talhao: t, tipo: 'pano', preco: 3000 };
  R.somarPanha(A, { ...o, qtd: 2, ap: 'a' }); R.somarPanha(B, { ...o, qtd: 3, ap: 'b' }); envia(A, bA); envia(B, bB); recebe(A, bA); recebe(B, bB);
  ok.equal(R.contaDaPessoa(A, 'j').bruto, 15000); ok.equal(R.contaDaPessoa(B, 'j').bruto, 15000);
  const antes = copia(A); R.somarPanha(A, { ...o, qtd: 1, ap: 'a' }); const depois = copia(A);                                       // A soma...
  R.somarPanha(B, { ...o, qtd: 1, ap: 'b' }); envia(B, bB); recebe(A, bA); R.desfazerMudanca(A, antes, depois);                        // ...chega um de B, A desfaz o seu
  ok.equal(R.contaDaPessoa(A, 'j').bruto, 18000);
  A.pessoas[0].nome = 'João A'; B.pessoas[0].nome = 'João B'; envia(B, bB); recebe(A, bA); ok.equal(A.pessoas[0].nome, 'João A'); envia(A, bA); recebe(B, bB); ok.equal(B.pessoas[0].nome, 'João A');
  B.panha = []; envia(B, bB); recebe(A, bA); ok.equal(A.panha.length, 0); ok.equal(R.aplicarLinhas(A, [{ lista: 'x', id: '1', dados: {} }, { lista: 'panha', id: '2', dados: { id: '3' } }], bA), false);
});
test('preço da saca: aviso só quando chega, e só no café escolhido', () => {
  const D = R.dadosVazios(), cot = { arabica: [{ data: '2026-12-22', valor: 170000 }, { data: '2026-12-23', valor: 173700 }], conilon: [{ data: '2026-12-23', valor: 83000 }] };
  ok.equal(R.alvoSaca(D, cot, 'arabica'), null); D.config.alvo = { cafe: 'arabica', valor: 180000 };
  ok.deepEqual(R.alvoSaca(D, cot, 'arabica'), { valor: 180000, chegou: false, falta: 6300 }); ok.equal(R.alvoSaca(D, cot, 'conilon'), null);
  D.config.alvo.valor = 173700; ok.equal(R.alvoSaca(D, cot, 'arabica').chegou, true); ok.equal(R.alvoSaca(D, null, 'arabica').chegou, false);
});
test('gráfico: escala redonda cobre os preços, mesmo quando são iguais', () => {
  for (const [a, b] of [[170000, 173700], [173700, 173700], [83000, 240000], [99999, 100001]]) { const e = R.escala(a, b); ok.ok(e.de <= a && e.ate >= b && e.ate > e.de && e.linhas.length >= 2 && e.linhas.length <= 6, JSON.stringify(e)); ok.equal(e.linhas.at(-1), e.ate); }
  ok.equal(R.precosDe({ arabica: [null, { data: 'x', valor: 1 }, { data: '2026-12-23', valor: 5 }] }, 'arabica').length, 1);
});
test('CPF: confere os dígitos e escreve com pontos', () => {
  ok.equal(R.lerCpf('52998224725'), '529.982.247-25'); ok.equal(R.lerCpf('111.444.777-35'), '111.444.777-35');
  for (const x of ['', null, '529.982.247-24', '11111111111', '123']) ok.equal(R.lerCpf(x), '');
});
test('recibos: número por ano, caderno antigo ganha número, e diz o que falta', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-10', 2); const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-10', ate: '2027-06-10', forma: 'Pix' });
  colhe(D, t, '2027-06-11', 1); const b = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-11', ate: '2027-06-11' }); colhe(D, t, '2027-12-30', 1); const c = R.fazerAcerto(D, { pessoa: 'j', data: '2028-01-02', ate: '2027-12-30' });
  ok.deepEqual([a, b, c].map(R.numeroRecibo), ['001/2027', '002/2027', '001/2028']);
  D.acertos.forEach(x => { delete x.num; }); R.preparar(D); ok.deepEqual([a, b, c].map(R.numeroRecibo), ['001/2027', '002/2027', '001/2028']);
  ok.equal(R.faltaNoRecibo(D, D.pessoas[0]).length, 4); Object.assign(D.config, { produtor: 'X', cpfProdutor: '111.444.777-35', cidade: 'Y' }); D.pessoas[0].cpf = '52998224725'; ok.deepEqual(R.faltaNoRecibo(D, D.pessoas[0]), []);
});
test('pagamentos do ano: pela data paga, com vale em dinheiro e sem comida nem saldo', () => {
  const { D, t } = base(), v = (tipo, valor, data) => D.vales.push({ id: tipo + data, safra: D.safraAtiva, pessoa: 'j', data, valor, tipo });
  colhe(D, t, '2027-12-20', 10); v('dinheiro', 5000, '2027-12-21'); v('alimentacao', 2000, '2027-12-21');
  R.fazerAcerto(D, { pessoa: 'j', data: '2028-01-03', ate: '2027-12-31', pagar: 20000 });
  const s = l => l.reduce((n, x) => n + x.valor, 0); ok.equal(s(R.pagamentos(D, 2027)), 5000); ok.equal(s(R.pagamentos(D, 2028)), 20000); ok.equal(s(R.pagamentos(D)), 25000); ok.equal(R.pagamentos(D, 2028, 'outro').length, 0);
  ok.equal(-s(R.movimentos(D).map(m => ({ valor: m.valor })).filter(m => m.valor < 0)), 25000);
});
test('relatório em PDF: aponta certo e quebra página', () => {
  const { pdfRelatorio } = require('./recibo.js'), g = { nome: 'João', cpf: '', total: 'R$ 1,00', linhas: Array(70).fill(['01/01/2027', '001/2027', 'Pix', 'R$ 1,00']) };
  const b = Buffer.from(pdfRelatorio({ titulo: 'T', quem: ['X'], grupos: [g, g], total: 'R$ 2,00', nota: 'n' })).toString('latin1'), x = +b.match(/startxref\n(\d+)/)[1];
  ok.match(b, /\/Count [4-6] /); [...b.slice(x).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => ok.ok(b.slice(+m[1]).startsWith(`${i + 1} 0 obj`)));
});
test('outra safra: dívida, vale e saca guardada não somem, e cada safra fica com a sua conta', () => {
  const { D, t } = base(), velha = D.safraAtiva; colhe(D, t, '2027-06-10', 10);
  D.lotes.push({ id: 'l', safra: velha, sacas: 5, data: '2027-08-01' }); D.despesas.push({ id: 'd', safra: velha, valor: 7000, data: '2027-08-01', cat: 'Outros', pago: false });
  const antes = R.resumoContas(D, velha), deve = R.contaDaPessoa(D, 'j').saldo;
  D.safras.unshift({ id: 'nova', nome: 'Safra 2028' }); D.safraAtiva = 'nova';
  const o = R.deOutrasSafras(D); ok.equal(o.length, 1); ok.equal(o[0].sacas, 5); ok.equal(o[0].pagar.reduce((n, x) => n + x.valor, 0), deve + 7000);
  ok.equal(R.saldoTotal(D, 'j'), deve); ok.equal(R.resumoContas(D).custo, 0);
  const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-10-01', ate: '2027-10-01', safra: velha, pagar: deve - 100 });
  ok.equal(a.safra, velha); ok.equal(R.saldoTotal(D, 'j'), 100); ok.equal(R.resumoContas(D, velha).custo, antes.custo); ok.equal(R.resumoContas(D).custo, 0);
  const b = R.fazerAcerto(D, { pessoa: 'j', data: '2027-10-02', ate: '2027-10-02', safra: velha }); ok.equal(b.liquido, 100); ok.equal(R.saldoTotal(D, 'j'), 0); ok.equal(R.podeDesfazer(D, a.id), false);
});
test('vale que sobrou passa para a safra de agora, e o acerto que o gerou trava depois de descontado', () => {
  const { D, t } = base(), velha = D.safraAtiva; colhe(D, t, '2027-06-10', 1); const ganhou = R.contaDaPessoa(D, 'j').saldo;
  D.vales.push({ id: 'v', safra: velha, pessoa: 'j', data: '2027-06-10', valor: ganhou + 5000, tipo: 'dinheiro' });
  const a = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-11', ate: '2027-06-11', pagar: 0 }); D.safras.unshift({ id: 'nova', nome: 'Safra 2028' }); D.safraAtiva = 'nova';
  ok.equal(R.saldoTotal(D, 'j'), -5000); R.trazerVales(D, 'j', velha); ok.equal(R.contaDaPessoa(D, 'j').saldo, -5000); ok.equal(R.contasDeOutras(D, 'j').length, 0); ok.equal(R.podeDesfazer(D, a.id), true);
  colhe(D, t, '2028-05-10', 10); R.fazerAcerto(D, { pessoa: 'j', data: '2028-05-11', ate: '2028-05-11' }); ok.equal(R.podeDesfazer(D, a.id), false);
});
test('número de recibo assinado e desfeito não é usado de novo', () => {
  const { D, t } = base(), faz = () => { colhe(D, t, '2027-06-10', 1); return R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-10', ate: '2027-06-10' }); };
  const a = faz(); R.desfazerAcerto(D, a.id); const b = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-10', ate: '2027-06-10' }); ok.equal(b.num, 1);
  b.assinado = true; R.desfazerAcerto(D, b.id); ok.equal(R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-10', ate: '2027-06-10' }).num, 2);
});
test('um recibo por semana, de segunda a domingo, cada uma com os seus vales', () => {
  ok.deepEqual(['2027-06-14', '2027-06-20', '2027-06-21', '2027-01-01'].map(R.inicioSemana), ['2027-06-14', '2027-06-14', '2027-06-21', '2026-12-28']);
  const { D, t } = base(), vale = (id, data, valor) => D.vales.push({ id, safra: D.safraAtiva, pessoa: 'j', data, valor, tipo: 'dinheiro' });
  colhe(D, t, '2027-06-14', 5); colhe(D, t, '2027-06-20', 5); colhe(D, t, '2027-06-21', 4); vale('a', '2027-06-16', 1000); vale('b', '2027-06-23', 2000); vale('c', '2027-06-29', 500);
  ok.deepEqual(R.semanasAbertas(D, 'j').map(s => [s.de, s.ate, s.bruto]), [['2027-06-14', '2027-06-20', 30000], ['2027-06-21', '2027-06-27', 12000]]);
  const x = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-30', de: '2027-06-14' }); ok.deepEqual([x.bruto, x.desconto, x.liquido, x.dias, x.de, x.ate], [30000, 1000, 29000, 2, '2027-06-14', '2027-06-20']);
  const y = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-30', de: '2027-06-21' }); ok.deepEqual([y.bruto, y.desconto, y.liquido, y.num], [12000, 2500, 9500, x.num + 1]);
  ok.equal(R.saldoTotal(D, 'j'), 0); ok.equal(R.semanasAbertas(D, 'j').length, 0);
});
test('semana ainda correndo: o que vier depois fica para outro recibo, e a sobra passa adiante', () => {
  const { D, t } = base(); colhe(D, t, '2027-06-14', 5);
  const x = R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-16', de: '2027-06-14', pagar: 10000 }); ok.equal(x.ate, '2027-06-16'); ok.equal(x.sobra, 5000);
  colhe(D, t, '2027-06-18', 1); const c = R.contaDaSemana(D, { pessoa: 'j', de: '2027-06-14', data: '2027-06-19' }); ok.deepEqual([c.bruto, c.saldo, c.ate], [3000, 8000, '2027-06-19']);
  R.fazerAcerto(D, { pessoa: 'j', data: '2027-06-19', de: '2027-06-14', pagar: 7000 }); ok.equal(R.saldoTotal(D, 'j'), 1000);
  ok.equal(R.contaDaSemana(D, { pessoa: 'j', de: undefined, data: '2027-06-22' }).saldo, 1000);
});
