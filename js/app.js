/* ROTAS DE CAMPO — Executivo de Chopp e Promotor (app offline / PWA) */
const S = { usuario: null, token: null, pacote: null, clientes: [], porCod: {}, visitasServ: [], outbox: [], enviados: [],
  tela: 'login', rota: null, passo: 0, filtros: { vend: '', dia: '', cidade: '', busca: '', fixo: '' }, draft: null, msg: null, sincronizando: false, modal: null };
const $app = document.getElementById('app');
const mesAtual = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const hoje = () => new Date().toLocaleDateString('pt-BR');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = v => (v == null || v === '' || isNaN(v) ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const n1 = v => (v == null || v === '' ? '–' : (Math.round(Number(v) * 10) / 10).toLocaleString('pt-BR'));
const rs = v => (v == null || v === '' || isNaN(v) ? '–' : 'R$ ' + n2(v));
const num = v => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? null : n; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const uniq = a => [...new Set(a.filter(Boolean))].sort((x, y) => String(x).localeCompare(String(y), 'pt-BR', { numeric: true }));
const perfilCfg = () => PERFIS[S.usuario.perfil] || PERFIS._OUTROS;
const R = () => S.draft.r;
function setPath(o, p, v) { const k = p.split('.'); k.slice(0, -1).forEach(x => o = o[x] = o[x] || {}); o[k[k.length - 1]] = v; }
function getPath(o, p) { return p.split('.').reduce((a, k) => a == null ? undefined : a[k], o); }
function nomeMes(voltar) { const [a, m] = String(S.pacote.mes || mesAtual()).split('-').map(Number), d = new Date(a, m - 1 - voltar, 1); return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()]; }

/* ---------------------------- INICIALIZAÇÃO ---------------------------- */
async function iniciar() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  S.token = await DB.get('token'); S.usuario = await DB.get('usuario');
  S.outbox = (await DB.get('outbox')) || []; S.visitasServ = (await DB.get('visitas')) || []; S.enviados = (await DB.get('enviados')) || [];
  const pac = await DB.get('pacote'); if (pac) carregarPacote(pac);
  S.draft = (await DB.get('rascunho')) || null;
  const vend = S.usuario && S.usuario.perfil === 'VENDEDOR';
  S.tela = !S.token ? 'login' : vend ? 'hub' : S.pacote ? 'resumo' : 'login';
  if (S.token && mAcesso()) { await mIniciar(); await eIniciar(); }
  render();
  if (S.tela === 'resumo') sincronizar();
  if (S.tela === 'hub') { mAtualizar(true); eAtualizar(true); }
  window.addEventListener('online', () => { render(); sincronizar(); });
  window.addEventListener('offline', render);
}
function carregarPacote(p) {
  S.pacote = p;
  S.clientes = p.clientes.map(a => { const o = {}; p.colsClientes.forEach((c, i) => o[c] = a[i]); o.fixos = String(o.fixo || '').split('|').filter(Boolean); return o; });
  S.porCod = {}; S.clientes.forEach(c => S.porCod[c.cod] = c);
}
async function sincronizar(forcar) {
  if (S.sincronizando || !S.token || !navigator.onLine) return;
  if (S.usuario && S.usuario.perfil === 'VENDEDOR') return mAtualizar(true);   // vendedor: só merchandising
  S.sincronizando = true; const tinha = S.outbox.length; render();
  try {
    for (const v of [...S.outbox]) {
      const r = await API.chamar({ acao: 'enviar', token: S.token, visita: v }, 120000);
      if (r.erro === 'SESSAO_EXPIRADA') return sair('Sessão expirada. Entre novamente.');
      if (r.ok) {
        S.outbox = S.outbox.filter(x => x.id !== v.id);
        S.enviados = S.enviados.filter(x => x.id !== v.id && x.mes === mesAtual());
        S.enviados.push({ id: v.id, mes: v.mes, data: v.data, rota: v.rota, cod: v.cod, fantasia: v.fantasia, login: S.usuario.login, enviadoEm: Date.now() });
        await DB.set('enviados', S.enviados);
      } else v.erroEnvio = r.msg || r.erro;
      await DB.set('outbox', S.outbox);
    }
    const ver = await API.chamar({ acao: 'versao', token: S.token });
    if (ver.erro === 'SESSAO_EXPIRADA') return sair('Sessão expirada. Entre novamente.');
    if (forcar || !S.pacote || ver.versao !== S.pacote.versao) {
      const d = await API.chamar({ acao: 'dados', token: S.token }, 180000);
      if (d.ok) { S.usuario = d.usuario; await DB.set('usuario', d.usuario); await DB.set('pacote', d.pacote); carregarPacote(d.pacote); }
    }
    const vs = await API.chamar({ acao: 'visitas', token: S.token, mes: mesAtual() });
    if (vs.ok) {
      S.visitasServ = vs.visitas; await DB.set('visitas', vs.visitas);
      const ids = new Set(vs.visitas.map(x => x.id));
      S.enviados = S.enviados.filter(x => !ids.has(x.id) && Date.now() - x.enviadoEm < 10 * 60 * 1000); await DB.set('enviados', S.enviados);
    }
  } catch (e) { console.warn('sync', e); }
  finally { S.sincronizando = false; if (tinha && !S.outbox.length && !M.fila.length) envioConcluido();
    const err = S.outbox.find(x => x.erroEnvio); if (err && M.ov) M.ov.erro = err.erroEnvio;
    render(); if (mAcesso()) mAtualizar(true); }
}
async function sair(msg) {
  if (S.outbox.length && !confirm('Há ' + S.outbox.length + ' visita(s) não enviada(s). Sair mesmo assim? (elas ficam salvas no aparelho)')) return;
  await DB.del('token'); S.token = null; S.tela = 'login'; S.msg = msg || null; S.sincronizando = false; render();
}

/* ------------------------------ CONSULTAS ------------------------------ */
function minhasVisitas() {
  const me = S.usuario.login, mes = mesAtual();
  const serv = S.visitasServ.filter(v => v.login === me && v.mes === mes), ids = new Set(serv.map(v => v.id));
  const loc = S.enviados.filter(v => v.mes === mes && !ids.has(v.id)); loc.forEach(v => ids.add(v.id));
  const pend = S.outbox.filter(v => v.mes === mes && !ids.has(v.id)).map(v => ({ ...v, pendente: true }));
  return [...pend, ...loc, ...serv].sort((a, b) => String(b.id).localeCompare(String(a.id)));
}
const visitasPdv = (cod, rota) => minhasVisitas().filter(v => v.cod === cod && (!rota || v.rota === rota));
function clientesDaRota(rota) {
  const t = ROTAS[rota].lista;
  return S.clientes.filter(c => t === 'chop' ? c.chop : t === 'prom' ? c.prom : true);
}
function filtrados() {
  const f = S.filtros, b = f.busca.trim().toLowerCase();
  return clientesDaRota(S.rota).filter(c => (!f.vend || c.vend === f.vend) && (!f.dia || c.dia === f.dia) && (!f.cidade || c.cidade === f.cidade) &&
    (S.rota !== 'PROMOTOR' || !f.fixo || (f.fixo === 'todos' ? c.fixos.length : c.fixos.includes(f.fixo))) &&
    (!b || c.cod.includes(b) || c.fantasia.toLowerCase().includes(b) || c.razao.toLowerCase().includes(b)));
}
// Comodato: semáforo de dias para vencer
function semaforo(dias) {
  if (dias < 0) return { cor: 'erro', bg: 'alerta-v', txt: `Vencido há ${-dias} dia(s)`, plano: true };
  if (dias <= DIAS_ALERTA_COMODATO) return { cor: 'am', bg: 'alerta', txt: `Vence em ${dias} dia(s)`, plano: true };
  return { cor: 'sobe', bg: 'ok', txt: `OK – vence em ${dias} dia(s)`, plano: false };
}
// Chopp comprado (exp): [ProdCod, Marca, Litros, meses, última, Tab, Preço, qtd atual, ant, retrasado]
const ehAderido = tab => (S.pacote.tabAderido || [459, 349, 350]).includes(Number(tab));
function choppDoPdv(cod) {
  return ((S.pacote.exp || {})[cod] || []).map(x => ({ cod: x[0], marca: x[1], litros: x[2], bits: x[3], ult: x[4], tab: x[5], preco: x[6], qtd: [x[7], x[8], x[9]],
    aderido: ehAderido(x[5]), litro: x[2] ? x[6] / x[2] : null, noMes: !!(x[3] & 1) })).sort((a, b) => (b.noMes - a.noMes) || a.marca.localeCompare(b.marca));
}

/* ------------------------------ TELAS ------------------------------ */
function render() {
  const telas = { login: tLogin, resumo: tResumo, lista: tLista, visita: tVisita, merch: tMerch, hub: tHub, exec: tExec, valid: tValid };
  $app.innerHTML = (S.tela !== 'login' ? cabecalho() + barraEnvio() : '') + (telas[S.tela] || tLogin)() + (S.modal || '') + (S.tela !== 'login' ? telaEnvio() : '');
  if (S.tela === 'lista' && S._focoBusca) { const b = document.getElementById('busca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }
}
function cabecalho() {
  const on = navigator.onLine;
  return `<header class="top"><img class="marca" src="img/icone-192.png" alt="">
    <div class="quem"><b>${esc(S.usuario.nome || S.usuario.login)}</b><small>${esc(perfilCfg().nome)}</small></div>
    <div class="st ${on ? 'on' : 'off'}">${S.sincronizando ? '⟳ sincronizando' : on ? '● online' : '● offline'}${S.outbox.length ? ` · ${S.outbox.length} pendente(s)` : ''}</div></header>`;
}
function tLogin() {
  return `<section class="login"><div class="logo"><img src="img/logo.png" alt="Lince Distribuidora"><span>Execução Trade e Marketing</span></div>
    ${S.msg ? `<div class="aviso erro">${esc(S.msg)}</div>` : ''}
    <form id="fLogin"><label>Login<input name="login" autocomplete="username" autocapitalize="none" required value="${esc(S._login || S.usuario?.login || '')}"></label>
      <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label><button class="btn pri" type="submit">Entrar</button></form>
    <p class="dica" style="text-align:center">versão ${VERSAO_APP}</p></section>`;
}
async function fazerLogin(form) {
  const login = form.login.value.trim(), senha = form.senha.value; S._login = login; S.msg = 'Entrando...'; render();
  try {
    const r = await API.chamar({ acao: 'login', login, senha });
    if (!r.ok) { S.msg = r.erro; return render(); }
    if (S.usuario && S.usuario.login !== r.usuario.login) { await DB.clear(); S.outbox = []; S.visitasServ = []; S.enviados = []; S.draft = null; S.pacote = null; await mLimpar(); }
    S.token = r.token; S.usuario = r.usuario; await DB.set('token', r.token); await DB.set('usuario', r.usuario);
    if (mAcesso()) { await mIniciar(); await eIniciar(); }
    if (r.usuario.perfil === 'VENDEDOR') { S.msg = null; S.tela = 'hub'; render(); mAtualizar(true); return eAtualizar(true); }   // vendedor: execução de merchandising (pedidos + execução)
    S.msg = 'Baixando a base...'; render();
    const d = await API.chamar({ acao: 'dados', token: S.token }, 180000);
    if (!d.ok) { S.msg = d.erro; return render(); }
    await DB.set('pacote', d.pacote); carregarPacote(d.pacote);
    S.msg = null; S.tela = 'resumo'; render(); sincronizar();
  } catch (e) { S.msg = e.message === 'OFFLINE' ? 'Sem internet. Conecte-se para o primeiro acesso.' : 'Falha: ' + e.message; render(); }
}
function tResumo() {
  const vs = minhasVisitas(), rotas = perfilCfg().rotas;
  return `<section>
    ${S.draft ? `<div class="aviso info">Visita em andamento: <b>${esc(S.draft.fantasia)}</b> (${esc(ROTAS[S.draft.rota].curto)}).
      <div class="lin" style="margin-top:6px"><button class="btn peq pri" data-acao="continuar">Continuar</button><button class="btn peq" data-acao="descartar">Descartar</button></div></div>` : ''}
    <h2>Visitas de ${mesAtual().split('-').reverse().join('/')}</h2>
    <div class="cards-rota">${rotas.map(k => { const n = vs.filter(v => v.rota === k).length, m = METAS[k];
      return `<button class="card rota-card" data-acao="escolherRota" data-v="${k}"><span class="ic">${ROTAS[k].icone}</span><b>${esc(ROTAS[k].nome)}</b>
        <span class="big">${n}${m ? `<small>/${m}</small>` : ''}</span><small>${m ? (n >= m ? '✔ meta batida' : 'faltam ' + (m - n)) : 'visita(s) no mês'} · ${esc(ROTAS[k].desc)}</small></button>`; }).join('')}</div>
    <p class="dica">Toque numa rota para escolher o PDV e iniciar a visita.</p>
    ${mCardsInicio()}${vCardInicio()}
    <div class="lin" style="margin-top:12px"><button class="btn" data-acao="sync">⟳ Sincronizar</button><button class="btn" data-acao="sair">Sair</button></div>
    <p class="dica">Base atualizada em ${esc(S.pacote.atualizado || '–')}.</p></section>`;
}
// Visitas do mês da pessoa (com o link do PDF), mostradas dentro de cada rota
function listaVisitas(vs) {
  return `<ul class="lista">${vs.slice(0, 60).map(v => `<li><div style="flex:1"><b>${esc(v.cod)} – ${esc(v.fantasia || (S.porCod[v.cod] || {}).fantasia || '')}</b>
      <small>${esc(v.data)} · ${esc((ROTAS[v.rota] || {}).curto || v.rota)}</small></div>
      ${v.pendente ? `<span class="tag pend">${v.erroEnvio ? '⚠ ' + esc(v.erroEnvio) : 'pendente'}</span>` : v.pdf && /^https/.test(v.pdf) ? `<a class="tag ok" href="${esc(v.pdf)}" target="_blank">PDF</a>` : '<span class="tag ok">enviada</span>'}</li>`).join('') || '<li><small>Nenhuma visita ainda.</small></li>'}</ul>`;
}
function tLista() {
  const f = S.filtros, base = clientesDaRota(S.rota), bv = base.filter(c => !f.vend || c.vend === f.vend), bd = bv.filter(c => !f.dia || c.dia === f.dia);
  const l = filtrados(), mostrar = l.slice(0, 150), rt = ROTAS[S.rota];
  const sel = (k, rot, opts) => `<label>${rot}<select data-filtro="${k}"><option value="">Todos</option>${opts.map(x => `<option ${x === f[k] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  const dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].filter(d => bv.some(c => c.dia === d)).concat(uniq(bv.map(c => c.dia)).filter(d => !/^(Segunda|Terça|Quarta|Quinta|Sexta|Sábado)$/.test(d)));
  return `<section><button class="voltar" data-acao="ir" data-v="resumo">‹ Resumo</button>
    <h2>${rt.icone} ${esc(rt.nome)}</h2>
    ${(() => { const vr = minhasVisitas().filter(v => v.rota === S.rota); const pend = vr.filter(v => v.pendente).length;
      return `<details class="card minhas" ${S.verVisitas ? 'open' : ''} data-det="verVisitas"><summary><b>Minhas visitas do mês nesta rota (${vr.length})</b>${pend ? ` <span class="tag pend">${pend} pendente(s)</span>` : ''}</summary>${listaVisitas(vr)}</details>`; })()}
    ${S.rota === 'PROMOTOR' && base.some(c => c.fixos.length) ? `<div class="filtros"><label>📌 Clientes fixos<select data-filtro="fixo"><option value="">Todos os PDVs</option>
      <option value="todos" ${f.fixo === 'todos' ? 'selected' : ''}>Só os fixos (todos os dias)</option>${DIAS_SEMANA.filter(d => base.some(c => c.fixos.includes(d))).map(d => `<option value="${d}" ${f.fixo === d ? 'selected' : ''}>Fixos de ${d}</option>`).join('')}</select></label></div>` : ''}
    <div class="filtros">${sel('vend', 'Vendedor', uniq(base.map(c => c.vend)))}${sel('dia', 'Rota (dia)', dias)}${sel('cidade', 'Cidade', uniq(bd.map(c => c.cidade)))}</div>
    <input id="busca" class="busca" type="search" placeholder="Buscar código ou nome" value="${esc(f.busca)}" data-filtro="busca">
    ${S.rota === 'CONQUISTA' ? '<button class="btn peq" data-acao="pdvNovo">+ PDV sem cadastro</button>' : ''}
    <p class="dica">${l.length} PDV(s)${l.length > 150 ? ' – mostrando 150, use os filtros' : ''}</p>
    <ul class="lista pdvs">${mostrar.map(c => { const vis = visitasPdv(c.cod, S.rota);
      return `<li class="${vis.length ? 'feito' : ''}" data-acao="abrirPdv" data-v="${esc(c.cod)}"><span class="ck">${vis.length ? '✔' : ''}</span>
        <div><b>${esc(c.cod)} – ${esc(c.fantasia)}</b><small>${esc(c.canal)} · ${esc(c.cidade)} · vend ${esc(c.vend)} · ${esc(c.dia)}</small>${S.rota === 'PROMOTOR' && c.fixos.length ? `<small class="am">📌 Fixo: ${esc(c.fixos.join(', '))}</small>` : ''}${infoLinha(c)}</div></li>`; }).join('')}</ul></section>`;
}
function infoLinha(c) {
  const P = S.pacote;
  if (S.rota === 'CHOPP') {
    const ch = P.chop[c.cod] || {}, pior = (ch.comod || []).reduce((m, x) => Math.min(m, x[5]), 99999), sm = pior < 99999 ? semaforo(pior) : null;
    const pct = ch.meta ? Math.round(ch.real[0] / ch.meta * 100) : null, ad = choppDoPdv(c.cod).some(x => x.aderido);
    return `<small class="vol">Meta ${n1(ch.meta)} · real ${nomeMes(0)} ${n1((ch.real || [])[0])}${pct != null ? ` (${pct}%)` : ''}${sm ? ` · <span class="${sm.cor}">● ${esc(sm.txt)}</span>` : ''}${ad ? ' · <b>aderido</b>' : ''}</small>`;
  }
  if (S.rota === 'PROMOTOR') {
    const f = P.fds[c.cod] || []; if (!f.length) return '';
    return `<small class="vol">FDS ${nomeMes(1)} ${f.filter(x => x[4]).length}/${f.length} · ${nomeMes(0)} ${f.filter(x => x[1]).length}/${f.length}</small>`;
  }
  return '';
}
function modalPdv(cod) {
  const c = S.porCod[cod], vis = visitasPdv(cod, S.rota);
  S.modal = `<div class="modal" data-acao="fecharModal"><div class="caixa">
    <h3>${esc(c.cod)} – ${esc(c.fantasia)}</h3><p><small>${esc(c.razao)}</small></p>
    <ul class="rev">${c.fixos && c.fixos.length ? `<li>📌 Cliente fixo<b>${esc(c.fixos.join(', '))}</b></li>` : ''}<li>Canal<b>${esc(c.canal)}</b></li><li>Cidade<b>${esc(c.cidade)}</b></li><li>Vendedor / supervisor<b>${esc(c.vend)} / ${esc(c.sup)}</b></li><li>Rota<b>${esc(c.dia)} (pasta ${esc(c.pasta)})</b></li></ul>
    ${vis.length ? `<div class="aviso info">Você já visitou este PDV neste mês (${vis.map(v => esc(v.data)).join(', ')}). Pode registrar outra visita.</div>` : ''}
    <div class="lin"><button class="btn" data-acao="fecharModal">Cancelar</button><button class="btn pri" data-acao="iniciar" data-v="${esc(cod)}">Iniciar visita ›</button></div></div></div>`;
  render();
}
function novaVisita(cod) {
  const c = S.porCod[cod];
  S.draft = { id: uid(), rota: S.rota, cod, fantasia: c.fantasia, razao: c.razao, vend: c.vend, sup: c.sup, cidade: c.cidade, dia: c.dia, canal: c.canal,
    data: hoje(), mes: mesAtual(), fotos: [], fixo: (c.fixos || []).join(', '),
    r: { marcas: {}, conc: [{}, {}, {}], fds: {}, fluxos: {}, fdsVisto: {}, visib: {}, ativos: {}, precos: {}, skusConf: {} } };
  S.passo = 0;
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { if (S.draft) { S.draft.lat = p.coords.latitude; S.draft.lng = p.coords.longitude; salvarRascunho(); } }, () => {}, { timeout: 8000 });
  S.modal = null; S.tela = 'visita'; salvarRascunho(); render(); scrollTo(0, 0);
}
let _tmr; function salvarRascunho() { clearTimeout(_tmr); _tmr = setTimeout(() => { if (S.draft) { S.draft.passo = S.passo; DB.set('rascunho', S.draft); } }, 300); }
const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// visita do promotor iniciada numa versão anterior do app: completa os campos novos
function garantirProm() { const r = R(); ['fds', 'fluxos', 'fdsVisto', 'visib', 'ativos', 'precos', 'skusConf'].forEach(k => { if (!r[k] || typeof r[k] !== 'object') r[k] = {}; }); }

/* ---- componentes de formulário ---- */
const radio = (path, opts) => { const v = getPath(R(), path); const vert = opts.some(o => String(Array.isArray(o) ? o[1] : o).length > 14);
  return `<div class="seg${vert ? ' vert' : ''}">${opts.map(o => { const [val, rot] = Array.isArray(o) ? o : [o, o];
  return `<label class="${v === val ? 'on' : ''}"><input type="radio" name="${path}" value="${esc(val)}" ${v === val ? 'checked' : ''} data-k="${path}">${esc(rot)}</label>`; }).join('')}</div>`; };
const SN = [['S', 'Sim'], ['N', 'Não']];
const pergunta = (txt, inner, req = true) => `<div class="campo"><b>${txt}${req ? ' *' : ''}</b>${inner}</div>`;
const texto = (path, rot, ph = '', req) => `<label class="campo">${rot}${req ? ' *' : ''}<textarea data-k="${path}" rows="3" placeholder="${esc(ph)}">${esc(getPath(R(), path) || '')}</textarea></label>`;
const linhaTxt = (path, rot, ph = '', tipo = 'text') => `<label class="num">${rot}<input type="${tipo === 'number' ? 'text' : tipo}" ${tipo === 'number' ? 'inputmode="decimal" data-num autocomplete="off"' : ''} data-k="${path}" value="${esc(getPath(R(), path) ?? '')}" placeholder="${esc(ph)}"></label>`;
const fotoBtn = (tipo, rot, req) => { const fs = S.draft.fotos.filter(f => f.tipo === tipo);
  return `<div class="fotos">${fs.map(f => `<div class="mini"><img src="${f.dados}"><button data-acao="delFoto" data-v="${S.draft.fotos.indexOf(f)}">×</button></div>`).join('')}
    <label class="btn ${req && !fs.length ? 'falta-foto' : ''}">📷 ${rot}${req ? ' *' : ''}<input type="file" accept="image/*" capture="environment" data-foto="${tipo}" hidden></label></div>`; };
const temFoto = t => S.draft.fotos.some(f => f.tipo === t);
const card = (titulo, corpo, cls = '') => `<div class="card ${cls}"><h3>${titulo}</h3>${corpo}</div>`;

function tVisita() {
  if (S.draft.rota === 'PROMOTOR') { garantirProm(); return tPromotor(); }
  const d = S.draft, rt = ROTAS[d.rota], erros = validar();
  const corpo = d.rota === 'CHOPP' ? fChopp() : d.rota === 'CONQUISTA' ? fConquista() : '';
  return `<section class="visita"><button class="voltar" data-acao="sairVisita">‹ Resumo (a visita fica salva)</button>
    <div class="card pdvcab"><b>${esc(d.cod)} – ${esc(d.fantasia)}</b><small>👤 ${esc(S.usuario.nome || S.usuario.login)} · ${rt.icone} ${esc(rt.nome)} · ${esc(d.canal)} · ${esc(d.cidade)} · vend ${esc(d.vend)} · sup ${esc(d.sup)} · ${esc(d.dia)}</small></div>
    ${corpo}
    ${erros.length ? `<div class="aviso erro"><b>Falta preencher:</b><ul>${erros.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '<div class="aviso ok">Tudo certo! A visita fica salva no aparelho e é enviada quando houver internet.</div>'}
    <div class="navfix"><button class="btn" data-acao="sairVisita">Sair</button><button class="btn pri" data-acao="salvar">Salvar visita ✔</button></div></section>`;
}

/* ---- ROTA ROTINA CHOPP ---- */
function fChopp() {
  const d = S.draft, r = R(), P = S.pacote, ch = P.chop[d.cod] || { meta: 0, real: [0, 0, 0, 0], comod: [] }, lista = choppDoPdv(d.cod);
  let h = card('Lembre-se da rotina básica', `<ul class="rotina">${ROTINA_CHOPP.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="dica"><b>O intuito é auxiliar o cliente a vender mais!</b></p>`, 'lembrete');
  h += card('Acesso', pergunta('Conseguiu acesso ao PDV?', radio('acesso', SN)) +
    (r.acesso === 'N' ? texto('motivoSemAcesso', 'Por que não conseguiu acesso?', 'Ex.: PDV fechado, responsável ausente...', true) + fotoBtn('fachada', 'Foto da fachada') : ''));
  if (r.acesso !== 'S') return h + (r.acesso === 'N' ? card('Anotação', texto('oport', 'Oportunidade no PDV / anotação', '', true)) : '');
  // 1. comodato e meta da chopeira
  const com = ch.comod || [], precisaPlano = com.some(x => semaforo(x[5]).plano), pct = ch.meta ? Math.round(ch.real[0] / ch.meta * 100) : null;
  h += card('1. Comodato e meta da chopeira', (com.length ? com.map(x => { const s = semaforo(x[5]);
    return `<div class="ativo"><b>${esc(x[0])}</b> <small>comodato ${esc(x[1])} · qtd ${n1(x[4])}</small>
      <div class="grid4"><span>Emissão<b>${esc(x[2])}</b></span><span>Vencimento<b>${esc(x[3])}</b></span><span>Situação<b class="${s.cor}">● ${esc(s.txt)}</b></span></div></div>`; }).join('') +
    (precisaPlano ? `<div class="aviso alerta">Comodato vencido ou vencendo em até ${DIAS_ALERTA_COMODATO} dias: defina o plano de ação.</div>
      ${pergunta('Plano de ação do comodato', radio('planoComodato', PLANOS_COMODATO))}${texto('planoComodatoTxt', 'Detalhe do plano', 'Ex.: levar contrato para assinatura até dd/mm', true)}` : '')
    : '<small>Nenhum comodato de chopeira na base.</small>') +
    `<h4 style="margin:12px 0 4px">Meta da chopeira</h4>` +
    (ch.meta ? `<small class="dica">Em HL (1 barril de 30 L = 0,3 HL · 50 L = 0,5 HL).</small><div class="grid4"><span>Meta do mês<b>${n1(ch.meta)} HL</b></span><span>Real ${nomeMes(0)}<b class="${ch.real[0] >= ch.meta ? 'sobe' : 'erro'}">${n1(ch.real[0])} HL (${pct}%)</b></span>
      <span>${nomeMes(1)}<b>${n1(ch.real[1])}</b></span><span>${nomeMes(2)}<b>${n1(ch.real[2])}</b></span><span>${nomeMes(3)}<b>${n1(ch.real[3])}</b></span></div>
      <small>${ch.real[0] >= ch.meta ? '✔ Bateu a meta da chopeira.' : 'Abaixo da meta: o mês ainda está em andamento.'}</small>` : '<small>Sem meta cadastrada (aba chopeiras_giro).</small>'));
  // 2. precificação: cardápio (abre as marcas que o cliente trabalha) + concorrência
  const linhas = lista.map(m => {
    const k = 'marcas.' + m.cod, x = r.marcas[m.cod] || {}, ponta = num(x.ponta), margem = ponta && m.litro ? (ponta - m.litro) / m.litro * 100 : null;
    const meses = [[4, 2], [2, 1], [1, 0]].map(([b, i]) => `<i class="mes ${m.bits & b ? 'on' : ''}">${nomeMes(i)}</i>`).join('');
    const tag = m.tab === '' || m.tab == null ? '<span class="tag">sem dado do EXP</span>' : `<span class="tag ${m.aderido ? 'ok' : 'alerta'}">${m.aderido ? 'ADERIDO' : 'NÃO ADERIDO'} · tab ${esc(m.tab)}</span>`;
    return `<div class="card marca ${m.noMes ? '' : 'antiga'}"><div class="lin sp"><b>${esc(m.marca)} ${m.litros}L</b>${tag}</div>
      <div class="meses">${meses}<small>última compra ${esc(m.ult)} · ${n1(m.qtd[0])} barril(is) em ${nomeMes(0)}</small></div>
      <div class="grid4"><span>Preço barril<b>${rs(m.preco)}</b></span><span>Preço por litro<b>${rs(m.litro)}</b></span>
        ${r.cardapio === 'S' && (m.noMes || x.aindaTem !== 'N') ? `<label class="num" style="margin:0">Na ponta (R$/L) *<input type="text" inputmode="decimal" data-num autocomplete="off" data-k="${k}.ponta" value="${esc(x.ponta ?? '')}" placeholder="ex.: 32,90"></label>`
          : `<span>Na ponta (R$/L)<b>${r.cardapio === 'S' ? 'não tem no PDV' : 'sem cardápio'}</b></span>`}</div>
      ${margem != null ? `<small>Margem do PDV sobre o custo por litro: <b class="${margem < 0 ? 'erro' : 'sobe'}">${n1(margem)}%</b></small>` : ''}
      ${m.noMes ? (m.aderido ? pergunta('Está praticando o preço aderido na ponta?', radio(k + '.praticando', SN)) : '')
        : `<div class="aviso alerta">Comprou em ${[[4, 2], [2, 1]].filter(([b]) => m.bits & b).map(([, i]) => nomeMes(i)).join('/')}, mas ainda não em ${nomeMes(0)}.</div>
        ${pergunta('Ainda tem essa marca no PDV?', radio(k + '.aindaTem', SN))}${texto(k + '.porque', 'Por que não compra mais?', 'Ex.: giro baixo, preço, concorrência...', true)}`}</div>`;
  }).join('');
  const chopCasa = `<h4 style="margin:12px 0 4px">Chopp da casa – marcas que o cliente trabalha</h4>` + (lista.length
    ? `<p class="dica">Compras dos últimos 3 meses (vendas + EXP). Aderido = Tab. Preço 459, 349 ou 350 (vem do EXP). Preço por litro = preço do barril ÷ litros.${r.cardapio === 'S' ? ' Digite o preço por litro praticado na ponta (cardápio).' : ''}</p>${linhas}`
    : `<div class="aviso info">Nenhuma compra de chopp nos últimos 3 meses.</div>` + (r.cardapio === 'S'
      ? `<div class="lin conc">${linhaTxt('cardapioManual.marca', 'Marca no cardápio *')}
        <label class="num">Barril<select data-k="cardapioManual.litros"><option value="">–</option>${['30', '50'].map(l => `<option ${(r.cardapioManual || {}).litros === l ? 'selected' : ''} value="${l}">${l}L</option>`).join('')}</select></label>
        ${linhaTxt('cardapioManual.precoL', 'Na ponta (R$/L) *', 'ex.: 32,90', 'number')}</div>` : '') + texto('obsSemCompra', 'Observação', 'Por que o cliente não comprou chopp?', true));
  h += card('2. Precificação', pergunta('Cliente possui a precificação do chopp no cardápio?', radio('cardapio', SN)) +
    (r.cardapio === 'N' ? texto('motivoSemCardapio', 'Por que não está precificado no cardápio?', 'Ex.: cardápio desatualizado, cliente não quis...', true) : '') +
    (r.cardapio ? chopCasa : '') + (r.cardapio === 'S' ? fotoBtn('cardapio', 'Foto do cardápio', true) : '') +
    `<div style="margin-top:14px">${blocoConcorrencia()}</div>`);
  // 3. assepsia
  const hojeISO = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  h += card('3. Assepsia', fotoBtn('assepsia', 'Evidência da assepsia', true) +
    `<label class="num">Data da execução *<input type="date" data-k="assepsiaData" value="${esc(r.assepsiaData || '')}" max="${hojeISO}"></label>`);
  h += card('4. Fechamento', texto('comentario', 'Comentário do cliente', '', true) +
    `<div class="chips">${COMENTARIOS_CHOPP.map(([t2, ex]) => `<button class="btn peq" data-acao="sugerir" data-k="comentario" data-v="${esc(ex)}">+ ${esc(t2)}</button>`).join('')}</div>` +
    texto('oport', 'Oportunidade no PDV / anotação', '', true) +
    `<button class="btn peq" data-acao="sugerir" data-k="oport" data-v="${esc(sugestaoOportChopp())}">✨ Preencher sugestão</button>`);
  return h;
}
// Oportunidades da visita de chopp: curtas e diretas, a partir do que a base e o usuário informaram
function sugestaoOportChopp() {
  const d = S.draft, r = R(), ch = S.pacote.chop[d.cod] || { meta: 0, real: [0], comod: [] }, out = [], lista = choppDoPdv(d.cod);
  if (ch.meta && ch.real[0] < ch.meta) { const falta = ch.meta - ch.real[0]; out.push(`Bater a meta da chopeira: faltam ${n1(falta)} HL (≈ ${Math.ceil(falta / 0.3)} barril(is) de 30 L) em ${nomeMes(0)}`); }
  (ch.comod || []).filter(x => semaforo(x[5]).plano).forEach(x => out.push(`${x[5] < 0 ? 'Regularizar comodato vencido' : 'Renovar comodato que vence'} em ${x[3]}`));
  if (r.cardapio === 'N') out.push('Incluir o chopp no cardápio com preço');
  const naoAd = lista.filter(m => m.noMes && m.tab !== '' && m.tab != null && !m.aderido).map(m => `${m.marca} ${m.litros}L`);
  if (naoAd.length) out.push('Aderir à tabela de preço (459/349/350): ' + naoAd.join(', '));
  const parou = lista.filter(m => !m.noMes && (r.marcas[m.cod] || {}).aindaTem !== 'S').map(m => `${m.marca} ${m.litros}L`);
  if (parou.length) out.push('Recuperar a compra de ' + parou.join(', '));
  const conc = r.concorrencia === 'S' ? r.conc.filter(c => c.marca).map(c => c.marca === 'Outra' ? c.outra : c.marca) : [];
  if (conc.length) out.push('Converter o chopp da concorrência (' + conc.join(', ') + ')');
  if (!lista.length) out.push('Positivar chopp: cliente sem compra nos últimos 3 meses');
  return out.length ? out.join('. ') + '.' : 'PDV em dia: manter frequência de pedido e assepsia.';
}
const dataBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (v || '–'); };
/* ---- PDV CONQUISTA ---- */
// Concorrência (rotina chopp e PDV Conquista): até 3 marcas; preço do barril = litros x R$/L (automático)
const precoBarrilConc = c => { const l = num(c.litros), p = num(c.precoL); return l && p ? l * p : null; };
function blocoConcorrencia(semPergunta) {
  const r = R(); r.conc = r.conc && r.conc.length ? r.conc : [{}, {}, {}];
  const obrig = !semPergunta;   // no PDV Conquista as linhas são opcionais (o cliente pode não trabalhar com chopp)
  return (semPergunta ? '' : pergunta('Cliente trabalha com outro chopp da concorrência?', radio('concorrencia', SN))) +
    (semPergunta || r.concorrencia === 'S' ? r.conc.map((c, i) => `<div class="lin conc">
      <label class="num">Marca${i || !obrig ? '' : ' *'}<select data-k="conc.${i}.marca"><option value="">–</option>${MARCAS_CONC.map(m => `<option ${c.marca === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      ${c.marca === 'Outra' ? linhaTxt(`conc.${i}.outra`, 'Qual?') : ''}
      <label class="num">Barril${i || !obrig ? '' : ' *'}<select data-k="conc.${i}.litros"><option value="">–</option>${['30', '50'].map(l => `<option ${c.litros === l ? 'selected' : ''} value="${l}">${l}L</option>`).join('')}</select></label>
      ${linhaTxt(`conc.${i}.precoL`, 'Preço R$/L' + (i || !obrig ? '' : ' *'), 'ex.: 12,90', 'number')}
      <label class="num">Preço do barril<input type="text" value="${precoBarrilConc(c) ? rs(precoBarrilConc(c)) : '–'}" disabled></label></div>`).join('') +
      '<p class="dica">Preço do barril = litragem x preço por litro (automático).</p>' : '');
}
const concTxt = c => `${c.litros ? c.litros + 'L · ' : ''}${rs(num(c.precoL))}/L${precoBarrilConc(c) ? ' · barril ' + rs(precoBarrilConc(c)) : ''}`;
function validarConc(r, e) {
  if (!r.concorrencia) e.push('Chopp da concorrência');
  else if (r.concorrencia === 'S' && !((r.conc || [])[0] || {}).marca) e.push('Marca da concorrência');
  else if (r.concorrencia === 'S' && (!num(r.conc[0].litros) || !num(r.conc[0].precoL))) e.push('Barril e preço por litro da concorrência');
}
function fConquista() {
  const r = R();
  return card('Motivo da visita', radio('motivo', MOTIVOS_CONQUISTA) + (r.motivo === 'Outro' ? texto('motivoOutro', 'Qual?', '', true) : '')) +
    card('Chopp no PDV', '<p class="campo" style="margin:0 0 6px"><b>Se o cliente trabalha com chopp, qual o volume?</b></p><small class="dica">Preencha a marca, o barril e o preço por litro do chopp que ele trabalha (deixe em branco se não trabalha).</small>' + blocoConcorrencia(true)) +
    card('Oportunidade', texto('descricao', 'Descrição / oportunidade identificada', '', true) + fotoBtn('fachada', 'Foto do PDV'));
}

/* ---- validação ---- */
function validar() {
  const d = S.draft, r = R(), e = [], t = (v, n = 3) => String(v || '').trim().length >= n;
  if (d.rota === 'CHOPP') {
    if (!r.acesso) return ['Informe se conseguiu acesso ao PDV'];
    if (r.acesso === 'N') { if (!t(r.motivoSemAcesso)) e.push('Motivo de não ter acesso'); if (!t(r.oport)) e.push('Oportunidade / anotação'); return e; }
    const lista = choppDoPdv(d.cod);
    if (!r.cardapio) e.push('Precificação do chopp no cardápio');
    else if (r.cardapio === 'S') {
      const man = r.cardapioManual || {};
      if (!lista.length && (!t(man.marca, 2) || !num(man.precoL))) e.push('Cardápio: marca e preço na ponta (R$/L)');
      if (!temFoto('cardapio')) e.push('Foto do cardápio');
    } else if (!t(r.motivoSemCardapio)) e.push('Por que não está precificado no cardápio');
    lista.forEach(m => { const x = r.marcas[m.cod] || {};
      if (r.cardapio === 'S' && (m.noMes || x.aindaTem !== 'N') && !num(x.ponta)) e.push(`${m.marca} ${m.litros}L: preço na ponta (R$/L)`);
      if (m.noMes) { if (m.aderido && !x.praticando) e.push(`${m.marca}: está praticando o preço aderido?`); }
      else { if (!x.aindaTem) e.push(`${m.marca}: ainda tem no PDV?`); if (!t(x.porque)) e.push(`${m.marca}: por que não compra mais?`); } });
    if (!lista.length && !t(r.obsSemCompra)) e.push('Observação: cliente sem compra de chopp');
    validarConc(r, e);
    const com = (S.pacote.chop[d.cod] || {}).comod || [];
    if (com.some(x => semaforo(x[5]).plano) && (!r.planoComodato || !t(r.planoComodatoTxt))) e.push('Plano de ação do comodato');
    if (!temFoto('assepsia')) e.push('Foto da assepsia');
    if (!r.assepsiaData) e.push('Data da assepsia');
    if (!t(r.comentario)) e.push('Comentário do cliente'); if (!t(r.oport)) e.push('Oportunidade no PDV / anotação');
  }
  if (d.rota === 'CONQUISTA') {
    if (!r.motivo) e.push('Motivo da visita'); else if (r.motivo === 'Outro' && !t(r.motivoOutro)) e.push('Descreva o outro motivo');
    (r.conc || []).forEach((c, i) => { if (c.marca && (!num(c.litros) || !num(c.precoL))) e.push(`Chopp ${i + 1}: barril e preço por litro`); });
    if (!t(r.descricao)) e.push('Descrição / oportunidade identificada');
  }
  if (d.rota === 'PROMOTOR') { garantirProm(); return validarPromTudo(); }
  return e;
}

/* ---- espelho para o PDF: [[seção, [[pergunta, resposta]]]] ---- */
const sn = v => v === 'S' ? 'Sim' : v === 'N' ? 'Não' : (v || '–');
function espelho() {
  const d = S.draft, r = R(), out = [];
  if (d.rota === 'CHOPP') {
    out.push(['Acesso', [['Conseguiu acesso ao PDV?', sn(r.acesso)]].concat(r.acesso === 'N' ? [['Motivo', r.motivoSemAcesso]] : [])]);
    if (r.acesso === 'S') {
      const ch0 = S.pacote.chop[d.cod] || { comod: [], real: [] };
      out.push(['1. Comodato e meta da chopeira', (ch0.comod || []).map(x => [x[0] + ' (' + x[1] + ')', (x[5] < 0 ? 'Vencido' : x[5] <= DIAS_ALERTA_COMODATO ? 'Vence em ' + x[5] + ' dia(s)' : 'OK') + ' · vencimento ' + x[3] + (x[5] < 0 ? ' (há ' + (-x[5]) + ' dias)' : '')])
        .concat(r.planoComodato ? [['Plano de ação do comodato', r.planoComodato + ' – ' + (r.planoComodatoTxt || '')]] : [])
        .concat(ch0.meta ? [['Meta x real ' + nomeMes(0), (ch0.real[0] >= ch0.meta ? 'Bateu' : 'Abaixo') + ': ' + n1(ch0.real[0]) + ' de ' + n1(ch0.meta) + ' (' + Math.round(ch0.real[0] / ch0.meta * 100) + '%)'],
          ['Histórico', `${nomeMes(1)} ${n1(ch0.real[1])} · ${nomeMes(2)} ${n1(ch0.real[2])} · ${nomeMes(3)} ${n1(ch0.real[3])}`]] : [['Meta da chopeira', 'Sem meta cadastrada']])]);
      const l = choppDoPdv(d.cod), man = r.cardapioManual || {};
      out.push(['2. Precificação', [['Precificação do chopp no cardápio?', sn(r.cardapio)]]
        .concat(r.cardapio === 'N' ? [['Por que não está no cardápio', r.motivoSemCardapio]] : [])
        .concat(l.length ? [].concat(...l.map(m => { const x = r.marcas[m.cod] || {}, ponta = num(x.ponta);
          const base = [[`${m.marca} ${m.litros}L`, `${m.tab === '' || m.tab == null ? 'sem dado do EXP' : (m.aderido ? 'ADERIDO' : 'NÃO ADERIDO') + ' (tab ' + m.tab + ')'} · barril ${rs(m.preco)} · ${rs(m.litro)}/L · última compra ${m.ult}`]];
          if (r.cardapio === 'S' && (m.noMes || x.aindaTem !== 'N')) base.push([`${m.marca}: na ponta (cardápio)`, ponta ? `${rs(ponta)}/L${m.litro ? ' (margem ' + n1((ponta - m.litro) / m.litro * 100) + '%)' : ''}` : '–']);
          return m.noMes ? base.concat(m.aderido ? [[`${m.marca}: praticando o preço aderido?`, sn(x.praticando)]] : [])
            : base.concat([[`${m.marca}: ainda tem no PDV?`, sn(x.aindaTem)], [`${m.marca}: por que não compra mais?`, x.porque || '–']]); }))
          : [['Compras de chopp', 'Nenhuma nos últimos 3 meses'], ['Observação', r.obsSemCompra]]
            .concat(r.cardapio === 'S' ? [[`Cardápio: ${man.marca || '–'}${man.litros ? ' ' + man.litros + 'L' : ''}`, rs(num(man.precoL)) + '/L na ponta']] : []))
        .concat([['Trabalha com chopp da concorrência?', sn(r.concorrencia)]])
        .concat(r.concorrencia === 'S' ? r.conc.filter(c => c.marca).map(c => ['Concorrência: ' + (c.marca === 'Outra' ? c.outra : c.marca), concTxt(c)]) : [])]);
      out.push(['3. Assepsia', [['Evidência da assepsia', temFoto('assepsia') ? 'Sim (foto)' : 'Não'], ['Data da execução', dataBR(r.assepsiaData)]]]);
      out.push(['4. Fechamento', [['Comentário do cliente', r.comentario], ['Oportunidade / anotação', r.oport]]]);
    } else out.push(['Anotação', [['Oportunidade / anotação', r.oport]]]);
  }
  if (d.rota === 'CONQUISTA') out.push(['PDV Conquista', [['Motivo da visita', r.motivo === 'Outro' ? 'Outro: ' + r.motivoOutro : r.motivo], ]
    .concat((r.conc || []).filter(c => c.marca).length ? (r.conc || []).filter(c => c.marca).map(c => ['Chopp no PDV: ' + (c.marca === 'Outra' ? c.outra : c.marca), concTxt(c)]) : [['Chopp no PDV', r.volume || 'Não trabalha com chopp']])
    .concat([['Descrição / oportunidade', r.descricao]])]);
  if (d.rota === 'PROMOTOR') return espelhoProm();
  return out;
}
function resumoTxt() {
  const d = S.draft, r = R();
  if (d.rota === 'CHOPP') return r.acesso === 'N' ? 'Sem acesso: ' + (r.motivoSemAcesso || '') : `Cardápio ${sn(r.cardapio)} · concorrência ${sn(r.concorrencia)} · ${r.oport || ''}`;
  if (d.rota === 'CONQUISTA') return (r.motivo || '') + ' · ' + (r.descricao || '');
  return resumoProm();
}
async function salvarVisita() {
  const e = validar(); if (e.length) { alert('Falta preencher:\n- ' + e.join('\n- ')); return; }
  const d = S.draft; d.espelho = espelho(); d.resumoTxt = resumoTxt();
  if (d.rota === 'PROMOTOR') d.r.fdsGrade = gradeFdsProm();   // imagens do FDS no PDF
  d.respostas = d.r;
  S.outbox.push(d); await DB.set('outbox', S.outbox);
  abrirTelaEnvio('Visita ' + d.cod + ' – ' + (d.fantasia || ''));
  S.draft = null; await DB.del('rascunho'); S.tela = 'resumo'; render(); scrollTo(0, 0); sincronizar();
}
function comprimir(file) {
  return new Promise((ok, err) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.7)); };
    img.onerror = err; img.src = url; });
}

function mostrarErros(er) {
  const d = document.getElementById('erros'); if (!d) return alert(er.join('\n'));
  d.innerHTML = `<div class="aviso erro">${er.map(esc).join('<br>')}</div>`; d.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
/* ---------------------------- EVENTOS ---------------------------- */
document.addEventListener('submit', e => { if (e.target.id === 'fLogin') { e.preventDefault(); fazerLogin(e.target); } });
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-acao]'); if (!el) return;
  const a = el.dataset.acao, v = el.dataset.v;
  switch (a) {
    case 'ir': S.tela = v; S.modal = null; scrollTo(0, 0); break;
    case 'escolherRota': { if (S.draft && !confirm('Há uma visita em andamento. Abrir outra rota mesmo assim? (a visita continua salva)')) return;
      // promotor: já abre nos clientes fixos de hoje (se houver)
      const hj = DIAS_SEMANA[new Date().getDay() - 1], temFixoHoje = v === 'PROMOTOR' && hj && S.clientes.some(c => c.prom && c.fixos.includes(hj));
      S.rota = v; S.filtros = { vend: '', dia: '', cidade: '', busca: '', fixo: temFixoHoje ? hj : '' }; S.tela = 'lista'; scrollTo(0, 0); break; }
    case 'abrirPdv': return modalPdv(v);
    case 'fecharModal': if (el.classList.contains('modal') && e.target.closest('.caixa')) return; S.modal = null; break;
    case 'iniciar': return novaVisita(v);
    case 'pdvNovo': { const nome = prompt('Nome do PDV (sem cadastro):'); if (!nome) return; const cid = prompt('Cidade:') || '';
      const cod = 'NOVO-' + Date.now().toString(36).slice(-4).toUpperCase(); S.porCod[cod] = { cod, fantasia: nome, razao: 'PDV sem cadastro', vend: '', sup: '', cidade: cid, dia: '', canal: '', pasta: '' };
      return novaVisita(cod); }
    case 'continuar': S.rota = S.draft.rota; S.passo = S.draft.passo || 0; S.tela = 'visita'; scrollTo(0, 0); break;
    case 'passo': { const alvo = Number(v); if (alvo > S.passo) for (let i = S.passo; i < alvo; i++) { const er = validarProm(i); if (er.length) { S.passo = i; render(); return mostrarErros(er); } }
      S.passo = alvo; salvarRascunho(); scrollTo(0, 0); break; }
    case 'proximo': { const er = validarProm(S.passo); if (er.length) return mostrarErros(er); S.passo++; salvarRascunho(); scrollTo(0, 0); break; }
    case 'anterior': S.passo = Math.max(0, S.passo - 1); salvarRascunho(); scrollTo(0, 0); break;
    case 'sugerir': { const k = el.dataset.k, at = getPath(R(), k) || ''; if (!v || at.includes(v)) return;
      setPath(R(), k, at.trim() ? at.trimEnd() + '\n' + v : v); salvarRascunho(); break; }
    case 'segAbrir': S.segAberto = S.segAberto === v ? '' : v; break;
    case 'skusTodos': { const r = R(); r.skusConf = r.skusConf || {}; promAConfirmar().forEach(x => r.skusConf[x[0]] = v); salvarRascunho(); break; }
    case 'descartar': if (!confirm('Descartar a visita em andamento?')) return; S.draft = null; await DB.del('rascunho'); break;
    case 'sairVisita': salvarRascunho(); S.tela = 'resumo'; scrollTo(0, 0); break;
    case 'salvar': return salvarVisita();
    case 'delFoto': S.draft.fotos.splice(Number(v), 1); salvarRascunho(); break;
    case 'sync': return sincronizar(true);
    case 'sair': return sair();
    default: return;
  }
  render();
});
document.addEventListener('toggle', e => { const d = e.target.dataset; if (d && d.det) S[d.det] = e.target.open; }, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.filtro === 'busca') { S.filtros.busca = t.value; S._focoBusca = true; clearTimeout(S._tb); S._tb = setTimeout(render, 250); return; }
  if (t.dataset.k && (t.tagName === 'TEXTAREA' || t.type === 'number' || t.type === 'text')) { setPath(R(), t.dataset.k, t.value); salvarRascunho();
    // campos de valor: atualiza os cálculos 0,7 s depois de parar de digitar, devolvendo o cursor exatamente onde estava
    if (t.dataset.num !== undefined) { clearTimeout(S._tn); S._tn = setTimeout(() => { const y = scrollY, id = t.dataset.k, pos = t.selectionStart; render(); scrollTo(0, y);
      const n = document.querySelector(`[data-k="${id}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }, 700); } }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.filtro && t.dataset.filtro !== 'busca') { S.filtros[t.dataset.filtro] = t.value; if (t.dataset.filtro === 'vend') { S.filtros.dia = ''; S.filtros.cidade = ''; } if (t.dataset.filtro === 'dia') S.filtros.cidade = ''; S._focoBusca = false; return render(); }
  if (t.dataset.foto) { for (const f of t.files) S.draft.fotos.push({ tipo: t.dataset.foto, dados: await comprimir(f) }); salvarRascunho(); const y = scrollY; render(); return scrollTo(0, y); }
  if (t.dataset.k) {
    setPath(R(), t.dataset.k, t.type === 'checkbox' ? t.checked : t.value); salvarRascunho();
    if (t.type === 'radio' || t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'date') { const y = scrollY; render(); scrollTo(0, y); }
  }
});
iniciar();
