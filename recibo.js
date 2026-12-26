'use strict';
// Recibo em PDF feito aqui mesmo, sem biblioteca e sem internet. A4, letra Helvetica.
const LARG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
// Só letras que a fonte do PDF tem; o resto vira "?" em vez de estragar o arquivo.
const latim = t => String(t ?? '').normalize('NFC').replace(/[−–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[\u00a0\u202f\s]/g, ' ').replace(/[^\x20-\x7e\xa1-\xff]/g, '?');
const larguraTexto = (t, tam) => [...latim(t)].reduce((s, c) => s + (LARG[c.normalize('NFD').charCodeAt(0) - 32] ?? 556), 0) * tam / 1000;
function quebrar(t, tam, max) {
  const linhas = [''];
  for (let p of latim(t).split(' ')) {
    while (larguraTexto(p, tam) > max) { let n = p.length; while (n > 1 && larguraTexto(p.slice(0, n), tam) > max) n--; if (linhas.at(-1)) linhas.push(''); linhas[linhas.length - 1] = p.slice(0, n); linhas.push(''); p = p.slice(n); }
    const junto = linhas.at(-1) ? linhas.at(-1) + ' ' + p : p;
    if (larguraTexto(junto, tam) <= max) linhas[linhas.length - 1] = junto; else linhas.push(p);
  }
  return linhas;
}

function novoPdf() {
  const paginas = [[]], L = 595, A = 842, M = 50;
  const doc = {
    y: A - M, esq: M, dir: L - M, largura: L - 2 * M,
    cabe(alt) { if (doc.y - alt < M) { paginas.push([]); doc.y = A - M; return false; } return true; },
    texto(t, x, tam = 11, { forte = false, direita = false } = {}) {
      const px = direita ? x - larguraTexto(t, tam) : x;
      paginas.at(-1).push(`BT /${forte ? 'F2' : 'F1'} ${tam} Tf ${px.toFixed(2)} ${doc.y.toFixed(2)} Td (${latim(t).replace(/[\\()]/g, '\\$&')}) Tj ET`);
    },
    paragrafo(t, tam = 11, op) { for (const l of quebrar(t, tam * (op?.forte ? 1.08 : 1), doc.largura)) { doc.cabe(tam * 1.5); doc.texto(l, M, tam, op); doc.y -= tam * 1.5; } },
    risco(x1 = M, x2 = L - M, cinza = 0.7) { paginas.at(-1).push(`${cinza} G 0.7 w ${x1} ${doc.y.toFixed(2)} m ${x2} ${doc.y.toFixed(2)} l S`); },
    bytes() {
      const n = paginas.length, obj = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`,
        ...['Helvetica', 'Helvetica-Bold'].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
      paginas.forEach((p, i) => {
        const s = p.join('\n') + (n > 1 ? `\nBT /F1 9 Tf ${L - M - 60} 28 Td (${latim(`Página ${i + 1} de ${n}`)}) Tj ET` : '');
        obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
      });
      let s = '%PDF-1.4\n'; const pos = obj.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = s.length;
      s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
      return Uint8Array.from(s, c => c.charCodeAt(0));
    },
  };
  return doc;
}

// R$ 1.234,56 por extenso, como se escreve em recibo.
function porExtenso(centavos) {
  const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const Z = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'], C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  const ate999 = n => n === 100 ? 'cem' : [C[Math.floor(n / 100)], n % 100 < 20 ? U[n % 100] : [Z[Math.floor(n % 100 / 10)], U[n % 10]].filter(Boolean).join(' e ')].filter(Boolean).join(' e ');
  const reais = Math.floor(centavos / 100), cent = centavos % 100, mil = Math.floor(reais / 1000), resto = reais % 1000;
  if (reais > 999999) return '';
  const r = [mil && (mil === 1 ? 'mil' : ate999(mil) + ' mil'), resto && ate999(resto)].filter(Boolean).join(resto && (resto < 100 || resto % 100 === 0) ? ' e ' : ' ');
  return [reais && `${r} ${reais === 1 ? 'real' : 'reais'}`, cent && `${ate999(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`].filter(Boolean).join(' e ') || 'zero real';
}

// Assinaturas com o CPF embaixo do nome.
function assinaturas(p, d) {
  const { esq, dir } = p;
  p.y -= 56; p.risco(esq, 285, 0); p.risco(310, dir, 0); p.y -= 14;
  p.texto(quebrar(d.nome, 10, 230)[0], esq, 10); p.texto(quebrar(d.produtor || 'Produtor', 10, 230)[0], 310, 10); p.y -= 13;
  p.texto(`Quem recebeu${d.cpf ? `, CPF ${d.cpf}` : ''}`, esq, 9); p.texto(`Quem pagou${d.cpfProdutor ? `, CPF ${d.cpfProdutor}` : ''}`, 310, 9);
}
// d: { titulo, num, fazenda, cidade, produtor, cpfProdutor, nome, cpf, periodo, servico, linhas: [[dia, talhão, quantidade, preço, valor]], somas: [[texto, valor]], pago, centavos, dia, forma, adiantado, sobra }
function pdfRecibo(d) {
  const p = novoPdf(), { esq, dir } = p, cols = [esq, 125, 335, 430, dir];
  p.y -= 10; p.texto(d.titulo || 'Recibo de pagamento', esq, 20, { forte: true }); p.texto(d.pago, dir, 20, { forte: true, direita: true }); p.y -= 18;
  p.texto(d.num ? `Número ${d.num}` : 'Panha de café', esq, 11); p.y -= 14; p.risco(); p.y -= 22;
  if (d.fazenda || d.produtor) p.paragrafo(`Quem paga: ${[d.produtor, d.cpfProdutor && `CPF ${d.cpfProdutor}`, d.fazenda, d.cidade].filter(Boolean).join(', ')}`);
  p.paragrafo(`Quem recebe: ${d.nome}${d.cpf ? `, CPF ${d.cpf}` : ''}`);
  p.paragrafo(`Serviço: ${d.servico || 'colheita manual de café'}`);
  if (d.periodo) p.paragrafo(d.periodo);
  if (d.linhas.length) {
    const cabeca = () => { ['Dia', 'Talhão', 'Quantidade', 'Preço', 'Valor'].forEach((t, i) => p.texto(t, cols[i], 10, { forte: true, direita: i > 1 })); p.y -= 7; p.risco(); p.y -= 15; };
    p.y -= 12; cabeca();
    for (const l of d.linhas) { if (!p.cabe(18)) cabeca(); l.forEach((t, i) => p.texto(i === 1 ? quebrar(t, 10, 120)[0] : t, cols[i], 10, { direita: i > 1 })); p.y -= 6; p.risco(esq, dir, 0.88); p.y -= 13; }
  }
  p.y -= 6;
  for (const [t, v] of d.somas) { p.cabe(18); p.texto(t, esq, 11); p.texto(v, dir, 11, { direita: true }); p.y -= 18; }
  p.cabe(230); p.y -= 4; p.risco(); p.y -= 22;
  const ext = porExtenso(d.centavos);
  p.paragrafo(`Recebi${d.produtor ? ` de ${d.produtor}` : ''} ${d.pago}${ext ? ` (${ext})` : ''}, ${d.forma}, pelo serviço descrito neste recibo.`, 12, { forte: true });
  if (d.adiantado) p.paragrafo(d.adiantado);
  if (d.sobra) p.paragrafo(d.sobra);
  p.y -= 6; p.paragrafo([d.cidade, d.dia].filter(Boolean).join(', '));
  assinaturas(p, d);
  return p.bytes();
}

// d: { titulo, quem: [linhas], grupos: [{ nome, cpf, linhas: [[data, recibo, forma, valor]], total }], total, nota }
function pdfRelatorio(d) {
  const p = novoPdf(), { esq, dir } = p, cols = [esq, 125, 290, dir];
  p.y -= 10; p.paragrafo(d.titulo, 18, { forte: true }); d.quem.forEach(t => p.paragrafo(t)); p.y -= 2; p.risco(); p.y -= 6;
  for (const g of d.grupos) {
    const cabeca = () => { ['Pago em', 'Recibo', 'Forma', 'Valor'].forEach((t, i) => p.texto(t, cols[i], 10, { forte: true, direita: i > 2 })); p.y -= 7; p.risco(); p.y -= 15; };
    p.cabe(90); p.y -= 18; p.paragrafo(`${g.nome}, ${g.cpf ? `CPF ${g.cpf}` : 'sem CPF anotado'}`, 12, { forte: true }); p.y -= 2; cabeca();
    for (const l of g.linhas) { if (!p.cabe(18)) cabeca(); l.forEach((t, i) => p.texto(t, cols[i], 10, { direita: i > 2 })); p.y -= 6; p.risco(esq, dir, 0.88); p.y -= 13; }
    p.cabe(18); p.texto('Soma', esq, 11, { forte: true }); p.texto(g.total, dir, 11, { forte: true, direita: true }); p.y -= 16;
  }
  p.cabe(90); p.y -= 8; p.risco(esq, dir, 0); p.y -= 20; p.texto('Total pago', esq, 14, { forte: true }); p.texto(d.total, dir, 14, { forte: true, direita: true }); p.y -= 24;
  p.paragrafo(d.nota, 9);
  return p.bytes();
}
if (typeof module !== 'undefined') module.exports = { pdfRecibo, pdfRelatorio, porExtenso, quebrar, larguraTexto };
