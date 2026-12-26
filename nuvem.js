'use strict';
// Caderno da família: cada anotação é um registro na nuvem. Funciona sem sinal e junta tudo quando a internet volta.
const NUVEM = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey), BASE_URL = CONFIG.supabaseUrl.replace(/\/+$/, '');
// Segunda cópia no IndexedDB: outro app do mesmo endereço, ou uma limpeza, pode esvaziar o localStorage.
const espelho = new Promise((ok, erro) => { const r = indexedDB.open('panha', 1); r.onupgradeneeded = () => r.result.createObjectStore('copia'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
espelho.catch(() => {});
let espelharDepois;
function espelhar() {
  clearTimeout(espelharDepois);
  espelharDepois = setTimeout(async () => { try { (await espelho).transaction('copia', 'readwrite').objectStore('copia').put({ caderno: JSON.stringify(D), sinc }, 'atual'); } catch { /* navegador sem IndexedDB */ } }, 50);
}
async function recuperarEspelho() {
  try {
    const db = await espelho, x = await new Promise((ok, erro) => { const r = db.transaction('copia').objectStore('copia').get('atual'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
    const d = x && preparar(JSON.parse(x.caderno));
    if (!backupValido(d) || semUso(d) || !semUso(D)) return;
    D = d; if (NUVEM && x.sinc) { sinc = x.sinc; guardar('panha-sinc', sinc); }
    gravar(); desenhar(); avisar('Caderno recuperado da cópia interna.');
  } catch { /* sem cópia */ }
}
const guardado = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const guardar = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } if (k === 'panha-sinc') espelhar(); };
let sessao = NUVEM ? guardado('panha-sessao') : null;     // { acesso, renovar, vence, email }
let sinc = NUVEM ? guardado('panha-sinc') : null;         // { base, cursor, vista }: existe quando este aparelho já entrou no caderno da família
let estadoNuvem = '';
const ligado = () => !!(NUVEM && sessao && sinc);

async function autenticar(tipo, corpo) {
  const r = await fetch(`${BASE_URL}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  if (!r.ok) throw Object.assign(Error('login'), { status: r.status });
  const j = await r.json();
  sessao = { acesso: j.access_token, renovar: j.refresh_token, vence: Date.now() + (j.expires_in - 60) * 1000, email: j.user?.email || sessao?.email || '' };
  guardar('panha-sessao', sessao);
}
let renovando = null;
async function pedir(caminho, op = {}) {
  if (Date.now() > sessao.vence) {
    renovando ??= autenticar('refresh_token', { refresh_token: sessao.renovar }).finally(() => { renovando = null; });
    try { await renovando; } catch (e) {
      // Login vencido: o caderno e o que falta enviar continuam no aparelho.
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { sessao = null; guardar('panha-sessao', null); desenhar(); }
      throw e;
    }
  }
  const r = await fetch(BASE_URL + caminho, { ...op, headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${sessao.acesso}`, ...op.headers } });
  if (!r.ok) throw Object.assign(Error(`${r.status} ${await r.text()}`), { status: r.status });
  return r;
}

let sincAtual = null, outraVez = false;
function sincronizar() {
  if (!ligado() || !navigator.onLine || D.exemplo) return Promise.resolve();
  if (sincAtual) { outraVez = true; return sincAtual; }
  sincAtual = (async () => {
    const antes = estadoNuvem;
    try { do { outraVez = false; await enviar(); await receber(); } while (outraVez && ligado()); estadoNuvem = 'ok'; if (sinc) { sinc.vista = Date.now(); guardar('panha-sinc', sinc); } }
    catch (e) { console.warn('nuvem', e); estadoNuvem = 'erro'; }
    finally { sincAtual = null; }
    if (antes !== estadoNuvem || location.hash === '#ajustes') desenhar();
  })();
  return sincAtual;
}
async function enviar() {
  const falta = pendentesDe(D, sinc.base);
  for (let i = 0; i < falta.length; i += 300) {
    const lote = falta.slice(i, i + 300);
    await pedir('/rest/v1/registros?on_conflict=lista,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(lote.map(({ lista, id, dados, apagado }) => ({ lista, id, dados, apagado }))) });
    lote.forEach(x => { if (x.apagado) delete sinc.base[x.chave]; else sinc.base[x.chave] = x.marca; });
    guardar('panha-sinc', sinc);
  }
}
async function receber() {
  // Volta 30 s para não perder gravações simultâneas; receber de novo não faz mal.
  const desde = sinc.cursor ? `&servidor_em=gte.${encodeURIComponent(new Date(new Date(sinc.cursor) - 30000).toISOString())}` : '', linhas = [];
  for (let p = 0; ; p += 500) {
    const l = await (await pedir(`/rest/v1/registros?select=lista,id,dados,apagado,servidor_em${desde}&order=servidor_em,lista,id&limit=500&offset=${p}`)).json();
    linhas.push(...l); if (l.length < 500) break;
  }
  if (!linhas.length) return;
  const mudou = aplicarLinhas(D, linhas, sinc.base);
  if (mudou && !gravar()) return;      // sem espaço: não avança, tenta de novo depois
  sinc.cursor = linhas.at(-1).servidor_em; guardar('panha-sinc', sinc);
  if (mudou) desenhar();
}

const semUso = d => d.exemplo || !['pessoas', 'panha', 'compras', 'despesas', 'vendas', 'lotes', 'secagens', 'produtos'].some(l => d[l].length);
async function entrarNaFamilia(email, senha) {
  await autenticar('password', { email, password: senha });
  if (sinc) return sincronizar();       // só tinha vencido o login
  const nuvemVazia = !(await (await pedir('/rest/v1/registros?select=id&limit=1')).json()).length;
  if (nuvemVazia) {
    // Conta não liberada também enxerga tudo vazio. Gravar a configuração tira a dúvida: sem permissão, dá erro 403 e nada muda aqui.
    const novo = D.exemplo ? dadosVazios() : D;
    await pedir('/rest/v1/registros?on_conflict=lista,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ lista: 'config', id: 'config', dados: novo.config, apagado: false }]) });
    D = novo;
  }
  else {
    if (!semUso(D)) ACOES.copia();
    D = { ...dadosVazios(), safras: [], talhoes: [] };
  }
  sinc = { base: {}, cursor: null, vista: 0 };
  if (!nuvemVazia) await receber();     // recebe antes de enviar qualquer coisa
  garantirMinimo(D); ui.talhao = ''; ui.precos = {}; gravar(); guardar('panha-sinc', sinc);
  await sincronizar(); desenhar();
}
async function sairDaFamilia() {
  await sincronizar();
  try { await pedir('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* sem internet: sai só daqui */ }
  sessao = sinc = null; guardar('panha-sessao', null); guardar('panha-sinc', null); desenhar();
}
