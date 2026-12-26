// Busca o indicador do café no quadro que o Cepea oferece para outros sites e guarda em cotacao.json.
// Roda sozinho no GitHub (.github/workflows/cotacao.yml). À mão: node buscar-cotacao.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const INDICADORES = { arabica: 23, conilon: 24 };
const ARQUIVO = new URL('cotacao.json', import.meta.url);

// Devolve { data: 'aaaa-mm-dd', valor: centavos } ou null se o quadro mudou de formato.
export function lerQuadro(html) {
  const corpo = html.split('<tbody>')[1]?.replace(/<[^>]*>/g, ' ') || '';
  const m = corpo.match(/(\d{2})\/(\d{2})\/(\d{4})[\s\S]*?R\$\s*([\d.]+,\d{2})/);
  return m && { data: `${m[3]}-${m[2]}-${m[1]}`, valor: Math.round(Number(m[4].replace(/\./g, '').replace(',', '.')) * 100) };
}
// Número absurdo é erro de leitura, não mercado: melhor ficar com o de ontem.
export function juntar(lista, novo, hoje) {
  const ult = lista.at(-1);
  if (novo.data > hoje || novo.valor < 10000 || novo.valor > 1000000) throw Error(`valor estranho: ${JSON.stringify(novo)}`);
  if (ult && (novo.valor > ult.valor * 1.5 || novo.valor < ult.valor / 1.5)) throw Error(`mudou demais de ${ult.valor} para ${novo.valor}`);
  return [...lista.filter(x => x.data !== novo.data), novo].sort((a, b) => a.data.localeCompare(b.data)).slice(-260);
}

async function principal() {
  let guardado = {}; try { guardado = JSON.parse(readFileSync(ARQUIVO, 'utf8')); } catch { /* primeira vez */ }
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), fim = { fonte: 'Cepea/Esalq' };
  const res = await Promise.allSettled(Object.entries(INDICADORES).map(async ([nome, id]) => {
    fim[nome] = guardado[nome] || [];
    const r = await fetch(`https://www.cepea.org.br/br/widgetproduto.js.php?id_indicador%5B%5D=${id}`, { headers: { 'user-agent': 'caderno-da-panha/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Error(`${nome}: o Cepea respondeu ${r.status}`);
    const q = lerQuadro(await r.text()); if (!q) throw Error(`${nome}: não achei o preço no quadro`);
    fim[nome] = juntar(fim[nome], q, hoje); console.log(nome, q.data, q.valor / 100);
  }));
  writeFileSync(ARQUIVO, JSON.stringify({ fonte: fim.fonte, arabica: fim.arabica, conilon: fim.conilon }) + '\n');
  const erros = res.filter(r => r.status === 'rejected'); erros.forEach(e => console.error(String(e.reason)));
  if (erros.length) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
