'use strict';
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHAVE = 'panha-cafe';

// ---------- Guardar no aparelho ----------
let ilegivel = false, ultimoTxt = null;   // ultimoTxt: o que esta janela leu ou gravou por último
function carregar() {
  let txt = null;
  try { txt = localStorage.getItem(CHAVE); } catch { return dadosVazios(); }
  ultimoTxt = txt;
  if (!txt) return dadosVazios();
  try { const d = preparar(JSON.parse(txt)); if (backupValido(d)) return d; } catch { /* cai no aviso abaixo */ }
  // Nunca jogar fora o que não deu para ler: fica guardado à parte.
  try { localStorage.setItem(`${CHAVE}-ilegivel-${Date.now()}`, txt); } catch { /* sem espaço */ }
  ilegivel = true;
  return dadosVazios();
}
let D = carregar();
function gravar() {
  try { const txt = JSON.stringify(D); localStorage.setItem(CHAVE, txt); ultimoTxt = txt; espelhar(); return true; }
  catch { avisar('Não foi possível salvar: o aparelho está sem espaço. Faça uma cópia em Ajustes.'); return false; }
}
// O app instalado e a página no navegador usam o mesmo caderno. Se a outra janela gravou, pega o dela antes de mexer.
function reler() {
  let txt; try { txt = localStorage.getItem(CHAVE); } catch { return false; }
  if (txt === ultimoTxt) return false;
  if (txt === null) { if (!semUso(D)) gravar(); return false; }   // limparam o navegador com o app aberto: grava de volta
  D = carregar(); if ($('#folha').open) $('#folha').close(); desenhar();
  return true;
}
// Toda mudança passa por aqui, então toda mudança pode ser desfeita.
function mudar(fazer, recado) {
  if (reler()) return avisar('O caderno mudou em outra janela e foi atualizado aqui. Confira e faça de novo.');
  const antes = JSON.stringify(D);
  fazer();
  const salvo = gravar(); desenhar();
  const depois = JSON.stringify(D);
  if (salvo && recado) avisar(recado, () => { desfazerMudanca(D, JSON.parse(antes), JSON.parse(depois)); gravar(); desenhar(); sincronizar(); });
  sincronizar();
}
const APARELHO = guardado('panha-aparelho') || novoId(); guardar('panha-aparelho', APARELHO);
addEventListener('storage', e => { if (e.key === 'panha-sessao' && NUVEM) { const havia = !!sessao; sessao = guardado('panha-sessao'); if (havia !== !!sessao) desenhar(); } if (e.key === 'panha-sinc' && NUVEM) sinc = guardado('panha-sinc'); if (e.key === CHAVE && e.newValue) reler(); });

let somePor;
function avisar(txt, desfazer) {
  const el = $('#aviso'), some = () => { el.innerHTML = ''; if (el.matches(':popover-open')) el.hidePopover(); };
  clearTimeout(somePor); some();
  el.showPopover?.();   // fica por cima até de um formulário aberto
  el.innerHTML = `<div><span>${h(txt)}</span>${desfazer ? '<button type="button">Desfazer</button>' : ''}</div>`;
  if (desfazer) el.querySelector('button').onclick = () => { some(); desfazer(); };
  somePor = setTimeout(some, 6000);
}

// ---------- Como as coisas são escritas ----------
const real = c => ((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n, casas = 2) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const semMoeda = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false });
const comoData = d => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x); };
const data = d => comoData(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: d.slice(0, 4) === hoje().slice(0, 4) ? undefined : '2-digit' });
const dataLonga = d => d === hoje() ? 'Hoje, ' + data(d) : maiuscula(comoData(d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }));
const maiuscula = t => t[0].toUpperCase() + t.slice(1);
const plural = p => p.endsWith('ão') ? p.slice(0, -2) + 'ões' : p + 's';
const medida = n => { const m = D.config.medida || 'balaio'; return `${num(n)} ${n === 1 ? m : plural(m)}`; };
const un = (n, p) => `${num(n)} ${n === 1 || ['kg', 't', 'L'].includes(p.un) ? p.un : plural(p.un)}`;
const sc = n => `${num(n, 1)} ${n === 1 ? 'saca' : 'sacas'}`;
const pessoa = id => D.pessoas.find(p => p.id === id);
const talhao = id => D.talhoes.find(t => t.id === id);
const produto = id => D.produtos.find(p => p.id === id);
const TIPOS = { pano: 'Pano', chao: 'Chão', diaria: 'Diária' };
const VALES = { dinheiro: 'Adiantamento', alimentacao: 'Alimentação', moradia: 'Moradia', saldo: 'Vale que ficou do acerto anterior' };
const FORMAS = ['Dinheiro em mãos', 'Pix', 'Transferência', 'Cheque'];
const campoForma = (val, extra) => ({ n: 'forma', rot: 'Como pagou', tipo: 'select', val: val || localStorage.getItem('panha-forma') || FORMAS[0], op: FORMAS.map(x => [x, x]), ...extra });
const lembrarForma = f => { try { localStorage.setItem('panha-forma', f); } catch { /* sem espaço */ } };
const CUSTOS = ['Combustível', 'Energia e secador', 'Transporte', 'Beneficiamento', 'Manutenção', 'Ferramentas e EPI', 'Encargos e contador', 'Alimentação', 'Outros'];

const icone = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}><path d="${d}"/></svg>`;
const IC = {
  menu: 'M4 6h16M4 12h16M4 18h16', recibos: 'M6 2h9l4 4v16H6zM15 2v4h4M9 12h7M9 16h7',
  clima: 'M7 15a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8zM8 18l-1 3M13 18l-1 3M18 18l-1 3',
  inicio: 'M3 11l9-8 9 8M5 9v12h5v-6h4v6h5V9', remedio: 'M9 2h6M10 2v5l-3 3v11h10V10l-3-3V2M7 14h10', vale: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9v0M18 15v0',
  panha: 'M4 9h16l-2 11H6zM8 9a4 4 0 0 1 8 0M5 14h14', gente: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 1 4 3 4 6',
  sacas: 'M8 3h8l-2 4c4 2 6 6 6 9 0 3-2 5-5 5H9c-3 0-5-2-5-5 0-3 2-7 6-9zM10 7h4', adubo: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 15c0-3-3-5-8-5 0 4 3 5 8 5z',
  contas: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6', ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', antes: 'M15 5l-7 7 7 7', depois: 'M9 5l7 7-7 7',
};

// A marca do caderno: um risco por balaio, o quinto corta os quatro.
function riscos(n) {
  const feixe = k => `<svg viewBox="0 0 ${k === 5 ? 36 : k * 8} 28" style="width:${k === 5 ? 36 : k * 8}px" aria-hidden="true"><path d="${Array.from({ length: Math.min(k, 4) }, (_, i) => `M${4 + i * 8 + (i % 2)} 3l${i % 2 ? -1 : 1} 22`).join('')}${k === 5 ? 'M0 21L34 7' : ''}"/></svg>`;
  const inteiros = Math.floor(n), mostra = Math.min(inteiros, 30);
  let s = Array.from({ length: Math.ceil(mostra / 5) }, (_, i) => feixe(Math.min(5, mostra - i * 5))).join('');
  if (n > inteiros && inteiros < 30) s += '<svg viewBox="0 0 8 28" style="width:8px" aria-hidden="true"><path d="M4 14l1 11"/></svg>';
  return s;
}

// ---------- Formulários ----------
let folhaAtual = null;
const campoHtml = c => {
  if (c.tipo === 'check') return `<label class="marca toda"><input type="checkbox" name="${c.n}" ${c.val ? 'checked' : ''}><span>${h(c.rot)}</span></label>`;
  const v = c.val ?? '', dica = c.dica ? `<small id="d-${c.n}">${h(c.dica)}</small>` : '', liga = c.dica ? `aria-describedby="d-${c.n}"` : '';
  const texto = c.tipo === 'dinheiro' ? (v ? semMoeda(v) : '') : c.tipo === 'numero' ? (v === '' || v === 0 && !c.zero ? '' : String(v).replace('.', ',')) : v;
  const e = c.tipo === 'select' ? `<select name="${c.n}" ${liga}>${c.op.map(([k, r]) => `<option value="${h(k)}" ${k === String(v) ? 'selected' : ''}>${h(r)}</option>`).join('')}</select>`
    : `<input name="${c.n}" value="${h(texto)}" ${liga} ${c.teclado ? `inputmode="${c.teclado}"` : ''} autocomplete="${{ email: 'username', senha: 'current-password' }[c.tipo] || 'off'}" ${c.lista ? `list="l-${c.n}"` : ''} ${c.tipo === 'data' ? 'type="date"' : c.tipo === 'fone' ? 'type="tel"' : c.tipo === 'email' ? 'type="email" autocapitalize="none" spellcheck="false"' : c.tipo === 'senha' ? 'type="password"' : `type="text" ${['dinheiro', 'numero'].includes(c.tipo) ? 'inputmode="decimal"' : 'maxlength="120"'}`}>${c.lista ? `<datalist id="l-${c.n}">${c.lista.map(o => `<option value="${h(o)}">`).join('')}</datalist>` : ''}`;
  return `<label class="campo ${c.meio ? '' : 'toda'}">${h(c.rot)}${c.tipo === 'dinheiro' ? ' (R$)' : ''}${e}${dica}</label>`;
};
function lerCampos(campos, form) {
  const v = {}, erros = {};
  for (const c of campos) {
    const e = form.elements[c.n], txt = c.tipo === 'check' ? '' : e.value.trim();
    if (c.tipo === 'check') v[c.n] = e.checked;
    else if (c.tipo === 'dinheiro' || c.tipo === 'numero') {
      const x = txt === '' ? 0 : c.tipo === 'dinheiro' ? lerDinheiro(txt) : lerNumero(txt);
      if (!Number.isFinite(x) || x < 0 || x > 1e11) { erros[c.n] = 'Escreva só o número, como 12,50.'; v[c.n] = 0; }
      else { v[c.n] = x; if (c.obrig && !x) erros[c.n] = 'Preencha com um valor maior que zero.'; }
    } else { v[c.n] = txt; if ((c.obrig || c.tipo === 'data' && !c.vazia) && !txt) erros[c.n] = 'Preencha este campo.'; }
  }
  return { v, erros };
}
function abrirForm(f) {
  folhaAtual = f;
  const dlg = $('#folha');
  dlg.innerHTML = `<form class="folha" novalidate><h2 id="folha-titulo">${h(f.titulo)}</h2>${f.texto ? `<p>${h(f.texto)}</p>` : ''}
    <div class="grade">${(f.campos || []).map(campoHtml).join('')}</div><div class="resumo" aria-live="polite"></div>
    <div class="acoes"><button class="botao cheio">${h(f.salvar || 'Salvar')}</button>${f.apagar ? '<button type="button" class="botao perigo" data-folha="apagar">Apagar</button>' : ''}<button type="button" class="botao" data-folha="fechar">Cancelar</button></div></form>`;
  const form = dlg.querySelector('form'), resumir = () => {
    if (f.mostrar) for (const [n, cond] of Object.entries(f.mostrar)) form.elements[n].closest('label').hidden = !cond(lerCampos(f.campos, form).v);
    if (f.resumo) dlg.querySelector('.resumo').innerHTML = f.resumo(lerCampos(f.campos, form).v) || '';
  };
  form.oninput = resumir; resumir();
  form.onsubmit = e => {
    e.preventDefault();
    const { v, erros } = lerCampos(f.campos || [], form);
    if (f.checar) Object.assign(erros, Object.fromEntries(Object.entries(f.checar(v) || {}).filter(([k]) => !erros[k])));
    form.querySelectorAll('.erro-txt').forEach(x => x.remove()); form.querySelectorAll('.erro').forEach(x => x.classList.remove('erro'));
    const ruins = Object.keys(erros).filter(n => !form.elements[n].closest('label').hidden);
    if (ruins.length) {
      ruins.forEach(n => { const l = form.elements[n].closest('label'); l.classList.add('erro'); l.insertAdjacentHTML('beforeend', `<span class="erro-txt" role="alert">${h(erros[n])}</span>`); });
      form.elements[ruins[0]].focus(); return;
    }
    dlg.close(); f.aoSalvar(v);
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
$('#folha').addEventListener('click', e => {
  const b = e.target.closest('[data-folha]'), dlg = $('#folha');
  if (e.target === dlg) return dlg.close();
  if (b?.dataset.folha === 'fechar') dlg.close();
  if (b?.dataset.folha === 'apagar') { const f = folhaAtual; dlg.close(); f.apagar(); }
});
const linhaRes = (a, b, classe = '') => `<p class="${classe}"><span>${h(a)}</span><span class="num">${h(b)}</span></p>`;
const alerta = t => `<p class="alerta">${h(t)}</p>`;
const salvarEm = (lista, x, v, base = {}) => { if (x) Object.assign(x, v); else D[lista].push({ id: novoId(), ...base, ...v }); };
const tirar = (lista, id) => { D[lista] = D[lista].filter(x => x.id !== id); };

// ---------- Estado da tela ----------
let fixo = null;   // o navegador prometeu não apagar os dados?
const ui = { data: hoje(), talhao: '', tipo: 'pano', precos: {}, movs: 15, periodo: 30 };
const chavePreco = () => [ui.data, ui.talhao, ui.tipo, D.safraAtiva].join('|');
const precoAtual = () => {
  const lancado = D.panha.some(p => p.safra === D.safraAtiva && p.data === ui.data && p.talhao === ui.talhao && p.tipo === ui.tipo && !p.especial);
  return lancado ? precoDoDia(D, ui.data, ui.talhao, ui.tipo) : ui.precos[chavePreco()] ?? precoDoDia(D, ui.data, ui.talhao, ui.tipo);
};
const nomeSafra = () => D.safras.find(s => s.id === D.safraAtiva).nome;
const botaoMenu = `<button type="button" class="redondo abre-menu" popovertarget="abas" aria-label="Abrir o menu">${icone(IC.menu)}</button>`;
const topo = (titulo, resto = '', volta = '', sub = [D.config.fazenda, nomeSafra()].filter(Boolean).join(', ')) => `<div class="faixa">${volta ? `<a class="redondo" href="${volta}" aria-label="Voltar">${icone(IC.antes)}</a>` : botaoMenu}<h1>${h(titulo)}<small>${h(sub)}</small></h1></div><div class="resto">${resto}</div>`;
const parte = (titulo, botao = '', texto = '') => `<div class="parte"><div><h2>${h(titulo)}</h2>${texto ? `<p>${h(texto)}</p>` : ''}</div>${botao}</div>`;
const bot = (acao, rot, id = '', classe = 'pequeno') => `<button type="button" class="botao ${classe}" data-acao="${acao}" ${id ? `data-id="${h(id)}"` : ''}>${h(rot)}</button>`;
const redondo = v => real(Math.round(v / 100) * 100).replace(/,00$/, '');   // tabelas estreitas: sem centavos
const vazio = t => `<div class="vazio"><p>${h(t)}</p></div>`;
const linha = (acao, id, titulo, sub, valor, classe = '') => `<button type="button" class="abre lado" data-acao="${acao}" data-id="${h(id)}"><span><strong>${h(titulo)}</strong>${sub ? `<small>${h(sub)}</small>` : ''}</span><span class="num ${classe}">${h(valor)}</span></button>`;

// ---------- Cotação da saca ----------
let cotacao = null; try { cotacao = JSON.parse(localStorage.getItem('panha-cotacao')); } catch { /* começa sem preço */ }
const CAFES = { arabica: 'arábica', conilon: 'conilon' };
const cafe = () => CAFES[D.config.cafe] ? D.config.cafe : 'arabica';
const cotada = () => cotacaoAtual(cotacao, cafe());
// O quadro do Cepea abre num iframe isolado, manda o texto para cá e é fechado. O último preço fica guardado para quando faltar sinal.
// pedida: a pessoa tocou em Atualizar, então não espera as 2 horas e recebe uma resposta na tela.
let quadro = null, pedida = false;
function buscarCotacao(agora = false) {
  if (agora) pedida = true;
  if (quadro || !navigator.onLine || !agora && Date.now() - (cotacao?.vista || 0) < 2 * 3600e3) return;
  quadro = document.createElement('iframe');
  quadro.sandbox = 'allow-scripts'; quadro.src = 'cotacao.html'; quadro.hidden = true; quadro.title = 'Cotação do Cepea';
  document.body.append(quadro);
  const este = quadro; setTimeout(() => { if (quadro === este) semPreco(); }, 20000);
}
function fecharQuadro() { quadro?.remove(); quadro = null; }
function semPreco() { fecharQuadro(); if (pedida) { pedida = false; desenhar(); avisar('O Cepea não respondeu. Tente de novo daqui a pouco.'); } }
addEventListener('message', e => {
  if (!quadro || e.source !== quadro.contentWindow) return;
  const novo = lerQuadro(e.data?.quadroCepea), antes = cotada();
  if (!Object.keys(novo).length) return semPreco();
  fecharQuadro();
  const c = { ...cotacao, vista: Date.now() };
  for (const k in novo) c[k] = juntarCotacao(c[k], novo[k]);
  cotacao = c;
  try { localStorage.setItem('panha-cotacao', JSON.stringify(c)); } catch { /* sem espaço: vale só até fechar */ }
  const c1 = cotada(), pediu = pedida; pedida = false; desenhar();
  if (pediu && c1) avisar(antes && antes.data === c1.data && antes.valor === c1.valor ? `Já é o último preço publicado, de ${data(c1.data)}.` : `Preço atualizado: ${real(c1.valor)}.`);
});
const botaoPreco = () => `<button type="button" class="botao pequeno atualiza" data-acao="atualizar-preco" ${pedida ? 'disabled' : ''}>${pedida ? 'Buscando…' : 'Atualizar'}</button>`;
function faixaCotacao(sacas = 0) {
  const c = cotada(); if (!c) return '';
  const v = c.varia === null ? '' : Math.abs(c.varia) < 0.05 ? `igual a ${data(c.desde)}` : `${c.varia > 0 ? '▲ subiu' : '▼ caiu'} ${num(Math.abs(c.varia), 1)}% desde ${data(c.desde)}`;
  return `<section class="cotacao" aria-label="Cotação do café"><a class="abre-preco" href="#preco"><span>Saca do ${CAFES[cafe()]}</span><b class="preco-saca num">${real(c.valor)}</b><small>Ver gráfico e aviso</small></a>${botaoPreco()}
    <p class="de-onde">${v ? `<b class="${c.varia > 0.05 ? 'entra' : c.varia < -0.05 ? 'deve' : ''}">${v}</b>` : ''}<span>${c.data < somaDias(hoje(), -6) ? 'Preço antigo, de' : 'Preço de'} ${data(c.data)}</span><a href="https://www.cepea.org.br/br/indicador/cafe.aspx" target="_blank" rel="noopener">Fonte: Cepea/Esalq</a></p>
    ${sacas > 0 ? `<p class="vale-hoje">${sacas === 1 ? 'A saca guardada vale' : `As ${sc(sacas)} guardadas valem`} perto de <b class="num">${real(Math.round(sacas * c.valor))}</b>, antes dos descontos.</p>` : ''}</section>`;
}

// ---------- Tela: Preço da saca ----------
const PERIODOS = [[30, '30 dias'], [90, '3 meses'], [365, '1 ano']];
const noPeriodo = () => precosDe(cotacao, cafe()).filter(x => x.data >= somaDias(hoje(), -ui.periodo));
function grafico(l, alvo) {
  const L = 340, A = 190, esq = 50, dir = 14, cima = 12, baixo = 24, v = l.map(x => x.valor), min = Math.min(...v), max = Math.max(...v);
  // O preço desejado só entra se estiver perto; longe demais, achataria a linha.
  const comAlvo = alvo && alvo.valor <= max * 1.15 && alvo.valor >= min * 0.85, e = escala(comAlvo ? Math.min(min, alvo.valor) : min, comAlvo ? Math.max(max, alvo.valor) : max);
  const t0 = Date.parse(l[0].data), t1 = Date.parse(l.at(-1).data), x = d => esq + (Date.parse(d) - t0) / (t1 - t0) * (L - esq - dir), y = n => cima + (e.ate - n) / (e.ate - e.de) * (A - cima - baixo), p = l.map(d => [x(d.data).toFixed(1), y(d.valor).toFixed(1)]);
  return `<svg class="grafico" id="grafico" viewBox="0 0 ${L} ${A}" tabindex="0" role="img" aria-label="Preço da saca de ${data(l[0].data)} a ${data(l.at(-1).data)}: menor ${real(min)}, maior ${real(max)}. Use as setas para ver cada dia.">
    ${e.linhas.map(n => `<line class="grade-g" x1="${esq}" x2="${L - dir}" y1="${y(n)}" y2="${y(n)}"/><text x="${esq - 6}" y="${y(n) + 4}" text-anchor="end">${num(n / 100, 0)}</text>`).join('')}
    ${comAlvo ? `<line class="alvo-g" x1="${esq}" x2="${L - dir}" y1="${y(alvo.valor)}" y2="${y(alvo.valor)}"/><text class="alvo-t" x="${esq + 4}" y="${y(alvo.valor) < 26 ? y(alvo.valor) + 14 : y(alvo.valor) - 5}">Seu preço</text>` : ''}
    <text x="${esq}" y="${A - 6}">${data(l[0].data)}</text><text x="${L - dir}" y="${A - 6}" text-anchor="end">${data(l.at(-1).data)}</text>
    <polyline class="linha-g" points="${p.map(q => q.join()).join(' ')}"/><line class="mira" y1="${cima}" y2="${A - baixo}" x1="${p.at(-1)[0]}" x2="${p.at(-1)[0]}"/><circle class="ponto-g" r="5" cx="${p.at(-1)[0]}" cy="${p.at(-1)[1]}"/></svg>`;
}
let noGrafico = -1;
function mirar(i) {
  const l = noPeriodo(), g = $('#grafico'), d = l[Math.max(0, Math.min(l.length - 1, i))]; if (!g || !d) return;
  noGrafico = l.indexOf(d);
  const [x, y] = g.querySelector('polyline').getAttribute('points').split(' ')[noGrafico].split(','), m = g.querySelector('.mira'), c = g.querySelector('circle');
  m.setAttribute('x1', x); m.setAttribute('x2', x); c.setAttribute('cx', x); c.setAttribute('cy', y);
  $('#lido').innerHTML = `<b class="num">${real(d.valor)}</b> em ${data(d.data)}`;
}
function mirarToque(e) {
  const g = e.target.closest?.('#grafico'); if (!g) return;
  const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 340, xs = g.querySelector('polyline').getAttribute('points').split(' ').map(q => Math.abs(parseFloat(q) - x));
  mirar(xs.indexOf(Math.min(...xs)));
}
$('#tela').addEventListener('pointermove', mirarToque); $('#tela').addEventListener('pointerdown', mirarToque);
$('#tela').addEventListener('keydown', e => { const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (p && e.target.id === 'grafico') { e.preventDefault(); mirar((noGrafico < 0 ? noPeriodo().length - 1 : noGrafico) + p); } });
function telaPreco() {
  const c = cotada(), a = alvoSaca(D, cotacao, cafe()), l = noPeriodo(), todos = precosDe(cotacao, cafe()), v = l.map(x => x.valor); noGrafico = -1;
  $('#topo').innerHTML = topo('Preço da saca', c ? `<p class="valor-topo num">${real(c.valor)}</p><p class="topo-frase">${maiuscula(CAFES[cafe()])}, preço de ${data(c.data)}</p>` : '', '#inicio');
  if (!c) return `${recados()}${vazio(navigator.onLine ? 'Ainda sem preço. Toque em Atualizar para buscar no Cepea.' : 'Sem internet. O preço aparece quando o sinal voltar.')}<div class="botoes solto">${botaoPreco()}</div>`;
  return `${recados()}<div class="botoes solto">${botaoPreco()}</div>${parte('Aviso de preço', bot('alvo', a ? 'Mudar' : 'Criar aviso'))}
    <div class="vazio"><p>${!a ? 'Escreva por quanto você quer vender. Quando a saca chegar nesse preço, o app avisa no Início.' : a.chegou ? `<b class="entra">Chegou no seu preço de ${real(a.valor)}.</b>` : `Seu preço é <b class="num">${real(a.valor)}</b>. Faltam <b class="num">${real(a.falta)}</b>.`}</p></div>
    ${parte('Como o preço andou')}<div class="caixa-g"><div class="par" role="group" aria-label="Período">${PERIODOS.map(([n, r]) => `<button type="button" data-acao="periodo" data-id="${n}" aria-pressed="${ui.periodo === n}">${r}</button>`).join('')}</div>
    ${l.length > 1 ? `<p id="lido"><b class="num">${real(l.at(-1).valor)}</b> em ${data(l.at(-1).data)}</p>${grafico(l, a)}<p class="extremos">Menor <b class="num">${real(Math.min(...v))}</b>, maior <b class="num">${real(Math.max(...v))}</b></p>` : `<p class="sem-g">O gráfico aparece com pelo menos dois preços no período. ${todos.length > 1 ? 'Escolha um período maior.' : 'O app guarda um preço novo a cada dia útil em que for aberto com internet.'}</p>`}</div>
    ${parte('Últimos preços')}<ul class="linhas precos">${todos.slice(-10).reverse().map((x, i, r) => { const dif = r[i + 1] || todos.at(-11), d = dif && i < todos.length - 1 ? x.valor - dif.valor : null; return `<li><span>${data(x.data)}</span><span class="num"><strong>${real(x.valor)}</strong>${d === null ? '' : `<small class="${d > 0 ? 'entra' : d < 0 ? 'deve' : ''}">${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${d ? real(Math.abs(d)) : 'igual'}</small>`}</span></li>`; }).join('')}</ul>
    <p class="nota">Indicador <a href="https://www.cepea.org.br/br/indicador/cafe.aspx" target="_blank" rel="noopener">Cepea/Esalq</a>, publicado em dia útil. É uma referência: o preço da cooperativa pode ser outro.</p>`;
}

// ---------- Previsão de chuva ----------
let clima = guardado('panha-clima'), buscandoClima = false;
const climaDaqui = () => { const l = D.config.local; return l && clima?.lat === l.lat && clima?.lon === l.lon ? clima.dias.filter(d => d.data >= hoje()) : []; };
async function buscarClima() {
  const l = D.config.local;
  if (!l || !navigator.onLine || buscandoClima || climaDaqui().length && Date.now() - clima.vista < 3 * 3600e3) return;
  buscandoClima = true;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=America%2FSao_Paulo&forecast_days=7`);
    const dias = r.ok ? lerClima(await r.json()) : [];
    if (dias.length) { clima = { lat: l.lat, lon: l.lon, vista: Date.now(), dias }; guardar('panha-clima', clima); desenhar(); }
  } catch { /* sem sinal: fica a última */ } finally { buscandoClima = false; }
}
const TEMPO = c => c <= 1 ? ['Sol', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'] : c <= 48 ? ['Nublado', 'M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8z'] : c >= 51 && c <= 57 ? ['Chuvisco', 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8zM8 18v.5M12 20v.5M16 18v.5'] : c >= 95 ? ['Trovoada', 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8M13 11l-3 5h4l-3 5'] : ['Chuva', 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8zM8 17l-1 3M13 17l-1 3M18 17l-1 3'];
const nomeDia = (d, longo) => d === hoje() ? 'Hoje' : d === somaDias(hoje(), 1) ? 'Amanhã' : maiuscula(comoData(d).toLocaleDateString('pt-BR', { weekday: longo ? 'long' : 'short' }).replace('.', ''));
const iconeTempo = d => icone(TEMPO(d.codigo)[1], `role="img" aria-label="${TEMPO(d.codigo)[0]}"`).replace('aria-hidden="true" ', '');
const fonteClima = '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Fonte: Open-Meteo</a>';
function dicaClima(dias) {
  const chove = dias.find(vaiChover); if (!chove) return `Sem chuva forte prevista até ${data(dias.at(-1).data)}.`;
  const logo = chove.data <= somaDias(hoje(), 1), secando = D.secagens.some(s => !s.fim);
  return `Chuva provável ${logo ? nomeDia(chove.data).toLowerCase() : 'em ' + data(chove.data)}, perto de ${num(chove.mm, 0)} mm.${logo ? ' Evite passar remédio de folha.' : ''}${secando ? ' Prepare para cobrir o café do terreiro.' : ''}`;
}
function faixaClima() {
  if (!D.config.local) return `<div class="vazio clima-vazio"><p>Veja a previsão de chuva da lavoura aqui.</p>${bot('cidade', 'Escolher cidade')}</div>`;
  const dias = climaDaqui().slice(0, 5); if (!dias.length) return '';
  return `<section class="clima" aria-label="Previsão do tempo"><div class="clima-cab"><a class="clima-abre" href="#clima">${h(D.config.local.nome)}</a>${fonteClima}</div>
    <ul>${dias.map(d => `<li class="${vaiChover(d) ? 'chove' : ''}"><span>${nomeDia(d.data)}</span>${iconeTempo(d)}<b class="num">${num(d.chance, 0)}%</b><small class="num">${num(d.mm, 0)} mm</small><small class="num">${num(d.max, 0)}°</small></li>`).join('')}</ul><p>${h(dicaClima(dias))}</p></section>`;
}

// ---------- Tela: Clima ----------
function telaClima() {
  const l = D.config.local, dias = climaDaqui(), d0 = dias[0], agora = d0?.data === hoje();
  $('#topo').innerHTML = topo('Clima', d0 ? `<p class="grande num">${num(d0.chance, 0)}%<small>chance de chuva ${agora ? 'hoje' : 'em ' + data(d0.data)}</small></p><p class="topo-frase">${TEMPO(d0.codigo)[0]}, de ${num(d0.min, 0)}° a ${num(d0.max, 0)}°</p>` : '');
  if (!l) return `${recados()}<div class="vazio"><p>Escolha a cidade da lavoura para ver a chuva dos próximos 7 dias.</p><div class="botoes">${bot('cidade', 'Escolher cidade', '', 'cheio')}</div></div>`;
  return `${recados()}${parte(l.nome, bot('cidade', 'Mudar'), dias.length ? `Atualizado em ${new Date(clima.vista).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : '')}
    ${dias.length ? `<div class="clima"><p>${h(dicaClima(dias))}</p></div><ul class="linhas clima-dias">${dias.map(d => `<li class="${vaiChover(d) ? 'chove' : ''}">${iconeTempo(d)}<span><strong>${nomeDia(d.data, true)}, ${data(d.data)}</strong><small>${TEMPO(d.codigo)[0]}, de ${num(d.min, 0)}° a ${num(d.max, 0)}°</small></span><span class="num"><strong>${num(d.chance, 0)}%</strong><small>${num(d.mm, 0)} mm</small></span></li>`).join('')}</ul><p class="nota">A porcentagem é a chance de chover, e os milímetros são a chuva esperada no dia. ${fonteClima}</p>`
    : `<div class="vazio"><p>${navigator.onLine ? 'Buscando a previsão. Se demorar, tente de novo.' : 'Sem internet. A previsão aparece quando o sinal voltar.'}</p><div class="botoes">${bot('ver-clima', 'Tentar de novo')}</div></div>`}`;
}

// ---------- Tela: Panha do dia ----------
function telaPanha() {
  // Cada dia abre no talhão onde a panha estava.
  const quando = ui.data + D.safraAtiva;
  if (ui.abriu !== quando || !talhao(ui.talhao)) {
    const feitos = daSafra(D, 'panha').filter(p => p.data <= ui.data).sort((a, b) => a.data.localeCompare(b.data)), ult = feitos.at(-1);
    ui.abriu = quando;
    if (ult && talhao(ult.talhao)) ui.talhao = ult.talhao; else if (!talhao(ui.talhao)) ui.talhao = D.talhoes[0].id;
  }
  const doDia = daSafra(D, 'panha').filter(p => p.data === ui.data), tot = totalPanha(doDia), litros = litrosDe(doDia);
  $('#topo').innerHTML = topo('Panha do dia', `
    <div class="dia"><button type="button" class="redondo" data-acao="dia" data-id="-1" aria-label="Dia anterior">${icone(IC.antes)}</button>
      <label>${h(dataLonga(ui.data))}<input type="date" id="qual-dia" value="${ui.data}" max="${hoje()}" aria-label="Escolher o dia"></label>
      <button type="button" class="redondo" data-acao="dia" data-id="1" aria-label="Dia seguinte" ${ui.data >= hoje() ? 'disabled' : ''}>${icone(IC.depois)}</button></div>
    <div class="conta-dia"><p class="grande num">${num(tot.medidas)}<small>${h(tot.medidas === 1 ? D.config.medida : plural(D.config.medida))}</small></p>
      <dl><dt>Litros</dt><dd class="num">${num(litros)}</dd><dt>Em sacas</dt><dd class="num">${sc(arred(litros / D.config.litrosSaca, 1))}</dd><dt>Panha</dt><dd class="num">${real(tot.valor)}</dd></dl></div>`);
  const ativos = D.pessoas.filter(p => p.ativo || doDia.some(x => x.pessoa === p.id)).sort((a, b) => (a.modo === 'diaria') - (b.modo === 'diaria') || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!ativos.length) return `${recados()}<div class="vazio"><p>Cadastre quem vai panhar. Depois é só tocar no + a cada ${h(D.config.medida)} medido.</p><div class="botoes">${bot('pessoa', 'Cadastrar panhador', '', 'cheio')}${D.panha.length || D.compras.length || D.despesas.length ? '' : bot('exemplo', 'Ver com dados de exemplo', '', '')}</div></div>`;
  return `${recados()}${avisoCarencia(carencias(D, ui.data).filter(c => c.talhao === ui.talhao))}<div class="onde"><select id="qual-talhao" aria-label="Talhão">${D.talhoes.map(t => `<option value="${h(t.id)}" ${t.id === ui.talhao ? 'selected' : ''}>${h(t.nome)}</option>`).join('')}</select>
      <div class="par" role="group" aria-label="Onde o café foi colhido">${['pano', 'chao'].map(t => `<button type="button" data-acao="tipo" data-id="${t}" aria-pressed="${ui.tipo === t}">${TIPOS[t]}</button>`).join('')}</div>
      <button type="button" class="preco" data-acao="preco"><span>Preço do ${h(D.config.medida)} <b class="num">${precoAtual() ? real(precoAtual()) : 'sem preço'}</b></span><span>Mudar</span></button></div>
    <ul class="linhas">${ativos.map(p => linhaPanhador(p, doDia.filter(x => x.pessoa === p.id))).join('')}</ul>
    <div class="botoes solto">${bot('pessoa', 'Cadastrar panhador', '', '')}${doDia.length ? bot('compartilhar-dia', 'Enviar resumo do dia', '', '') : ''}</div>`;
}
function linhaPanhador(p, meus) {
  const aqui = meus.filter(x => x.talhao === ui.talhao && x.tipo === ui.tipo), qtd = arred(soma(aqui, x => x.qtd));
  const fora = arred(soma(meus.filter(x => ehMedida(x) && !aqui.includes(x)), x => x.qtd)), dias = arred(soma(meus.filter(x => !ehMedida(x)), x => x.qtd));
  const extra = [fora && `mais ${num(fora)} em outro lugar`, dias && p.modo !== 'diaria' && `${num(dias)} diária`].filter(Boolean).join(', ');
  const ganho = `<span class="num ganho">${real(soma(meus, valorPanha))}</span>`, cab = `<strong>${h(p.nome)}</strong>`;
  if (p.modo === 'diaria') return `<li class="panhador diarista"><button type="button" class="abre" data-acao="lancar" data-id="${h(p.id)}">${cab}<small>${dias ? `${num(dias)} diária` : 'Diarista, sem marcação'}${qtd + fora ? ` e ${medida(qtd + fora)}` : ''}</small>${dias || qtd + fora ? ganho : ''}</button>
    <button type="button" class="meia ${dias === 0.5 ? 'dia-ok' : ''}" data-acao="diaria" data-id="${h(p.id)}" data-qtd="0.5" aria-pressed="${dias === 0.5}" aria-label="Meio dia de ${h(p.nome)}">Meio</button>
    <button type="button" class="mais ${dias === 1 ? 'dia-ok' : ''}" data-acao="diaria" data-id="${h(p.id)}" data-qtd="1" aria-pressed="${dias === 1}" aria-label="Dia inteiro de ${h(p.nome)}">Dia</button></li>`;
  return `<li class="panhador"><button type="button" class="abre" data-acao="lancar" data-id="${h(p.id)}" aria-label="${h(p.nome)}, ${h(medida(qtd))}. Corrigir">${cab}
      <span class="riscos">${qtd ? `<b class="num">${num(qtd)}</b>${riscos(qtd)}` : extra ? '' : 'Nenhum ainda'}${extra ? `<span>${h(extra)}</span>` : ''}</span>${qtd || extra ? ganho : ''}</button>
    ${qtd ? `<button type="button" class="meia menos" data-acao="tira" data-id="${h(p.id)}" aria-label="Tirar um ${h(D.config.medida)} de ${h(p.nome)}">−1</button>` : ''}
    <button type="button" class="meia" data-acao="soma" data-id="${h(p.id)}" data-qtd="0.5" aria-label="Somar meio ${h(D.config.medida)} para ${h(p.nome)}">+½</button>
    <button type="button" class="mais" data-acao="soma" data-id="${h(p.id)}" data-qtd="1" aria-label="Somar um ${h(D.config.medida)} para ${h(p.nome)}">+1</button></li>`;
}
const avisoCarencia = l => l.length ? `<div class="recado"><span>${l.map(c => h(`${c.produto} passado em ${data(c.desde)} no talhão ${talhao(c.talhao)?.nome || ''}. Pela carência, colher só a partir de ${data(c.ate)}.`)).join('<br>')}</span></div>` : '';
function recados() {
  if (D.exemplo) return `<div class="recado"><span>Estes são dados de exemplo.</span>${bot('zerar', 'Começar o meu')}</div>`;
  if (sinc && !sessao) return `<div class="recado"><span>Entre de novo para o caderno da família voltar a juntar.</span>${bot('entrar', 'Entrar')}</div>`;
  if (ligado() && Date.now() - sinc.vista < 7 * 864e5) return '';
  const passou = D.ultimaCopia ? D.ultimaCopia < somaDias(hoje(), -7) : D.panha.some(p => p.data < somaDias(hoje(), -7));
  return passou ? `<div class="recado"><span>O caderno só existe neste aparelho. Guarde uma cópia fora dele.</span>${bot('copia', temEnvio() ? 'Enviar cópia' : 'Fazer cópia')}</div>` : '';
}

const resumoOutra = x => [x.pagar.length && 'falta pagar', x.receber.length && `falta receber ${real(soma(x.receber, y => y.valor))}`, x.sacas && `${sc(x.sacas)} ${x.sacas === 1 ? 'guardada' : 'guardadas'}`].filter(Boolean).map((t, i) => i ? t : maiuscula(t)).join(', ');

// ---------- Tela: Início ----------
function telaInicio() {
  const panha = daSafra(D, 'panha'), dia = panha.map(p => p.data).filter(d => d <= hoje()).sort().at(-1), doDia = panha.filter(p => p.data === dia), tot = totalPanha(doDia);
  const c = resumoContas(D), s = resumoSacas(D), pend = pendencias(D), alvo = alvoSaca(D, cotacao, cafe()), breve = somaDias(hoje(), 7), outras = deOutrasSafras(D), agora = dia === hoje();
  const m = tot.medidas || !dia ? [tot.medidas, tot.medidas === 1 ? D.config.medida : plural(D.config.medida)] : [tot.diarias, tot.diarias === 1 ? 'diária' : 'diárias'];
  $('#topo').innerHTML = topo(D.config.fazenda || 'Caderno da Panha', `
    <p class="topo-frase" style="margin-top:14px">${!dia ? 'A panha ainda não começou' : agora ? 'Panha de hoje' : `Última panha, ${data(dia)}`}</p>
    <p class="grande num">${num(m[0])}<small>${h(m[1])}</small></p>${m[0] && tot.medidas ? `<div class="riscos no-topo">${riscos(tot.medidas)}</div>` : ''}
    <a class="botao anotar" href="#panha" data-acao="hoje">Anotar a panha de hoje</a>`, '', nomeSafra());
  const avisos = [
    ...(alvo?.chegou ? [{ href: '#preco', t: 'A saca chegou no seu preço', s: `Você queria ${real(alvo.valor)}`, v: real(cotada().valor), k: 'entra' }] : []),
    ...D.pessoas.filter(p => acertoAtrasado(D, p.id)).map(p => ({ href: '#gente/' + p.id, t: `Pagamento atrasado de ${p.nome}`, s: 'Serviço do mês passado', v: real(Math.max(0, saldoTotal(D, p.id))) })),
    ...outras.map(x => ({ href: '#contas', t: `Ficou da ${x.safra.nome}`, s: resumoOutra(x), v: x.pagar.length ? real(soma(x.pagar, y => y.valor)) : '' })),
    ...[...pend.pagar, ...outras.flatMap(x => x.pagar)].filter(x => x.vence && x.vence <= breve).map(x => ({ href: '#contas', t: x.desc, s: `${x.vence < hoje() ? 'Venceu' : 'Vence'} em ${data(x.vence)}`, v: real(x.valor) })),
    ...D.secagens.filter(x => !x.fim).map(x => ({ x, e: estadoSecagem(x) })).filter(({ e }) => e.seco || e.medir).map(({ x, e }) => ({ href: '#sacas', t: e.seco ? `${x.nome} já secou` : `Medir a umidade de ${x.nome}`, s: e.seco ? 'Pode recolher e descansar na tulha' : `${e.dias} dias secando`, v: e.ult ? num(e.ult.umidade, 1) + '%' : '', k: e.seco ? 'entra' : '' })),
    ...carencias(D).map(x => ({ href: '#adubo', t: `Não colher em ${talhao(x.talhao)?.nome || 'um talhão'}`, s: `Carência de ${x.produto}`, v: `até ${data(x.ate)}` }))];
  return `${recados()}${faixaCotacao(arred(Math.max(0, s.guardadas) + soma(outras, x => x.sacas)))}${faixaClima()}
    ${D.pessoas.length ? '' : `<div class="vazio"><p>Comece cadastrando quem vai panhar. O preço do ${h(D.config.medida)} você coloca na primeira anotação.</p><div class="botoes">${bot('pessoa', 'Cadastrar panhador', '', 'cheio')}${D.compras.length || D.despesas.length ? '' : bot('exemplo', 'Ver com dados de exemplo', '', '')}</div></div>`}
    ${avisos.length ? parte('Precisa de atenção') + `<ul class="linhas">${avisos.map(a => `<li><a class="abre lado" href="${h(a.href)}"><span><strong>${h(a.t)}</strong><small>${h(a.s)}</small></span><span class="num ${a.k ?? 'deve'}">${h(a.v)}</span></a></li>`).join('')}</ul>` : ''}
    ${parte('Anotar')}<div class="atalhos">${[['compra', 'Compra de adubo', IC.adubo], ['remedio', 'Compra de remédio', IC.remedio], ['escolher-acerto', 'Acerto com panhador', IC.gente], ['escolher-vale', 'Vale', IC.vale], ['despesa', 'Despesa', IC.contas], ['venda', 'Venda de café', IC.sacas]].map(([a, t, i]) => `<button type="button" data-acao="${a}">${icone(i)}<span>${t}</span></button>`).join('')}</div>
    ${parte('A safra até agora')}<ul class="linhas">${[['#sacas', 'Café colhido', `${num(s.litros, 0)} litros`, `${sc(s.estimadas)} estimadas`], ['#sacas', 'Sacas guardadas', `${num(s.vendidas, 1)} já vendidas${outras.some(x => x.sacas) ? `, contando outra safra` : ''}`, num(s.guardadas + soma(outras, x => x.sacas), 1)], ['#gente', 'A acertar com o pessoal', '', real(soma(D.pessoas, p => Math.max(0, saldoTotal(D, p.id))))], ['#adubo', 'Adubo e remédios', 'comprados na safra', real(soma(daSafra(D, 'compras').filter(x => !x.cotacao), totalCompra))], ['#contas', c.resultado < 0 ? 'Falta para a safra se pagar' : 'Sobra da safra', 'contando o que falta pagar e receber', real(Math.abs(c.resultado)), c.resultado < 0 ? 'deve' : 'entra']].map(([u, t, sub, v, k = '']) => `<li><a class="abre lado" href="${u}"><span><strong>${h(t)}</strong>${sub ? `<small>${h(sub)}</small>` : ''}</span><span class="num ${k}">${h(v)}</span></a></li>`).join('')}</ul>`;
}

// ---------- Tela: Panhadores ----------
function telaGente() {
  const contas = D.pessoas.map(p => ({ p, c: { ...contaDaPessoa(D, p.id), saldo: saldoTotal(D, p.id) }, de: contasDeOutras(D, p.id), tarde: acertoAtrasado(D, p.id) })), total = soma(contas, x => Math.max(0, x.c.saldo));
  $('#topo').innerHTML = topo('Pessoal da panha', `<p class="valor-topo num">${real(total)}</p><p class="topo-frase">a acertar com os panhadores</p>`);
  const lista = (xs) => `<ul class="linhas">${xs.map(({ p, c, de, tarde }) => `<li><a class="abre lado" href="#gente/${h(p.id)}"><span><strong>${h(p.nome)}</strong><small>${h(p.modo === 'diaria' ? 'Diarista' : 'Por ' + D.config.medida)}${c.panha.length ? `, ${c.dias} ${c.dias === 1 ? 'dia' : 'dias'} em aberto` : ''}${de.map(x => `, ${real(x.c.saldo)} da ${h(x.safra.nome)}`).join('')}</small>${tarde ? '<span class="selo">Pagamento atrasado</span>' : ''}</span><span class="num ${c.saldo < 0 ? 'deve' : ''}">${real(c.saldo)}</span></a></li>`).join('')}</ul>`;
  const ord = contas.sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR')), sim = ord.filter(x => x.p.ativo), nao = ord.filter(x => !x.p.ativo);
  return `${recados()}<div class="botoes solto">${bot('pessoa', 'Cadastrar panhador', '', 'cheio')}</div>${sim.length ? lista(sim) : vazio('Nenhum panhador cadastrado ainda.')}
    ${contas.some(x => x.c.saldo < 0) ? '<p class="nota">Valor negativo é vale que passou do que a pessoa já ganhou.</p>' : ''}
    ${nao.length ? parte('Não estão mais na panha') + lista(nao) : ''}`;
}
function telaPessoa(id) {
  const p = pessoa(id); if (!p) { location.hash = '#gente'; return ''; }
  const c = contaDaPessoa(D, id), outras = contasDeOutras(D, id), semanas = semanasAbertas(D, id).reverse(), geral = saldoTotal(D, id), tudo = daSafra(D, 'panha').filter(x => x.pessoa === id), tot = totalPanha(tudo), diasT = new Set(tudo.map(x => x.data)).size;
  $('#topo').innerHTML = topo(p.nome, `<p class="valor-topo num">${real(geral)}</p><p class="topo-frase">${geral < 0 ? 'adiantado além do que ganhou' : outras.length ? 'a receber, contando outra safra' : semanas.length > 1 ? `a receber, em ${semanas.length} semanas` : 'a receber no próximo acerto'}</p>
    <dl class="topo-dl"><dt>Na safra</dt><dd class="num">${medida(tot.medidas)}${tot.diarias ? ` e ${num(tot.diarias)} diárias` : ''}</dd><dt>Ganhou</dt><dd class="num">${real(tot.valor)}</dd>${diasT && tot.medidas ? `<dt>Média por dia</dt><dd class="num">${medida(arred(tot.medidas / Math.max(1, new Set(tudo.filter(ehMedida).map(x => x.data)).size), 1))}</dd>` : ''}</dl>`, '#gente');
  const acertos = daSafra(D, 'acertos').filter(a => a.pessoa === id).reverse();
  return `${acertoAtrasado(D, id) ? '<div class="recado"><span>Há serviço do mês passado sem pagar. O prazo é o quinto dia útil do mês seguinte.</span></div>' : ''}
    <div class="botoes solto">${bot('acerto', 'Fazer acerto', id, 'cheio')}${bot('vale', 'Dar vale', id, '')}${bot('pessoa', 'Editar cadastro', id, '')}${pagamentos(D, '', id).length ? `<a class="botao" href="#recibos/${h(id)}">Recibos</a>` : ''}${p.fone ? `<a class="botao" href="tel:${h(p.fone.replace(/[^\d+]/g, ''))}">Ligar</a>` : ''}</div>
    ${outras.map(({ safra: s, c: o }) => parte(`Ficou da ${s.nome}`) + `<ul class="linhas"><li><span class="abre lado"><span><strong>${o.saldo < 0 ? 'Vale a descontar' : 'Falta pagar'}</strong>${o.dias ? `<small>${o.dias} ${o.dias === 1 ? 'dia' : 'dias'} de serviço</small>` : ''}</span><span class="num ${o.saldo < 0 ? 'deve' : ''}">${real(Math.abs(o.saldo))}</span></span>${o.panha.length || o.saldo > 0 ? bot('acerto', 'Acertar', `${id}|${s.id}`) : bot('trazer-vale', 'Descontar agora', `${id}|${s.id}`)}</li></ul>`).join('')}
    ${semanas.length ? semanas.map(s => parte(`Semana de ${data(s.de)} a ${data(s.ate)}`, bot('acerto', 'Acertar', `${id}|${D.safraAtiva}|${s.de}`), `${real(s.bruto)} de serviço`) + `<ul class="linhas">${[...new Set(s.panha.map(x => x.data))].sort().reverse().map(d => { const x = c.panha.filter(y => y.data === d); return `<li>${linha('ir-dia', d, dataLonga(d), x.map(y => `${y.tipo === 'diaria' ? num(y.qtd) + ' diária' : medida(y.qtd) + ' a ' + real(y.preco)}, ${talhao(y.talhao)?.nome || ''}`).join('; '), real(soma(x, valorPanha)))}</li>`; }).join('')}</ul>`).join('') : parte('Serviço em aberto') + vazio(acertos.length ? 'Nenhum serviço novo depois do último acerto.' : 'Nenhum serviço anotado ainda.')}
    ${c.vales.some(v => v.valor < 0) ? parte('Ficou do acerto anterior') + `<ul class="linhas">${c.vales.filter(v => v.valor < 0).map(v => `<li><span class="abre lado"><span><strong>Falta pagar</strong><small>${data(v.data)}</small></span><span class="num">${real(-v.valor)}</span></span></li>`).join('')}</ul>` : ''}
    ${c.vales.some(v => v.valor > 0) ? parte('Vales a descontar') + `<ul class="linhas">${c.vales.filter(v => v.valor > 0).map(v => `<li>${linha('editar-vale', v.id, VALES[v.tipo], [data(v.data), v.tipo === 'dinheiro' && v.forma].filter(Boolean).join(', '), '− ' + real(v.valor), 'deve')}</li>`).join('')}</ul>` : ''}
    ${acertos.length ? parte('Acertos feitos') + `<ul class="linhas">${acertos.map(a => `<li>${linha('recibo', a.id, data(a.data), `${a.de ? `Semana de ${data(a.de)} a` : 'Serviço até'} ${data(a.ate)}${a.forma ? ', ' + a.forma : ''}`, real(a.liquido))}</li>`).join('')}</ul>` : ''}`;
}

// ---------- Tela: Recibos ----------
const anosPagos = () => [...new Set([...pagamentos(D).map(x => x.data.slice(0, 4)), hoje().slice(0, 4)])].sort().reverse();
const anoRecibos = () => { const a = anosPagos(); return a.includes(ui.ano) ? ui.ano : a.find(x => pagamentos(D, x).length) || a[0]; };
const linhaPago = x => `<li>${linha(x.tipo === 'vale' ? 'recibo-vale' : 'recibo', x.id, `${data(x.data)}, ${x.tipo === 'vale' ? 'adiantamento' : 'recibo ' + x.num}`, [x.de && `semana de ${data(x.de)} a ${data(x.ate)}`, x.forma, x.assinado ? 'assinado' : 'falta assinar'].filter(Boolean).join(', '), real(x.valor))}</li>`;
function telaRecibos(id) {
  const ano = anoRecibos(), p = id && pessoa(id), l = pagamentos(D, ano, id), total = soma(l, x => x.valor), semAss = l.filter(x => !x.assinado).length;
  if (id && !p) { location.hash = '#recibos'; return ''; }
  $('#topo').innerHTML = topo(p ? p.nome : 'Recibos', `<p class="valor-topo num">${real(total)}</p><p class="topo-frase">${p ? 'recebeu' : 'pagos aos panhadores'} em ${ano}${semAss ? `, ${semAss} sem assinar` : ''}</p>`, p ? '#recibos' : '');
  const falta = p ? faltaNoRecibo(D, p) : faltaProdutor(D), anos = anosPagos();
  const aviso = falta.length && !D.exemplo ? `<div class="recado"><span>Para o recibo valer na declaração, falta preencher ${h(falta.join(', ').replace(/, ([^,]*)$/, ' e $1'))}.</span>${faltaProdutor(D).length ? bot('dados-recibo', 'Preencher') : bot('pessoa', 'Preencher', id)}</div>` : '';
  const botoes = l.length ? `<div class="botoes solto">${bot('relatorio', 'Relatório em PDF', id, 'cheio')}${bot('planilha-recibos', 'Planilha', id, '')}</div>` : '';
  const escolha = anos.length > 1 ? `<div class="onde"><select id="ano-recibos" aria-label="Ano" style="grid-column:1/-1">${anos.map(a => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></div>` : '';
  if (p) return `${recados()}${aviso}${escolha}${botoes}${l.length ? `<ul class="linhas">${[...l].reverse().map(linhaPago).join('')}</ul>` : vazio(`Nenhum pagamento em ${ano}.`)}`;
  const gente = emOrdem(D.pessoas).map(q => ({ q, x: l.filter(y => y.pessoa === q.id) })).filter(y => y.x.length);
  return `${recados()}${aviso}${escolha}${botoes}${gente.length ? `${parte('Por panhador')}<ul class="linhas">${gente.map(({ q, x }) => `<li><a class="abre lado" href="#recibos/${h(q.id)}"><span><strong>${h(q.nome)}</strong><small>${x.length} ${x.length === 1 ? 'pagamento' : 'pagamentos'}</small>${lerCpf(q.cpf) ? '' : '<span class="selo">Falta o CPF</span>'}</span><span class="num">${real(soma(x, y => y.valor))}</span></a></li>`).join('')}</ul>
    ${parte('Todos os recibos')}<ul class="linhas">${[...l].reverse().map(x => linhaPago(x).replace('<strong>', `<strong>${h(pessoa(x.pessoa)?.nome || 'Panhador')}, `)).join('')}</ul>` : vazio(`Nenhum pagamento em ${ano}. Os recibos aparecem aqui quando você faz um acerto ou dá um vale.`)}
    ${parte('Para valer na declaração', bot('dados-recibo', 'Seus dados'))}<div class="vazio"><ul class="regras"><li>Imprima, peça para a pessoa assinar e guarde o papel.</li><li>O recibo precisa mostrar quem recebeu, o valor, a data e para que foi o pagamento.</li><li>Guarde por pelo menos 5 anos depois de declarar, com o comprovante do Pix quando houver.</li><li>Para empregado, o recibo não substitui o registro no eSocial, o INSS e o FGTS.</li></ul></div>
    <p class="nota">Baseado no <a href="https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/arquivos/irpf-atividade-rural.pdf" target="_blank" rel="noopener">manual da atividade rural da Receita</a>. Confirme o seu caso com o contador.</p>`;
}
$('#tela').addEventListener('change', e => { if (e.target.id === 'ano-recibos') { ui.ano = e.target.value; desenhar(); } });

// ---------- Tela: Sacas ----------
function telaSacas() {
  const r = resumoSacas(D), outras = deOutrasSafras(D).filter(x => x.sacas), lotes = [...daSafra(D, 'lotes')].sort((a, b) => b.data.localeCompare(a.data)), vendas = [...daSafra(D, 'vendas')].sort((a, b) => b.data.localeCompare(a.data));
  $('#topo').innerHTML = topo('Sacas', `<p class="grande num" style="margin-top:12px">${num(r.guardadas, 1)}<small>${r.guardadas === 1 ? 'saca guardada' : 'sacas guardadas'}</small></p>
    <p class="topo-frase">${r.rendimento ? `Cada saca de 60 kg está saindo com ${num(r.rendimento)} litros da roça` : `Estimativa de ${num(D.config.litrosSaca)} litros da roça por saca de 60 kg`}</p>`);
  const secando = D.secagens.filter(x => !x.fim);
  const tal = D.talhoes.map(t => ({ t, r: resumoTalhao(D, t.id) })).filter(x => x.r.litros || x.r.panha || x.r.adubo);
  return `${recados()}${faixaCotacao(arred(Math.max(0, r.guardadas) + soma(outras, x => x.sacas)))}${outras.map(x => `<div class="recado"><span>Mais ${sc(x.sacas)} ${x.sacas === 1 ? 'guardada' : 'guardadas'} da ${h(x.safra.nome)}.</span>${bot('venda-outra', 'Vender', x.safra.id)}</div>`).join('')}<ol class="caminho" style="margin:0;padding-left:0;list-style:none"><li><b class="num">${num(r.litros, 0)}</b><span>litros colhidos</span></li><li><b class="num">${num(r.estimadas, 1)}</b><span>sacas estimadas</span></li><li><b class="num">${num(r.prontas, 1)}</b><span>sacas prontas</span></li><li><b class="num">${num(r.vendidas, 1)}</b><span>sacas vendidas</span></li></ol>
    ${r.guardadas < 0 ? '<div class="recado"><span>Há mais sacas vendidas do que prontas. Confira os lotes.</span></div>' : ''}
    ${parte('Secando', bot('secagem', 'Pôr para secar'), `O ponto é perto de ${UMIDADE_SECO}% de umidade`)}${secando.length ? `<ul class="linhas">${secando.map(x => { const e = estadoSecagem(x); return `<li>${linha('secagem', x.id, x.nome, [`${x.onde}, ${e.dias} ${e.dias === 1 ? 'dia' : 'dias'}`, x.litros && `${num(x.litros)} litros`, e.ult && `medido em ${data(e.ult.data)}`].filter(Boolean).join(', '), e.ult ? num(e.ult.umidade, 1) + '%' : 'sem medir', e.seco ? 'entra' : '')}${e.seco ? bot('secou', 'Virou lote', x.id) : bot('medir', 'Medir', x.id)}</li>`; }).join('')}</ul>` : vazio('Nenhum café secando agora.')}
    ${parte('Lotes prontos', bot('lote', 'Novo lote'), 'Café já seco e beneficiado')}${lotes.length ? `<ul class="linhas">${lotes.map(l => `<li>${linha('lote', l.id, l.nome || 'Lote', [data(l.data), talhao(l.talhao)?.nome, l.bebida && 'bebida ' + l.bebida.toLowerCase(), l.local].filter(Boolean).join(', '), sc(l.sacas))}</li>`).join('')}</ul>` : vazio('Quando o café voltar da máquina, anote aqui quantas sacas de 60 kg deu.')}
    ${parte('Vendas', bot('venda', 'Nova venda'), r.precoMedio ? `Preço médio de ${real(r.precoMedio)} por saca` : '')}${vendas.length ? `<ul class="linhas">${vendas.map(v => `<li>${linha('venda', v.id, `${sc(v.sacas)}${v.comprador ? ' para ' + v.comprador : ''}`, `${data(v.data)}, ${real(v.preco)} a saca, ${v.pago ? 'recebida' : 'a receber'}`, real(liquidoVenda(v)), v.pago ? 'entra' : '')}</li>`).join('')}</ul>` : vazio('Nenhuma venda nesta safra.')}
    ${tal.length ? parte('Por talhão', '', 'Sacas estimadas pelos litros colhidos') + `<div class="tabela" tabindex="0" role="region" aria-label="Produção por talhão"><table><thead><tr><th>Talhão</th><th>Sacas</th><th>Por ha</th><th>Panha</th><th>Adubo</th></tr></thead><tbody>${tal.map(({ t, r }) => `<tr><td>${h(t.nome)}<small>${medida(r.medidas)}</small></td><td class="num">${num(r.sacas, 1)}</td><td class="num">${r.porHa ? num(r.porHa, 1) : 'sem área'}</td><td class="num">${redondo(r.panha)}</td><td class="num">${redondo(r.adubo)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

// ---------- Tela: Adubo ----------
function telaAdubo() {
  const compras = [...daSafra(D, 'compras')].sort((a, b) => b.data.localeCompare(a.data)), feitas = compras.filter(c => !c.cotacao), usos = [...daSafra(D, 'aplicacoes')].sort((a, b) => b.data.localeCompare(a.data));
  const total = soma(feitas, totalCompra), kg = soma(feitas.filter(c => !emLitro(produto(c.produto))), c => kgCompra(D, c)), litros = soma(feitas.filter(c => emLitro(produto(c.produto))), c => kgCompra(D, c));
  $('#topo').innerHTML = topo('Adubo e remédios', `<p class="valor-topo num">${real(total)}</p><p class="topo-frase">comprados nesta safra${kg ? `, ${num(kg, 0)} kg` : ''}${litros ? ` e ${num(litros)} litros` : ''}</p>`);
  const guardado = D.produtos.map(p => ({ p, e: estoque(D, p.id) })).filter(x => x.e.comprado || x.e.usado);
  const comp = compras.filter(c => precoKg(D, c) && !ehRemedio(produto(c.produto))).map(c => ({ c, p: produto(c.produto), kg: precoKg(D, c), nut: precoNutriente(D, c) })).sort((a, b) => (a.nut || Infinity) - (b.nut || Infinity) || a.kg - b.kg);
  const rem = compras.filter(c => precoKg(D, c) && ehRemedio(produto(c.produto))).map(c => ({ c, p: produto(c.produto), kg: precoKg(D, c) })).filter((x, i, l) => l.filter(y => y.p === x.p).length > 1).sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR') || a.kg - b.kg);
  const melhor = comp.filter(x => x.nut).length > 1 ? comp[0].c.id : '';
  return `${recados()}<div class="botoes solto">${bot('compra', 'Anotar compra', '', 'cheio')}${bot('cotacao', 'Anotar cotação', '', '')}${bot('remedio', 'Remédio novo', '', '')}</div>
    ${parte('Guardado no barracão', D.produtos.length ? bot('aplicar', 'Usei na lavoura') : '')}${guardado.length ? `<ul class="linhas">${guardado.map(({ p, e }) => `<li>${linha('produto', p.id, p.nome, `${p.tipo}. Comprou ${un(e.comprado, p)}, usou ${num(e.usado)}`, un(e.saldo, p), e.saldo < 0 ? 'deve' : '')}</li>`).join('')}</ul>` : vazio('Anote a primeira compra e o estoque aparece aqui.')}
    ${comp.length > 1 ? parte('Comparar preços', '', 'Já com o frete. O nutriente é a soma de N, P e K.') + `<div class="tabela" tabindex="0" role="region" aria-label="Comparação de preços"><table><thead><tr><th>Produto</th><th>Kg</th><th>Kg nutriente</th></tr></thead><tbody>${comp.map(x => `<tr><td>${h(x.p.nome)} ${x.c.id === melhor ? '<span class="selo">Mais barato</span>' : ''}<small>${h([x.c.fornecedor, x.c.cotacao ? 'cotação' : 'comprado', data(x.c.data)].filter(Boolean).join(', '))}</small></td><td class="num">${real(x.kg)}</td><td class="num">${x.nut ? real(x.nut) : 'não tem'}</td></tr>`).join('')}</tbody></table></div><p class="nota">Compare produtos parecidos: ureia só tem nitrogênio, e a lavoura pede o que a análise de solo mostrar.</p>` : ''}
    ${rem.length ? parte('Comparar remédios', '', 'O mesmo remédio em compras e cotações diferentes') + `<ul class="linhas">${rem.map((x, i) => `<li>${linha('compra', x.c.id, x.p.nome, [x.c.fornecedor, x.c.cotacao ? 'cotação' : 'comprado', data(x.c.data)].filter(Boolean).join(', '), `${real(x.kg)} o ${emLitro(x.p) ? 'litro' : 'quilo'}`, rem[i - 1]?.p !== x.p ? 'entra' : '')}</li>`).join('')}</ul>` : ''}
    ${compras.some(c => c.cotacao) ? parte('Cotações') + `<ul class="linhas">${compras.filter(c => c.cotacao).map(c => `<li>${linha('compra', c.id, produto(c.produto).nome, `${un(c.qtd, produto(c.produto))} a ${real(c.unitario)}${c.fornecedor ? ', ' + c.fornecedor : ''}`, real(totalCompra(c)))}${bot('comprei', 'Comprei', c.id)}</li>`).join('')}</ul>` : ''}
    ${feitas.length ? parte('Compras') + `<ul class="linhas">${feitas.map(c => `<li>${linha('compra', c.id, produto(c.produto).nome, `${data(c.data)}, ${un(c.qtd, produto(c.produto))} a ${real(c.unitario)}${c.fornecedor ? ', ' + c.fornecedor : ''}, ${c.pago ? 'paga' : 'a pagar'}`, real(totalCompra(c)))}</li>`).join('')}</ul>` : ''}
    ${usos.length ? parte('Usado na lavoura') + `<ul class="linhas">${usos.map(a => `<li>${linha('aplicar', a.id, produto(a.produto).nome, `${data(a.data)}, ${talhao(a.talhao)?.nome || ''}`, un(a.qtd, produto(a.produto)))}</li>`).join('')}</ul>` : ''}`;
}

// ---------- Tela: Contas ----------
function telaContas() {
  const c = resumoContas(D), { pagar, receber } = pendencias(D), mov = movimentos(D), comp = compararSafras(D), maior = c.categorias[0]?.[1] || 1, outras = deOutrasSafras(D);
  $('#topo').innerHTML = topo('Contas da safra', `<p class="valor-topo num">${real(Math.abs(c.resultado))}</p><p class="topo-frase">${c.resultado < 0 ? 'ainda falta para a safra se pagar' : 'de sobra na safra, contando o que falta pagar e receber'}</p>
    <dl class="topo-dl"><dt>Entrou</dt><dd class="num">${real(c.entrou)}</dd><dt>Saiu</dt><dd class="num">${real(c.saiu)}</dd><dt>A receber</dt><dd class="num">${real(c.aReceber)}</dd><dt>A pagar</dt><dd class="num">${real(c.aPagar)}</dd></dl>`);
  const abre = (x, valor, classe) => x.ref[0] === 'pessoa' ? `<a class="abre lado" href="#gente/${h(x.ref[1])}"><span><strong>${h(x.desc)}</strong></span><span class="num ${classe}">${valor}</span></a>`
    : linha(({ vale: 'editar-vale', acerto: 'recibo' })[x.ref[0]] || x.ref[0], x.ref[1], x.desc, x.data ? `${data(x.data)}, ${x.cat.toLowerCase()}` : x.vence ? `${x.vence < hoje() ? 'Venceu' : 'Vence'} em ${data(x.vence)}` : 'Sem data marcada', valor, classe);
  const pend = (x, rot, classe) => `<li>${abre(x, real(x.valor), x.vence && x.vence < hoje() ? 'deve' : classe)}${x.ref[0] === 'pessoa' ? '' : `<button type="button" class="botao pequeno" data-acao="quitar" data-id="${h(x.ref[1])}" data-lista="${x.ref[0]}s">${rot}</button>`}</li>`;
  return `${recados()}<div class="botoes solto">${bot('despesa', 'Anotar despesa', '', 'cheio')}${bot('venda', 'Anotar venda', '', '')}</div>
    ${c.categorias.length ? parte('Para onde foi o dinheiro', '', c.porSaca ? `${real(c.porSaca)} de custo por saca ${c.baseReal ? 'pronta' : 'estimada'}` : '') + `<ul class="barras">${c.categorias.map(([n, v]) => `<li title="${h(n)}: ${real(v)}, ${num(v / c.custo * 100, 0)}% do custo"><div><span>${h(n)}</span><b class="num">${real(v)}</b></div><i style="width:${(v / maior * 100).toFixed(1)}%"></i></li>`).join('')}</ul>` : ''}
    ${pagar.length ? parte('A pagar') + `<ul class="linhas">${pagar.map(x => pend(x, 'Paguei', '')).join('')}</ul>` : ''}
    ${receber.length ? parte('A receber') + `<ul class="linhas">${receber.map(x => pend(x, 'Recebi', 'entra')).join('')}</ul>` : ''}
    ${outras.filter(x => x.pagar.length || x.receber.length).map(x => parte(`Ficou da ${x.safra.nome}`, '', 'Entra na conta daquela safra, não na de agora') + `<ul class="linhas">${x.pagar.map(y => pend(y, 'Paguei', '')).join('')}${x.receber.map(y => pend(y, 'Recebi', 'entra')).join('')}</ul>`).join('')}
    ${parte('Entradas e saídas', mov.length ? bot('planilha-caixa', 'Baixar planilha') : '')}${mov.length ? `<ul class="linhas">${mov.slice(0, ui.movs).map(m => `<li>${abre(m, (m.valor > 0 ? '+ ' : '− ') + real(Math.abs(m.valor)), m.valor > 0 ? 'entra' : '')}</li>`).join('')}</ul>${mov.length > ui.movs ? `<div class="botoes solto">${bot('mais-movs', 'Mostrar mais', '', '')}</div>` : ''}` : vazio('Vales, acertos, compras, despesas e vendas pagas aparecem aqui sozinhos.')}
    ${parte('Comparar safras', bot('safra-passada', 'Safra passada'))}${comp.length > 1 ? `<div class="tabela" tabindex="0" role="region" aria-label="Comparação de safras"><table><thead><tr><th>Safra</th><th>Sacas</th><th>Custo da saca</th><th>Sobra</th></tr></thead><tbody>${comp.map(x => `<tr><td>${h(x.nome)}</td><td class="num">${num(x.sacas, 1)}</td><td class="num">${x.porSaca ? redondo(x.porSaca) : 'sem dados'}</td><td class="num ${x.sobra < 0 ? 'deve' : 'entra'}">${redondo(x.sobra)}</td></tr>`).join('')}</tbody></table></div>` : vazio('Anote o total da safra passada para comparar com esta.')}`;
}

// ---------- Tela: Ajustes ----------
function telaAjustes() {
  $('#topo').innerHTML = topo('Ajustes'); const c = D.config, faltam = ligado() ? pendentesDe(D, sinc.base).length : 0;
  return `${recados()}${parte('Safra')}<ul class="linhas">${D.safras.map(s => `<li>${linha('safra', s.id, s.nome, s.passada ? 'Só o resumo, para comparar' : s.id === D.safraAtiva ? 'Aberta agora' : 'Toque para abrir', '')}</li>`).join('')}</ul><div class="botoes solto">${bot('nova-safra', 'Começar outra safra', '', '')}</div>
    ${parte('Talhões', bot('talhao', 'Novo talhão'))}<ul class="linhas">${D.talhoes.map(t => `<li>${linha('talhao', t.id, t.nome, [t.ha && num(t.ha) + ' ha', t.pes && num(t.pes) + ' pés', t.variedade].filter(Boolean).join(', '), t.preco ? real(t.preco) : '')}</li>`).join('')}</ul>
    ${parte('Dados do recibo', bot('dados-recibo', 'Mudar'))}<ul class="linhas"><li><span class="abre lado">Produtor<span>${h(c.produtor || 'sem nome')}</span></span></li><li><span class="abre lado">CPF<span class="num">${h(c.cpfProdutor || 'falta preencher')}</span></span></li><li><span class="abre lado">Cidade<span>${h(c.cidade || 'falta preencher')}</span></span></li></ul>
    ${parte('Medidas e preços', bot('config', 'Mudar'))}<ul class="linhas"><li><span class="abre lado">Fazenda<span>${h(c.fazenda || 'sem nome')}</span></span></li><li><span class="abre lado">Medida da panha<span>${h(c.medida)} de ${num(c.litrosMedida)} litros</span></span></li><li><span class="abre lado">Preço de costume<span class="num">${real(c.preco)}</span></span></li><li><span class="abre lado">Litros da roça por saca<span class="num">${num(c.litrosSaca)}</span></span></li><li><span class="abre lado">Salário mínimo<span class="num">${real(c.salarioMinimo)}</span></span></li></ul>
    ${!NUVEM ? '' : parte('Caderno da família') + (ligado() ? `<div class="vazio"><p>${h(sessao.email)}</p><p>${faltam ? `${faltam} ${faltam === 1 ? 'anotação espera' : 'anotações esperam'} a internet.` : 'Tudo guardado na nuvem.'}${estadoNuvem === 'erro' ? ' A última tentativa falhou; o app tenta de novo sozinho.' : ''}</p><div class="botoes">${bot('juntar', 'Juntar agora')}${bot('sair', 'Sair da conta')}</div></div>` : `<div class="vazio"><p>Entre com a sua conta para anotar junto com a família e guardar tudo na nuvem.</p><div class="botoes">${bot('entrar', 'Entrar', '', 'cheio')}</div></div>`)}
    ${parte('Lavoura', bot('cidade', c.local ? 'Mudar cidade' : 'Escolher cidade'), c.local ? `Previsão do tempo de ${c.local.nome}` : 'Para mostrar a previsão do tempo')}
    ${parte('Cópia de segurança', '', D.ultimaCopia ? `Última em ${data(D.ultimaCopia)}` : 'Nenhuma feita ainda')}<div class="botoes solto">${temEnvio() ? bot('copia', 'Enviar cópia', '', 'cheio') + bot('baixar-copia', 'Baixar cópia', '', '') : bot('baixar-copia', 'Baixar cópia', '', 'cheio')}<label class="botao">Restaurar cópia<input type="file" id="restaurar" accept=".txt,.json,text/plain,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label>${bot('voltar', 'Cópias automáticas', '', '')}${bot('planilha-panha', 'Planilha da panha', '', '')}</div>
    <p class="nota">${ligado() ? 'O caderno fica neste aparelho e na nuvem da família. Quem tem conta vê e muda tudo, inclusive os valores pagos.' : 'Tudo fica só neste aparelho e funciona sem internet. Se perder o celular ou limpar os dados do navegador, só a cópia traz o caderno de volta. Mande para o seu WhatsApp ou guarde no Drive. Ela leva nomes, CPFs e valores, então não mande para outras pessoas.'}</p>
    ${fixo === null ? '' : `<p class="nota">${fixo ? 'O navegador confirmou que não apaga o caderno sozinho, mesmo com pouco espaço.' : 'O navegador ainda pode apagar o caderno se faltar espaço. Instale o app na tela inicial do celular para diminuir esse risco.'}</p>`}
    <p class="nota">O app soma a produção e os vales, e quem paga escreve o valor do acerto. Registro, INSS, FGTS, férias e 13º ficam com o contador ou o sindicato rural.</p>
    <div class="botoes solto">${bot('zerar', 'Apagar tudo e recomeçar', '', 'perigo')}</div>`;
}

// ---------- Desenhar ----------
const TELAS = { inicio: telaInicio, panha: telaPanha, gente: telaGente, sacas: telaSacas, adubo: telaAdubo, contas: telaContas, clima: telaClima, preco: telaPreco, recibos: telaRecibos, ajustes: telaAjustes };
const ABAS = [['inicio', 'Início'], ['panha', 'Panha'], ['gente', 'Pessoal'], ['recibos', 'Recibos'], ['sacas', 'Sacas'], ['adubo', 'Produtos'], ['contas', 'Contas'], ['clima', 'Clima'], ['ajustes', 'Ajustes']];
let telaAntes = '';
function desenhar() {
  const [aba, id] = (location.hash.slice(1) || 'inicio').split('/'), nome = TELAS[aba] ? aba : 'inicio';
  const foco = document.activeElement?.dataset?.acao ? { ...document.activeElement.dataset } : null;
  $('#tela').innerHTML = nome === 'gente' && id ? telaPessoa(id) : TELAS[nome](id);
  $('#abas').innerHTML = `<p class="dono"><strong>${h(D.config.fazenda || 'Caderno da Panha')}</strong><small>${h(nomeSafra())}</small></p>` + ABAS.map(([k, r]) => `<a class="aba" href="#${k}" ${k === nome ? 'aria-current="page"' : ''}>${icone(IC[k])}${r}</a>`).join('');
  if (telaAntes !== location.hash) { scrollTo(0, 0); telaAntes = location.hash; }
  else if (foco) [...document.querySelectorAll('[data-acao]')].find(e => e.dataset.acao === foco.acao && e.dataset.id === foco.id && e.dataset.qtd === foco.qtd)?.focus({ preventScroll: true });
}
// Botão voltar do celular: qualquer aba volta para o Início, e do Início sai do app.
// n é a distância até o Início no histórico; trocar de aba substitui a anterior em vez de empilhar.
const abaAqui = () => location.hash || '#inicio';
let nivel = history.state?.n ?? 0, trocando = false, destino = '';
if (history.state?.n == null) history.replaceState({ n: 0 }, '');
function trocarTela(para) { if (abaAqui() !== para) { trocando = true; location.replace(para); } }
function irAba(para) {
  const alvo = para === '#inicio' ? 0 : 1;
  if (abaAqui() === para) scrollTo(0, 0);
  else if (nivel > alvo) { destino = para; history.go(alvo - nivel); }
  else if (nivel === alvo || abaAqui() !== '#inicio') trocarTela(para);
  else location.hash = para;
}
addEventListener('popstate', () => {
  if (history.state?.n == null) { nivel += trocando ? 0 : 1; history.replaceState({ n: nivel }, ''); } else nivel = history.state.n;
  trocando = false;
  if (destino) { const para = destino; destino = ''; trocarTela(para); }
});
$('#abas').addEventListener('click', e => { const a = e.target.closest('a'); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); $('#abas').hidePopover?.(); irAba(a.getAttribute('href')); } });
addEventListener('hashchange', () => { if (location.hash === '#tela') return; if ($('#folha').open) $('#folha').close(); $('#abas').hidePopover?.(); ui.movs = 15; desenhar(); });

// ---------- Ações ----------
const opTalhao = () => D.talhoes.map(t => [t.id, t.nome]);
const usados = (lista, campo) => [...new Set(D[lista].map(x => x[campo]).filter(Boolean))];
const travado = () => avisar('Já entrou em um acerto. Para mudar, desfaça o acerto primeiro.');
const pagoCampos = (x, rot) => [{ n: 'pago', rot, tipo: 'check', val: x ? x.pago : true }, { n: 'pagoEm', rot: 'Em que dia', tipo: 'data', val: x?.pagoEm || hoje(), meio: true, vazia: true }, { n: 'vence', rot: 'Para quando', tipo: 'data', val: x?.vence || '', meio: true, vazia: true }, campoForma(x?.forma, { rot: 'Como', meio: true })];
const pagoMostrar = { pagoEm: v => v.pago, forma: v => v.pago, vence: v => !v.pago };

// Escolhe a pessoa e segue para o acerto ou o vale.
function escolherPessoa(titulo, lista, seguir) {
  if (!lista.length) return avisar('Ninguém com serviço em aberto para acertar.');
  abrirForm({ titulo, salvar: 'Continuar', campos: [{ n: 'quem', rot: 'Panhador', tipo: 'select', val: '', op: lista.map(p => [p.id, p.nome]) }], resumo: v => linhaRes('Tem a receber', real(saldoTotal(D, v.quem))), aoSalvar: v => seguir(v.quem) });
}
const emOrdem = l => [...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

const ACOES = {
  hoje() { ui.data = hoje(); },
  'escolher-acerto'() { escolherPessoa('Acerto com quem?', emOrdem(D.pessoas.filter(p => { const c = contaDaPessoa(D, p.id); return c.panha.length || c.saldo > 0 || contasDeOutras(D, p.id).some(x => x.c.panha.length || x.c.saldo > 0); })), ACOES.acerto); },
  'escolher-vale'() { const l = emOrdem(D.pessoas.filter(p => p.ativo)); if (!l.length) return ACOES.pessoa(); escolherPessoa('Vale para quem?', l, id => ACOES.vale(id)); },
  dia(id) { const d = somaDias(ui.data, +id); if (d <= hoje()) { ui.data = d; desenhar(); } },
  'ir-dia'(d) { ui.data = d; location.hash = '#panha'; },
  tipo(t) { ui.tipo = t; desenhar(); },
  'atualizar-preco'() {
    if (!navigator.onLine) return avisar('Sem internet agora. O preço fica o último que chegou.');
    buscarCotacao(true); desenhar();
  },
  periodo(n) { ui.periodo = +n; desenhar(); },
  alvo() {
    const a = alvoSaca(D, cotacao, cafe()), c = cotada();
    abrirForm({ titulo: 'Aviso de preço', texto: `Vale para o ${CAFES[cafe()]}. O aviso aparece no Início quando você abrir o app.`, campos: [{ n: 'valor', rot: 'Quero vender a saca por', tipo: 'dinheiro', val: a?.valor, obrig: true }],
      resumo: v => !v.valor || !c ? '' : v.valor <= c.valor ? linhaRes('A saca já está em', real(c.valor)) : linhaRes('Falta subir', `${real(v.valor - c.valor)} (${num((v.valor / c.valor - 1) * 100, 1)}%)`),
      aoSalvar: v => mudar(() => { D.config.alvo = { cafe: cafe(), valor: v.valor }; }, `Aviso em ${real(v.valor)}`), apagar: a ? () => mudar(() => { delete D.config.alvo; }, 'Aviso apagado') : null });
  },
  soma(id, e) {
    const qtd = +e.dataset.qtd, preco = precoAtual();
    if (!preco) return ACOES.preco();
    mudar(() => somarPanha(D, { data: ui.data, pessoa: id, talhao: ui.talhao, tipo: ui.tipo, qtd, preco, ap: APARELHO }), `${qtd === 1 ? 'Mais 1' : 'Mais meio'} ${D.config.medida} para ${pessoa(id).nome}`);
    navigator.vibrate?.(30);
  },
  tira(id) {
    const onde = { data: ui.data, pessoa: id, talhao: ui.talhao, tipo: ui.tipo };
    if (!D.panha.some(p => p.safra === D.safraAtiva && !p.acerto && Object.entries(onde).every(([k, v]) => p[k] === v))) return travado();
    mudar(() => tirarPanha(D, onde), `Tirado de ${pessoa(id).nome}`);
    navigator.vibrate?.([20, 40, 20]);
  },
  diaria(id, e) {
    const p = pessoa(id), qtd = +e.dataset.qtd, meus = D.panha.filter(x => x.safra === D.safraAtiva && x.pessoa === id && x.data === ui.data && x.tipo === 'diaria');
    if (meus.some(x => x.acerto)) return travado();
    if (!p.diaria) return ACOES.pessoa(id);
    const tira = arred(soma(meus, x => x.qtd)) === qtd;
    mudar(() => { D.panha = D.panha.filter(x => !meus.includes(x)); if (!tira) definirPanha(D, { data: ui.data, pessoa: id, talhao: ui.talhao, tipo: 'diaria', qtd, preco: p.diaria }); }, `${tira ? 'Diária retirada de' : qtd === 1 ? 'Dia inteiro para' : 'Meio dia para'} ${p.nome}`);
  },
  preco() {
    const atual = precoAtual(), k = chavePreco(), { data: dia, talhao: t, tipo } = ui;
    const abertos = () => D.panha.filter(p => p.safra === D.safraAtiva && p.data === dia && p.talhao === t && p.tipo === tipo && !p.especial && !p.acerto);
    abrirForm({ titulo: `Preço do ${D.config.medida}`, texto: `${talhao(t).nome}, ${TIPOS[tipo].toLowerCase()}, ${data(dia)}`, salvar: 'Mudar preço',
      campos: [{ n: 'preco', rot: `Valor por ${D.config.medida}`, tipo: 'dinheiro', val: atual, obrig: true }, ...(tipo === 'pano' ? [{ n: 'fica', rot: 'Usar também nos próximos dias neste talhão', tipo: 'check', val: true }] : [])],
      resumo: () => abertos().length ? linhaRes('Lançamentos deste dia que mudam junto', abertos().length) : '',
      aoSalvar: v => mudar(() => { abertos().forEach(p => { p.preco = v.preco; }); ui.precos[k] = v.preco; if (v.fica) talhao(t).preco = v.preco; }, `Preço mudou para ${real(v.preco)}`) });
  },
  lancar(id) {
    const p = pessoa(id), dia = ui.data, t = ui.talhao, tipo = ui.tipo, preco = precoAtual();
    const meus = D.panha.filter(x => x.safra === D.safraAtiva && x.pessoa === id && x.data === dia && !x.acerto), aqui = meus.filter(x => x.talhao === t && x.tipo === tipo), dias = meus.filter(x => x.tipo === 'diaria');
    const acertado = D.panha.some(x => x.safra === D.safraAtiva && x.pessoa === id && x.data === dia && x.acerto);
    abrirForm({ titulo: p.nome, texto: `${dataLonga(dia)}. ${talhao(t).nome}, ${TIPOS[tipo].toLowerCase()}.${acertado ? ' Parte deste dia já foi acertada e não muda aqui.' : ''}`,
      campos: [{ n: 'qtd', rot: maiuscula(plural(D.config.medida)), tipo: 'numero', val: arred(soma(aqui, x => x.qtd)), meio: true }, { n: 'preco', rot: 'Valor de cada', tipo: 'dinheiro', val: aqui.at(-1)?.preco ?? preco, meio: true },
        { n: 'dias', rot: 'Diária', tipo: 'select', val: String(arred(soma(dias, x => x.qtd))), op: [['0', 'Nenhuma'], ['0.5', 'Meio dia'], ['1', 'Dia inteiro']], meio: true }, { n: 'diaria', rot: 'Valor da diária', tipo: 'dinheiro', val: dias.at(-1)?.preco ?? p.diaria, meio: true }],
      checar: v => ({ ...(v.qtd && !v.preco && { preco: 'Diga quanto vale.' }), ...(+v.dias && !v.diaria && { diaria: 'Diga quanto vale a diária.' }) }),
      resumo: v => linhaRes('Ganho neste lançamento', real(Math.round(v.qtd * v.preco) + Math.round(+v.dias * v.diaria)), 'total'),
      aoSalvar: v => mudar(() => {
        definirPanha(D, { data: dia, pessoa: id, talhao: t, tipo, qtd: v.qtd, preco: v.preco, especial: v.preco !== preco });
        const onde = dias[0]?.talhao || t; D.panha = D.panha.filter(x => !dias.includes(x));
        if (+v.dias) definirPanha(D, { data: dia, pessoa: id, talhao: onde, tipo: 'diaria', qtd: +v.dias, preco: v.diaria });
      }, `Dia de ${p.nome} corrigido`) });
  },
  'compartilhar-dia'() {
    const x = daSafra(D, 'panha').filter(p => p.data === ui.data), t = totalPanha(x);
    const linhas = [...new Set(x.map(p => p.pessoa))].map(id => { const m = totalPanha(x.filter(p => p.pessoa === id)); return `${pessoa(id).nome}: ${[m.medidas && medida(m.medidas), m.diarias && num(m.diarias) + ' diária'].filter(Boolean).join(' e ')}, ${real(m.valor)}`; }).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    compartilhar(`Panha de ${data(ui.data)}\n${linhas.join('\n')}\n\nTotal: ${medida(t.medidas)}${t.diarias ? ` e ${num(t.diarias)} diárias` : ''}, ${real(t.valor)}`);
  },

  pessoa(id) {
    const p = pessoa(id), usa = p && ['panha', 'vales', 'acertos'].some(l => D[l].some(x => x.pessoa === id));
    abrirForm({ titulo: p ? 'Editar cadastro' : 'Cadastrar panhador',
      campos: [{ n: 'nome', rot: 'Nome', val: p?.nome, obrig: true }, { n: 'modo', rot: 'Recebe por', tipo: 'select', val: p?.modo || 'medida', op: [['medida', maiuscula(D.config.medida)], ['diaria', 'Diária']], meio: true }, { n: 'diaria', rot: 'Valor da diária', tipo: 'dinheiro', val: p?.diaria, meio: true },
        { n: 'fone', rot: 'Telefone', tipo: 'fone', val: p?.fone, meio: true }, { n: 'pix', rot: 'Chave Pix', val: p?.pix, meio: true }, { n: 'cpf', rot: 'CPF', val: p?.cpf, dica: 'Sem ele, o recibo pode não valer na declaração.', teclado: 'numeric' }, ...(p ? [{ n: 'ativo', rot: 'Está na panha', tipo: 'check', val: p.ativo }] : [])],
      checar: v => ({ ...(v.cpf && !lerCpf(v.cpf) && { cpf: 'Este CPF não confere. Veja os números.' }), ...(lerCpf(v.cpf) && D.pessoas.some(x => x.id !== id && lerCpf(x.cpf) === lerCpf(v.cpf)) && { cpf: 'Outro panhador já está com este CPF.' }), ...(v.modo === 'diaria' && !v.diaria && { diaria: 'Diga quanto vale o dia.' }), ...(D.pessoas.some(x => x.id !== id && x.nome.toLowerCase() === v.nome.toLowerCase()) && { nome: 'Já existe alguém com esse nome. Acrescente o sobrenome ou apelido.' }) }),
      aoSalvar: v => mudar(() => salvarEm('pessoas', p, { ...v, cpf: lerCpf(v.cpf) }, { ativo: true }), p ? 'Cadastro salvo' : `${v.nome} entrou no caderno`),
      apagar: p && !usa ? () => { mudar(() => tirar('pessoas', id), `${p.nome} saiu do caderno`); location.hash = '#gente'; } : null });
  },
  vale(id, e, v0) {
    const p = pessoa(id || v0.pessoa);
    abrirForm({ titulo: v0 ? 'Editar vale' : `Vale para ${p.nome}`, salvar: v0 ? 'Salvar' : 'Dar vale',
      campos: [{ n: 'valor', rot: 'Valor', tipo: 'dinheiro', val: v0?.valor, obrig: true, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: v0?.data || hoje(), meio: true }, campoForma(v0?.forma, { rot: 'Como entregou' }), { n: 'tipo', rot: 'O que foi', tipo: 'select', val: v0?.tipo || 'dinheiro', op: ['dinheiro', 'alimentacao', 'moradia'].map(k => [k, VALES[k]]), dica: 'Luva, bota, pano e outras ferramentas não podem ser descontados. Anote como despesa em Contas.' }], mostrar: { forma: v => v.tipo === 'dinheiro' },
      resumo: v => { const lim = v.data && passaDoLimite(D, { pessoa: p.id, data: v.data, tipo: v.tipo, valor: v.valor, id: v0?.id }), s = saldoTotal(D, p.id) + (v0?.valor || 0) - v.valor; return linhaRes(s < 0 ? 'Fica devendo' : 'Fica a receber', real(Math.abs(s))) + (lim ? alerta(`Passa do limite de ${real(lim)} por mês para esse desconto.`) : ''); },
      aoSalvar: v => mudar(() => { if (v0 && ['valor', 'data', 'forma', 'tipo'].some(k => v0[k] !== v[k])) delete v0.assinado; salvarEm('vales', v0, v, { safra: D.safraAtiva, pessoa: p.id }); }, `Vale de ${real(v.valor)} para ${p.nome}`),
      apagar: v0 ? () => mudar(() => tirar('vales', v0.id), 'Vale apagado') : null });
  },
  'editar-vale'(id) { const v = D.vales.find(x => x.id === id); if (v.acerto || v.tipo === 'saldo') return travado();
    if (!v.assinado) return ACOES.vale('', null, v);
    abrirForm({ titulo: 'Mudar vale já assinado?', texto: `${pessoa(v.pessoa).nome} já assinou o recibo deste vale, de ${real(v.valor)}. Se mudar ou apagar, o caderno deixa de bater com o papel.`, salvar: 'Mudar mesmo assim', aoSalvar: () => ACOES.vale('', null, v) });
  },
  // Sem dizer a safra, abre a de agora; se nela não há nada, a que ficou em aberto. Cada acerto fecha uma semana e gera o recibo dela.
  acerto(chave) {
    const [id, qual, qualSem] = chave.split('|'), p = pessoa(id), nada = c => !c.panha.length && c.saldo <= 0, abertas = contasDeOutras(D, id).filter(x => !nada(x.c));
    const safra = qual || (nada(contaDaPessoa(D, id)) && abertas[0]?.safra.id) || D.safraAtiva, semanas = semanasAbertas(D, id, safra), conta = v => contaDaSemana(D, { pessoa: id, safra, de: v.semana, data: v.data });
    const deQual = safra !== D.safraAtiva || abertas.length ? `Serviço da ${D.safras.find(s => s.id === safra).nome}.` : '';
    if (nada(contaDaPessoa(D, id, safra))) return avisar(`${p.nome} não tem serviço em aberto.`);
    abrirForm({ titulo: `Acerto com ${p.nome}`, texto: [deQual, p.pix && `Pix: ${p.pix}`].filter(Boolean).join(' '), salvar: 'Fechar acerto',
      campos: [...(semanas.length ? [{ n: 'semana', rot: 'Semana', tipo: 'select', val: qualSem || semanas[0].de, op: semanas.map(s => [s.de, `${data(s.de)} a ${data(s.ate)}, ${real(s.bruto)}`]), ...(semanas.length > 1 && { dica: `São ${semanas.length} semanas em aberto. Cada uma tem o seu recibo.` }) }] : []), { n: 'pagar', rot: 'Quanto vai pagar', tipo: 'dinheiro' }, { n: 'data', rot: 'Pago em', tipo: 'data', val: hoje(), meio: true }, campoForma('', { rot: 'Como vai pagar', meio: true })],
      checar: v => { if (!v.data) return {}; const c = conta(v), dia1 = c.panha.map(x => x.data).sort()[0]; return dia1 > v.data ? { data: 'O pagamento não pode ser antes do serviço. Para adiantar, dê um vale.' } : nada(c) ? { data: 'Não há nada em aberto até esse dia.' } : c.saldo > 0 && !v.pagar ? { pagar: 'Escreva o valor que vai pagar.' } : {}; },
      resumo: v => { if (!v.data) return ''; const c = conta(v), t = totalPanha(c.panha), antes = -soma(c.vales.filter(x => x.valor < 0), x => x.valor), vales = c.desconto + antes, dif = v.pagar - c.saldo;
        return (c.panha.length ? linhaRes([t.medidas && medida(t.medidas), t.diarias && num(t.diarias) + ' diárias'].filter(Boolean).join(' e ') + ` em ${c.dias} ${c.dias === 1 ? 'dia' : 'dias'}`, real(c.bruto)) : '') + (antes ? linhaRes('Ficou do acerto anterior', real(antes)) : '') + (vales ? linhaRes('Vales', '− ' + real(vales)) : '')
          + linhaRes('Pela conta dá', real(Math.max(0, c.saldo)), 'total')
          + (c.saldo < 0 ? linhaRes('Vale que fica para o próximo', real(v.pagar - c.saldo)) : v.pagar && dif < 0 ? linhaRes('Falta pagar no próximo acerto', real(-dif)) : dif > 0 ? linhaRes('Pago a mais', real(dif)) : '')
          + (c.falta > Math.max(0, dif) ? alerta(`Para empregado, a lei garante ao menos ${real(minimoPorDia(D))} por dia de serviço. A produção ficou ${real(c.falta)} abaixo.`) : ''); },
      aoSalvar: v => { let a; lembrarForma(v.forma); mudar(() => { a = fazerAcerto(D, { pessoa: id, data: v.data, ate: v.data, forma: v.forma, pagar: v.pagar, de: v.semana, safra }); }, `Acerto de ${real(v.pagar)} fechado`); if (a) ACOES.recibo(a.id); } });
  },
  'trazer-vale'(chave) { const [id, s] = chave.split('|'); mudar(() => trazerVales(D, id, s), 'O vale será descontado nesta safra'); },
  'venda-outra'(safra) { ACOES.venda('', null, safra); },
  recibo(id) {
    const a = D.acertos.find(x => x.id === id), p = pessoa(a.pessoa);
    mostrarPdf({ titulo: `Recibo de ${p.nome}`, txt: textoRecibo(a, p), arq: arquivoPdf(`recibo-${a.num}-${p.nome}-${a.data}`, pdfRecibo(dadosRecibo(a, p))), registro: a, falta: faltaNoRecibo(D, p), desfazer: podeDesfazer(D, id) && (() => {
      const vai = () => mudar(() => desfazerAcerto(D, id), 'Acerto desfeito');
      if (!a.assinado) return vai();
      abrirForm({ titulo: 'Desfazer recibo assinado?', texto: `${p.nome} já assinou o recibo ${numeroRecibo(a)}, de ${real(a.liquido)}. Se desfizer, o caderno deixa de bater com o papel. Inutilize o papel e faça outro recibo.`, salvar: 'Desfazer mesmo assim', aoSalvar: vai });
    }) });
  },
  'recibo-vale'(id) {
    const v = D.vales.find(x => x.id === id), p = pessoa(v.pessoa), dia = comoData(v.data).toLocaleDateString('pt-BR');
    mostrarPdf({ titulo: `Adiantamento de ${p.nome}`, txt: `Recibo de adiantamento\nPanhador: ${p.nome}\nValor: ${real(v.valor)}\nPago em ${data(v.data)}${v.forma ? ', ' + v.forma : ''}`, registro: v, falta: faltaNoRecibo(D, p),
      arq: arquivoPdf(`adiantamento-${p.nome}-${v.data}`, pdfRecibo({ ...partesRecibo(p), titulo: 'Recibo de adiantamento', servico: 'adiantamento por conta da colheita manual de café, a descontar no próximo acerto', linhas: [], somas: [], pago: real(v.valor), centavos: v.valor, dia, forma: comoPagou(v.forma) })) });
  },
  relatorio(id) {
    const ano = anoRecibos(), l = pagamentos(D, ano, id), gente = emOrdem(D.pessoas).filter(p => l.some(x => x.pessoa === p.id)), c = D.config, total = real(soma(l, x => x.valor));
    const grupos = gente.map(p => { const x = l.filter(y => y.pessoa === p.id); return { nome: p.nome, cpf: lerCpf(p.cpf), total: real(soma(x, y => y.valor)), linhas: x.map(y => [comoData(y.data).toLocaleDateString('pt-BR'), y.tipo === 'vale' ? 'Adiantamento' : y.num, y.forma || 'não anotada', real(y.valor)]) }; });
    mostrarPdf({ titulo: `Pagamentos de ${ano}`, txt: [`Pagamentos da panha em ${ano}`, ...grupos.map(g => `${g.nome}: ${g.total}`), `Total: ${total}`].join('\n'), falta: [...faltaProdutor(D), ...gente.filter(p => !lerCpf(p.cpf)).map(p => `o CPF de ${p.nome}`)],
      arq: arquivoPdf(`pagamentos-${ano}${id ? '-' + pessoa(id).nome : ''}`, pdfRelatorio({ titulo: `Pagamentos da panha de café em ${ano}`, quem: [[c.produtor, lerCpf(c.cpfProdutor) && `CPF ${c.cpfProdutor}`, c.fazenda, c.cidade].filter(Boolean).join(', ')].filter(Boolean), grupos, total, nota: 'Valores pela data em que foram pagos. Este relatório é um resumo para o livro-caixa e não substitui os recibos assinados.' })) });
  },
  'planilha-recibos'(id) {
    const ano = anoRecibos();
    planilha(`recibos-${ano}`, [['Pago em', 'Recibo', 'Panhador', 'CPF', 'Forma', 'Valor', 'Assinado'], ...pagamentos(D, ano, id).map(x => [comoData(x.data).toLocaleDateString('pt-BR'), x.tipo === 'vale' ? 'Adiantamento' : 'nº ' + x.num, pessoa(x.pessoa)?.nome, pessoa(x.pessoa)?.cpf, x.forma, x.valor / 100, x.assinado ? 'Sim' : 'Não'])]);
  },

  secagem(id) {
    const x = D.secagens.find(y => y.id === id);
    abrirForm({ titulo: x ? 'Editar secagem' : 'Pôr para secar', texto: x?.medicoes?.length ? `Medições: ${x.medicoes.map(m => `${data(m.data)} ${num(m.umidade, 1)}%`).join(', ')}` : '',
      campos: [{ n: 'nome', rot: 'Nome', val: x?.nome ?? `Secagem ${daSafra(D, 'secagens').length + 1}`, obrig: true }, { n: 'data', rot: 'Espalhado em', tipo: 'data', val: x?.data || hoje(), meio: true }, { n: 'onde', rot: 'Onde', tipo: 'select', val: x?.onde || 'Terreiro', op: ['Terreiro', 'Terreiro coberto', 'Secador'].map(y => [y, y]), meio: true }, { n: 'talhao', rot: 'Talhão', tipo: 'select', val: x?.talhao || '', op: [['', 'Misturado'], ...opTalhao()], meio: true }, { n: 'litros', rot: 'Litros da roça', tipo: 'numero', val: x?.litros, meio: true }],
      aoSalvar: v => mudar(() => salvarEm('secagens', x, v, { safra: D.safraAtiva, medicoes: [] }), `${v.nome} secando`), apagar: x ? () => mudar(() => tirar('secagens', id), 'Secagem apagada') : null });
  },
  medir(id) {
    const x = D.secagens.find(y => y.id === id);
    abrirForm({ titulo: `Umidade de ${x.nome}`, campos: [{ n: 'umidade', rot: 'Umidade (%)', tipo: 'numero', obrig: true, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: hoje(), meio: true }],
      checar: v => v.umidade > 80 ? { umidade: 'A umidade vai até 80%.' } : v.data < x.data ? { data: 'O café foi espalhado depois desse dia.' } : {},
      resumo: v => v.umidade && v.umidade <= UMIDADE_SECO ? linhaRes('Está seco', `até ${UMIDADE_SECO}%`) : '',
      aoSalvar: v => mudar(() => { x.medicoes = [...(x.medicoes || []).filter(m => m.data !== v.data), v].sort((a, b) => a.data.localeCompare(b.data)); }, `${x.nome} com ${num(v.umidade, 1)}%`) });
  },
  secou(id) { ACOES.lote('', null, D.secagens.find(y => y.id === id)); },
  lote(id, e, de) {
    const l = D.lotes.find(x => x.id === id);
    abrirForm({ titulo: l ? 'Editar lote' : 'Novo lote', campos: [{ n: 'sacas', rot: 'Sacas de 60 kg', tipo: 'numero', val: l?.sacas, obrig: true, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: l?.data || hoje(), meio: true }, { n: 'nome', rot: 'Nome do lote', val: l?.nome ?? de?.nome ?? `Lote ${daSafra(D, 'lotes').length + 1}`, obrig: true, meio: true }, { n: 'talhao', rot: 'Talhão', tipo: 'select', val: l?.talhao || de?.talhao || '', op: [['', 'Misturado'], ...opTalhao()], meio: true },
      { n: 'litros', rot: 'Litros da roça que entraram', tipo: 'numero', val: l?.litros ?? de?.litros, dica: 'Se souber, o app mostra quantos litros dão uma saca na sua lavoura.' }, { n: 'bebida', rot: 'Bebida', tipo: 'select', val: l?.bebida || '', op: [['', 'Não provado'], ...['Estritamente mole', 'Mole', 'Apenas mole', 'Dura', 'Riada', 'Rio'].map(x => [x, x])], meio: true }, { n: 'local', rot: 'Onde está', val: l?.local, meio: true, lista: [...new Set(['Tulha', 'Cooperativa', 'Armazém', ...usados('lotes', 'local')])] }],
      resumo: v => v.sacas && v.litros ? linhaRes('Rendimento', `${num(v.litros / v.sacas, 0)} litros por saca`) : '',
      aoSalvar: v => mudar(() => { salvarEm('lotes', l, v, { safra: de?.safra || D.safraAtiva }); if (de) { de.fim = v.data; de.lote = D.lotes.at(-1).id; } }, `${v.nome} com ${sc(v.sacas)}`), apagar: l ? () => mudar(() => { tirar('lotes', id); D.secagens.forEach(x => { if (x.lote === id) { delete x.fim; delete x.lote; } }); }, 'Lote apagado') : null });
  },
  venda(id, e, outra) {
    const x = D.vendas.find(y => y.id === id), safra = x?.safra || outra || D.safraAtiva, livre = arred(resumoSacas(D, safra).guardadas + (x?.sacas || 0));
    abrirForm({ titulo: x ? 'Editar venda' : 'Nova venda', texto: safra !== D.safraAtiva ? `Café da ${D.safras.find(s => s.id === safra).nome}. A venda entra na conta dela.` : '', campos: [{ n: 'sacas', rot: 'Sacas', tipo: 'numero', val: x?.sacas, obrig: true, meio: true }, { n: 'preco', rot: 'Preço da saca', tipo: 'dinheiro', val: x?.preco, obrig: true, meio: true }, { n: 'comprador', rot: 'Comprador', val: x?.comprador, meio: true, lista: usados('vendas', 'comprador') }, { n: 'data', rot: 'Dia da venda', tipo: 'data', val: x?.data || hoje(), meio: true },
      { n: 'funrural', rot: 'Funrural e Senar (%)', tipo: 'numero', val: x?.funrural ?? D.config.funrural, zero: true, meio: true }, { n: 'outros', rot: 'Outros descontos', tipo: 'dinheiro', val: x?.outros, meio: true }, ...pagoCampos(x, 'Já recebi')], mostrar: pagoMostrar,
      checar: v => v.funrural > 100 ? { funrural: 'A porcentagem vai até 100.' } : liquidoVenda(v) < 0 ? { outros: 'O desconto passa do valor da venda.' } : {},
      resumo: v => (cotada() ? linhaRes(`Cotação Cepea, ${data(cotada().data)}`, real(cotada().valor)) : '') + linhaRes('Venda', real(Math.round(v.sacas * v.preco))) + linhaRes('Descontos', '− ' + real(descontoVenda(v))) + linhaRes('Recebe', real(liquidoVenda(v)), 'total') + (v.sacas > livre ? alerta(`Só há ${sc(Math.max(0, livre))} prontas. Confira se falta anotar um lote.`) : ''),
      aoSalvar: v => mudar(() => salvarEm('vendas', x, v, { safra }), `Venda de ${sc(v.sacas)} anotada`), apagar: x ? () => mudar(() => tirar('vendas', id), 'Venda apagada') : null });
  },

  produto(id, e, depois, tipoNovo) {
    const solto = v => ['kg', 't', 'L'].includes(v.un), p = produto(id), usa = p && ['compras', 'aplicacoes'].some(l => D[l].some(x => x.produto === id));
    abrirForm({ titulo: p ? 'Editar produto' : 'Novo produto', texto: depois ? 'Cadastre o produto uma vez. Depois é só escolher na lista.' : '',
      campos: [{ n: 'nome', rot: 'Nome', val: p?.nome, obrig: true, dica: 'No adubo, escreva a fórmula, como 20-05-20, e o app preenche N, P e K.', lista: ['NPK 20-05-20', 'NPK 20-00-20', 'Ureia', 'Cloreto de potássio', 'Superfosfato simples', 'Calcário', 'Gesso agrícola'] }, { n: 'tipo', rot: 'Tipo', tipo: 'select', val: p?.tipo || tipoNovo || 'Adubo', op: [...new Set(['Adubo', 'Adubo foliar', 'Remédio de folha', 'Remédio de chão', 'Calcário e gesso', 'Esterco e orgânico', 'Outro', p?.tipo || tipoNovo || 'Adubo'])].map(x => [x, x]) },
        { n: 'un', rot: 'Compra em', tipo: 'select', val: p?.un || (ehRemedio({ tipo: tipoNovo }) ? 'L' : 'saco'), op: [['saco', 'Saco'], ['L', 'Litro'], ['galão', 'Galão'], ['frasco', 'Frasco'], ['balde', 'Balde'], ['kg', 'Quilo'], ['t', 'Tonelada'], ['big bag', 'Big bag'], ['unidade', 'Unidade']] }, { n: 'kg', rot: 'Vem em cada um', tipo: 'numero', val: p ? p.kg : ehRemedio({ tipo: tipoNovo }) ? '' : 50, meio: true }, { n: 'base', rot: 'Em', tipo: 'select', val: p?.base || (ehRemedio({ tipo: tipoNovo }) ? 'L' : 'kg'), op: [['kg', 'Quilos'], ['L', 'Litros']], meio: true }, { n: 'carencia', rot: 'Carência (dias)', tipo: 'numero', val: p?.carencia, dica: 'Está no rótulo: quantos dias esperar para colher depois de passar. O app avisa na hora da panha.' },
        ...['n', 'p', 'k'].map((k, i) => ({ n: k, rot: ['N (%)', 'P (%)', 'K (%)'][i], tipo: 'numero', val: p?.[k], meio: true }))], mostrar: { kg: v => !solto(v), base: v => !solto(v), carencia: ehRemedio, n: v => !ehRemedio(v), p: v => !ehRemedio(v), k: v => !ehRemedio(v) },
      checar: v => pontosNPK(v) > 100 ? { n: 'A soma de N, P e K passa de 100%.' } : D.produtos.some(x => x.id !== id && x.nome.toLowerCase() === v.nome.toLowerCase()) ? { nome: 'Esse produto já está cadastrado.' } : {},
      aoSalvar: v => {
        if (ehRemedio(v)) v.n = v.p = v.k = 0; else if (!pontosNPK(v)) { const f = v.nome.match(/(\d{1,2})-(\d{1,2})-(\d{1,2})/), sabe = { ureia: [45, 0, 0], 'cloreto de potássio': [0, 0, 60], 'superfosfato simples': [0, 18, 0] }[v.nome.toLowerCase()]; const x = f ? f.slice(1).map(Number) : sabe; if (x && soma(x, y => y) <= 100) [v.n, v.p, v.k] = x; }
        if (solto(v)) { v.kg = v.un === 't' ? 1000 : 1; v.base = v.un === 'L' ? 'L' : 'kg'; }
        v.carencia = ehRemedio(v) ? Math.round(v.carencia) : 0;
        const novo = p?.id || novoId(); mudar(() => { if (p) Object.assign(p, v); else D.produtos.push({ id: novo, ...v }); }, 'Produto salvo'); depois?.(novo);
      }, apagar: p && !usa ? () => mudar(() => tirar('produtos', id), 'Produto apagado') : null });
  },
  remedio() { ACOES.produto('', null, novo => ACOES.compra('', null, false, novo), 'Remédio de folha'); },
  compra(id, e, cot, escolhido) {
    const c = D.compras.find(x => x.id === id), cotacao = c ? !!c.cotacao : !!cot;
    if (!D.produtos.length) return ACOES.produto('', null, novo => ACOES.compra('', null, cotacao, novo));
    abrirForm({ titulo: c ? (cotacao ? 'Editar cotação' : 'Editar compra') : cotacao ? 'Anotar cotação' : 'Anotar compra',
      campos: [{ n: 'produto', rot: 'Produto', tipo: 'select', val: c?.produto || escolhido || D.compras.at(-1)?.produto || '', op: [...D.produtos.map(p => [p.id, `${p.nome} (${p.un}${p.kg > 1 && p.un !== 't' ? ` de ${num(p.kg)} ${emLitro(p) ? 'L' : 'kg'}` : ''})`]), ['novo', 'Cadastrar outro produto']] }, { n: 'qtd', rot: 'Quantidade', tipo: 'numero', val: c?.qtd, obrig: true, meio: true }, { n: 'unitario', rot: 'Preço de cada', tipo: 'dinheiro', val: c?.unitario, obrig: true, meio: true },
        { n: 'frete', rot: 'Frete', tipo: 'dinheiro', val: c?.frete, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: c?.data || hoje(), meio: true }, { n: 'fornecedor', rot: 'Onde', val: c?.fornecedor, lista: usados('compras', 'fornecedor') }, ...(cotacao ? [] : pagoCampos(c, 'Já paguei'))], mostrar: cotacao ? null : pagoMostrar,
      resumo: v => { if (v.produto === 'novo') { setTimeout(() => ACOES.produto('', null, n => ACOES.compra(id, null, cotacao, n))); return ''; }
        const pr = produto(v.produto), md = emLitro(pr) ? 'L' : 'kg', kg = kgCompra(D, v), nut = precoNutriente(D, v), antes = D.compras.filter(x => x.id !== id && x.produto === v.produto && !x.cotacao && x.data <= (v.data || '9')).sort((a, b) => a.data.localeCompare(b.data)).at(-1), dif = antes && v.unitario ? (v.unitario / antes.unitario - 1) * 100 : 0;
        return (kg ? linhaRes(md === 'L' ? 'Volume' : 'Peso', `${num(kg)} ${md}`) : '') + (kg && v.unitario ? linhaRes(`Sai o ${md} por`, real(precoKg(D, v))) : '') + (nut && v.unitario ? linhaRes('Kg de nutriente', real(nut)) : '') + (antes && v.unitario ? linhaRes(`Última compra, ${data(antes.data)}`, `${real(antes.unitario)}${Math.abs(dif) >= 0.5 ? ` (${dif > 0 ? 'subiu' : 'caiu'} ${num(Math.abs(dif), 0)}%)` : ''}`) : '') + linhaRes('Total', real(totalCompra(v)), 'total'); },
      aoSalvar: v => mudar(() => salvarEm('compras', c, v, { safra: D.safraAtiva, ...(cotacao && { cotacao: true }) }), `${cotacao ? 'Cotação' : 'Compra'} de ${real(totalCompra(v))} anotada`), apagar: c ? () => mudar(() => tirar('compras', id), cotacao ? 'Cotação apagada' : 'Compra apagada') : null });
  },
  cotacao() { ACOES.compra('', null, true); },
  comprei(id) { mudar(() => { const c = D.compras.find(x => x.id === id); delete c.cotacao; c.data = hoje(); c.pago = false; c.vence = ''; }, 'Virou compra, ainda a pagar'); },
  aplicar(id) {
    const a = D.aplicacoes.find(x => x.id === id);
    abrirForm({ titulo: a ? 'Editar uso na lavoura' : 'Usei na lavoura', campos: [{ n: 'produto', rot: 'Produto', tipo: 'select', val: a?.produto || '', op: D.produtos.map(p => [p.id, p.nome]) }, { n: 'talhao', rot: 'Talhão', tipo: 'select', val: a?.talhao || '', op: opTalhao() }, { n: 'qtd', rot: 'Quantidade', tipo: 'numero', val: a?.qtd, obrig: true, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: a?.data || hoje(), meio: true }],
      resumo: v => { const p = produto(v.produto), t = talhao(v.talhao), sobra = arred(estoque(D, v.produto).saldo + (a?.produto === v.produto ? a.qtd : 0) - v.qtd); return linhaRes('Fica no barracão', un(sobra, p)) + (t?.pes && p.kg && v.qtd && p.tipo !== 'Remédio de folha' ? linhaRes('Por pé de café', `${num(v.qtd * p.kg * 1000 / t.pes, 1)} ${emLitro(p) ? 'mL' : 'g'}`) : '') + (t?.ha && p.kg && v.qtd ? linhaRes('Por hectare', `${num(v.qtd * p.kg / t.ha)} ${emLitro(p) ? 'L' : 'kg'}`) : '') + (ehRemedio(p) && p.carencia && v.data ? linhaRes('Pode colher a partir de', data(somaDias(v.data, p.carencia))) : '') + (sobra < 0 ? alerta('Usou mais do que comprou. Confira se falta anotar uma compra.') : ''); },
      aoSalvar: v => mudar(() => salvarEm('aplicacoes', a, v, { safra: D.safraAtiva }), `${un(v.qtd, produto(v.produto))} em ${talhao(v.talhao).nome}`), apagar: a ? () => mudar(() => tirar('aplicacoes', id), 'Uso apagado') : null });
  },

  despesa(id) {
    const x = D.despesas.find(y => y.id === id);
    abrirForm({ titulo: x ? 'Editar despesa' : 'Anotar despesa', campos: [{ n: 'valor', rot: 'Valor', tipo: 'dinheiro', val: x?.valor, obrig: true, meio: true }, { n: 'data', rot: 'Dia', tipo: 'data', val: x?.data || hoje(), meio: true }, { n: 'cat', rot: 'Tipo', tipo: 'select', val: x?.cat || CUSTOS[0], op: CUSTOS.map(c => [c, c]) }, { n: 'desc', rot: 'Descrição', val: x?.desc, dica: 'Adubo e remédio vão em Produtos, e vale vai no cadastro da pessoa.' }, ...pagoCampos(x, 'Já paguei')], mostrar: pagoMostrar,
      aoSalvar: v => mudar(() => salvarEm('despesas', x, v, { safra: D.safraAtiva }), `Despesa de ${real(v.valor)} anotada`), apagar: x ? () => mudar(() => tirar('despesas', id), 'Despesa apagada') : null });
  },
  quitar(id, e) { const x = D[e.dataset.lista].find(y => y.id === id); mudar(() => { x.pago = true; x.pagoEm = hoje(); }, e.dataset.lista === 'vendas' ? 'Venda recebida' : 'Conta paga'); },
  'mais-movs'() { ui.movs += 30; desenhar(); },

  'safra-passada'(id) {
    const s = D.safras.find(x => x.id === id), p = s?.passada, ano = anoDaSafra(hoje()) - 1;
    abrirForm({ titulo: s ? 'Editar safra passada' : 'Anotar safra passada', texto: 'Só os totais, para comparar com a de agora.', campos: [{ n: 'nome', rot: 'Nome', val: s?.nome ?? `Safra ${ano}`, obrig: true }, { n: 'sacas', rot: 'Sacas colhidas', tipo: 'numero', val: p?.sacas, obrig: true }, { n: 'custo', rot: 'Quanto gastou', tipo: 'dinheiro', val: p?.custo, obrig: true, meio: true }, { n: 'entrou', rot: 'Quanto vendeu', tipo: 'dinheiro', val: p?.entrou, meio: true }],
      checar: v => D.safras.some(x => x.id !== id && x.nome === v.nome) ? { nome: 'Já existe uma safra com esse nome.' } : {}, resumo: v => v.sacas && v.custo ? linhaRes('Custo da saca', real(Math.round(v.custo / v.sacas))) + linhaRes('Sobra', real(v.entrou - v.custo)) : '',
      aoSalvar: ({ nome, ...passada }) => mudar(() => salvarEm('safras', s, { nome, passada }), `${nome} anotada`), apagar: s ? () => mudar(() => tirar('safras', id), 'Safra apagada') : null });
  },
  safra(id) { if (D.safras.find(s => s.id === id).passada) return ACOES['safra-passada'](id); mudar(() => { D.safraAtiva = id; }, `${D.safras.find(s => s.id === id).nome} aberta`); },
  'nova-safra'() {
    const prox = Math.max(anoDaSafra(hoje()), ...D.safras.map(s => +(s.nome.match(/\d{4}/)?.[0] || 0) + 1));
    abrirForm({ titulo: 'Começar outra safra', texto: 'A safra atual fica guardada. Panhadores, talhões e o que há no barracão continuam. O que falta pagar ou receber e as sacas guardadas continuam aparecendo.', salvar: 'Começar safra', campos: [{ n: 'nome', rot: 'Nome', val: `Safra ${prox}`, obrig: true }], checar: v => D.safras.some(s => s.nome === v.nome) ? { nome: 'Já existe uma safra com esse nome.' } : {},
      aoSalvar: v => mudar(() => { const id = novoId(); D.safras.unshift({ id, nome: v.nome }); D.safraAtiva = id; }, `${v.nome} começou`) });
  },
  talhao(id) {
    const t = talhao(id), usa = t && ['panha', 'aplicacoes', 'lotes'].some(l => D[l].some(x => x.talhao === id));
    abrirForm({ titulo: t ? 'Editar talhão' : 'Novo talhão', campos: [{ n: 'nome', rot: 'Nome', val: t?.nome, obrig: true }, { n: 'ha', rot: 'Área (hectares)', tipo: 'numero', val: t?.ha, meio: true }, { n: 'pes', rot: 'Pés de café', tipo: 'numero', val: t?.pes, meio: true }, { n: 'variedade', rot: 'Variedade', val: t?.variedade, meio: true, lista: ['Mundo Novo', 'Catuaí Vermelho', 'Catuaí Amarelo', 'Arara', 'Bourbon', 'Catucaí', 'Conilon'] }, { n: 'preco', rot: `Preço do ${D.config.medida}`, tipo: 'dinheiro', val: t?.preco, meio: true }],
      aoSalvar: v => mudar(() => salvarEm('talhoes', t, v), `${v.nome} salvo`), apagar: t && !usa && D.talhoes.length > 1 ? () => mudar(() => tirar('talhoes', id), `${t.nome} apagado`) : null });
  },
  'dados-recibo'() {
    const c = D.config;
    abrirForm({ titulo: 'Seus dados no recibo', texto: 'Ficam só neste aparelho e saem nos recibos.', campos: [{ n: 'produtor', rot: 'Nome completo de quem declara', val: c.produtor, obrig: true }, { n: 'cpfProdutor', rot: 'CPF', val: c.cpfProdutor, teclado: 'numeric' }, { n: 'cidade', rot: 'Cidade da lavoura', val: c.cidade || c.local?.nome || '', obrig: true }],
      checar: v => v.cpfProdutor && !lerCpf(v.cpfProdutor) ? { cpfProdutor: 'Este CPF não confere. Veja os números.' } : {},
      aoSalvar: v => mudar(() => Object.assign(c, v, { cpfProdutor: lerCpf(v.cpfProdutor) }), 'Dados salvos') });
  },
  config() {
    const c = D.config;
    abrirForm({ titulo: 'Medidas e preços', campos: [{ n: 'fazenda', rot: 'Nome da fazenda ou sítio', val: c.fazenda }, { n: 'cafe', rot: 'Café da lavoura', tipo: 'select', val: cafe(), op: [['arabica', 'Arábica'], ['conilon', 'Conilon ou robusta']], dica: 'Define qual cotação aparece.' }, { n: 'medida', rot: 'Como chama a medida', tipo: 'select', val: c.medida, op: ['balaio', 'saco', 'jacá', 'alqueire', 'latão'].map(x => [x, x]), meio: true }, { n: 'litrosMedida', rot: 'Litros em cada', tipo: 'numero', val: c.litrosMedida, obrig: true, meio: true },
      { n: 'preco', rot: 'Preço de costume', tipo: 'dinheiro', val: c.preco, meio: true }, { n: 'litrosSaca', rot: 'Litros por saca pronta', tipo: 'numero', val: c.litrosSaca, obrig: true, meio: true }, { n: 'salarioMinimo', rot: 'Salário mínimo', tipo: 'dinheiro', val: c.salarioMinimo, obrig: true, meio: true, dica: 'Se o sindicato da região tiver piso maior, use o piso.' }, { n: 'funrural', rot: 'Funrural e Senar (%)', tipo: 'numero', val: c.funrural, zero: true, meio: true, dica: 'Confirme com o contador.' }],
      resumo: v => linhaRes('Mínimo garantido por dia', real(Math.round(v.salarioMinimo / 26))), aoSalvar: v => mudar(() => Object.assign(c, v), 'Ajustes salvos') });
  },
// Envia pelo menu do celular (WhatsApp, Drive, e-mail). Vai como .txt porque o Android não deixa compartilhar .json.
  async copia() {
    const arq = arquivoCopia(); if (!podeEnviar(arq)) return ACOES['baixar-copia']();
    try { await navigator.share({ files: [arq], title: 'Cópia do Caderno da Panha' }); } catch (e) {
      if (e.name !== 'AbortError' && e.name !== 'InvalidStateError') ACOES['baixar-copia']();
      return;
    }
    copiou('Confira se a cópia chegou onde você mandou.');
  },
  'baixar-copia'() { const arq = arquivoCopia(); baixar(arq.name, arq, arq.type); copiou('Cópia salva nos downloads deste aparelho. Guarde também fora dele.'); },
  'planilha-panha'() { planilha('panha', [['Dia', 'Panhador', 'Talhão', 'Tipo', 'Quantidade', 'Litros', 'Preço', 'Valor', 'Acertado'], ...[...daSafra(D, 'panha')].sort((a, b) => a.data.localeCompare(b.data)).map(p => [comoData(p.data).toLocaleDateString('pt-BR'), pessoa(p.pessoa)?.nome, talhao(p.talhao)?.nome, TIPOS[p.tipo], p.qtd, ehMedida(p) ? p.qtd * p.litros : 0, p.preco / 100, valorPanha(p) / 100, p.acerto ? 'Sim' : 'Não'])]); },
  'planilha-caixa'() { planilha('contas', [['Dia', 'Descrição', 'Tipo', 'Valor'], ...movimentos(D).reverse().map(m => [comoData(m.data).toLocaleDateString('pt-BR'), m.desc, m.cat, m.valor / 100])]); },
  async voltar() {
    const l = (await copiasInternas()).filter(x => x.chave !== `dia-${hoje()}`);
    if (!l.length) return avisar('Ainda não há cópia de outro dia. O app guarda uma por dia de uso.');
    const nome = x => { const q = new Date(x.quando); return `${x.chave.startsWith('dia-') ? `Fim do dia ${data(x.chave.slice(4))}` : `Antes de trocar, ${q.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}, ${x.d.pessoas.length} panhadores e ${x.d.panha.length} lançamentos`; };
    abrirForm({ titulo: 'Cópias automáticas', texto: 'O app guarda como o caderno ficou no fim de cada dia de uso. Elas ficam só neste aparelho.', salvar: 'Continuar', campos: [{ n: 'qual', rot: 'Voltar para', tipo: 'select', val: '0', op: l.map((x, i) => [String(i), nome(x)]) }], aoSalvar: v => trocarCaderno(l[+v.qual].d) });
  },
  exemplo() { mudar(() => { D = dadosExemplo(); }); },
  'ver-clima'() { if (!navigator.onLine) return avisar('Sem internet agora.'); buscarClima(); },
  cidade() {
    abrirForm({ titulo: 'Cidade da lavoura', salvar: 'Procurar', campos: [{ n: 'busca', rot: 'Nome da cidade', val: D.config.local?.nome.split(',')[0], obrig: true, dica: 'Só a cidade vai para o serviço de previsão, nada do caderno.' }],
      aoSalvar: async v => {
        let l = [];
        try { l = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v.busca)}&count=10&language=pt&countryCode=BR`)).json()).results || []; } catch { return avisar('Não consegui procurar. Confira a internet.'); }
        l = l.filter(x => Number.isFinite(x.latitude) && Number.isFinite(x.longitude)).map(x => ({ nome: [x.name, x.admin1].filter(Boolean).join(', '), lat: arred(x.latitude), lon: arred(x.longitude), extra: x.admin2 && x.admin2 !== x.name ? ` (${x.admin2})` : '' }));
        if (!l.length) return avisar('Não achei essa cidade. Tente só o nome, sem o estado.');
        abrirForm({ titulo: 'Qual delas?', salvar: 'Usar esta', campos: [{ n: 'qual', rot: 'Cidade', tipo: 'select', val: '0', op: l.map((x, i) => [String(i), x.nome + x.extra]) }], aoSalvar: ({ qual }) => { const { nome, lat, lon } = l[+qual]; mudar(() => { D.config.local = { nome, lat, lon }; }, `Previsão de ${nome}`); buscarClima(); } });
      } });
  },
  entrar() {
    const troca = !sinc && !semUso(D);
    abrirForm({ titulo: 'Entrar no caderno da família', texto: troca ? 'Se a família já tiver um caderno na nuvem, ele toma o lugar do que está neste celular. Antes, uma cópia do daqui vai para os downloads.' : '', salvar: 'Entrar', campos: [{ n: 'email', rot: 'E-mail', tipo: 'email', val: sessao?.email, obrig: true }, { n: 'senha', rot: 'Senha', tipo: 'senha', obrig: true }],
      aoSalvar: async v => {
        avisar('Entrando…');
        try { await entrarNaFamilia(v.email, v.senha); avisar(estadoNuvem === 'ok' ? 'Pronto. O caderno agora junta com o da família.' : 'Entrou, mas ainda não juntou tudo. O app tenta de novo sozinho.'); }
        catch (e) { console.warn(e); if (!sinc) { sessao = null; guardar('panha-sessao', null); } desenhar(); avisar(e.message === 'login' && e.status < 500 ? 'E-mail ou senha não conferem.' : e.status === 401 || e.status === 403 ? 'Esta conta ainda não foi liberada para o caderno.' : 'Não consegui entrar. Confira a internet e tente de novo.'); }
      } });
  },
  sair() {
    const n = pendentesDe(D, sinc.base).length;
    abrirForm({ titulo: 'Sair da conta?', texto: `O caderno continua neste celular, mas para de juntar com o da família.${n ? ` ${n} anotações ainda não foram enviadas.` : ''}`, salvar: 'Sair', aoSalvar: sairDaFamilia });
  },
  async juntar() { if (!navigator.onLine) return avisar('Sem internet agora. O app junta sozinho quando voltar.'); await sincronizar(); avisar(estadoNuvem === 'ok' ? 'Tudo junto com a família.' : 'Não deu certo agora. O app tenta de novo sozinho.'); },
  zerar() { if (sinc) return avisar('Este caderno é da família toda. Saia da conta antes de apagar daqui.'); abrirForm({ titulo: D.exemplo ? 'Começar o seu caderno' : 'Apagar tudo?', texto: D.exemplo ? 'Os dados de exemplo saem e o caderno fica em branco.' : 'Todas as safras, panhadores e contas saem deste aparelho. Faça uma cópia antes.', salvar: D.exemplo ? 'Começar' : 'Apagar tudo', aoSalvar: async () => { await guardarAntes(); mudar(() => { D = dadosVazios(); ui.talhao = ''; ui.precos = {}; }, 'Caderno em branco'); location.hash = '#inicio'; } }); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-acao]'); const naPanha = b?.closest('#tela') && abaAqui() === '#panha'; if (b && virarDia() && naPanha) return; if (b) ACOES[b.dataset.acao](b.dataset.id || '', b); });
document.addEventListener('change', e => {
  if (e.target.id === 'qual-dia' && e.target.value) { ui.data = e.target.value > hoje() ? hoje() : e.target.value; desenhar(); }
  if (e.target.id === 'qual-talhao') { ui.talhao = e.target.value; desenhar(); }
  if (e.target.id === 'restaurar') restaurar(e.target.files[0]);
});

// ---------- Recibo, cópia e planilha ----------
const arquivoCopia = () => new File([JSON.stringify(D)], `caderno-da-panha-${hoje()}.txt`, { type: 'text/plain' });
const podeEnviar = arq => !!navigator.canShare?.({ files: [arq] });
const temEnvio = () => podeEnviar(new File(['x'], 'x.txt', { type: 'text/plain' }));
function copiou(recado) { D.ultimaCopia = hoje(); gravar(); desenhar(); avisar(recado); }
const arquivoPdf = (nome, bytes) => new File([bytes], nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').toLowerCase() + '.pdf', { type: 'application/pdf' });
function mostrarPdf({ titulo, txt, arq, registro, falta = [], desfazer }) {
  const dlg = $('#folha'), envia = podeEnviar(arq);
  dlg.innerHTML = `<div class="folha"><h2 id="folha-titulo">${h(titulo)}</h2>${falta.length ? alerta(`Para valer na declaração, falta ${falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}.`) : ''}<p class="recibo">${h(txt)}</p>${registro ? `<label class="marca-ass"><input type="checkbox" data-r="assinado" ${registro.assinado ? 'checked' : ''}> A pessoa já assinou o papel</label>` : ''}
    <div class="acoes">${envia ? '<button type="button" class="botao cheio" data-r="enviar">Enviar PDF</button>' : ''}<button type="button" class="botao ${envia ? '' : 'cheio'}" data-r="baixar">Baixar PDF</button><button type="button" class="botao" data-r="texto">Enviar só o texto</button>${desfazer ? '<button type="button" class="botao perigo" data-r="desfazer">Desfazer acerto</button>' : ''}<button type="button" class="botao" data-folha="fechar">Fechar</button></div></div>`;
  dlg.querySelector('.folha').onclick = async e => {
    const r = e.target.dataset.r;
    if (r === 'enviar') { try { await navigator.share({ files: [arq] }); } catch (x) { if (x.name !== 'AbortError') { baixar(arq.name, arq, arq.type); avisar('Não consegui abrir o envio, então baixei o PDF.'); } } }
    if (r === 'baixar') { baixar(arq.name, arq, arq.type); avisar('PDF salvo nos downloads.'); }
    if (r === 'texto') compartilhar(txt);
    if (r === 'assinado') { const sim = e.target.checked; mudar(() => { if (sim) registro.assinado = true; else delete registro.assinado; }); }
    if (r === 'desfazer') { dlg.close(); desfazer(); }
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
const partesRecibo = p => ({ fazenda: D.config.fazenda, cidade: D.config.cidade, produtor: D.config.produtor, cpfProdutor: lerCpf(D.config.cpfProdutor), nome: p.nome, cpf: lerCpf(p.cpf) });
function contaRecibo(a) {
  const x = D.panha.filter(p => p.acerto === a.id), vales = D.vales.filter(v => v.acerto === a.id);
  return { x, t: totalPanha(x), vales: vales.filter(v => v.valor > 0), antes: -soma(vales.filter(v => v.valor < 0), v => v.valor) };
}
const sobraRecibo = a => a.sobra > 0 ? `Falta pagar no próximo acerto: ${real(a.sobra)}` : a.sobra < 0 ? `Vale que fica para o próximo acerto: ${real(-a.sobra)}` : '';
function textoRecibo(a, p) {
  const { x, t, vales, antes } = contaRecibo(a), de = a.de || x.map(y => y.data).sort()[0];
  return [`Recibo ${numeroRecibo(a)}${D.config.fazenda ? ', ' + D.config.fazenda : ''}`, `Panhador: ${p.nome}`, de && `${a.de ? 'Semana' : 'Serviço'} de ${data(de)} a ${data(a.ate)} (${a.dias} ${a.dias === 1 ? 'dia' : 'dias'})`, '',
    t.medidas && `${medida(t.medidas)}: ${real(soma(x.filter(ehMedida), valorPanha))}`, t.diarias && `${num(t.diarias)} ${t.diarias === 1 ? 'diária' : 'diárias'}: ${real(soma(x.filter(y => !ehMedida(y)), valorPanha))}`, antes && `Ficou do acerto anterior: ${real(antes)}`, vales.length && `Vales descontados: − ${real(soma(vales, v => v.valor))}`, a.complemento && `Complemento: ${real(a.complemento)}`,
    `Valor pago: ${real(a.liquido)}`, sobraRecibo(a) || null, '', `Pago em ${data(a.data)}, ${a.forma}`].filter(l => l || l === '').join('\n');
}
const comoPagou = f => ({ 'Dinheiro em mãos': 'em dinheiro, em mãos', Dinheiro: 'em dinheiro', Pix: 'por Pix', 'Transferência': 'por transferência', Cheque: 'em cheque' })[f] || (f ? `por ${f.toLowerCase()}` : 'pagos');
function dadosRecibo(a, p) {
  const { x, vales, antes } = contaRecibo(a), cheia = d => comoData(d).toLocaleDateString('pt-BR'), dias = x.map(y => y.data).sort(), adiantado = soma(vales.filter(v => v.tipo === 'dinheiro'), v => v.valor);
  return { ...partesRecibo(p), num: numeroRecibo(a), adiantado: adiantado ? `Também já tinha recebido ${real(adiantado)} em adiantamentos, nos dias descritos acima.` : '', pago: real(a.liquido), centavos: a.liquido, dia: cheia(a.data), forma: comoPagou(a.forma), sobra: sobraRecibo(a),
    periodo: dias.length ? `${a.de ? 'Semana' : 'Serviço'} de ${cheia(a.de || dias[0])} a ${cheia(a.ate)}, ${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}` : '',
    linhas: [...x].sort((m, n) => m.data.localeCompare(n.data)).map(y => [cheia(y.data), talhao(y.talhao)?.nome || '', y.tipo === 'diaria' ? `${num(y.qtd)} diária` : medida(y.qtd), real(y.preco), real(valorPanha(y))]),
    somas: [a.bruto && ['Produção e diárias', real(a.bruto)], antes && ['Ficou do acerto anterior', real(antes)], ...vales.map(v => [`${VALES[v.tipo]}, ${cheia(v.data)}`, '- ' + real(v.valor)]), a.complemento && ['Complemento', real(a.complemento)]].filter(Boolean) };
}
async function compartilhar(txt) {
  if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(txt); avisar('Texto copiado. É só colar no WhatsApp.'); } catch { avisar('Não consegui copiar neste navegador.'); }
}
function baixar(nome, conteudo, tipo) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function planilha(nome, linhas) {
  // Texto que começa com = + - @ viraria fórmula na planilha.
  const cel = v => typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  baixar(`${nome}-${nomeSafra().toLowerCase().replace(/[^\w]+/g, '-')}.csv`, '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
async function restaurar(arq) {
  if (!arq) return;
  $('#restaurar').value = '';
  let d; try { d = preparar(JSON.parse(await arq.text())); } catch { /* recusado abaixo */ }
  if (!backupValido(d)) return avisar('Este arquivo não é uma cópia do Caderno da Panha.');
  trocarCaderno(d);
}
function trocarCaderno(d) {
  abrirForm({ titulo: 'Restaurar esta cópia?', texto: `Ela tem ${d.pessoas.length} panhadores e ${d.panha.length} lançamentos. O que está agora no aparelho será trocado por ela${sinc ? ', aqui e nos celulares da família' : ''}.`, salvar: 'Restaurar', aoSalvar: async () => { await guardarAntes(); mudar(() => { D = d; ui.talhao = ''; ui.precos = {}; }, 'Cópia restaurada'); } });
}

// Quem deixa o app aberto de um dia para o outro não pode anotar no dia errado. Dia antigo escolhido de propósito fica.
let diaVisto = hoje();
function virarDia() {
  const agora = hoje(); if (agora === diaVisto) return false;
  const seguia = ui.data === diaVisto; diaVisto = agora;
  if (seguia) ui.data = agora;
  desenhar();
  if (seguia && abaAqui() === '#panha') avisar('O dia virou. A panha agora está em hoje.');
  return seguia;
}
const atualizar = () => { virarDia(); buscarCotacao(); buscarClima(); sincronizar(); };
const semCaderno = guardado(CHAVE) === null;
desenhar(); (semCaderno || ilegivel ? recuperarEspelho() : Promise.resolve(true)).then(ok => {
  if (ilegivel && !ok) avisar('Não consegui ler o caderno salvo. Restaure uma cópia em Ajustes.');
  if (ok && !semUso(D)) espelhar();
  atualizar();
});
addEventListener('pageshow', reler); addEventListener('focus', reler);
addEventListener('online', atualizar);
setInterval(() => { if (!document.hidden) { virarDia(); sincronizar(); } }, 45000);
// Quem deixa o app aberto também recebe o preço novo.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { reler(); atualizar(); } });
navigator.storage?.persist?.().then(x => { fixo = x; if (location.hash === '#ajustes' && !$('#folha').open) desenhar(); }).catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
