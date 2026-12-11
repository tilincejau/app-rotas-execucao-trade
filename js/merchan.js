/* MERCHANDISING dentro do Rotas de Campo
   Promotor (e gestão): estoque por marca (entrada, saída, ativar, novo material) e separação dos pedidos.
   Vendedor: catálogo, carrinho e meus pedidos. Ações do servidor: m_* (arquivo Merchan do Apps Script). */
const M = { visao: '', bd: null, aba: '', marca: null, busca: '', carrinho: {}, modal: null, msg: null, carregando: false, novo: null, _iniciado: false };
const mAcesso = () => { const p = S.usuario && S.usuario.perfil; return !p ? '' : p === 'VENDEDOR' ? 'vend' : p === 'EXECUTIVO' ? '' : 'prom'; };
const mVend = () => mAcesso() === 'vend' || M.visao === 'vend';   // vendedor de verdade ou gestão olhando a visão do vendedor
const mGestao = () => mAcesso() === 'prom' && S.usuario.perfil !== 'PROMOTOR';
const mN0 = v => Number(v || 0).toLocaleString('pt-BR');
const mAgora = () => new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const mFoto = (id, w = 400) => id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}` : '';
const mMat = id => ((M.bd && M.bd.materiais) || []).find(m => String(m.id) === String(id));
const mMarcaNome = m => String(m || '').replace(/^\s*\d+\s*-\s*/, '').trim().toUpperCase();
// Logo da marca: coluna Logo da aba Marcas (ex.: logo_amstel.png) -> img/logos/logo_amstel.png deste site
const mLogo = l => /^https?:/.test(l) ? l : 'img/logos/' + String(l).trim().replace(/^.*[\\/]/, '');
const mSemAc = t => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const mTitulo = t => { t = String(t || '').trim().toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };   // CARTAZ DE ILHA -> Cartaz de ilha
// Cartões do merchandising na tela inicial (promotor/gestão). Gestão também vê a visão do vendedor.
function mCardsInicio() {
  if (mAcesso() !== 'prom') return '';
  const n = M.pendProm != null ? M.pendProm : (M.bd && M.visao !== 'vend' ? (M.bd.pedidos || []).filter(p => p.status === 'PENDENTE').length : 0);
  const card = (v, ic, tit, sub, extra) => `<button class="card rota-card" data-acao="mAbrir" data-v="${v}"><span class="ic">${ic}</span><b>${tit}</b>
    <span class="big" style="color:var(--vm)">${extra || ''}</span><small>${sub}</small></button>`;
  return `<h3 class="merch-tit">Merchandising</h3><div class="cards-rota">
    ${card('prom', '📣', 'Estoque e pedidos', n ? n + ' pedido(s) de vendedor para separar' : 'Materiais por marca e pedidos dos vendedores', n || '')}
    ${mGestao() ? card('vend', '🛍️', 'Visão do vendedor', 'Catálogo, carrinho e pedidos como o vendedor vê') : ''}</div>`;
}
const mPendentes = () => M.bd ? (M.bd.pedidos || []).filter(p => p.status === (mVend() ? 'PRONTO' : 'PENDENTE')).length : 0;

/* ---------------------------- dados ---------------------------- */
async function mIniciar() {
  if (!M._iniciado) {
    M._iniciado = true;
    M.bd = (await DB.get('m_bd')) || null; M.carrinho = (await DB.get('m_carrinho')) || {};
    setInterval(() => { if (S.token && mAcesso() && (S.tela === 'merch' || S.tela === 'resumo') && document.visibilityState === 'visible' && !M.modal) mAtualizar(true); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.token && mAcesso() && S.tela === 'merch') mAtualizar(true); });
  }
  if (!M.aba) M.aba = mVend() ? 'catalogo' : 'estoque';
}
async function mAtualizar(silencioso) {
  if (M.carregando || !S.token || !mAcesso()) return; M.carregando = true; if (!silencioso) render();
  try {
    const visao = M.visao, r = await API.chamar({ acao: 'm_dados', token: S.token, visao });
    if (visao !== M.visao) return;   // trocou de visão enquanto carregava
    if (r.erro === 'SESSAO_EXPIRADA') { M.carregando = false; return sair('Sessão expirada. Entre novamente.'); }
    if (!r.ok) throw new Error(r.erro);
    mAvisar(M.bd, r.bd); M.bd = r.bd; if (M.visao !== 'vend') { M.pendProm = mVend() ? 0 : (r.bd.pedidos || []).filter(p => p.status === 'PENDENTE').length; await DB.set('m_bd', r.bd); }
  } catch (e) { if (!silencioso) M.msg = { t: 'erro', m: e.message === 'OFFLINE' ? 'Sem internet: mostrando os últimos dados.' : e.message }; }
  finally { M.carregando = false; if (!M.modal || !silencioso) render(); }
}
// Avisa quando chega pedido novo (promotor) ou quando um pedido fica pronto (vendedor)
function mAvisar(antes, depois) {
  if (!antes) return;
  const ids = new Set((antes.pedidos || []).map(p => p.id + p.status));
  const novos = (depois.pedidos || []).filter(p => !ids.has(p.id + p.status) && (mVend() ? p.status === 'PRONTO' : p.status === 'PENDENTE'));
  if (!novos.length) return;
  M.msg = { t: 'ok', m: mVend() ? `🎉 ${novos.length} pedido(s) pronto(s) para retirar com o promotor!` : `🔔 ${novos.length} pedido(s) novo(s) de merchandising para separar.` };
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (_) {}
}
async function mEnviar(corpo, okMsg) {
  M.msg = { t: 'info', m: 'Salvando...' }; render();
  try {
    const r = await API.chamar(Object.assign({ token: S.token, visao: M.visao }, corpo), 120000);
    if (r.erro === 'SESSAO_EXPIRADA') { sair('Sessão expirada. Entre novamente.'); return null; }
    if (!r.ok) { M.msg = { t: 'erro', m: r.erro }; render(); return null; }
    M.modal = null; M.msg = { t: 'ok', m: okMsg }; await mAtualizar(true); render(); return r;
  } catch (e) { M.msg = { t: 'erro', m: e.message === 'OFFLINE' ? 'Sem internet: tente de novo quando tiver sinal.' : e.message }; render(); return null; }
}
async function mLimpar() { M.bd = null; M.carrinho = {}; M.aba = ''; M.marca = null; M.msg = null; M.modal = null; await DB.del('m_bd'); await DB.del('m_carrinho'); }

/* ---------------------------- telas ---------------------------- */
function tMerch() {
  const ped = M.bd ? M.bd.pedidos || [] : [], pend = ped.filter(p => p.status === 'PENDENTE').length, prontos = ped.filter(p => p.status === 'PRONTO').length;
  const nCar = Object.values(M.carrinho).reduce((s, q) => s + q, 0);
  const abas = mVend() ? [['catalogo', '🛍️ Catálogo'], ['carrinho', `🛒 Carrinho${nCar ? ` (${nCar})` : ''}`], ['pedidos', `📦 Meus pedidos${prontos ? ` <b class="badge">${prontos}</b>` : ''}`]]
    : [['estoque', '📦 Estoque'], ['pedidos', `📝 Pedidos${pend ? ` <b class="badge">${pend}</b>` : ''}`]];
  return `${mAcesso() === 'vend' ? '' : `<div style="padding:4px 14px 0"><button class="voltar" data-acao="ir" data-v="resumo">‹ Início</button>${M.visao === 'vend' ? ' <span class="tag pend">Visão do vendedor (pedidos saem no seu login)</span>' : ''}</div>`}
    <nav class="abas">${abas.map(([k, t]) => `<button class="${M.aba === k ? 'at' : ''}" data-acao="mAba" data-v="${k}">${t}</button>`).join('')}</nav>
    ${M.msg ? `<div class="aviso ${M.msg.t}" data-acao="mFecharMsg">${esc(M.msg.m)} <small>✕</small></div>` : ''}
    ${mCorpo()}
    ${mAcesso() === 'vend' ? '<section style="padding-top:0"><button class="btn" data-acao="sair">Sair</button></section>' : ''}
    ${M.modal ? M.modal().replace('<div class="caixa">', `<div class="caixa">${M.msg && M.msg.t !== 'ok' ? `<div class="aviso ${M.msg.t}">${esc(M.msg.m)}</div>` : ''}`) : ''}`;
}
function mCorpo() {
  if (!M.bd) return `<p class="dica" style="text-align:center;padding:2rem">${M.carregando ? 'Carregando o merchandising…' : 'Sem dados. <button class="btn peq" data-acao="mSync">⟳ Carregar</button>'}</p>`;
  if (M.aba === 'carrinho') return mTCarrinho();
  if (M.aba === 'pedidos') return mVend() ? mTMeusPedidos() : mTPedidosPromotor();
  return M.marca ? mTProdutos() : mTMarcas();
}
function mTMarcas() {
  const mats = M.bd.materiais.filter(m => mVend() ? m.ativo && m.disponivel > 0 : true), b = M.busca.trim().toLowerCase();
  const marcas = M.bd.marcas.map(x => ({ ...x, mats: mats.filter(m => m.marca === x.marca) })).filter(x => mVend() ? x.mats.length : true)
    .filter(x => !b || x.nome.toLowerCase().includes(b) || x.mats.some(m => m.descricao.toLowerCase().includes(b)));
  return `<section><h2>${mVend() ? 'Merchandising – escolha a marca' : 'Estoque de merchandising'}</h2>
    <input id="mbusca" class="busca" type="search" placeholder="Buscar marca ou material" value="${esc(M.busca)}" data-mbusca>
    <div class="grade-marcas">${marcas.map(x => {
      return `<button class="card marca-card" data-acao="mMarca" data-v="${esc(x.marca)}">${x.logo ? `<img class="mlogo" src="${esc(mLogo(x.logo))}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${esc(x.nome)}</b></button>`; }).join('')
      || '<p class="dica">Nenhuma marca encontrada.</p>'}</div>
    <button class="btn" data-acao="mSync" style="margin-top:10px">⟳ Atualizar</button></section>`;
}
function mTProdutos() {
  const b = M.busca.trim().toLowerCase(), mk = M.bd.marcas.find(x => x.marca === M.marca) || { nome: mMarcaNome(M.marca) };
  const daMarca = M.bd.materiais.filter(m => m.marca === M.marca && (mVend() ? m.ativo && m.disponivel > 0 : true));
  const secoes = [...new Set(daMarca.map(m => m.secao || 'SEM SEÇÃO'))].sort(), tipos = M.bd.tipos.filter(t => daMarca.some(m => mSemAc(m.tipo) === mSemAc(t)));
  if (M.fSecao && !secoes.includes(M.fSecao)) M.fSecao = ''; if (M.fTipo && !tipos.includes(M.fTipo)) M.fTipo = '';
  const mats = daMarca.filter(m => (!M.fSecao || (m.secao || 'SEM SEÇÃO') === M.fSecao) && (!M.fTipo || mSemAc(m.tipo) === mSemAc(M.fTipo)) && (!b || (m.descricao + ' ' + m.secao).toLowerCase().includes(b)))
    .sort((a, c) => a.secao.localeCompare(c.secao) || (c.ativo - a.ativo) || a.descricao.localeCompare(c.descricao));
  const grupos = [...new Set(mats.map(m => m.secao || 'SEM SEÇÃO'))];
  const chip = (k, val, txt, n) => `<button class="mchip ${M[k] === val ? 'on' : ''}" data-acao="mFiltro" data-k="${k}" data-v="${esc(val)}">${esc(txt)}${n != null ? ` <small>${n}</small>` : ''}</button>`;
  const nomeTipo = t => t === 'SEMI-DURÁVEL' ? 'Semi-durável' : t.charAt(0) + t.slice(1).toLowerCase();
  return `<section><button class="voltar" data-acao="mVoltarMarcas">‹ Marcas</button><h2 class="mtitulo">${mk.logo ? `<img class="mlogo" src="${esc(mLogo(mk.logo))}" alt="" onerror="this.remove()">` : ''}${esc(mk.nome)}</h2>
    ${mVend() ? '' : '<button class="btn pri grande" data-acao="mNovoMat">+ Novo material desta marca</button>'}
    <input id="mbusca" class="busca" type="search" placeholder="Buscar material" value="${esc(M.busca)}" data-mbusca>
    ${secoes.length > 1 ? `<div class="mchips">${chip('fSecao', '', 'Todos', daMarca.length)}${secoes.map(x => chip('fSecao', x, mTitulo(x), daMarca.filter(m => (m.secao || 'SEM SEÇÃO') === x).length)).join('')}</div>` : ''}
    ${tipos.length > 1 ? `<div class="mchips">${chip('fTipo', '', 'Todos os tipos')}${tipos.map(t => chip('fTipo', t, nomeTipo(t))).join('')}</div>` : ''}
    ${grupos.map(g => { const l = mats.filter(m => (m.secao || 'SEM SEÇÃO') === g);
      return `<h3 class="msecao">${esc(mTitulo(g))} <small>${l.length}</small></h3><div class="grade-prod">${l.map(mCartao).join('')}</div>`; }).join('') || '<p class="dica">Nenhum material.</p>'}</section>`;
}
function mCartao(m) {
  const noCar = M.carrinho[m.id] || 0;
  return `<div class="card mprod ${m.ativo ? '' : 'inativo'}" data-acao="${mVend() ? '' : 'mAbrirMat'}" data-v="${esc(m.id)}">
    <div class="ft">${m.foto ? `<img src="${mFoto(m.foto)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'sem foto'}))">` : '<span>sem foto</span>'}</div>
    <b>${esc(m.descricao)}</b><small>${esc(m.secao)} · ${esc(m.tipo || '–')}</small>
    ${mVend() ? `<div class="qtd-l">Disponível <b>${mN0(m.disponivel)}</b></div>
      <div class="stepper"><button data-acao="mMenos" data-v="${esc(m.id)}">−</button><span>${noCar}</span><button data-acao="mMais" data-v="${esc(m.id)}">+</button></div>`
      : `<div class="qtd-l">Estoque <b>${mN0(m.estoque)}</b>${m.reservado ? `<small> · ${mN0(m.reservado)} em pedido</small>` : ''}</div>${m.ativo ? '' : '<span class="tag alerta">desativado</span>'}`}</div>`;
}
/* ---- promotor: material (entrada, saída, ativar) ---- */
function mModalMaterial(id, modo) {
  M.modal = () => { const m = mMat(id); if (!m) return '';
    return `<div class="modal" data-acao="mFechar"><div class="caixa">
      ${m.foto ? `<img class="ft-grande" src="${mFoto(m.foto, 800)}" alt="">` : ''}
      <h3>${esc(m.descricao)}</h3><p class="dica">${esc(mMarcaNome(m.marca))} · ${esc(m.secao)} · ${esc(m.tipo || '–')} · ID ${esc(m.id)}</p>
      <div class="grid3"><span>Estoque<b>${mN0(m.estoque)}</b></span><span>Em pedido<b>${mN0(m.reservado)}</b></span><span>Disponível<b>${mN0(m.disponivel)}</b></span></div>
      <div class="seg" style="margin:10px 0">${[['entrada', '⬆ Entrada'], ['saida', '⬇ Saída']].map(([k, t]) => `<label class="${modo === k ? 'on' : ''}" data-acao="mModo" data-v="${k}" data-id="${esc(m.id)}">${t}</label>`).join('')}</div>
      ${modo === 'entrada' ? `<form id="mMov" data-tipo="entrada" data-id="${esc(m.id)}"><p class="dica">Data de chegada: <b>${mAgora()}</b> (automática)</p>
        <label>Quantidade que chegou *<input name="qtd" type="text" inputmode="numeric" required autocomplete="off"></label><button class="btn pri grande" type="submit">Registrar entrada</button></form>`
      : modo === 'saida' ? `<form id="mMov" data-tipo="saida" data-id="${esc(m.id)}"><p class="dica">Data e hora: <b>${mAgora()}</b> (automática)</p>
        <label>Código do vendedor *<input name="vendedor" list="mlvend" inputmode="numeric" required autocomplete="off"><datalist id="mlvend">${(M.bd.vendedores || []).map(v => `<option value="${esc(v)}">`).join('')}</datalist></label>
        <label>Quantidade de saída * (disponível ${mN0(m.disponivel)})<input name="qtd" type="text" inputmode="numeric" required autocomplete="off"></label><button class="btn pri grande" type="submit">Registrar saída</button></form>` : ''}
      <div class="lin"><button class="btn" data-acao="mAtivar" data-v="${esc(m.id)}" data-ativo="${m.ativo ? 0 : 1}">${m.ativo ? '⏸ Desativar material' : '▶ Ativar material'}</button><button class="btn" data-acao="mFechar">Fechar</button></div>
      <p class="dica">${m.ativo ? 'Desativado, o material some do catálogo dos vendedores.' : 'Este material está desativado: não aparece para os vendedores.'}</p></div></div>`; };
  render();
}
function mModalNovo() {
  M.modal = () => { const mk = M.bd.marcas.find(x => x.marca === M.marca) || { nome: mMarcaNome(M.marca) }, f = M.novo || {};
    return `<div class="modal" data-acao="mFechar"><div class="caixa"><h3>Novo material – ${esc(mk.nome)}</h3>
      <form id="mNovo" novalidate>
      <label>Seção *<select name="secao"><option value="">Selecione</option>${M.bd.secoes.map(s => `<option ${f.secao === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>Descrição do material *${f.secao ? `<span class="prefixo"><b>${esc(mPrefixo(f.secao))}</b><input name="descricao" value="${esc(f.descricao || '')}" placeholder="complete: LATA 350ML" autocomplete="off" autocapitalize="characters"></span>`
        : '<input name="descricao" disabled placeholder="Escolha a seção primeiro">'}</label>
      <div class="campo"><b>Tipo *</b><div class="seg">${M.bd.tipos.map(t => `<label class="${f.tipo === t ? 'on' : ''}"><input type="radio" name="mtipo" value="${t}" ${f.tipo === t ? 'checked' : ''}>${t === 'SEMI-DURÁVEL' ? 'Semi-durável' : t.charAt(0) + t.slice(1).toLowerCase()}</label>`).join('')}</div></div>
      <div class="campo"><b>Foto *</b>${f.foto ? `<img class="ft-grande" src="${f.foto}" alt="">` : ''}<label class="btn">📷 ${f.foto ? 'Tirar outra foto' : 'Tirar foto'}<input type="file" accept="image/*" capture="environment" data-mfoto hidden></label></div>
      <label>Quantidade *<input name="qtd" type="text" inputmode="numeric" value="${esc(f.qtd || '')}" autocomplete="off"></label>
      <div class="lin"><button class="btn" type="button" data-acao="mFechar">Cancelar</button><button class="btn pri" type="submit">Salvar material</button></div></form></div></div>`; };
  render();
}
/* ---- pedidos ---- */
function mItens(p) {
  return `<ul class="lista mini">${p.itens.map(it => { const m = mMat(it.id);
    return `<li>${m && m.foto ? `<img class="mini-ft" src="${mFoto(m.foto, 120)}" alt="">` : ''}<div><b>${esc(it.descricao || (m && m.descricao) || it.id)}</b><small>${esc(it.marca || (m && mMarcaNome(m.marca)) || '')}${it.secao ? ' · ' + esc(it.secao) : ''}</small></div><span class="tag ok">${mN0(it.qtd)}</span></li>`; }).join('')}</ul>`;
}
const mCorSt = { PENDENTE: 'pend', PRONTO: 'ok', ENTREGUE: '', RECUSADO: 'alerta' };
const mStTxt = s => ({ PENDENTE: 'Aguardando separação', PRONTO: 'Pronto para retirar', ENTREGUE: 'Retirado' }[s] || (String(s).startsWith('RECUSADO') ? 'Recusado' + String(s).slice(8) : s));
function mTPedidosPromotor() {
  const ped = M.bd.pedidos || [], pend = ped.filter(p => p.status === 'PENDENTE'), prontos = ped.filter(p => p.status === 'PRONTO'), outros = ped.filter(p => p.status !== 'PENDENTE' && p.status !== 'PRONTO').slice(0, 20);
  const bloco = (p, acoes) => `<div class="card pedido"><div class="lin sp"><b>Vendedor ${esc(p.vendedor)}</b><span class="tag ${mCorSt[p.status] || ''}">${esc(mStTxt(p.status))}</span></div>
    <small class="dica">${esc(p.data)}${p.telefone ? ` · <a href="https://wa.me/55${esc(p.telefone.replace(/\D/g, ''))}" target="_blank">WhatsApp</a>` : ''}${p.atualizado && p.status !== 'PENDENTE' ? ' · atualizado ' + esc(p.atualizado) + (p.promotor ? ' por ' + esc(p.promotor) : '') : ''}</small>
    ${mItens(p)}${acoes || ''}</div>`;
  return `<section><h2>Pedidos para separar (${pend.length})</h2>
    ${pend.map(p => bloco(p, `<div class="lin"><button class="btn" data-acao="mRecusar" data-v="${esc(p.id)}">✕ Recusar</button><button class="btn pri" data-acao="mPronto" data-v="${esc(p.id)}">✔ Pedido pronto</button></div>`)).join('') || '<p class="dica">Nenhum pedido aguardando separação.</p>'}
    <h3>Prontos, aguardando o vendedor retirar (${prontos.length})</h3>${prontos.map(p => bloco(p)).join('') || '<p class="dica">Nenhum.</p>'}
    <h3>Últimos pedidos</h3>${outros.map(p => bloco(p)).join('') || '<p class="dica">Nenhum.</p>'}
    <button class="btn" data-acao="mSync">⟳ Atualizar</button></section>`;
}
function mTCarrinho() {
  const itens = Object.keys(M.carrinho).map(id => ({ m: mMat(id), q: M.carrinho[id] })).filter(x => x.m);
  return `<section><h2>Carrinho</h2>
    ${itens.length ? `<ul class="lista">${itens.map(x => `<li>${x.m.foto ? `<img class="mini-ft" src="${mFoto(x.m.foto, 120)}" alt="">` : ''}<div style="flex:1"><b>${esc(x.m.descricao)}</b><small>${esc(mMarcaNome(x.m.marca))} · disponível ${mN0(x.m.disponivel)}</small></div>
      <div class="stepper"><button data-acao="mMenos" data-v="${esc(x.m.id)}">−</button><span>${x.q}</span><button data-acao="mMais" data-v="${esc(x.m.id)}">+</button></div></li>`).join('')}</ul>
      <button class="btn pri grande" data-acao="mFazerPedido">Fazer pedido (${itens.reduce((s, x) => s + x.q, 0)} itens)</button>
      <button class="btn" data-acao="mLimparCar">Esvaziar carrinho</button>`
      : '<p class="dica">Carrinho vazio. Escolha os materiais no catálogo.</p><button class="btn" data-acao="mAba" data-v="catalogo">Ir para o catálogo</button>'}</section>`;
}
function mTMeusPedidos() {
  const ped = M.bd.pedidos || [];
  return `<section><h2>Meus pedidos</h2>${ped.map(p => `<div class="card pedido ${p.status === 'PRONTO' ? 'pronto' : ''}"><div class="lin sp"><b>${esc(p.data)}</b><span class="tag ${mCorSt[p.status] || ''}">${esc(mStTxt(p.status))}</span></div>
    ${p.status === 'PRONTO' ? '<div class="aviso ok">Seu pedido está pronto! Retire com o promotor.</div>' : ''}
    ${mItens(p)}${p.status === 'PRONTO' ? `<button class="btn pri grande" data-acao="mRecebi" data-v="${esc(p.id)}">✔ Já retirei</button>` : ''}</div>`).join('') || '<p class="dica">Você ainda não fez pedidos.</p>'}
    <button class="btn" data-acao="mSync">⟳ Atualizar</button></section>`;
}

/* ---------------------------- eventos (ações m*) ---------------------------- */
function mGuardarCar() { DB.set('m_carrinho', M.carrinho); }
// Início fixo da descrição: SEÇÃO + MARCA (ex.: BANNER AMSTEL); o promotor só completa o resto
const mPrefixo = secao => (String(secao || '').trim() + ' ' + mMarcaNome(M.marca)).toUpperCase();
function mLerNovo(f, n) { n.secao = f.secao.value; n.descricao = f.descricao.disabled ? (n.descricao || '') : f.descricao.value; n.qtd = f.qtd.value; const tp = f.querySelector('input[name=mtipo]:checked'); if (tp) n.tipo = tp.value; return n; }
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'mMov' && f.id !== 'mNovo') return; e.preventDefault();
  if (f.id === 'mMov') {
    const qtd = parseInt(String(f.qtd.value).replace(/\D/g, ''), 10); if (!(qtd > 0)) return alert('Informe a quantidade.');
    if (f.dataset.tipo === 'entrada') return mEnviar({ acao: 'm_entrada', id: f.dataset.id, qtd }, `Entrada de ${qtd} registrada.`);
    const vend = f.vendedor.value.trim(); if (!vend) return alert('Informe o código do vendedor.');
    return mEnviar({ acao: 'm_saida', id: f.dataset.id, qtd, vendedor: vend }, `Saída de ${qtd} para o vendedor ${vend} registrada.`);
  }
  const n = mLerNovo(f, M.novo || {}); n.descricao = n.descricao.trim(); n.qtd = String(n.qtd).replace(/\D/g, ''); M.novo = n;
  const falta = [['seção', n.secao], ['descrição', n.descricao], ['tipo', n.tipo], ['foto', n.foto], ['quantidade', n.qtd]].filter(x => !x[1]).map(x => x[0]);
  if (falta.length) return alert('Falta preencher: ' + falta.join(', ') + '.');
  const r = await mEnviar({ acao: 'm_novo_material', marca: M.marca, secao: n.secao, descricao: mPrefixo(n.secao) + ' ' + n.descricao.toUpperCase(), tipo: n.tipo, qtd: Number(n.qtd), foto: n.foto }, 'Material cadastrado.');
  if (r) { M.novo = null; M.msg = { t: 'ok', m: `Material cadastrado (foto ${r.foto}).` }; render(); }
});
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-acao]'); if (!el || !/^m[A-Z]/.test(el.dataset.acao)) return;
  const a = el.dataset.acao, v = el.dataset.v;
  if (a === 'mFechar') { if (el.classList.contains('modal') && e.target.closest('.caixa')) return; M.modal = null;
    if (M.novo && (M.novo.foto || M.novo.descricao) && !confirm('Descartar o novo material?')) return mModalNovo(); M.novo = null; return render(); }
  switch (a) {
    case 'mFecharMsg': M.msg = null; break;
    case 'mAba': M.aba = v; M.marca = null; M.busca = ''; scrollTo(0, 0); if (v === 'pedidos') mAtualizar(true); break;
    case 'mMarca': M.marca = v; M.busca = ''; M.fSecao = ''; M.fTipo = ''; scrollTo(0, 0); break;
    case 'mFiltro': M[el.dataset.k] = v; break;
    case 'mVoltarMarcas': M.marca = null; M.busca = ''; break;
    case 'mSync': return mAtualizar();
    case 'mAbrirMat': if (!v) return; return mModalMaterial(v, '');
    case 'mModo': return mModalMaterial(el.dataset.id, v);
    case 'mAtivar': if (!confirm(el.dataset.ativo === '1' ? 'Ativar este material?' : 'Desativar este material? Ele some do catálogo dos vendedores.')) return;
      return mEnviar({ acao: 'm_ativar', id: v, ativo: el.dataset.ativo === '1' }, el.dataset.ativo === '1' ? 'Material ativado.' : 'Material desativado.');
    case 'mNovoMat': M.novo = {}; return mModalNovo();
    case 'mMais': case 'mMenos': { e.stopPropagation(); const m = mMat(v), q = (M.carrinho[v] || 0) + (a === 'mMais' ? 1 : -1);
      if (a === 'mMais' && m && q > m.disponivel) { M.msg = { t: 'erro', m: `Só há ${m.disponivel} disponível(is) de ${m.descricao}.` }; break; }
      if (q <= 0) delete M.carrinho[v]; else M.carrinho[v] = q; mGuardarCar(); { const y = scrollY; render(); scrollTo(0, y); } return; }
    case 'mLimparCar': if (!confirm('Esvaziar o carrinho?')) return; M.carrinho = {}; mGuardarCar(); break;
    case 'mFazerPedido': { const itens = Object.keys(M.carrinho).map(id => ({ id, qtd: M.carrinho[id] }));
      if (!itens.length || !confirm('Confirmar o pedido?')) return;
      const r = await mEnviar({ acao: 'm_pedido_novo', itens }, 'Pedido enviado! Você será avisado quando o promotor separar.');
      if (r) { M.carrinho = {}; mGuardarCar(); M.aba = 'pedidos'; render(); } return; }
    case 'mPronto': if (!confirm('Marcar o pedido como PRONTO? O estoque é baixado e o vendedor é avisado.')) return;
      return mEnviar({ acao: 'm_pedido_pronto', id: v }, 'Pedido pronto: o vendedor já vê no app.');
    case 'mRecusar': { const mot = prompt('Motivo da recusa (o vendedor vai ver):'); if (mot === null) return;
      return mEnviar({ acao: 'm_pedido_recusar', id: v, motivo: mot }, 'Pedido recusado.'); }
    case 'mRecebi': return mEnviar({ acao: 'm_pedido_entregue', id: v }, 'Retirada confirmada.');
    case 'mAbrir': { await mIniciar(); const vis = v === 'vend' && mGestao() ? 'vend' : '';
      if (vis !== M.visao) { M.visao = vis; M.bd = vis ? null : (await DB.get('m_bd')) || null; M.marca = null; M.busca = ''; M.msg = null; }
      M.aba = mVend() ? 'catalogo' : 'estoque'; S.tela = 'merch'; scrollTo(0, 0); render(); return mAtualizar(!!M.bd); }
    default: return;
  }
  render();
});
function mGuardarForm(e) { const f = e.target.form; if (f && f.id === 'mNovo' && e.target.type !== 'file') M.novo = mLerNovo(f, M.novo || {}); }
document.addEventListener('input', mGuardarForm, true);
document.addEventListener('change', mGuardarForm, true);
document.addEventListener('input', e => {
  if (e.target.dataset.mbusca === undefined) return;
  M.busca = e.target.value; clearTimeout(M._tb);
  M._tb = setTimeout(() => { render(); const b = document.getElementById('mbusca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 250);
});
document.addEventListener('change', async e => {
  const t = e.target, f = document.getElementById('mNovo');
  if (t.dataset.mfoto !== undefined && t.files[0]) { const n = f ? mLerNovo(f, M.novo || {}) : (M.novo || {}); n.foto = await comprimir(t.files[0]); M.novo = n; return render(); }
  if ((t.name === 'mtipo' || t.name === 'secao') && f) { M.novo = mLerNovo(f, M.novo || {}); render();
    if (t.name === 'secao') { const d = document.querySelector('#mNovo input[name=descricao]'); if (d) d.focus(); } }
});
