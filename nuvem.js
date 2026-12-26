'use strict';
// Caderno da família: cada anotação é um registro na nuvem. Funciona sem sinal e junta tudo quando a internet volta.
const NUVEM = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey), BASE_URL = CONFIG.supabaseUrl.replace(/\/+$/, '');
// Segunda cópia no IndexedDB: outro app do mesmo endereço, ou uma limpeza, pode esvaziar o localStorage.
const espelho = new Promise((ok, erro) => { const r = indexedDB.open('panha', 1); r.onupgradeneeded = () => r.result.createObjectStore('copia'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
espelho.catch(() => {});
let espelharDepois;
const naCopia = async (modo, fazer) => { const t = (await espelho).transaction('copia', modo), r = fazer(t.objectStore('copia')); return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); }); };
// 'atual' é o caderno de agora; 'dia-AAAA-MM-DD' é como ele ficou naquele dia (10 últimos dias de uso). Caderno vazio não entra.
function espelhar() {
  clearTimeout(espelharDepois);
  espelharDepois = setTimeout(async () => {
    const caderno = JSON.stringify(D), guarda = !semUso(D);
    try {
      await naCopia('readwrite', c => { c.put({ caderno, sinc }, 'atual'); if (guarda) c.put({ caderno, quando: Date.now() }, `dia-${hoje()}`); });
      if (guarda) await limparCopias('dia-', 10);
    } catch { /* navegador sem IndexedDB ou sem espaço */ }
  }, 50);
}
const limparCopias = async (tipo, ficam) => { const k = (await naCopia('readonly', c => c.getAllKeys())).filter(x => x.startsWith(tipo)).sort().slice(0, -ficam); if (k.length) await naCopia('readwrite', c => { k.forEach(x => c.delete(x)); }); };
// Antes de apagar ou trocar o caderno inteiro, guarda o que estava aqui.
async function guardarAntes() {
  if (semUso(D)) return;
  const caderno = JSON.stringify(D), quando = Date.now();
  try { await naCopia('readwrite', c => { c.put({ caderno, quando }, `antes-${quando}`); }); await limparCopias('antes-', 5); } catch { /* idem */ }
}
async function copiasInternas() {
  try {
    const chaves = await naCopia('readonly', c => c.getAllKeys()), l = await naCopia('readonly', c => c.getAll());
    return l.map((x, i) => { let d; try { d = preparar(JSON.parse(x.caderno)); } catch { /* estragada: fica de fora */ } return { chave: chaves[i], quando: x.quando || 0, d }; }).filter(x => x.chave !== 'atual' && backupValido(x.d)).sort((a, b) => b.quando - a.quando);
  } catch { return []; }
}
async function recuperarEspelho() {
  try {
    const x = await naCopia('readonly', c => c.get('atual'));
    let d; try { d = x && preparar(JSON.parse(x.caderno)); } catch { /* tenta as dos dias */ }
    const boa = backupValido(d) && !semUso(d);
    if (!boa) { d = (await copiasInternas()).find(y => y.chave.startsWith('dia-'))?.d; if (!d) return false; }
    if (!semUso(D)) return false;
    D = d; if (NUVEM && boa && x.sinc) { sinc = x.sinc; guardar('panha-sinc', sinc); }
    gravar(); desenhar(); avisar('Caderno recuperado da cópia interna.'); return true;
  } catch { return false; /* sem cópia */ }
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
  // O app e o site do mesmo celular dividem o login: se o outro já renovou, usa o dele. Renovar duas vezes derrubaria os dois.
  if (Date.now() > sessao.vence) { const s = guardado('panha-sessao'); if (s?.vence > sessao.vence) sessao = s; }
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

const DE_USO = ['pessoas', 'panha', 'compras', 'despesas', 'vendas', 'lotes', 'secagens', 'produtos'], semUso = d => d.exemplo || !DE_USO.some(l => d[l].length);
async function entrarNaFamilia(email, senha) {
  await autenticar('password', { email, password: senha });
  if (sinc) return sincronizar();       // só tinha vencido o login
  const ler = async (listas, limite) => (await pedir(`/rest/v1/registros?select=lista,id,dados&apagado=is.false&lista=in.(${listas})&limit=${limite}`)).json();
  const emBranco = !(await ler(DE_USO, 1)).length, sobras = emBranco ? await ler(['config', 'safras', 'talhoes'], 500) : [];
  // Um aparelho com o caderno em branco pode ter entrado antes. Ele não pode tomar o lugar de um caderno com anotações.
  const valeODaqui = emBranco && (!sobras.length || !semUso(D)), base = {};
  if (valeODaqui) {
    // Conta não liberada também enxerga tudo vazio. Gravar a configuração tira a dúvida: sem permissão, dá erro 403 e nada muda aqui.
    const novo = D.exemplo ? dadosVazios() : D;
    await pedir('/rest/v1/registros?on_conflict=lista,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ lista: 'config', id: 'config', dados: novo.config, apagado: false }]) });
    D = novo;
    // A safra e o talhão de fábrica do aparelho em branco saem da nuvem no primeiro envio.
    sobras.filter(x => x.lista === 'safras' || x.lista === 'talhoes' && x.dados.nome === 'Lavoura' && !x.dados.ha && !x.dados.pes).forEach(x => { base[`${x.lista}/${x.id}`] = ''; });
  }
  else {
    if (!semUso(D)) { await guardarAntes(); ACOES['baixar-copia'](); }
    D = { ...dadosVazios(), safras: [], talhoes: [] };
  }
  sinc = { base, cursor: null, vista: 0 };
  if (!valeODaqui) await receber();     // recebe antes de enviar qualquer coisa
  garantirMinimo(D); ui.talhao = ''; ui.precos = {}; gravar(); guardar('panha-sinc', sinc);
  await sincronizar(); desenhar();
}
async function sairDaFamilia() {
  await sincronizar();
  try { await pedir('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* sem internet: sai só daqui */ }
  sessao = sinc = null; guardar('panha-sessao', null); guardar('panha-sinc', null); desenhar();
}
