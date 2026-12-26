'use strict';
// Regras e contas do caderno. Sem tela aqui: este arquivo também roda no Node (testes.js).
// Dinheiro é sempre guardado em centavos inteiros.

const LISTAS = ['safras', 'talhoes', 'pessoas', 'panha', 'vales', 'acertos', 'produtos', 'compras', 'aplicacoes', 'lotes', 'vendas', 'despesas', 'secagens'];

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const somaDias = (data, n) => { const [a, m, d] = data.split('-').map(Number); return iso(new Date(a, m - 1, d + n)); };
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const soma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);
const arred = (n, casas = 2) => Math.round((n + Number.EPSILON) * 10 ** casas) / 10 ** casas;

// De setembro em diante o trato já é para a colheita do ano seguinte.
const anoDaSafra = data => { const [a, m] = data.split('-').map(Number); return m >= 9 ? a + 1 : a; };

function dadosVazios(data = hoje()) {
  const safra = novoId();
  return {
    versao: 1, safraAtiva: safra,
    config: { fazenda: '', produtor: '', medida: 'balaio', litrosMedida: 60, preco: 0, litrosSaca: 480, salarioMinimo: 174300, funrural: 1.63 },
    ...Object.fromEntries(LISTAS.map(l => [l, []])),
    safras: [{ id: safra, nome: `Safra ${anoDaSafra(data)}` }],
    talhoes: [{ id: novoId(), nome: 'Lavoura', ha: 0, pes: 0, variedade: '', preco: 0 }],
  };
}

// Cópia ou caderno de versão antiga: cria as listas que ainda não existiam.
const preparar = d => { if (d && typeof d === 'object') { LISTAS.forEach(l => { d[l] ??= []; }); numerarRecibos(d); } return d; };
// Número do recibo: segue a ordem dos acertos dentro do ano. Quem veio de versão antiga ganha o seu ao abrir.
// Número de recibo assinado e depois desfeito não volta a ser usado: o papel com ele já existe.
const proximoRecibo = (D, dia) => 1 + Math.max(0, D.config?.recibosUsados?.[dia.slice(0, 4)] || 0, ...D.acertos.filter(a => a?.num && String(a.data).slice(0, 4) === dia.slice(0, 4)).map(a => a.num));
function numerarRecibos(D) { if (Array.isArray(D.acertos)) D.acertos.forEach(a => { if (a && typeof a.data === 'string' && !a.num) a.num = proximoRecibo(D, a.data); }); }
const numeroRecibo = a => `${String(a.num || 0).padStart(3, '0')}/${a.data.slice(0, 4)}`;

// CPF: confere os dois dígitos do fim. Volta escrito com pontos, ou '' se estiver errado.
function lerCpf(txt) {
  const n = String(txt ?? '').replace(/\D/g, ''); if (n.length !== 11 || /^(\d)\1+$/.test(n)) return '';
  const dig = k => { let s = 0; for (let i = 0; i < k; i++) s += n[i] * (k + 1 - i); return s * 10 % 11 % 10; };
  return dig(9) === +n[9] && dig(10) === +n[10] ? n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '';
}
// O que a Receita pede em um recibo e ainda está em branco.
const faltaProdutor = D => [!D.config.produtor && 'seu nome', !lerCpf(D.config.cpfProdutor) && 'seu CPF', !D.config.cidade && 'a cidade da lavoura'].filter(Boolean);
const faltaNoRecibo = (D, p) => [...faltaProdutor(D), !lerCpf(p?.cpf) && `o CPF de ${p?.nome || 'quem recebeu'}`].filter(Boolean);
// Tudo que saiu para os panhadores, pela data do pagamento, de qualquer safra. O imposto de renda conta por ano.
function pagamentos(D, ano, pessoa) {
  const serve = x => (!ano || x.data.slice(0, 4) === String(ano)) && (!pessoa || x.pessoa === pessoa);
  return [...D.acertos.filter(a => a.liquido > 0 && serve(a)).map(a => ({ tipo: 'acerto', id: a.id, data: a.data, pessoa: a.pessoa, valor: a.liquido, forma: a.forma || '', num: numeroRecibo(a), de: a.de, ate: a.ate, assinado: !!a.assinado })),
    ...D.vales.filter(v => valeSaiDoCaixa(v) && v.valor > 0 && serve(v)).map(v => ({ tipo: 'vale', id: v.id, data: v.data, pessoa: v.pessoa, valor: v.valor, forma: v.forma || '', num: '', assinado: !!v.assinado }))]
    .sort((a, b) => a.data.localeCompare(b.data) || (a.id < b.id ? -1 : 1));
}
function backupValido(d) {
  return !!d && d.versao === 1 && !!d.config && typeof d.config === 'object'
    && LISTAS.every(l => Array.isArray(d[l]) && d[l].every(x => x && typeof x === 'object' && typeof x.id === 'string'))
    && d.safras.some(s => s.id === d.safraAtiva) && d.talhoes.length > 0;
}

// Aceita "1.234,56", "1234,56", "1234.56" e "1.234". Devolve NaN quando não é número.
function lerNumero(txt) {
  let s = String(txt ?? '').trim().replace(/^R\$\s*/, '').replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d*\.?\d+$/.test(s) || /^-?\d+\.$/.test(s) ? Number(s) : NaN;
}
const lerDinheiro = txt => Math.round(arred(lerNumero(txt)) * 100);

const daSafra = (D, lista, safra = D.safraAtiva) => D[lista].filter(x => x.safra === safra);

// ---------- Panha ----------
const valorPanha = p => Math.round(p.qtd * p.preco);
const ehMedida = p => p.tipo !== 'diaria';
const totalPanha = lista => ({ medidas: arred(soma(lista.filter(ehMedida), p => p.qtd)), diarias: arred(soma(lista.filter(p => !ehMedida(p)), p => p.qtd)), valor: soma(lista, valorPanha) });
// Cada lançamento guarda quantos litros tinha a medida naquele dia.
const litrosDe = lista => arred(soma(lista.filter(ehMedida), p => p.qtd * p.litros));

function precoDoDia(D, data, talhao, tipo) {
  const ja = D.panha.filter(p => p.safra === D.safraAtiva && p.data === data && p.talhao === talhao && p.tipo === tipo && !p.especial).at(-1);
  if (ja) return ja.preco;
  const doTalhao = D.talhoes.find(t => t.id === talhao)?.preco || D.config.preco || 0;
  if (tipo === 'pano') return doTalhao;
  // Varrição costuma ter outro preço: repete o último usado.
  return D.panha.filter(p => p.safra === D.safraAtiva && p.talhao === talhao && p.tipo === tipo && !p.especial && p.data < data).sort((a, b) => a.data.localeCompare(b.data)).at(-1)?.preco ?? doTalhao;
}

// Troca o que a pessoa tem em aberto naquele dia, talhão e tipo pela quantidade certa.
function definirPanha(D, { data, pessoa, talhao, tipo, qtd, preco, especial }) {
  const igual = p => p.safra === D.safraAtiva && p.data === data && p.pessoa === pessoa && p.talhao === talhao && p.tipo === tipo && !p.acerto;
  const litros = D.panha.find(igual)?.litros ?? D.config.litrosMedida;
  D.panha = D.panha.filter(p => !igual(p));
  if (qtd > 0) D.panha.push({ id: novoId(), safra: D.safraAtiva, data, pessoa, talhao, tipo, qtd, preco, litros, ...(especial && { especial: true }) });
}

// ap: cada celular soma no seu próprio lançamento, para dois anotando ao mesmo tempo não se apagarem.
function somarPanha(D, { data, pessoa, talhao, tipo, qtd, preco, ap }) {
  const ja = D.panha.find(p => p.safra === D.safraAtiva && p.data === data && p.pessoa === pessoa && p.talhao === talhao && p.tipo === tipo && !p.acerto && !p.especial && p.preco === preco && p.ap === ap);
  if (ja) { ja.qtd = arred(ja.qtd + qtd); if (ja.qtd <= 0) D.panha.splice(D.panha.indexOf(ja), 1); return ja; }
  if (qtd <= 0) return null;
  const novo = { id: novoId(), safra: D.safraAtiva, data, pessoa, talhao, tipo, qtd, preco, litros: D.config.litrosMedida, ...(ap && { ap }) };
  D.panha.push(novo);
  return novo;
}

// Tira uma medida (ou a meia que sobrou) do que ainda não foi acertado. Devolve quanto tirou.
function tirarPanha(D, { data, pessoa, talhao, tipo }) {
  const p = D.panha.filter(x => x.safra === D.safraAtiva && x.data === data && x.pessoa === pessoa && x.talhao === talhao && x.tipo === tipo && !x.acerto).at(-1);
  if (!p) return 0;
  const tira = Math.min(1, p.qtd);
  p.qtd = arred(p.qtd - tira);
  if (p.qtd <= 0) D.panha.splice(D.panha.indexOf(p), 1);
  return tira;
}

// ---------- Acerto ----------
// Mínimo garantido por dia de serviço: salário mínimo dividido por 26 dias (o domingo já entra na conta).
const minimoPorDia = D => Math.round(D.config.salarioMinimo / 26);
const valeSaiDoCaixa = v => v.tipo === 'dinheiro';

function contaDaPessoa(D, pessoa, safra = D.safraAtiva, ate = '9999-12-31', de = '', valesAte = ate) {
  const panha = D.panha.filter(p => p.pessoa === pessoa && p.safra === safra && !p.acerto && p.data >= de && p.data <= ate);
  const vales = D.vales.filter(v => v.pessoa === pessoa && v.safra === safra && !v.acerto && v.data <= valesAte);
  const bruto = soma(panha, valorPanha), desconto = soma(vales, v => v.valor);
  const dias = new Set(panha.map(p => p.data)).size;
  const falta = panha.length ? Math.max(0, dias * minimoPorDia(D) - bruto) : 0;
  return { panha, vales, bruto, desconto, dias, falta, saldo: bruto - desconto };
}

// Um recibo por semana, de segunda a domingo.
const inicioSemana = data => { const [a, m, d] = data.split('-').map(Number); return somaDias(data, -((new Date(a, m - 1, d).getDay() + 6) % 7)); };
function semanasAbertas(D, pessoa, safra = D.safraAtiva) {
  const panha = contaDaPessoa(D, pessoa, safra).panha;
  return [...new Set(panha.map(p => inicioSemana(p.data)))].sort().map(de => { const x = panha.filter(p => inicioSemana(p.data) === de); return { de, ate: somaDias(de, 6), panha: x, bruto: soma(x, valorPanha) }; });
}
// Cada semana desconta os vales dela. A última em aberto leva também os vales dados depois, até o dia do pagamento.
function contaDaSemana(D, { pessoa, safra = D.safraAtiva, de, data }) {
  if (!de) return { ...contaDaPessoa(D, pessoa, safra, data), ate: data };
  const fim = somaDias(de, 6), depois = contaDaPessoa(D, pessoa, safra).panha.some(p => p.data > fim);
  const c = contaDaPessoa(D, pessoa, safra, fim, de, depois || data < fim ? fim : data), ult = c.panha.map(p => p.data).sort().at(-1) || de, visto = data > ult ? data : ult;
  return { ...c, ate: visto < fim ? visto : fim };
}

// Quem paga decide o valor. Pagou menos: o resto fica para o próximo acerto. Pagou mais: entra como complemento.
function fazerAcerto(D, { pessoa, data, ate, forma, pagar, de, safra = D.safraAtiva }) {
  const c = de ? contaDaSemana(D, { pessoa, safra, de, data }) : contaDaPessoa(D, pessoa, safra, ate);
  if (de) ate = c.ate;
  if (!c.panha.length && c.saldo <= 0) return null;
  const liquido = pagar ?? Math.max(0, c.saldo), complemento = c.saldo >= 0 ? Math.max(0, liquido - c.saldo) : 0;
  const sobra = c.saldo + complemento - liquido;   // positivo: falta pagar; negativo: vale que ainda vai descontar
  const a = { id: novoId(), num: proximoRecibo(D, data), safra, pessoa, data, ...(de && { de }), ate, forma, bruto: c.bruto, complemento, dias: c.dias, desconto: c.desconto, liquido, sobra };
  c.panha.forEach(p => { p.acerto = a.id; });
  c.vales.forEach(v => { v.acerto = a.id; });
  if (sobra) D.vales.push({ id: novoId(), safra, pessoa, data: ate, valor: -sobra, tipo: 'saldo', deAcerto: a.id });
  D.acertos.push(a);
  return a;
}

// Só o último acerto da pessoa pode ser desfeito, para a sobra de vale não se perder.
function podeDesfazer(D, id) {
  const a = D.acertos.find(x => x.id === id);
  if (D.vales.some(v => v.deAcerto === id && v.acerto)) return false;   // a sobra já entrou em outro acerto
  return !!a && D.acertos.filter(x => x.pessoa === a.pessoa && x.safra === a.safra).at(-1).id === id;
}
function desfazerAcerto(D, id) {
  if (!podeDesfazer(D, id)) return false;
  const a0 = D.acertos.find(a => a.id === id), ano = a0.data.slice(0, 4);
  if (a0.assinado) D.config.recibosUsados = { ...D.config.recibosUsados, [ano]: Math.max(a0.num, D.config.recibosUsados?.[ano] || 0) };
  D.vales = D.vales.filter(v => v.deAcerto !== id);
  [...D.panha, ...D.vales].forEach(x => { if (x.acerto === id) delete x.acerto; });
  D.acertos = D.acertos.filter(a => a.id !== id);
  return true;
}

// Quinto dia útil do mês (segunda a sábado; feriado não é descontado).
function quintoDiaUtil(ano, mes) {
  for (let d = 1, n = 0; ; d++) { const x = new Date(ano, mes - 1, d); if (x.getDay() !== 0 && ++n === 5) return iso(x); }
}
// Tem serviço de mês passado sem pagar e o quinto dia útil já passou?
function acertoAtrasado(D, pessoa, data = hoje()) {
  const devendo = D.vales.filter(v => v.tipo === 'saldo' && v.valor < 0);
  return [...D.panha, ...devendo].some(p => {
    if (p.pessoa !== pessoa || p.acerto) return false;
    const [a, m] = p.data.split('-').map(Number);
    return data > (m === 12 ? quintoDiaUtil(a + 1, 1) : quintoDiaUtil(a, m + 1));
  });
}

// Lei 5.889/73, art. 9º: até 20% do salário mínimo por moradia e 25% por alimentação, no mês.
function passaDoLimite(D, { pessoa, data, tipo, valor, id }) {
  const parte = { moradia: 0.20, alimentacao: 0.25 }[tipo];
  if (!parte) return 0;
  const mes = soma(D.vales.filter(v => v.pessoa === pessoa && v.tipo === tipo && v.id !== id && v.data.slice(0, 7) === data.slice(0, 7)), v => v.valor);
  const limite = Math.round(D.config.salarioMinimo * parte);
  return mes + valor > limite ? limite : 0;
}

// ---------- Adubo e remédios ----------
const ehRemedio = p => /^(Remédio|Defensivo)/.test(p?.tipo || '');
const catCompra = p => ehRemedio(p) ? 'Remédios' : 'Adubo e produtos';
const emLitro = p => p?.base === 'L';
const totalCompra = c => Math.round(c.qtd * c.unitario) + (c.frete || 0);
// Peso ou volume: em quilos, ou em litros quando o produto é líquido.
const kgCompra = (D, c) => c.qtd * (D.produtos.find(p => p.id === c.produto)?.kg || 0);
const precoKg = (D, c) => { const kg = kgCompra(D, c); return kg ? totalCompra(c) / kg : 0; };
const pontosNPK = p => (p?.n || 0) + (p?.p || 0) + (p?.k || 0);
// Quanto custa cada kg de nutriente: é o que permite comparar um 20-05-20 com uma ureia.
const precoNutriente = (D, c) => { const pt = pontosNPK(D.produtos.find(p => p.id === c.produto)); return pt ? precoKg(D, c) / (pt / 100) : 0; };

function estoque(D, produto) {
  const compras = D.compras.filter(c => c.produto === produto && !c.cotacao);
  const comprado = soma(compras, c => c.qtd), usado = soma(D.aplicacoes.filter(a => a.produto === produto), a => a.qtd);
  return { comprado: arred(comprado), usado: arred(usado), saldo: arred(comprado - usado), medio: comprado ? soma(compras, totalCompra) / comprado : 0 };
}

// Carência: do dia em que passou o remédio até quando a bula deixa colher.
function carencias(D, dia = hoje()) {
  return D.aplicacoes.flatMap(a => {
    const p = D.produtos.find(x => x.id === a.produto), ate = p?.carencia ? somaDias(a.data, p.carencia) : '';
    return ehRemedio(p) && ate && a.data <= dia && dia < ate ? [{ produto: p.nome, talhao: a.talhao, desde: a.data, ate }] : [];
  }).sort((a, b) => b.ate.localeCompare(a.ate));
}

// ---------- Secagem ----------
const UMIDADE_SECO = 11;
function estadoSecagem(s, dia = hoje()) {
  const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), ult = [...(s.medicoes || [])].sort((a, b) => a.data.localeCompare(b.data)).at(-1);
  return { ult, dias: Math.max(0, dias(s.data, s.fim || dia)), seco: !!ult && ult.umidade <= UMIDADE_SECO, medir: !s.fim && !(ult?.umidade <= UMIDADE_SECO) && dias(ult?.data || s.data, dia) >= 2 };
}

// ---------- Chuva ----------
const vaiChover = d => d.chance >= 50 && d.mm >= 1;
function lerClima(j) {
  const d = j?.daily, n = (l, i) => { const x = Number(l?.[i]); return Number.isFinite(x) ? x : 0; };
  return Array.isArray(d?.time) ? d.time.slice(0, 7).filter(t => /^\d{4}-\d{2}-\d{2}$/.test(t)).map((t, i) => ({ data: t, codigo: n(d.weather_code, i), max: n(d.temperature_2m_max, i), min: n(d.temperature_2m_min, i), mm: n(d.precipitation_sum, i), chance: n(d.precipitation_probability_max, i) })) : [];
}

// ---------- Sacas ----------
const descontoVenda = v => Math.round(v.sacas * v.preco * (v.funrural || 0) / 100) + (v.outros || 0);
const liquidoVenda = v => Math.round(v.sacas * v.preco) - descontoVenda(v);

function resumoSacas(D, safra = D.safraAtiva) {
  const litros = litrosDe(daSafra(D, 'panha', safra)), lotes = daSafra(D, 'lotes', safra), vendas = daSafra(D, 'vendas', safra);
  const prontas = arred(soma(lotes, l => l.sacas)), vendidas = arred(soma(vendas, v => v.sacas));
  const comLitros = lotes.filter(l => l.litros > 0), sacasMedidas = soma(comLitros, l => l.sacas);
  return { litros, estimadas: arred(litros / D.config.litrosSaca, 1), prontas, vendidas, guardadas: arred(prontas - vendidas),
    rendimento: sacasMedidas ? Math.round(soma(comLitros, l => l.litros) / sacasMedidas) : 0,
    precoMedio: vendidas ? Math.round(soma(vendas, v => v.sacas * v.preco) / vendidas) : 0 };
}

function resumoTalhao(D, talhao, safra = D.safraAtiva) {
  const t = D.talhoes.find(x => x.id === talhao), panha = daSafra(D, 'panha', safra).filter(p => p.talhao === talhao), tot = totalPanha(panha);
  const litros = litrosDe(panha), sacas = litros / D.config.litrosSaca;
  const adubo = Math.round(soma(daSafra(D, 'aplicacoes', safra).filter(a => a.talhao === talhao), a => a.qtd * estoque(D, a.produto).medio));
  return { medidas: tot.medidas, litros, sacas: arred(sacas, 1), porHa: t?.ha ? arred(sacas / t.ha, 1) : 0, panha: tot.valor, adubo };
}

// ---------- Cotação ----------
// Linhas do quadro do Cepea, como "23/12/2026 Café Arábica sc de 60kg R$ 1.737,00". O que não servir é ignorado.
function lerQuadro(linhas, dia = hoje()) {
  const r = {};
  for (const l of Array.isArray(linhas) ? linhas.slice(0, 10) : []) {
    const m = String(l).slice(0, 500).match(/(\d{2})\/(\d{2})\/(\d{4})\s+Caf[ée]\s+(Ar[áa]bica|Robusta)[\s\S]*?R\$\s*([\d.]+,\d{2})/i);
    if (!m) continue;
    const quando = `${m[3]}-${m[2]}-${m[1]}`, valor = lerDinheiro(m[5]);
    // Número absurdo é erro de leitura, não mercado.
    if (quando <= dia && valor >= 10000 && valor <= 1000000) r[/^r/i.test(m[4]) ? 'conilon' : 'arabica'] = { data: quando, valor };
  }
  return r;
}
const juntarCotacao = (lista, novo) => [...(Array.isArray(lista) ? lista : []).filter(x => x?.data < novo.data), novo].slice(-600);   // mais de dois anos de dias úteis
const precosDe = (cot, cafe) => Array.isArray(cot?.[cafe]) ? cot[cafe].filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x?.data) && Number.isFinite(x.valor) && x.valor > 0) : [];
function cotacaoAtual(cot, cafe) {
  const lista = precosDe(cot, cafe);
  const ult = lista.at(-1), antes = lista.at(-2);
  return ult ? { ...ult, varia: antes ? (ult.valor / antes.valor - 1) * 100 : null, desde: antes?.data } : null;
}
// Preço que a pessoa quer: quanto falta e se já chegou. Só vale para o café em que ela pensou.
function alvoSaca(D, cot, cafe) {
  const a = D.config.alvo, c = cotacaoAtual(cot, cafe);
  return a?.cafe === cafe && a.valor > 0 ? { valor: a.valor, chegou: !!c && c.valor >= a.valor, falta: c ? Math.max(0, a.valor - c.valor) : 0 } : null;
}
// Linhas do gráfico em números redondos (centavos), sempre com folga em cima e embaixo.
function escala(min, max) {
  const vao = Math.max(max - min, max * 0.02) / 3, dez = 10 ** Math.floor(Math.log10(vao)), passo = [1, 2, 5, 10].map(n => n * dez).find(n => n >= vao);
  const de = Math.floor(min / passo) * passo, ate = Math.max(de + passo, Math.ceil(max / passo) * passo);
  return { de, ate, linhas: Array.from({ length: Math.round((ate - de) / passo) + 1 }, (_, i) => de + i * passo) };
}

// ---------- Contas ----------
// Só entra no caixa o que já foi pago ou recebido. O resto fica em "a pagar" e "a receber".
function movimentos(D, safra = D.safraAtiva) {
  const nome = id => D.pessoas.find(p => p.id === id)?.nome || 'Panhador', m = [];
  daSafra(D, 'vales', safra).filter(valeSaiDoCaixa).forEach(v => m.push({ data: v.data, desc: `Vale de ${nome(v.pessoa)}`, cat: 'Panha', valor: -v.valor, ref: ['vale', v.id] }));
  daSafra(D, 'acertos', safra).filter(a => a.liquido).forEach(a => m.push({ data: a.data, desc: `Acerto de ${nome(a.pessoa)}`, cat: 'Panha', valor: -a.liquido, ref: ['acerto', a.id] }));
  daSafra(D, 'compras', safra).filter(c => !c.cotacao && c.pago).forEach(c => m.push({ data: c.pagoEm || c.data, desc: D.produtos.find(p => p.id === c.produto)?.nome || 'Produto', cat: catCompra(D.produtos.find(p => p.id === c.produto)), valor: -totalCompra(c), ref: ['compra', c.id] }));
  daSafra(D, 'despesas', safra).filter(d => d.pago).forEach(d => m.push({ data: d.pagoEm || d.data, desc: d.desc || d.cat, cat: d.cat, valor: -d.valor, ref: ['despesa', d.id] }));
  daSafra(D, 'vendas', safra).filter(v => v.pago).forEach(v => m.push({ data: v.pagoEm || v.data, desc: `Venda de ${String(v.sacas).replace('.', ',')} sc${v.comprador ? ' para ' + v.comprador : ''}`, cat: 'Venda de café', valor: liquidoVenda(v), ref: ['venda', v.id] }));
  return m.sort((a, b) => b.data.localeCompare(a.data));
}

function pendencias(D, safra = D.safraAtiva) {
  const pagar = [], receber = [];
  D.pessoas.forEach(p => { const s = contaDaPessoa(D, p.id, safra).saldo; if (s > 0) pagar.push({ desc: `Panha de ${p.nome}`, cat: 'Panha', valor: s, vence: '', ref: ['pessoa', p.id] }); });
  daSafra(D, 'compras', safra).filter(c => !c.cotacao && !c.pago).forEach(c => pagar.push({ desc: D.produtos.find(p => p.id === c.produto)?.nome || 'Produto', cat: catCompra(D.produtos.find(p => p.id === c.produto)), valor: totalCompra(c), vence: c.vence || '', ref: ['compra', c.id] }));
  daSafra(D, 'despesas', safra).filter(d => !d.pago).forEach(d => pagar.push({ desc: d.desc || d.cat, cat: d.cat, valor: d.valor, vence: d.vence || '', ref: ['despesa', d.id] }));
  daSafra(D, 'vendas', safra).filter(v => !v.pago).forEach(v => receber.push({ desc: `Venda${v.comprador ? ' para ' + v.comprador : ' de café'}`, cat: 'Venda de café', valor: liquidoVenda(v), vence: v.vence || '', ref: ['venda', v.id] }));
  const ordem = (a, b) => (a.vence || '9999').localeCompare(b.vence || '9999');
  return { pagar: pagar.sort(ordem), receber: receber.sort(ordem) };
}

function resumoContas(D, safra = D.safraAtiva) {
  const mov = movimentos(D, safra), { pagar, receber } = pendencias(D, safra);
  const entrou = soma(mov.filter(m => m.valor > 0), m => m.valor), saiu = -soma(mov.filter(m => m.valor < 0), m => m.valor);
  const aPagar = soma(pagar, p => p.valor), aReceber = soma(receber, r => r.valor), custo = saiu + aPagar;
  const cats = {};
  mov.filter(m => m.valor < 0).forEach(m => { cats[m.cat] = (cats[m.cat] || 0) - m.valor; });
  pagar.forEach(p => { cats[p.cat] = (cats[p.cat] || 0) + p.valor; });
  // Sacas prontas mais o que ainda está no terreiro ou na tulha, pela estimativa.
  const s = resumoSacas(D, safra), porSacaL = s.rendimento || D.config.litrosSaca;
  const resta = Math.max(0, s.litros - soma(daSafra(D, 'lotes', safra), l => l.litros || l.sacas * porSacaL)) / porSacaL, base = s.prontas + resta;
  return { entrou, saiu, caixa: entrou - saiu, aPagar, aReceber, custo, resultado: entrou + aReceber - custo,
    porSaca: base ? Math.round(custo / base) : 0, baseReal: s.prontas > 0 && resta < 0.5, categorias: Object.entries(cats).sort((a, b) => b[1] - a[1]) };
}

// ---------- O que ficou em outra safra ----------
// Cada safra tem a sua conta, mas dívida e saca guardada não somem quando outra começa.
const outrasSafras = D => D.safras.filter(s => !s.passada && s.id !== D.safraAtiva);
const deOutrasSafras = D => outrasSafras(D).map(s => ({ safra: s, ...pendencias(D, s.id), sacas: Math.max(0, resumoSacas(D, s.id).guardadas) })).filter(x => x.pagar.length || x.receber.length || x.sacas);
const contasDeOutras = (D, pessoa) => outrasSafras(D).map(s => ({ safra: s, c: contaDaPessoa(D, pessoa, s.id) })).filter(x => x.c.panha.length || x.c.saldo);
const saldoTotal = (D, pessoa) => contaDaPessoa(D, pessoa).saldo + soma(contasDeOutras(D, pessoa), x => x.c.saldo);
// Vale que sobrou de uma safra passa a ser descontado na de agora.
const trazerVales = (D, pessoa, safra) => D.vales.filter(v => v.pessoa === pessoa && v.safra === safra && !v.acerto).forEach(v => { v.safra = D.safraAtiva; });

// Uma linha por safra. Safra passada só tem o resumo que a pessoa escreveu.
function compararSafras(D) {
  return D.safras.map(s => {
    if (s.passada) { const { sacas, custo, entrou } = s.passada; return { id: s.id, nome: s.nome, passada: true, sacas, porSaca: sacas ? Math.round(custo / sacas) : 0, sobra: entrou - custo }; }
    const c = resumoContas(D, s.id), r = resumoSacas(D, s.id);
    return { id: s.id, nome: s.nome, sacas: r.prontas || r.estimadas, porSaca: c.porSaca, sobra: c.resultado, vazia: !r.litros && !r.prontas && !c.custo && !c.entrou };
  }).filter(x => !x.vazia).sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR'));
}

// ---------- Juntar cadernos ----------
const canon = v => Array.isArray(v) ? `[${v.map(canon).join()}]` : v && typeof v === 'object' ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join()}}` : JSON.stringify(v ?? null);
function marcaDe(v) {   // resumo curto do conteúdo, para saber o que mudou sem guardar tudo duas vezes
  let a = 0xdeadbeef, b = 0x41c6ce57; const t = canon(v);
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36);
}
function achatar(D) {
  const m = new Map([['config/config', { lista: 'config', id: 'config', dados: D.config }]]);
  LISTAS.forEach(l => D[l].forEach(x => m.set(`${l}/${x.id}`, { lista: l, id: x.id, dados: x })));
  return m;
}
function pendentesDe(D, base) {
  const agora = achatar(D), saida = [];
  agora.forEach((x, chave) => { const marca = marcaDe(x.dados); if (base[chave] !== marca) saida.push({ ...x, chave, marca, apagado: false }); });
  Object.keys(base).filter(k => !agora.has(k)).forEach(chave => { const i = chave.indexOf('/'); saida.push({ chave, lista: chave.slice(0, i), id: chave.slice(i + 1), dados: {}, apagado: true }); });
  return saida;
}
// Os ids começam pela hora em que foram criados, então a ordem é a de anotação em todo aparelho.
const ordenar = D => LISTAS.forEach(l => D[l].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) * (l === 'safras' ? -1 : 1)));
function trocarConteudo(alvo, novo) { Object.keys(alvo).forEach(k => { if (!(k in novo)) delete alvo[k]; }); Object.assign(alvo, novo); }
function garantirMinimo(D) {
  if (!D.talhoes.length) D.talhoes.push({ id: novoId(), nome: 'Lavoura', ha: 0, pes: 0, variedade: '', preco: 0 });
  if (!D.safras.some(s => !s.passada)) D.safras.unshift({ id: novoId(), nome: `Safra ${anoDaSafra(hoje())}` });
  if (!D.safras.some(s => s.id === D.safraAtiva && !s.passada)) D.safraAtiva = D.safras.find(s => !s.passada).id;
}
function aplicarLinhas(D, linhas, base) {
  let mudou = false; const novas = [];
  for (const { lista, id, dados, apagado } of linhas) {
    const conf = lista === 'config' && id === 'config', chave = `${lista}/${id}`;
    if (!conf && (!LISTAS.includes(lista) || !apagado && dados?.id !== id)) continue;
    const aqui = conf ? D.config : D[lista].find(x => x.id === id), marcaAqui = aqui && marcaDe(aqui);
    // Mudou aqui e ainda não foi enviado: vale o daqui. A configuração de fábrica não conta como mudança.
    if (marcaAqui !== base[chave] && !(conf && !base[chave])) continue;
    if (apagado) { if (aqui && !conf) { D[lista].splice(D[lista].indexOf(aqui), 1); mudou = true; } delete base[chave]; continue; }
    const marca = marcaDe(dados); base[chave] = marca;
    if (marca === marcaAqui) continue;
    if (aqui) trocarConteudo(aqui, dados); else { D[lista].push(dados); if (lista === 'safras' && !dados.passada) novas.push(id); }
    mudou = true;
  }
  if (!mudou) return false;
  ordenar(D);
  if (novas.length) D.safraAtiva = D.safras.find(s => novas.includes(s.id)).id;   // alguém começou outra safra
  garantirMinimo(D);
  return true;
}
// Desfaz só o que aquela mudança fez, sem mexer no que chegou de outro celular depois dela.
function desfazerMudanca(D, antes, depois) {
  const A = achatar(antes), B = achatar(depois);
  new Set([...A.keys(), ...B.keys()]).forEach(k => {
    const a = A.get(k), b = B.get(k); if (a && b && canon(a.dados) === canon(b.dados)) return;
    const { lista, id } = a || b; if (lista === 'config') return trocarConteudo(D.config, a.dados);
    const i = D[lista].findIndex(x => x.id === id);
    if (!a) { if (i >= 0) D[lista].splice(i, 1); } else if (i >= 0) trocarConteudo(D[lista][i], a.dados); else D[lista].push(a.dados);
  });
  ['safraAtiva', 'exemplo', 'ultimaCopia'].forEach(k => { if (antes[k] !== depois[k]) { if (antes[k] === undefined) delete D[k]; else D[k] = antes[k]; } });
  ordenar(D); garantirMinimo(D);
}

// ---------- Dados de exemplo ----------
function dadosExemplo(data = hoje()) {
  const D = dadosVazios(data), s = D.safraAtiva, d = n => somaDias(data, n);
  D.exemplo = true;
  Object.assign(D.config, { fazenda: 'Sítio Exemplo', produtor: 'Produtor Exemplo', cpfProdutor: '111.444.777-35', cidade: 'Varginha, MG', preco: 3000 });
  D.talhoes = [['Alto da serra', 2.5, 8500, 'Mundo Novo', 3200], ['Baixada', 1.8, 6300, 'Catuaí Vermelho', 2800]].map(([nome, ha, pes, variedade, preco], i) => ({ id: 't' + i, nome, ha, pes, variedade, preco }));
  D.pessoas = ['João Batista', 'Maria Aparecida', 'Zé Carlos', 'Lúcia Helena', 'Antônio'].map((nome, i) => ({ id: 'p' + i, nome, fone: '', pix: '', cpf: i === 1 ? '529.982.247-25' : '', modo: i === 4 ? 'diaria' : 'medida', diaria: i === 4 ? 13000 : 0, ativo: true }));
  const q = [[7, 8, 6, 9], [8, 9, 5.5, 8], [6, 10, 7, 9], [9, 8, 7.5, 10], [7, 9, 6, 8], [4, 5, 3, 6]];
  q.forEach((dia, i) => {
    const t = i < 3 ? 't0' : 't1', quando = d(i - 5);
    dia.forEach((qtd, j) => D.panha.push({ id: novoId(), safra: s, data: quando, pessoa: 'p' + j, talhao: t, tipo: 'pano', qtd, preco: t === 't0' ? 3200 : 2800, litros: 60 }));
    D.panha.push({ id: novoId(), safra: s, data: quando, pessoa: 'p4', talhao: t, tipo: 'diaria', qtd: 1, preco: 13000, litros: 60 });
  });
  D.vales.push({ id: novoId(), safra: s, pessoa: 'p0', data: d(-3), valor: 20000, tipo: 'dinheiro' });
  fazerAcerto(D, { pessoa: 'p1', data: d(-1), ate: d(-1), forma: 'Pix' });
  D.produtos = [{ id: 'a0', nome: 'NPK 20-05-20', tipo: 'Adubo', un: 'saco', kg: 50, n: 20, p: 5, k: 20 }, { id: 'a1', nome: 'Ureia', tipo: 'Adubo', un: 'saco', kg: 50, n: 45, p: 0, k: 0 },
    { id: 'a2', nome: 'Remédio para ferrugem', tipo: 'Remédio de folha', un: 'galão', kg: 5, base: 'L', carencia: 30 }, { id: 'a3', nome: 'Remédio para bicho-mineiro', tipo: 'Remédio de chão', un: 'kg', kg: 1, base: 'kg', carencia: 90 }];
  D.compras = [
    { id: novoId(), safra: s, data: d(-60), produto: 'a0', fornecedor: 'Cooperativa', qtd: 40, unitario: 17500, frete: 20000, pago: true, pagoEm: d(-60) },
    { id: novoId(), safra: s, data: d(-20), produto: 'a1', fornecedor: 'Agropecuária', qtd: 15, unitario: 16500, frete: 0, pago: false, vence: d(10) },
    { id: novoId(), safra: s, data: d(-22), produto: 'a1', fornecedor: 'Cooperativa', qtd: 15, unitario: 17800, frete: 0, cotacao: true },
    { id: novoId(), safra: s, data: d(-50), produto: 'a2', fornecedor: 'Agropecuária', qtd: 2, unitario: 42000, frete: 0, pago: true, pagoEm: d(-50), forma: 'Dinheiro em mãos' },
    { id: novoId(), safra: s, data: d(-50), produto: 'a3', fornecedor: 'Cooperativa', qtd: 6, unitario: 9000, frete: 0, pago: true, pagoEm: d(-50), forma: 'Pix' }];
  D.aplicacoes = [{ id: novoId(), safra: s, data: d(-55), produto: 'a0', talhao: 't0', qtd: 20 }, { id: novoId(), safra: s, data: d(-54), produto: 'a0', talhao: 't1', qtd: 12 }, { id: novoId(), safra: s, data: d(-12), produto: 'a2', talhao: 't0', qtd: 1 }];
  D.lotes = [{ id: novoId(), safra: s, data: d(-1), nome: 'Lote 1', talhao: 't0', litros: 4000, sacas: 8, bebida: 'Dura', local: 'Tulha' }];
  D.secagens = [{ id: novoId(), safra: s, data: d(-6), nome: 'Terreiro de cima', talhao: 't0', litros: 3200, onde: 'Terreiro', medicoes: [{ data: d(-4), umidade: 38 }, { data: d(-2), umidade: 22 }] }, { id: novoId(), safra: s, data: d(-9), nome: 'Terreiro de baixo', talhao: 't1', litros: 2400, onde: 'Terreiro', medicoes: [{ data: d(-1), umidade: 11 }] }];
  D.vendas = [{ id: novoId(), safra: s, data: d(0), comprador: 'Cooperativa', sacas: 5, preco: 175000, funrural: 1.63, outros: 0, pago: true, pagoEm: d(0) }];
  D.despesas = [{ id: novoId(), safra: s, data: d(-4), cat: 'Combustível', desc: 'Diesel do trator', valor: 32000, pago: true, pagoEm: d(-4) }, { id: novoId(), safra: s, data: d(-6), cat: 'Ferramentas e EPI', desc: 'Panos, luvas e peneiras', valor: 54000, pago: true, pagoEm: d(-6) }];
  D.safras.push({ id: novoId(), nome: `Safra ${anoDaSafra(data) - 1}`, passada: { sacas: 96, custo: 11200000, entrou: 15900000 } });
  return D;
}

if (typeof module !== 'undefined') module.exports = { inicioSemana, semanasAbertas, contaDaSemana, deOutrasSafras, contasDeOutras, saldoTotal, trazerVales, lerCpf, faltaNoRecibo, pagamentos, numeroRecibo, hoje, somaDias, dadosVazios, dadosExemplo, backupValido, lerNumero, lerDinheiro, anoDaSafra, valorPanha, totalPanha, litrosDe, precoDoDia, definirPanha, somarPanha, tirarPanha, minimoPorDia, contaDaPessoa, fazerAcerto, podeDesfazer, desfazerAcerto, quintoDiaUtil, acertoAtrasado, passaDoLimite, totalCompra, precoKg, precoNutriente, estoque, ehRemedio, carencias, descontoVenda, liquidoVenda, resumoSacas, resumoTalhao, lerQuadro, juntarCotacao, precosDe, cotacaoAtual, alvoSaca, escala, movimentos, pendencias, resumoContas, preparar, estadoSecagem, vaiChover, lerClima, compararSafras, marcaDe, pendentesDe, aplicarLinhas, desfazerMudanca, garantirMinimo };
