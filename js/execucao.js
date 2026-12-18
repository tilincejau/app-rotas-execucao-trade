/* EXECUÇÃO DE MERCHANDISING (ser e parecer presente)
   Vendedor (ou promotor) escolhe o PDV, informa o material aplicado e tira a foto ANTES e DEPOIS pela câmera do app.
   Anti-burla: só câmera ao vivo (sem galeria), data/hora/PDV carimbados na foto, "impressão digital" de cada foto
   comparada com o ANTES/DEPOIS e com as fotos já enviadas por todos (últimos meses), GPS e aviso de foto tremida.
   Envio em segundo plano pela mesma fila do merchandising (ação m_exec_salvar). */
const E = { dados: null, filtros: { vend: '', dia: '', cidade: '', busca: '' }, aba: 'pdvs', form: null, hashes: [], hashAte: 0, carregando: false, _ini: false, gps: null };
const E_LIM_MESMA = 6, E_LIM_PARECIDA = 14, E_NITIDEZ_MIN = 18;
const eHoje = () => new Date().toLocaleDateString('pt-BR');
const eEhVend = () => S.usuario && S.usuario.perfil === 'VENDEDOR';

/* ---------------------------- dados ---------------------------- */
async function eIniciar() {
  if (E._ini) return; E._ini = true;
  E.dados = (await DB.get('e_dados')) || null; E.hashes = (await DB.get('e_hashes')) || []; E.hashAte = (await DB.get('e_hashAte')) || 0; E.form = (await DB.get('e_form')) || null;
  (M.fila || []).forEach(eApl);
}
async function eAtualizar(silencioso) {
  if (E.carregando || !S.token) return; E.carregando = true; if (!silencioso && !E.dados) render();
  try {
    const r = await API.chamar({ acao: 'm_exec_dados', token: S.token, hashDesde: E.hashAte || 0 }, 90000);
    if (r.erro === 'SESSAO_EXPIRADA') { E.carregando = false; return sair('Sessão expirada. Entre novamente.'); }
    if (!r.ok) throw new Error(r.erro);
    if (r.hashes) {
      const vistos = new Set(E.hashes.map(h => h[0] + h[1])), lim = Date.now() - 125 * 864e5;
      const t = h => { const p = String(h[2]).split('/'); return new Date(+p[2], +p[1] - 1, +p[0]).getTime(); };
      E.hashes = E.hashes.concat(r.hashes.filter(h => !vistos.has(h[0] + h[1]))).filter(h => !(t(h) < lim));
      E.hashAte = r.hashAte; DB.set('e_hashes', E.hashes); DB.set('e_hashAte', E.hashAte);
    }
    delete r.hashes; E.dados = r; await DB.set('e_dados', r);
    (M.fila || []).forEach(eApl);
  } catch (e) { if (!E.dados) mToast('erro', e.message === 'OFFLINE' ? 'Sem internet. Conecte-se para baixar os dados da execução.' : e.message, 0); }
  finally { E.carregando = false; mRender(); }
}
// Execução ainda na fila aparece na hora em "Minhas execuções"
function eApl(it) {
  if (it.acao === 'm_exec_validar') { const x = (V.lista || []).find(y => y.id === it.id); if (x) { x.validacao = it.status; x.obsVal = it.obs || ''; x.enviando = true; } return; }
  if (it.acao !== 'm_exec_salvar' || !E.dados) return;
  const id = 'tmp-' + it._id; if ((E.dados.minhas || []).some(x => x.id === id)) return;
  E.dados.minhas = [{ id, data: it.quando, pdv: it.pdv.cod, nome: it.pdv.nome, itens: it.itens, validacao: '', alertas: (it.alertas || []).join(' · '), enviando: true }].concat(E.dados.minhas || []);
  E.dados.feitas = (E.dados.feitas || 0) + it.itens.reduce((s, x) => s + (Number(x.qtd) || 1), 0);
}
function eFalhou(it, erro) {
  if (it.acao === 'm_exec_validar') { mToast('erro', 'A aprovação não foi salva: ' + erro, 0); return vAtualizar(true); }
  if (E.dados) { E.dados.minhas = (E.dados.minhas || []).filter(x => x.id !== 'tmp-' + it._id); E.dados.feitas = Math.max(0, (E.dados.feitas || 0) - it.itens.reduce((s, x) => s + (Number(x.qtd) || 1), 0)); }
  E.hashes = E.hashes.filter(h => h[1] !== it.pdv.cod || (h[0] !== it.antes.hash && h[0] !== it.depois.hash));
  if (!E.form && it._form) { E.form = it._form; DB.set('e_form', E.form); }
  mToast('erro', `Execução do PDV ${it.pdv.cod} não foi salva: ${erro} Abra a Execução para corrigir.`, 0);
}
function ePdvs() {
  if (eEhVend()) return ((E.dados && E.dados.pdvs) || []).map(a => ({ cod: a[0], fantasia: a[1], cidade: a[2], dia: a[3], canal: a[4], vend: S.usuario.login }));
  return (S.clientes || []).map(c => ({ cod: c.cod, fantasia: c.fantasia, cidade: c.cidade, dia: c.dia, canal: c.canal, vend: c.vend }));
}

/* ---------------------------- telas ---------------------------- */
// Tela de entrada: EXECUÇÃO DE MERCHANDISING (ser e parecer presente) -> Pedidos | Execução
function tHub() {
  const prontos = M.bd && mVend() ? (M.bd.pedidos || []).filter(p => p.status === 'PRONTO').length : 0, d = E.dados;
  const card = (acao, v, ic, tit, sub, extra) => `<button class="card rota-card" data-acao="${acao}" data-v="${v}"><span class="ic">${ic}</span><b>${tit}</b>
    <span class="big" style="color:var(--vm)">${extra || ''}</span><small>${sub}</small></button>`;
  return `${eEhVend() ? '' : '<div style="padding:4px 14px 0"><button class="voltar" data-acao="ir" data-v="resumo">‹ Início</button></div>'}
    <section><div class="hub-tit"><h2>Execução de Merchandising</h2><p>ser e parecer presente</p></div>
    ${M.msg ? `<div class="aviso ${M.msg.t}" data-acao="mFecharMsg">${esc(M.msg.m)} <small>✕</small></div>` : ''}
    <div class="cards-rota">
      ${card('mAbrir', 'vend', '🛒', 'Pedidos', prontos ? prontos + ' pedido(s) pronto(s) para retirar com o promotor' : 'Catálogo, carrinho e meus pedidos de material', prontos || '')}
      ${card('eAbrir', '', '📸', 'Execução', d && d.meta ? `${d.feitas} de ${d.meta} no mês · material aplicado com foto antes e depois` : 'Material aplicado no PDV com foto antes e depois')}
    </div>
    ${eEhVend() ? '<div class="lin" style="margin-top:14px"><button class="btn" data-acao="sair">Sair</button></div>' : ''}</section>`;
}
function tExec() {
  const voltar = S.usuario.perfil === 'PROMOTOR' ? 'resumo' : 'hub';
  const topo = `<div style="padding:4px 14px 0"><button class="voltar" data-acao="ir" data-v="${voltar}">‹ ${voltar === 'hub' ? 'Execução de Merchandising' : 'Início'}</button></div>
    ${M.fila && M.fila.length ? `<div class="mfila ${M.semRede ? 'off' : ''}">${M.semRede ? `📴 Sem conexão: ${M.fila.length} envio(s) guardado(s) no aparelho, vai sozinho quando voltar.` : `⟳ Enviando ${M.fila.length} item(ns) em segundo plano…`}</div>` : ''}
    ${M.msg ? `<div class="aviso ${M.msg.t}" data-acao="mFecharMsg" style="margin:8px 14px 0">${esc(M.msg.m)} <small>✕</small></div>` : ''}`;
  if (!E.dados) return topo + `<p class="dica" style="text-align:center;padding:2rem">${E.carregando ? 'Baixando os dados da execução (só na primeira vez)…' : 'Sem dados. <button class="btn peq" data-acao="eSync">⟳ Carregar</button>'}</p>`;
  if (E.form) return topo + tExecForm();
  const d = E.dados, falta = Math.max(0, (d.meta || 0) - (d.feitas || 0));
  return topo + `<section><h2>📸 Execução de merchandising</h2>
    ${d.meta ? `<div class="grid3"><span>Meta do mês<b>${d.meta}</b></span><span>Executado<b>${d.feitas}</b></span><span>Falta<b>${falta}</b></span></div>
      <p class="dica">${d.dias ? `Dias úteis: ${d.dias.ate} de ${d.dias.total} · ${d.dias.restam ? `precisa de ${Math.ceil(falta / Math.max(1, d.dias.restam))} por dia` : 'último dia'}` : ''}</p>` : ''}
    <div class="mchips">${[['pdvs', 'Nova execução'], ['minhas', `Minhas execuções (${(d.minhas || []).length})`]].map(([k, t]) => `<button class="mchip ${E.aba === k ? 'on' : ''}" data-acao="eAba" data-v="${k}">${t}</button>`).join('')}</div>
    ${E.aba === 'minhas' ? tExecMinhas() : tExecPdvs()}</section>`;
}
function tExecPdvs() {
  const f = E.filtros, base = ePdvs(), bv = base.filter(c => !f.vend || c.vend === f.vend), bd = bv.filter(c => !f.dia || c.dia === f.dia);
  const b = f.busca.trim().toLowerCase(), l = bd.filter(c => (!f.cidade || c.cidade === f.cidade) && (!b || (c.cod + ' ' + c.fantasia).toLowerCase().includes(b)));
  const feitos = new Set((E.dados.minhas || []).map(x => x.pdv)), mostrar = l.slice(0, 150);
  const sel = (k, rot, opts) => `<label>${rot}<select data-efiltro="${k}"><option value="">Todos</option>${opts.map(x => `<option ${x === f[k] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  const dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].filter(x => bv.some(c => c.dia === x)).concat(uniq(bv.map(c => c.dia)).filter(x => !/^(Segunda|Terça|Quarta|Quinta|Sexta|Sábado)$/.test(x)));
  if (!base.length) return `<p class="dica">${eEhVend() ? 'Nenhum PDV encontrado para o seu código de vendedor.' : 'Base de PDVs não carregada: toque em ⟳ Sincronizar na tela inicial.'}</p>`;
  return `<div class="filtros">${eEhVend() ? '' : sel('vend', 'Vendedor', uniq(base.map(c => c.vend)))}${sel('dia', 'Rota (dia)', dias)}${sel('cidade', 'Cidade', uniq(bd.map(c => c.cidade)))}</div>
    <input id="ebusca" class="busca" type="search" placeholder="Buscar código ou nome do PDV" value="${esc(f.busca)}" data-ebusca>
    <p class="dica">${l.length} PDV(s)${l.length > 150 ? ' – mostrando 150, use os filtros' : ''} · toque no PDV para registrar a execução</p>
    <ul class="lista pdvs">${mostrar.map(c => `<li class="${feitos.has(c.cod) ? 'feito' : ''}" data-acao="eNova" data-v="${esc(c.cod)}"><span class="ck">${feitos.has(c.cod) ? '✔' : ''}</span>
      <div><b>${esc(c.cod)} – ${esc(c.fantasia)}</b><small>${esc(c.canal || '')} · ${esc(c.cidade)} · ${esc(c.dia)}${eEhVend() ? '' : ' · vend ' + esc(c.vend)}</small></div></li>`).join('')}</ul>`;
}
function tExecMinhas() {
  const l = E.dados.minhas || [];
  return `<ul class="lista">${l.map(x => { const v = String(x.validacao || '').toUpperCase(), aprov = v === 'OK' || v === 'APROVADO', ok = !v || aprov;
    return `<li><div style="flex:1"><b>${esc(x.pdv)} – ${esc(x.nome)}</b><small>${esc(x.data)} · ${x.itens.map(i => `${esc(i.categoria)}${i.qtd > 1 ? ' ×' + i.qtd : ''}`).join(', ')}</small>
      ${x.alertas ? `<small class="am">⚠ ${esc(x.alertas)}</small>` : ''}${!ok ? `<small class="erro">✖ Reprovada${x.obsVal ? ': ' + esc(x.obsVal) : ''}</small>` : ''}</div>
      <span class="tag ${x.enviando ? 'pend' : aprov ? 'ok' : !ok ? 'alerta' : ''}">${x.enviando ? '⟳ enviando' : aprov ? '✔ aprovada' : !ok ? 'reprovada' : 'aguardando aprovação'}</span></li>`; }).join('') || '<li><small>Nenhuma execução neste mês.</small></li>'}</ul>`;
}
function tExecForm() {
  const f = E.form, d = E.dados, secoes = d.secoes || [];
  const matsDe = cat => (d.materiais || []).filter(m => m[1] === String(cat || '').toUpperCase());
  const foto = (k, rot) => { const x = f[k];
    return `<div class="card efoto"><b>${rot}</b><small class="dica">OBS.: tirem a foto com a fachada do estabelecimento + chave do mês${d.chave ? ` (<b>${esc(d.chave)}</b>)` : ''}</small>
      ${x ? `<img src="${x.foto}" alt="">${x.avisos && x.avisos.length ? `<small class="am">⚠ ${esc(x.avisos.join(' · '))}</small>` : ''}` : ''}
      <button class="btn ${x ? '' : 'pri'} grande" type="button" data-acao="eFoto" data-v="${k}">📷 ${x ? 'Tirar de novo' : 'Tirar foto do ' + (k === 'antes' ? 'ANTES' : 'DEPOIS')}</button></div>`; };
  return `<section><button class="voltar" data-acao="eCancelar">‹ PDVs</button>
    <div class="card pdvcab"><b>${esc(f.pdv.cod)} – ${esc(f.pdv.nome)}</b><small>${esc(f.pdv.cidade)} · ${esc(f.pdv.dia)}</small></div>
    <h3>Material aplicado</h3><p class="dica">Identifique a categoria do material que está sendo aplicado.</p>
    ${f.itens.map((it, i) => `<div class="card eitem">
      <label>Categoria *<select data-ek="itens.${i}.categoria"><option value="">Selecione</option>${secoes.map(s => `<option ${it.categoria === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <div class="lin sp"><span>Quantidade</span><div class="stepper"><button type="button" data-acao="eQtd" data-v="${i}" data-d="-1">−</button><span>${it.qtd}</span><button type="button" data-acao="eQtd" data-v="${i}" data-d="1">+</button></div>
        ${f.itens.length > 1 ? `<button class="btn peq" type="button" data-acao="eTirarItem" data-v="${i}">Remover</button>` : ''}</div></div>`).join('')}
    <button class="btn" type="button" data-acao="eMaisItem">+ Adicionar outra categoria</button>
    <h3>Fotos</h3>${foto('antes', 'Foto antes')}${foto('depois', 'Foto depois')}
    <label>Observação geral<textarea data-ek="obs" rows="3" placeholder="Opcional">${esc(f.obs || '')}</textarea></label>
    <button class="btn pri grande" data-acao="eEnviar">Enviar execução</button></section>`;
}

/* ---------------------------- câmera e "impressão digital" das fotos ---------------------------- */
function eGps() {
  return new Promise(ok => { if (!navigator.geolocation) return ok(null); let feito = false; const fim = v => { if (!feito) { feito = true; ok(v); } };
    setTimeout(() => fim(E.gps), 8000);
    navigator.geolocation.getCurrentPosition(p => { E.gps = { lat: p.coords.latitude, lng: p.coords.longitude, prec: p.coords.accuracy, t: Date.now() }; fim(E.gps); }, () => fim(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }); });
}
// 128 bits: diferença de brilho na horizontal (9x8) e na vertical (8x9). Igual para a mesma foto mesmo reduzida/comprimida.
function eHash(src) {
  const a = document.createElement('canvas'); a.width = a.height = 64; a.getContext('2d').drawImage(src, 0, 0, 64, 64);
  const c = document.createElement('canvas'); c.width = c.height = 9; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0, 9, 9);
  const d = x.getImageData(0, 0, 9, 9).data, g = (i, j) => { const k = (j * 9 + i) * 4; return d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114; };
  let bits = ''; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) bits += g(i, j) > g(i + 1, j) ? '1' : '0';
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) bits += g(i, j) > g(i, j + 1) ? '1' : '0';
  let hex = ''; for (let i = 0; i < 128; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16); return hex;
}
function eHam(a, b) { if (!a || !b || a.length !== b.length) return 999; let n = 0; for (let i = 0; i < a.length; i++) { let v = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (v) { n += v & 1; v >>= 1; } } return n; }
// Nitidez (variância do Laplaciano): número baixo = foto tremida/borrada
function eNitidez(src) {
  const w = 200, h = Math.round(200 * (src.height || src.videoHeight) / (src.width || src.videoWidth)) || 150, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx, l = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i]; s += l; s2 += l * l; n++; }
  return n ? s2 / n - (s / n) * (s / n) : 0;
}
function eCamera(tipo) {
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return eCameraArquivo(tipo, 'Este aparelho não abre a câmera dentro do app.');
  const ov = document.createElement('div'); ov.className = 'ecam';
  ov.innerHTML = `<video playsinline autoplay muted></video><div class="ecam-top"><b>${tipo === 'antes' ? 'ANTES' : 'DEPOIS'}</b> · ${esc(E.form.pdv.cod)} – ${esc(E.form.pdv.nome)}<br><small>Fachada do estabelecimento + chave do mês${E.dados.chave ? ' (' + esc(E.dados.chave) + ')' : ''}</small></div>
    <div class="ecam-bar"><button data-x="cancelar">Cancelar</button><button class="ecam-shot" data-x="foto" aria-label="Tirar foto"></button><button data-x="virar">↺</button></div>`;
  document.body.appendChild(ov);
  let stream = null, facing = 'environment';
  const parar = () => { if (stream) stream.getTracks().forEach(t => t.stop()); };
  const abrir = async () => { parar(); stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    const v = ov.querySelector('video'); v.srcObject = stream; await v.play().catch(() => {}); };
  const gpsP = eGps();
  abrir().catch(e => { parar(); ov.remove(); eCameraArquivo(tipo, 'A câmera do app não abriu (' + (e.name || e) + '). Permita o acesso à câmera.'); });
  ov.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x;
    if (x === 'cancelar') { parar(); ov.remove(); }
    if (x === 'virar') { facing = facing === 'environment' ? 'user' : 'environment'; abrir().catch(() => {}); }
    if (x === 'foto') { const v = ov.querySelector('video'); if (!v.videoWidth) return;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
      parar(); ov.remove(); await eProcessarFoto(tipo, c, await gpsP, false); }
  });
}
// Sem câmera no app: aceita só foto tirada agora (arquivo com menos de 3 minutos)
function eCameraArquivo(tipo, motivo) {
  if (motivo && !confirm(motivo + '\n\nAbrir a câmera do celular? (foto da galeria não é aceita)')) return;
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
  const gpsP = eGps();
  inp.onchange = () => { const f = inp.files[0]; if (!f) return;
    if (Date.now() - f.lastModified > 3 * 60 * 1000) return alert('Essa foto não foi tirada agora. Use uma foto nova, tirada no PDV (foto da galeria não é aceita).');
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = async () => { URL.revokeObjectURL(url); await eProcessarFoto(tipo, img, await gpsP, true); };
    img.onerror = () => alert('Não consegui ler a foto.'); img.src = url; };
  inp.click();
}
async function eProcessarFoto(tipo, src, gps, arquivo) {
  const W = src.width || src.videoWidth, H = src.height || src.videoHeight, k = Math.min(1, 1280 / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext('2d'); x.drawImage(src, 0, 0, c.width, c.height);
  const hash = eHash(c), nit = eNitidez(c), outro = E.form[tipo === 'antes' ? 'depois' : 'antes'], avisos = [];
  // 1) ANTES x DEPOIS
  if (outro && eHam(hash, outro.hash) <= E_LIM_MESMA) return alert(`Essa foto é igual à foto do ${tipo === 'antes' ? 'DEPOIS' : 'ANTES'}. Tire a foto do ${tipo.toUpperCase()} de novo.`);
  // 2) fotos já enviadas (todos os vendedores, últimos meses)
  for (const h of E.hashes) { const d = eHam(hash, h[0]);
    if (d <= E_LIM_MESMA || (h[1] !== E.form.pdv.cod && d <= E_LIM_PARECIDA)) return alert(`Essa foto é igual a uma foto já enviada (PDV ${h[1]}, ${h[2]}, vendedor ${h[3]}). Tire uma foto nova no PDV.`); }
  // 3) tremida
  if (nit < E_NITIDEZ_MIN) { if (!confirm('A foto parece tremida ou desfocada. Usar mesmo assim?\n(Cancelar = tirar de novo)')) return eCamera(tipo); avisos.push('Foto possivelmente tremida'); }
  if (arquivo) avisos.push('Foto pela câmera do celular');
  if (!gps) avisos.push('Sem GPS');
  // carimbo: tipo, PDV, data/hora, vendedor e chave do mês
  const fs = Math.max(14, Math.round(c.width / 42)), ln = [`${tipo === 'antes' ? 'ANTES' : 'DEPOIS'} · PDV ${E.form.pdv.cod} – ${E.form.pdv.nome}`.slice(0, 70),
    `${new Date().toLocaleString('pt-BR')} · VD ${S.usuario.login}${E.dados.chave ? ' · Chave: ' + E.dados.chave : ''}${gps ? ` · ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : ''}`];
  x.fillStyle = 'rgba(21,64,38,.78)'; x.fillRect(0, c.height - fs * 2.9, c.width, fs * 2.9);
  x.fillStyle = '#fff'; x.font = `bold ${fs}px system-ui, sans-serif`; x.fillText(ln[0], fs * 0.6, c.height - fs * 1.65);
  x.font = `${Math.round(fs * 0.85)}px system-ui, sans-serif`; x.fillText(ln[1], fs * 0.6, c.height - fs * 0.5);
  E.form[tipo] = { foto: c.toDataURL('image/jpeg', 0.72), hash, gps, ts: Date.now(), nitidez: Math.round(nit), avisos };
  await DB.set('e_form', E.form); mRender();
}

/* ---------------------------- ações ---------------------------- */
function eSalvarForm() { if (E.form) DB.set('e_form', E.form); }
function eEnviar() {
  const f = E.form, falta = [];
  f.itens.forEach((it, i) => { if (!it.categoria) falta.push(`categoria ${i + 1}`); });
  if (!f.antes) falta.push('foto do ANTES'); if (!f.depois) falta.push('foto do DEPOIS');
  if (falta.length) return alert('Falta: ' + falta.join(', ') + '.');
  if (eHam(f.antes.hash, f.depois.hash) <= E_LIM_MESMA) return alert('A foto do ANTES e a do DEPOIS são a mesma foto. Tire de novo.');
  const jaHoje = (E.dados.minhas || []).find(x => x.pdv === f.pdv.cod && String(x.data).startsWith(eHoje()));
  if (jaHoje && !confirm(`Você já registrou execução neste PDV hoje (${jaHoje.data}). Registrar outra?`)) return;
  const alertas = [...new Set([].concat(f.antes.avisos || [], f.depois.avisos || []))];
  const itens = f.itens.map(it => ({ categoria: it.categoria, qtd: it.qtd }));
  E.hashes.push([f.antes.hash, f.pdv.cod, eHoje(), S.usuario.login, 'ANTES'], [f.depois.hash, f.pdv.cod, eHoje(), S.usuario.login, 'DEPOIS']);
  const form = f; E.form = null; DB.del('e_form'); E.aba = 'minhas'; scrollTo(0, 0);
  mFazer({ acao: 'm_exec_salvar', pdv: f.pdv, itens, obs: f.obs || '', alertas,
    antes: { foto: f.antes.foto, hash: f.antes.hash, gps: f.antes.gps }, depois: { foto: f.depois.foto, hash: f.depois.hash, gps: f.depois.gps }, _form: form },
    `Execução do PDV ${f.pdv.cod} registrada`);
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-acao]'); if (!el || !/^e[A-Z]/.test(el.dataset.acao)) return;
  const a = el.dataset.acao, v = el.dataset.v;
  switch (a) {
    case 'eHub': await mIniciar(); await eIniciar(); S.tela = 'hub'; scrollTo(0, 0);
      if (mGestao() && M.visao !== 'vend') { M.visao = 'vend'; M.bd = (await DB.get('m_bd_vend')) || null; M.aba = 'catalogo'; M.marca = null; }
      render(); eAtualizar(true); return mAtualizar(true);
    case 'eAbrir': await mIniciar(); await eIniciar(); S.tela = 'exec'; scrollTo(0, 0); render(); return eAtualizar(!!E.dados);
    case 'eSync': return eAtualizar();
    case 'eAba': E.aba = v; scrollTo(0, 0); break;
    case 'eNova': { const p = ePdvs().find(c => c.cod === v); if (!p) return;
      E.form = { pdv: { cod: p.cod, nome: p.fantasia, cidade: p.cidade, dia: p.dia }, itens: [{ categoria: '', material: '', qtd: 1 }], antes: null, depois: null, obs: '' };
      eSalvarForm(); eGps(); scrollTo(0, 0); break; }
    case 'eCancelar': if ((E.form.antes || E.form.depois) && !confirm('Descartar esta execução? As fotos tiradas serão perdidas.')) return;
      E.form = null; DB.del('e_form'); break;
    case 'eMaisItem': E.form.itens.push({ categoria: '', material: '', qtd: 1 }); eSalvarForm(); break;
    case 'eTirarItem': E.form.itens.splice(Number(v), 1); eSalvarForm(); break;
    case 'eQtd': { const it = E.form.itens[Number(v)]; it.qtd = Math.max(1, it.qtd + Number(el.dataset.d)); eSalvarForm(); break; }
    case 'eFoto': return eCamera(v);
    case 'eEnviar': return eEnviar();
    default: return;
  }
  mRender();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.efiltro) { E.filtros[t.dataset.efiltro] = t.value; if (t.dataset.efiltro === 'vend') { E.filtros.dia = ''; E.filtros.cidade = ''; } if (t.dataset.efiltro === 'dia') E.filtros.cidade = ''; return mRender(); }
  if (t.dataset.ek && E.form) { setPath(E.form, t.dataset.ek, t.value);
    const m = t.dataset.ek.match(/^itens\.(\d+)\.categoria$/); if (m) { E.form.itens[Number(m[1])].material = ''; }
    eSalvarForm(); if (t.tagName === 'SELECT') mRender(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.ebusca !== undefined) { E.filtros.busca = t.value; clearTimeout(E._tb); E._tb = setTimeout(() => { mRender(); const b = document.getElementById('ebusca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 250); return; }
  if (t.dataset.ek && E.form && t.tagName !== 'SELECT') { setPath(E.form, t.dataset.ek, t.value); eSalvarForm(); }
});

/* ---------------------------- APROVAÇÃO DA EXECUÇÃO (ADM, Gabi e Amanda) ---------------------------- */
// Grava APROVADO / REPROVADO nas colunas VALIDAÇÃO e OBS. VALIDAÇÃO da aba Execucoes. O servidor confere quem pode.
const VALIDADORES_EXEC = ['adm', 'gabi', 'amanda'];
const V = { lista: null, aba: 'pend', vend: '', obs: {}, abertos: {}, carregando: false, mes: '' };
const vPode = () => S.usuario && (VALIDADORES_EXEC.includes(String(S.usuario.login).toLowerCase()) || (E.dados && E.dados.validador));
const vStatus = x => { const v = String(x.validacao || '').toUpperCase(); return v === 'APROVADO' || v === 'OK' ? 'aprov' : v ? 'reprov' : 'pend'; };
const vFoto = (id, w) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w || 600}`;
function vCardInicio() {
  if (!vPode()) return '';
  if (!V.lista && !V._pedido) { V._pedido = true; setTimeout(() => vAtualizar(true), 300); }
  const n = (V.lista || []).filter(x => vStatus(x) === 'pend').length;
  return `<div class="cards-rota" style="margin-top:10px"><button class="card rota-card" data-acao="vAbrir"><span class="ic">✅</span><b>Aprovação da execução</b>
    <span class="big" style="color:var(--vm)">${n || ''}</span><small>${n ? n + ' execução(ões) aguardando aprovação' : 'Aprovar ou reprovar as execuções de merchandising com as fotos'}</small></button></div>`;
}
async function vAtualizar(silencioso) {
  if (V.carregando || !S.token) return; V.carregando = true; if (!silencioso && !V.lista) render();
  try {
    const r = await API.chamar({ acao: 'm_exec_validar_lista', token: S.token }, 90000);
    if (r.erro === 'SESSAO_EXPIRADA') { V.carregando = false; return sair('Sessão expirada. Entre novamente.'); }
    if (!r.ok) throw new Error(r.erro);
    V.lista = r.lista; V.mes = r.mes; (M.fila || []).forEach(eApl);
  } catch (e) { mToast('erro', e.message === 'OFFLINE' ? 'Sem internet para buscar as execuções.' : e.message, 0); }
  finally { V.carregando = false; mRender(); }
}
function tValid() {
  const topo = `<div style="padding:4px 14px 0"><button class="voltar" data-acao="ir" data-v="resumo">‹ Início</button></div>
    ${M.fila && M.fila.length ? `<div class="mfila ${M.semRede ? 'off' : ''}">${M.semRede ? '📴 Sem conexão: aprovações guardadas no aparelho.' : `⟳ Salvando ${M.fila.length} aprovação(ões)…`}</div>` : ''}
    ${M.msg ? `<div class="aviso ${M.msg.t}" data-acao="mFecharMsg" style="margin:8px 14px 0">${esc(M.msg.m)} <small>✕</small></div>` : ''}`;
  if (!V.lista) return topo + `<p class="dica" style="text-align:center;padding:2rem">${V.carregando ? 'Buscando as execuções do mês…' : '<button class="btn peq" data-acao="vSync">⟳ Carregar</button>'}</p>`;
  const vends = uniq(V.lista.map(x => x.vend)), base = V.lista.filter(x => !V.vend || x.vend === V.vend);
  const cont = k => base.filter(x => vStatus(x) === k).length, l = base.filter(x => vStatus(x) === V.aba);
  const mesTxt = V.mes ? V.mes.split('-').reverse().join('/') : '';
  return topo + `<section><h2>✅ Aprovação da execução</h2><p class="dica">Execuções de merchandising de ${esc(mesTxt)}. Toque na foto para ampliar.</p>
    <div class="mchips">${[['pend', 'Pendentes'], ['aprov', 'Aprovadas'], ['reprov', 'Reprovadas']].map(([k, t]) => `<button class="mchip ${V.aba === k ? 'on' : ''}" data-acao="vAba" data-v="${k}">${t} <small>${cont(k)}</small></button>`).join('')}</div>
    <div class="filtros"><label>Vendedor<select data-vfiltro="vend"><option value="">Todos</option>${vends.map(v => `<option ${v === V.vend ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div>
    ${l.map(vCartao).join('') || `<p class="dica">${V.aba === 'pend' ? 'Nenhuma execução aguardando aprovação. 👏' : 'Nenhuma.'}</p>`}
    <button class="btn" data-acao="vSync" style="margin-top:8px">⟳ Atualizar</button></section>`;
}
function vCartao(x) {
  const st = vStatus(x), decidir = st === 'pend' || V.abertos[x.id];
  const foto = (id, rot) => id ? `<a class="vft" href="https://drive.google.com/file/d/${encodeURIComponent(id)}/view" target="_blank" rel="noopener"><img src="${vFoto(id)}" alt="Foto ${rot}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'abrir foto'}))"><b>${rot}</b></a>` : `<span class="vft vazio">sem foto ${rot.toLowerCase()}</span>`;
  return `<div class="card vcard ${st}">
    <div class="lin sp"><b>Vend. ${esc(x.vend)}${x.nomeVend && x.nomeVend !== x.vend ? ' – ' + esc(x.nomeVend) : ''}</b><small>${esc(x.data)}</small></div>
    <div class="vpdv"><b>${esc(x.pdv)} – ${esc(x.fantasia)}</b><small>${esc(x.cidade)}${x.rota ? ' · ' + esc(x.rota) : ''}</small></div>
    <div class="vitens">${x.itens.map(i => `<span class="tag ok">${esc(i.categoria)}${i.qtd > 1 ? ' ×' + i.qtd : ''}</span>`).join(' ')}</div>
    <div class="vfotos">${foto(x.fotoA, 'ANTES')}${foto(x.fotoD, 'DEPOIS')}</div>
    ${x.alertas ? `<small class="am">⚠ ${esc(x.alertas)}</small>` : ''}${x.obs ? `<small>Obs. do vendedor: ${esc(x.obs)}</small>` : ''}
    ${decidir ? `<textarea data-vobs="${esc(x.id)}" rows="2" placeholder="Obs. da validação (obrigatória para reprovar)">${esc(V.obs[x.id] != null ? V.obs[x.id] : x.obsVal || '')}</textarea>
      <div class="lin vbts"><button class="btn vaprov" data-acao="vDecidir" data-v="${esc(x.id)}" data-s="APROVADO">✔ Aprovado</button><button class="btn vreprov" data-acao="vDecidir" data-v="${esc(x.id)}" data-s="REPROVADO">✖ Reprovado</button></div>`
      : `<div class="lin sp"><span class="tag ${st === 'aprov' ? 'ok' : 'alerta'}">${x.enviando ? '⟳ ' : ''}${st === 'aprov' ? '✔ Aprovado' : '✖ Reprovado'}</span><button class="btn peq" data-acao="vAlterar" data-v="${esc(x.id)}">Alterar</button></div>
        ${x.obsVal ? `<small>Obs.: ${esc(x.obsVal)}</small>` : ''}`}
  </div>`;
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-acao]'); if (!el || !/^v[A-Z]/.test(el.dataset.acao)) return;
  const a = el.dataset.acao, v = el.dataset.v;
  switch (a) {
    case 'vAbrir': await mIniciar(); S.tela = 'valid'; scrollTo(0, 0); render(); return vAtualizar(!!V.lista);
    case 'vSync': return vAtualizar();
    case 'vAba': V.aba = v; scrollTo(0, 0); break;
    case 'vAlterar': V.abertos[v] = true; break;
    case 'vDecidir': {
      const st = el.dataset.s, obs = String(V.obs[v] != null ? V.obs[v] : '').trim(), x = (V.lista || []).find(y => y.id === v);
      if (st === 'REPROVADO' && obs.length < 3) return alert('Para reprovar, escreva o motivo na observação.');
      delete V.abertos[v]; delete V.obs[v];
      return mFazer({ acao: 'm_exec_validar', id: v, status: st, obs }, `${st === 'APROVADO' ? 'Aprovação' : 'Reprovação'} registrada: ${x ? x.pdv : ''}`); }
    default: return;
  }
  mRender();
});
document.addEventListener('input', e => { if (e.target.dataset.vobs !== undefined) V.obs[e.target.dataset.vobs] = e.target.value; });
document.addEventListener('change', e => { if (e.target.dataset.vfiltro) { V[e.target.dataset.vfiltro] = e.target.value; mRender(); } });
