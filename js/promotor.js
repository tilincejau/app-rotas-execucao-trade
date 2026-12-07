/* ROTA PROMOTOR — visita em 7 passos, com as mesmas telas da Rota de Execução
 * 1 Presença (FDS + gôndola/geladeira) · 2 Visibilidade · 3 Ativos (+ execução da geladeira) · 4 SKUs e preço
 * 5 Execuções (fluxos pelo que o PDV comprou nos últimos 2 meses) · 6 Análise (alavancas) · 7 Revisão */

/* ---- dados do PDV ---- */
const pCod = () => S.draft.cod;
// chave do item FDS nas respostas: sem ponto (ex.: "Hnk0.0" -> "Hnk0·0"), senão o caminho data-k quebra em dois níveis
const fk = g => String(g).replace(/\./g, '·');
function promFds() { return S.pacote.fds[pCod()] || []; }   // [grupo, ok mês atual, meta, pontos, ok mês anterior]
function promCalcFds() {
  const l = promFds();
  return { real: l.reduce((s, x) => s + x[3], 0), meta: l.reduce((s, x) => s + x[2], 0), ok: l.filter(x => x[1]).length, total: l.length,
    antPts: l.filter(x => x[4]).reduce((s, x) => s + x[2], 0), antOk: l.filter(x => x[4]).length, faltam: l.filter(x => !x[1]).map(x => NOMES_FDS[x[0]] || x[0]) };
}
const promVisibItens = () => VISIBILIDADE[CANAL_PARA_VISIB[S.draft.canal] || 'DEMAIS'];
const promCalcVisib = () => promVisibItens().reduce((s, x, i) => s + (R().visib[i] ? x[1] : 0), 0);
const promGelBase = () => (S.pacote.gel || {})[pCod()] || [];
const promTemGel = () => (R().ativos.gel || (promGelBase().length ? 'SIM' : 'NAO')) === 'SIM';
function promCalcAtivos() {
  const a = R().ativos;
  return (promTemGel() ? POSIC_GELADEIRA : REFRIG_SEM_GEL).reduce((t, [k, , p]) => t + (a[k] === 'S' ? p : 0), 0);
}
const promCalcPreco = () => R().precificadas === 'S' ? 100 : R().precificadas === 'N' ? 0 : null;
// SKUs do mês atual (aba skus_pdv) e do mês anterior (vendas): [cod, nome, estratégico, segmento, meses (1 atual, 2 anterior), presente]
function promSkus() {
  const conf = R().skusConf || {};
  return ((S.pacote.skus || {})[pCod()] || []).filter(x => x[4] & 3).map(x => [...x, x[4] & 1 ? 1 : conf[x[0]] === 'S' ? 1 : 0])
    .sort((a, b) => (b[4] & 1) - (a[4] & 1) || (b[3] ? 1 : 0) - (a[3] ? 1 : 0) || String(a[1]).localeCompare(String(b[1])));
}
const promEhLono = s => SKUS_LONO.includes(String(s[0])) || s[3] === 'Lono';
const promSkusPresentes = () => promSkus().filter(s => s[5]);
const promAConfirmar = () => promSkus().filter(s => !(s[4] & 1));
function promVitoriosos() {
  const o = {}; SEGMENTOS_VITORIOSOS.forEach(k => o[k] = []);
  promSkusPresentes().forEach(s => { if (s[3] && s[3] !== 'Lono' && o[s[3]]) o[s[3]].push(s[1]); if (promEhLono(s)) o.Lono.push(s[1]); });
  return o;
}
const promDoSeg = (s, k) => k === 'Outros' ? !(s[3] && s[3] !== 'Lono') && !promEhLono(s) : k === 'Lono' ? promEhLono(s) : s[3] === k;
// Fluxos de execução: o PDV comprou o segmento no mês atual ou no anterior?
function promFluxos() {
  const sk = ((S.pacote.skus || {})[pCod()] || []).filter(x => x[4] & 3);
  return FLUXOS.map(([k, nome, img]) => { const l = sk.filter(FLUXO_SEG[k] || (() => false)); return { k, nome, img, comprou: l.length > 0, skus: l }; });
}
function promNota() {
  const f = promCalcFds(), partes = [[f.meta ? Math.min(100, f.real / f.meta * 100) : null, .5], [promCalcVisib(), .3], [promCalcAtivos(), .1], [promCalcPreco(), .1]].filter(x => x[0] != null);
  const peso = partes.reduce((t, x) => t + x[1], 0);
  return peso ? Math.round(partes.reduce((t, x) => t + x[0] * x[1], 0) / peso * 10) / 10 : '';
}

/* ---- componentes ---- */
function imgProd(cods, rotulo, cls = '') {
  const l = [...new Set(cods.filter(Boolean))].flatMap(c => [`${IMG_PRODUTOS}${c}.png`, `${IMG_PRODUTOS}${c}.jpg`]);
  if (!l.length) return `<span class="prod ph ${cls}">${esc(String(rotulo).slice(0, 3))}</span>`;
  return `<img class="prod ${cls}" src="${l[0]}" data-alt="${l.slice(1).join('|')}" data-rot="${esc(String(rotulo).slice(0, 3))}" alt="" onerror="proxImg(this)">`;
}
function proxImg(el) {
  const alt = el.dataset.alt ? el.dataset.alt.split('|') : [];
  if (alt.length) { el.dataset.alt = alt.slice(1).join('|'); el.src = alt[0]; return; }
  const s = document.createElement('span'); s.className = el.className + ' ph'; s.textContent = el.dataset.rot; el.replaceWith(s);
}
const imgFds = (g, vendidos) => imgProd([...(vendidos || []).map(p => p[0]), ...((S.pacote.fdsRepresentantes || {})[g] || [])], g);
const sim = (path) => radio(path, SN);

/* ---- tela da visita ---- */
function tPromotor() {
  const d = S.draft, p = PASSOS_PROM[S.passo || 0];
  const corpo = { fds: ppFds, visib: ppVisib, ativos: ppAtivos, skus: ppSkus, exec: ppExec, analise: ppAnalise, rev: ppRev }[p.id]();
  return `<section class="visita"><button class="voltar" data-acao="sairVisita">‹ Resumo (a visita fica salva)</button>
    <div class="card pdvcab"><b>${esc(d.cod)} – ${esc(d.fantasia)}</b><small>👤 ${esc(S.usuario.nome || S.usuario.login)} · 🛒 Promotor · ${esc(d.canal)} · ${esc(d.cidade)} · vend ${esc(d.vend)}${d.fixo ? ' · 📌 fixo ' + esc(d.fixo) : ''}</small></div>
    <nav class="passos">${PASSOS_PROM.map((x, i) => `<button class="${i === S.passo ? 'at' : i < S.passo ? 'ok' : ''}" data-acao="passo" data-v="${i}">${i + 1}<span>${x.nome}</span></button>`).join('')}</nav>
    <h2>${S.passo + 1}. ${p.id === 'fds' ? 'P de Presença (FDS)' : p.id === 'analise' ? 'Análise – alavancas do promotor' : p.nome}</h2>
    ${corpo}<div id="erros"></div>
    <div class="navfix"><button class="btn" data-acao="${S.passo ? 'anterior' : 'sairVisita'}">${S.passo ? '‹ Voltar' : 'Sair'}</button>
      ${p.id === 'rev' ? '<button class="btn pri" data-acao="salvar">Salvar visita ✔</button>' : '<button class="btn pri" data-acao="proximo">Próximo ›</button>'}</div></section>`;
}

/* 1. PRESENÇA */
function ppFds() {
  const l = promFds(), prods = (S.pacote.fdsProdutos || {})[pCod()] || {}, c = promCalcFds(), r = R();
  if (!l.length) return '<div class="aviso info">Este PDV não tem matriz FDS na base deste mês.</div>';
  const dif = c.real - c.antPts, recompra = l.filter(x => !x[1] && x[4]);
  return `<div class="card destaque lin sp"><div><div class="big">${n1(c.real)}<small>/${n1(c.meta)}</small></div>pontos de presença</div><div class="big">${c.ok}<small>/${c.total}</small></div></div>
    <div class="card fdsant lin sp"><div><small>${nomeMes(1)} (mês anterior)</small><b>${n1(c.antPts)}/${n1(c.meta)} pts · ${c.antOk}/${c.total} itens</b></div>
      <span class="tag ${dif > 0 ? 'ok' : dif < 0 ? 'alerta' : ''}">${dif > 0 ? `▲ ${nomeMes(0)} já supera em ${n1(dif)} pts` : dif < 0 ? `faltam ${n1(-dif)} pts p/ igualar ${nomeMes(1)}` : `= igual a ${nomeMes(1)}`}</span></div>
    ${recompra.length ? `<div class="aviso info">Recompra: ${recompra.map(x => esc(NOMES_FDS[x[0]] || x[0])).join(', ')} – comprado(s) em ${nomeMes(1)} e ainda não em ${nomeMes(0)}.</div>` : ''}
    <p class="dica">Vem automático da aba FDS e das vendas. Assinale onde cada item está exposto (gôndola e/ou geladeira). Marque "visto no PDV" nos itens que encontrou na loja.</p>
    <ul class="lista fds">${l.map(x => { const v = r.fds[fk(x[0])] || {};
      return `<li class="${x[1] ? 'okk' : 'falta'}">${imgFds(x[0], prods[x[0]])}
      <div style="flex:1"><b>${esc(NOMES_FDS[x[0]] || x[0])}</b> <small>(${esc(x[0])})</small>
        ${(prods[x[0]] || []).map(p => `<small class="vend">${imgProd([p[0]], p[1], 'mini')} ✔ ${esc(p[1])}</small>`).join('')}
        <div class="lin" style="gap:10px;flex-wrap:wrap;margin-top:4px">
          <label class="chk"><input type="checkbox" data-k="fds.${fk(x[0])}.gondola" ${v.gondola ? 'checked' : ''}> Gôndola</label>
          <label class="chk"><input type="checkbox" data-k="fds.${fk(x[0])}.geladeira" ${v.geladeira ? 'checked' : ''}> Geladeira</label>
          <label class="chk"><input type="checkbox" data-k="fdsVisto.${fk(x[0])}" ${r.fdsVisto[fk(x[0])] ? 'checked' : ''}> visto no PDV</label></div></div>
      <span class="pts">${n1(x[3])}/${n1(x[2])}<small class="ant ${x[4] ? 'sobe' : 'erro'}">${nomeMes(1)} ${x[4] ? '✔' : '✘'}</small></span></li>`; }).join('')}</ul>`;
}
/* 2. VISIBILIDADE */
function ppVisib() {
  const it = promVisibItens();
  return `<div class="card destaque"><div class="big">${promCalcVisib()}<small>/100</small></div>Visibilidade – ${esc(CANAL_PARA_VISIB[S.draft.canal] || 'demais canais')}</div>
    <ul class="lista">${it.map((x, i) => `<li><label class="chk grande"><input type="checkbox" data-k="visib.${i}" ${R().visib[i] ? 'checked' : ''}>
      <span>${esc(x[0])}</span></label><span class="pts">${x[1]} pts</span></li>`).join('')}</ul>
    ${fotoBtn('visibilidade', 'Foto da visibilidade')}`;
}
/* 3. ATIVOS */
function ppAtivos() {
  const a = R().ativos, base = promGelBase();
  if (!a.gel) a.gel = base.length ? 'SIM' : 'NAO';
  const fx = (R().fluxos.geladeira || {}).res, perg = promTemGel() ? POSIC_GELADEIRA : REFRIG_SEM_GEL;
  return `<div class="campo"><b>O PDV possui geladeira da Cia?</b>${radio('ativos.gel', [['SIM', 'Sim'], ['NAO', 'Não']])}
      <small>${base.length ? `Automático: ${base.length} geladeira(s) em comodato na base.` : 'Automático: nenhuma geladeira em comodato na base.'}${(a.gel === 'SIM') !== !!base.length ? ' <b class="erro">Resposta diferente da base – explique na observação.</b>' : ''}</small></div>
    ${a.gel === 'SIM' && base.length ? `<div class="card"><b>🧊 Geladeiras (${base.length})</b>${base.map(g => `<div class="ativo"><div><b>${esc(g[0])}</b> <small>comodato ${esc(g[1])}</small></div>
      <div class="grid4"><span>Emissão<b>${esc(g[2])}</b></span><span>Vencimento<b>${esc(g[3])}</b></span><span>Qtd<b>${n1(g[4])}</b></span><span>Dias p/ vencer<b class="${g[5] < 0 ? 'erro' : ''}">${n1(g[5])}</b></span></div></div>`).join('')}</div>` : ''}
    <div class="card"><b>${promTemGel() ? 'Posicionamento de nossos produtos' : 'Refrigeração (PDV sem geladeira da Cia)'}</b>
      ${perg.map(([k, t, p]) => `<div class="item"><span>${t} (${p} pts)</span>${sim('ativos.' + k)}</div>`).join('')}
      <div class="lin sp" style="margin-top:8px"><span>Pontuação</span><span class="pts">${promCalcAtivos()}/100</span></div></div>
    ${promTemGel() ? `
      ${card('🧊 ' + FLUXO_GELADEIRA[1], `<a href="${FLUXO_GELADEIRA[2]}" target="_blank"><img class="ref" src="${FLUXO_GELADEIRA[2]}" alt=""></a><small class="dica">Toque na imagem para ampliar.</small>
        ${pergunta('Conseguiu realizar a execução da geladeira?', radio('fluxos.geladeira.res', ['Sim', 'Não', 'Outro']))}
        ${fx === 'Outro' ? linhaTxt('fluxos.geladeira.outro', 'Descreva *') : ''}${fx === 'Não' ? linhaTxt('fluxos.geladeira.motivo', 'Por quê? *') : ''}
        ${fotoBtn('fluxo_geladeira', 'Foto da execução', fx === 'Sim')}`)}` : ''}
    ${texto('ativos.obs', 'Observação dos ativos (opcional)', 'Ex.: geladeira com concorrente, desligada, fora do lugar...')}`;
}
/* 4. SKUs E PREÇO */
function promLinhaSku(s, conf) {
  const tags = `${s[3] && s[3] !== 'Lono' ? `<span class="tag ok">${s[3]}</span>` : ''}${promEhLono(s) ? '<span class="tag ok">Lono</span>' : ''}${s[2] ? '<span class="tag">estratégico</span>' : ''}`;
  const meses = [[2, 1], [1, 0]].map(([bit, i]) => `<i class="mes ${s[4] & bit ? 'on' : ''}">${nomeMes(i)}</i>`).join('');
  return `<li class="sku">${imgProd([s[0]], s[1], 'mini')}<div style="flex:1"><span>${esc(s[1])} <small>${esc(s[0])}</small></span><div class="meses">${meses}${tags}</div>
    ${conf ? `<div class="item"><span>Ainda tem no estoque do PDV?</span>${sim('skusConf.' + s[0])}</div>` : ''}</div></li>`;
}
function ppSkus() {
  if (S._segCod !== pCod()) { S._segCod = pCod(); S.segAberto = ''; }
  const r = R(), todos = promSkus(), conf = (r.skusConf = r.skusConf || {}), l = promSkusPresentes(), v = promVitoriosos(), ab = S.segAberto;
  const tot = l.filter(s => s[3] || promEhLono(s)).length, segs = SEGMENTOS_VITORIOSOS.concat(todos.some(s => promDoSeg(s, 'Outros')) ? ['Outros'] : []);
  const info = k => { const t = todos.filter(s => promDoSeg(s, k)), ant = t.filter(s => !(s[4] & 1)); return { t, ant, pend: ant.filter(s => !conf[s[0]]).length, pres: t.filter(s => s[5]).length }; };
  const pres = SEGMENTOS_VITORIOSOS.filter(k => v[k].length), aus = SEGMENTOS_VITORIOSOS.filter(k => !v[k].length);
  const semEst = todos.filter(s => !(s[4] & 1) && conf[s[0]] === 'N' && (s[3] || promEhLono(s) || s[2])).map(s => s[1]);
  const sugestao = (pres.length ? 'Vitoriosos presentes: ' + pres.map(k => `${k} (${v[k].length})`).join(', ') + '.' : 'Nenhum SKU vitorioso presente.') +
    (aus.length ? ' Ausentes: ' + aus.join(', ') + '.' : ' Todos os segmentos presentes.') + (semEst.length ? ' Comprados antes e sem estoque hoje (reposição): ' + semEst.slice(0, 6).join(', ') + '.' : '');
  const pendTot = todos.filter(s => !(s[4] & 1) && !conf[s[0]]).length;
  const painel = k => { const x = info(k), atual = x.t.filter(s => s[4] & 1);
    return `<div class="card segpainel"><div class="lin sp"><b>${k}</b><button class="btn peq" data-acao="segAbrir" data-v="">Fechar ✕</button></div>
      ${x.ant.length ? `<small>Vendidos em ${nomeMes(1)} e ainda não em ${nomeMes(0)} – ainda tem no PDV?</small><ul class="lista mini">${x.ant.map(s => promLinhaSku(s, true)).join('')}</ul>` : ''}
      ${atual.length ? `<small>Comprados em ${nomeMes(0)} (contam automático)</small><ul class="lista mini">${atual.map(s => promLinhaSku(s, false)).join('')}</ul>` : ''}
      ${!x.t.length ? '<small>Nenhum SKU deste segmento no mês atual nem no anterior.</small>' : ''}</div>`; };
  const pr = r.precos;
  return `<h3>SKUs no PDV</h3>
    <div class="card destaque lin sp"><div><div class="big">${l.length}</div>SKUs presentes</div><div><div class="big">${tot}</div>vitoriosos</div></div>
    <div class="segs">${segs.map(k => { const x = info(k), n = k === 'Outros' ? x.pres : v[k].length;
      return `<button class="seg-t ${n ? 'ok' : 'falta'} ${ab === k ? 'aberto' : ''}" data-acao="segAbrir" data-v="${k}"><b>${n}</b>${k}
        ${x.pend ? `<span class="badge">+${x.pend} ${nomeMes(1)}</span>` : x.ant.length ? '<span class="badge ok">✔ conferido</span>' : ''}</button>`; }).join('')}</div>
    ${ab ? painel(ab) : ''}
    ${pendTot ? `<div class="aviso alerta">Há <b>${pendTot}</b> SKU(s) vendidos em ${nomeMes(1)} para conferir. Toque nos segmentos com a etiqueta laranja.
      <div class="lin" style="margin-top:6px"><button class="btn peq" data-acao="skusTodos" data-v="S">Todos ainda têm</button><button class="btn peq" data-acao="skusTodos" data-v="N">Nenhum tem</button></div></div>`
      : `<p class="dica">Considera ${nomeMes(1)} (mês anterior) e ${nomeMes(0)}. Toque num segmento para ver os produtos.</p>`}
    ${texto('resumoSkus', 'Resumo do PDV com os SKUs vitoriosos presentes', 'Descreva os vitoriosos presentes e o que falta', true)}
    <button class="btn peq" data-acao="sugerir" data-k="resumoSkus" data-v="${esc(sugestao)}">✨ Preencher sugestão</button>
    <h3 style="margin-top:16px">Preço</h3>
    ${pergunta('Todas as nossas cervejas estão precificadas?', radio('precificadas', [['S', 'Sim (100 pts)'], ['N', 'Não (0 pts)']]))}
    <p class="dica">TTC = preço ao consumidor (prateleira). Marque N/A se a marca não está no PDV.</p>
    ${MARCAS_PRECO.map(m => { const x = pr[m] || {}; return `<div class="card preco ${x.na ? 'na' : ''}">
      <div class="lin sp"><b>${m}</b><label class="chk"><input type="checkbox" data-k="precos.${m}.na" ${x.na ? 'checked' : ''}> N/A</label></div>
      ${x.na ? '' : `${m === 'M1' ? `<label>Marca Ambev<select data-k="precos.M1.marca"><option value="">Selecione</option>${MARCAS_M1.map(b => `<option ${x.marca === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
      ${x.marca === 'Outra' ? linhaTxt('precos.M1.marcaOutra', 'Qual marca? *', 'Digite a marca') : ''}` : ''}
      <div class="lin">${linhaTxt(`precos.${m}.ttc`, 'TTC R$', '', 'number')}</div>`}</div>`; }).join('')}`;
}
/* 5. EXECUÇÕES */
function ppExec() {
  const fl = promFluxos(), com = fl.filter(f => f.comprou), sem = fl.filter(f => !f.comprou), r = R();
  return `<p class="dica">Automático: o PDV comprou estes segmentos em ${nomeMes(1)} ou ${nomeMes(0)}. Monte o fluxo de execução de cada um e registre.</p>
    ${com.map(f => { const v = (r.fluxos[f.k] || {}).res;
      return card(f.nome, `<div class="meses">${f.skus.slice(0, 6).map(s => `<span class="tag ok">${esc(s[1])}</span>`).join(' ')}${f.skus.length > 6 ? `<small>+${f.skus.length - 6}</small>` : ''}</div>
        <a href="${f.img}" target="_blank"><img class="ref" src="${f.img}" alt="${esc(f.nome)}"></a><small class="dica">Toque na imagem para ampliar.</small>
        ${pergunta('Conseguiu criar o fluxo de execução?', radio(`fluxos.${f.k}.res`, ['Sim', 'Não', 'Outro']))}
        ${v === 'Outro' ? linhaTxt(`fluxos.${f.k}.outro`, 'Descreva *') : ''}${v === 'Não' ? linhaTxt(`fluxos.${f.k}.motivo`, 'Por quê? *') : ''}
        ${fotoBtn('fluxo_' + f.k, 'Foto da execução', v === 'Sim')}`); }).join('') || '<div class="aviso info">O PDV não comprou Craft, Premium, Lono, Mainstream nem Mamba Protein nos últimos 2 meses.</div>'}
    ${sem.length ? `<div class="card"><b>Não comprou nos últimos 2 meses</b><p class="dica">${sem.map(f => esc(f.nome)).join(' · ')} – sem fluxo para montar. Vale como oportunidade de positivação.</p></div>` : ''}`;
}
/* 6. ANÁLISE */
function promSugOport() {
  const f = promCalcFds(), v = promVitoriosos(), out = [];
  if (f.faltam.length) out.push('Positivar FDS: ' + f.faltam.join(', '));
  if (promCalcVisib() < 100) out.push('Completar visibilidade do canal (' + promCalcVisib() + '/100)');
  const aus = SEGMENTOS_VITORIOSOS.filter(k => !v[k].length); if (aus.length) out.push('Incluir vitoriosos: ' + aus.join(', '));
  if (R().precificadas === 'N') out.push('Precificar todas as nossas cervejas');
  const sem = promFluxos().filter(x => !x.comprou).map(x => x.nome); if (sem.length) out.push('Positivar para montar fluxo: ' + sem.join(', '));
  return out.join('. ') + (out.length ? '.' : '');
}
function promSugAlav() {
  const r = R(), out = [], fl = promFluxos().filter(f => f.comprou && (r.fluxos[f.k] || {}).res === 'Sim').map(f => f.nome);
  const exp = Object.keys(r.fds).filter(g => r.fds[g].gondola || r.fds[g].geladeira).map(g => NOMES_FDS[g.replace(/·/g, '.')] || g.replace(/·/g, '.'));
  if (exp.length) out.push('Presença: exposto ' + exp.slice(0, 6).join(', '));
  out.push(`Visibilidade: ${promCalcVisib()}/100`);
  if (promTemGel()) out.push(`Geladeira: posicionamento ${promCalcAtivos()}/100${(r.fluxos.geladeira || {}).res === 'Sim' ? ', execução feita' : ''}`);
  if (fl.length) out.push('Fluxos montados: ' + fl.join(', '));
  if (r.precificadas === 'S') out.push('Preços conferidos');
  return out.join('. ') + '.';
}
function ppAnalise() {
  const r = R();
  return `${texto('alavancas', 'Alavancas trabalhadas neste PDV', 'Descreva o que foi trabalhado. Toque nos exemplos para inserir e complete os ___', true)}
    <div class="chips">${EXEMPLOS_ALAV_PROM.map(([t, ex]) => `<button class="btn peq" data-acao="sugerir" data-k="alavancas" data-v="${esc(ex)}">+ ${esc(t)}</button>`).join('')}</div>
    <button class="btn peq" data-acao="sugerir" data-k="alavancas" data-v="${esc(promSugAlav())}">✨ Sugerir pelo que a visita registrou</button>
    ${texto('fortes', 'Pontos fortes', 'O que o PDV faz bem', true)}
    ${texto('oport', 'Oportunidades', 'O que precisa melhorar', true)}
    <button class="btn peq" data-acao="sugerir" data-k="oport" data-v="${esc(promSugOport())}">✨ Sugerir oportunidades a partir da visita</button>
    ${card('Checagem', pergunta('O cliente possui algum produto vencido ou próximo ao vencimento?', sim('vencido')) + (r.vencido === 'S' ? pergunta('Já enviou no grupo AS + PROMOTOR?', sim('enviouGrupo')) : ''))}`;
}
/* 7. REVISÃO */
function ppRev() {
  const f = promCalcFds(), v = promVitoriosos(), nota = promNota(), erros = PASSOS_PROM.slice(0, 6).flatMap((_, i) => validarProm(i)), r = R();
  const fl = promFluxos().filter(x => x.comprou);
  return `${nota !== '' ? `<div class="card destaque lin sp"><div><div class="big" style="color:${nota >= 80 ? '#0a7a3c' : nota >= 60 ? '#9a6200' : '#c0392b'}">${n1(nota)}<small>/100</small></div>Nota do PDV (4Ps)</div>
      <small style="text-align:right">Presença 50%<br>Visibilidade 30%<br>Posicionamento 10%<br>Preço 10%</small></div>` : ''}
    <div class="card"><ul class="rev">
      <li>FDS – presença<b>${n1(f.real)}/${n1(f.meta)}</b></li><li>Visibilidade<b>${promCalcVisib()}/100</b></li>
      <li>${promTemGel() ? 'Posicionamento geladeira' : 'Refrigeração'}<b>${promCalcAtivos()}/100</b></li><li>Precificação<b>${promCalcPreco() ?? '–'}</b></li>
      <li>SKUs presentes<b>${promSkusPresentes().length}</b></li><li>Vitoriosos<b>${esc(SEGMENTOS_VITORIOSOS.filter(k => v[k].length).map(k => k + ':' + v[k].length).join(', ') || '–')}</b></li>
      ${fl.map(x => `<li>Fluxo ${esc(x.nome)}<b>${esc((r.fluxos[x.k] || {}).res || '–')}</b></li>`).join('')}
      <li>Fotos<b>${S.draft.fotos.length}</b></li></ul></div>
    ${fotoBtn('geral', 'Foto geral do PDV')}
    ${texto('obsGeral', 'Observação geral (opcional)')}
    ${erros.length ? `<div class="aviso erro"><b>Faltam informações:</b><ul>${erros.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '<div class="aviso ok">Tudo certo! A visita fica salva no aparelho e é enviada quando houver internet.</div>'}`;
}

/* ---- validação por passo ---- */
function validarFluxo(k, nome, e) {
  const x = R().fluxos[k] || {}, t = v => String(v || '').trim().length >= 3;
  if (!x.res) e.push(`${nome}: conseguiu executar?`);
  else if (x.res === 'Sim' && !temFoto('fluxo_' + k)) e.push(`${nome}: foto da execução`);
  else if (x.res === 'Outro' && !t(x.outro)) e.push(`${nome}: descreva`);
  else if (x.res === 'Não' && !t(x.motivo)) e.push(`${nome}: por quê?`);
}
function validarProm(i) {
  const r = R(), e = [], txt = (v, n = 10) => String(v || '').trim().length >= n, id = PASSOS_PROM[i].id;
  if (id === 'ativos') {
    if ((promTemGel() ? POSIC_GELADEIRA : REFRIG_SEM_GEL).some(([k]) => !r.ativos[k])) e.push(promTemGel() ? 'Responda as perguntas de posicionamento da geladeira' : 'Responda as perguntas de refrigeração');
    if (promTemGel()) validarFluxo('geladeira', 'Execução da geladeira', e);   // a foto da geladeira é a da execução
  }
  if (id === 'skus') {
    const pend = promAConfirmar().filter(s => !(r.skusConf || {})[s[0]]).length;
    if (pend) e.push(`Confira os ${pend} SKU(s) vendidos em ${nomeMes(1)} (toque nos segmentos com a etiqueta laranja)`);
    if (!txt(r.resumoSkus)) e.push('Descreva o resumo dos SKUs vitoriosos');
    if (!r.precificadas) e.push('Informe se as cervejas estão precificadas');
    MARCAS_PRECO.forEach(m => { const x = r.precos[m] || {}; if (!x.na && (x.ttc === undefined || x.ttc === '')) e.push(`Preencha o TTC de ${m} ou marque N/A`); });
    const m1 = r.precos.M1 || {};
    if (!m1.na && !m1.marca) e.push('Escolha a marca Ambev do M1');
    if (!m1.na && m1.marca === 'Outra' && !String(m1.marcaOutra || '').trim()) e.push('Digite qual é a outra marca do M1');
  }
  if (id === 'exec') promFluxos().filter(f => f.comprou).forEach(f => validarFluxo(f.k, f.nome, e));
  if (id === 'analise') {
    if (!txt(r.alavancas)) e.push('Descreva as alavancas trabalhadas neste PDV');
    if (String(r.alavancas || '').includes('___')) e.push('Complete os campos ___ nas alavancas');
    if (!txt(r.fortes)) e.push('Descreva os pontos fortes'); if (!txt(r.oport)) e.push('Descreva as oportunidades');
    if (!r.vencido) e.push('Produto vencido ou próximo ao vencimento'); else if (r.vencido === 'S' && !r.enviouGrupo) e.push('Enviou no grupo AS + PROMOTOR?');
  }
  return e;
}
const validarPromTudo = () => PASSOS_PROM.slice(0, 6).flatMap((_, i) => validarProm(i));

/* ---- espelho para o PDF ---- */
function espelhoProm() {
  const r = R(), f = promCalcFds(), out = [], snx = v => v === 'S' ? 'Sim' : v === 'N' ? 'Não' : (v || '–'), prods = (S.pacote.fdsProdutos || {})[pCod()] || {};
  out.push(['Nota do PDV (4Ps)', [['Nota', String(n1(promNota()))], ['Presença 50% · Visibilidade 30% · Posicionamento 10% · Preço 10%',
    `FDS ${n1(f.real)}/${n1(f.meta)} · visib. ${promCalcVisib()} · ${promTemGel() ? 'geladeira' : 'refrigeração'} ${promCalcAtivos()} · preço ${promCalcPreco() ?? '–'}`]]]);
  out.push(['1. Presença (FDS) – ' + n1(f.real) + '/' + n1(f.meta) + ' pts · ' + nomeMes(1) + ': ' + n1(f.antPts) + ' pts', promFds().map(x => { const v = r.fds[fk(x[0])] || {};
    return [NOMES_FDS[x[0]] || x[0], `${x[1] ? 'Realizado' + (r.fdsVisto[fk(x[0])] ? ' · visto no PDV' : '') : r.fdsVisto[fk(x[0])] ? 'Visto no PDV' : 'Falta'} ${n1(x[3])}/${n1(x[2])} · ${nomeMes(1)} ${x[4] ? '✔' : '✘'} · exposto: ${[v.gondola ? 'gôndola' : '', v.geladeira ? 'geladeira' : ''].filter(Boolean).join(' e ') || '–'}${(prods[x[0]] || []).length ? ' · ' + prods[x[0]].map(p => p[1]).join('; ') : ''}`]; })]);
  out.push(['2. Visibilidade (' + (CANAL_PARA_VISIB[S.draft.canal] || 'DEMAIS') + ') – ' + promCalcVisib() + '/100', promVisibItens().map((x, i) => [x[0], (r.visib[i] ? 'Sim' : 'Não') + ` (${x[1]} pts)`])]);
  const gx = r.fluxos.geladeira || {};
  out.push(['3. Ativos – ' + (promTemGel() ? 'com geladeira da Cia' : 'sem geladeira da Cia') + ' · ' + promCalcAtivos() + '/100',
    promGelBase().map(g => ['Geladeira ' + g[0], `comodato ${g[1]} · vence ${g[3]} (${g[5]} dias)`])
      .concat((promTemGel() ? POSIC_GELADEIRA : REFRIG_SEM_GEL).map(([k, t, p]) => [t, snx(r.ativos[k]) + ` (${r.ativos[k] === 'S' ? p : 0}/${p})`]))
      .concat(promTemGel() ? [['Execução da geladeira', (gx.res || '–') + (gx.outro ? ': ' + gx.outro : '') + (gx.motivo ? ': ' + gx.motivo : '') + (temFoto('fluxo_geladeira') ? ' (foto)' : '')]] : [])
      .concat(r.ativos.obs ? [['Observação dos ativos', r.ativos.obs]] : [])]);
  const v = promVitoriosos(), sk = promSkus();
  out.push(['4. SKUs – ' + promSkusPresentes().length + ' presentes · vitoriosos: ' + (SEGMENTOS_VITORIOSOS.filter(k => v[k].length).map(k => k + ' ' + v[k].length).join(', ') || 'nenhum'),
    [...SEGMENTOS_VITORIOSOS, 'Outros'].map(k => { const l = sk.filter(s => promDoSeg(s, k)); return l.length ? [k, l.map(s => s[1] + ' (' + [[2, 1], [1, 0]].filter(([b]) => s[4] & b).map(([, i]) => nomeMes(i)).join('/') +
      (s[4] & 1 ? '' : (r.skusConf || {})[s[0]] === 'S' ? ', em estoque' : ', sem estoque') + ')').join('; ')] : null; }).filter(Boolean)
      .concat([['Resumo', r.resumoSkus || '–']])]);
  out.push(['Preço – precificadas: ' + snx(r.precificadas), MARCAS_PRECO.map(m => { const x = r.precos[m] || {}; return [m === 'M1' && x.marca ? 'M1 (' + (x.marca === 'Outra' ? x.marcaOutra : x.marca) + ')' : m, x.na ? 'N/A' : 'TTC ' + rs(num(x.ttc))]; })]);
  out.push(['5. Execuções (fluxos)', promFluxos().map(fl => { const x = r.fluxos[fl.k] || {};
    return [fl.nome, fl.comprou ? (x.res || '–') + (x.outro ? ': ' + x.outro : '') + (x.motivo ? ': ' + x.motivo : '') + (temFoto('fluxo_' + fl.k) ? ' (foto)' : '') : 'Não comprou nos últimos 2 meses']; })]);
  out.push(['6. Análise', [['Alavancas trabalhadas', r.alavancas], ['Pontos fortes', r.fortes], ['Oportunidades', r.oport], ['Produto vencido / próximo ao vencimento', snx(r.vencido)]]
    .concat(r.vencido === 'S' ? [['Enviou no grupo AS + PROMOTOR', snx(r.enviouGrupo)]] : []).concat(r.obsGeral ? [['Observação geral', r.obsGeral]] : [])]);
  return out;
}
// Grade do FDS para o PDF (com os códigos dos produtos para a imagem): [nome, ok|visto|falta, pontos, meta, exposto, [códigos], comprou no mês anterior]
function gradeFdsProm() {
  const r = R(), prods = (S.pacote.fdsProdutos || {})[pCod()] || {};
  return promFds().map(x => { const v = r.fds[fk(x[0])] || {};
    return [NOMES_FDS[x[0]] || x[0], x[1] ? 'ok' : r.fdsVisto[fk(x[0])] ? 'visto' : 'falta', x[3], x[2], [v.gondola ? 'gôndola' : '', v.geladeira ? 'geladeira' : ''].filter(Boolean).join(' e '),
      [...(prods[x[0]] || []).map(p => p[0]), ...((S.pacote.fdsRepresentantes || {})[x[0]] || [])].slice(0, 4), x[4] ? 1 : 0]; });
}
const resumoProm = () => { const f = promCalcFds(); return `Nota ${n1(promNota())} · FDS ${n1(f.real)}/${n1(f.meta)} · visib ${promCalcVisib()} · SKUs ${promSkusPresentes().length} · ` +
  promFluxos().filter(x => x.comprou).map(x => x.nome + ': ' + ((R().fluxos[x.k] || {}).res || '–')).join(' · '); };
