/* ====================================================================
   PAINEL VP — JUSTIÇA DO TRABALHO — LÓGICA (JavaScript)
   --------------------------------------------------------------------
   Arquivo separado do HTML para facilitar a manutenção e a integração
   no sistema. Carregado por Painel-VP-JT.html através de
   <script src="painel-vp-jt.js"></script> (no final do <body>).

   DEPENDE DE:
     - PRECEDENTES_REAIS : array de dados definido em precedentes-dados.js
                           (gerado pelo ETL a partir de dados_extraidos/).
     - Chart             : biblioteca Chart.js (carregada via CDN no HTML).

   ORGANIZAÇÃO DO CÓDIGO (de cima para baixo):
     1. Dados de dimensão  -> TRIBUNAIS (92 tribunais) e listas fixas.
     2. Constantes         -> TIPOS, STATUS, SEGMENTOS, classes de status.
     3. Estado dos filtros -> objeto "state".
     4. Utilitários        -> $, fmtN (número), fmtD (data), esc (escape).
     5. Montagem dos filtros (estilo Power BI: busca + seleção múltipla).
     6. Renderização       -> tabela/cards, paginação e gráficos (Chart.js).
   ==================================================================== */

/* =========================================================
   LÓGICA DA APLICAÇÃO
   ========================================================= */

function buildPBIDropdown(key, getValueFn, getLabelFn) {
  const dd = document.querySelector('[data-pbi="' + key + '"]');
  if (!dd) return;
  // Coleta valores únicos
  const cnt = {};
  PRECEDENTES.forEach(p => {
    const vs = getValueFn(p);
    (Array.isArray(vs) ? vs : [vs]).filter(Boolean).forEach(v => {
      const k = String(v);
      cnt[k] = (cnt[k] || 0) + 1;
    });
  });
  const items = Object.entries(cnt).sort((a, b) => {
    // numérico se possível
    const na = parseInt(a[0]),
      nb = parseInt(b[0]);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a[0].localeCompare(b[0]);
  });
  // Constrói popup
  let html = `<div class="pbi-search"><input type="text" placeholder="Pesquisar..."></div>
    <div class="pbi-list">` + items.map(x => {
    const lab = getLabelFn ? getLabelFn(x[0]) : x[0];
    const labShort = lab.length > 60 ? lab.slice(0, 57) + '…' : lab;
    return `<label class="pbi-item" data-val="${esc(x[0])}" data-lab="${esc(lab.toLowerCase())}">
        <input type="checkbox" data-key="${key}" value="${esc(x[0])}">
        <span title="${esc(lab)}">${esc(labShort)}</span><span class="ct">${x[1]}</span></label>`;
  }).join("") + `</div>
    <div class="pbi-actions">
      <button data-act="select-all">Selecionar visíveis</button>
      <button data-act="clear">Limpar</button>
    </div>`;
  let pop = dd.querySelector('.pbi-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.className = 'pbi-pop';
    dd.appendChild(pop);
  }
  pop.innerHTML = html;
}

function buildAllPBIFilters() {
  buildPBIDropdown('tema', p => p.numero ? String(p.numero) : '');
  buildPBIDropdown('paradigma', p => (p.paradigmas || []));
  buildPBIDropdown('tribunal', p => p.tribunal);
  buildPBIDropdown('tipo', p => p.tipo);
  buildPBIDropdown('status', p => p.status);
  buildPBIDropdown('ramo', p => p.ramo);
  buildPBIDropdown('relator', p => p.relator && p.relator !== '—' && p.relator !== '-' ? p.relator : '');
  buildPBIDropdown('descricao', p => p.titulo);
}

function updatePBILabel(key) {
  const dd = document.querySelector('[data-pbi="' + key + '"]');
  if (!dd) return;
  const val = dd.querySelector('.pbi-val');
  const sel = state[key] || [];
  if (!sel.length) val.textContent = 'Todos';
  else if (sel.length === 1) val.textContent = sel[0];
  else val.textContent = sel.length + ' selecionados';
}

function wirePBIFilters() {
  // Toggle abrir/fechar
  document.addEventListener('click', e => {
    const btn = e.target.closest('.pbi-btn');
    if (btn) {
      const dd = btn.closest('.pbi-dd');
      const wasOn = dd.classList.contains('on');
      document.querySelectorAll('.pbi-dd.on').forEach(x => x.classList.remove('on'));
      if (!wasOn) dd.classList.add('on');
      e.stopPropagation();
      return;
    }
    if (!e.target.closest('.pbi-pop')) document.querySelectorAll('.pbi-dd.on').forEach(x => x.classList.remove('on'));
  });
  // Checkbox change
  document.addEventListener('change', e => {
    const cb = e.target.closest('.pbi-item input[type="checkbox"]');
    if (!cb) return;
    const k = cb.dataset.key,
      v = cb.value;
    state[k] = state[k] || [];
    if (cb.checked && !state[k].includes(v)) state[k].push(v);
    else state[k] = state[k].filter(x => x !== v);
    updatePBILabel(k);
    render();
  });
  // Busca interna
  document.addEventListener('input', e => {
    const inp = e.target.closest('.pbi-search input');
    if (!inp) return;
    const q = inp.value.toLowerCase();
    inp.closest('.pbi-pop').querySelectorAll('.pbi-item').forEach(it => {
      it.style.display = it.dataset.lab.includes(q) ? '' : 'none';
    });
  });
  // Ações: selecionar visíveis / limpar
  document.addEventListener('click', e => {
    const act = e.target.closest('.pbi-actions button');
    if (!act) return;
    const dd = act.closest('.pbi-dd');
    const k = dd.dataset.pbi;
    if (act.dataset.act === 'clear') {
      state[k] = [];
      dd.querySelectorAll('.pbi-item input').forEach(c => c.checked = false);
    } else if (act.dataset.act === 'select-all') {
      state[k] = state[k] || [];
      dd.querySelectorAll('.pbi-item:not([style*="none"]) input').forEach(c => {
        c.checked = true;
        if (!state[k].includes(c.value)) state[k].push(c.value);
      });
    }
    updatePBILabel(k);
    render();
  });
  // Toggles
  document.querySelectorAll('.pbi-toggle').forEach(t => {
    t.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        t.querySelectorAll('button').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        state[t.dataset.tog] = b.dataset.v || '';
        render();
      };
    });
    // marca "Todos" como ativo inicialmente
    t.querySelector('button').classList.add('on');
  });
}

function applyFiltersExtras(p) {
  // Filtros adicionais VP-JT (toggles e dropdowns)
  if (state.trans === "sim" && p.status !== "Trânsito em julgado") return false;
  if (state.trans === "nao" && p.status === "Trânsito em julgado") return false;
  if (state.repg === "sim" && p.tipo !== "Repercussão Geral") return false;
  if (state.repg === "nao" && p.tipo === "Repercussão Geral") return false;
  if (state.tema.length && !state.tema.includes(String(p.numero))) return false;
  if (state.paradigma.length && !(p.paradigmas || []).some(x => state.paradigma.includes(String(x)))) return false;
  if (state.descricao.length && !state.descricao.some(d => (p.titulo || "").includes(d))) return false;
  if (Array.isArray(state.relator) && state.relator.length && !state.relator.includes(p.relator)) return false;
  return true;
}

function cardAdv(p) {
  const t = tribBySigla(p.tribunal);
  return `<div class="card" data-id="${p.id}" style="border-left-color:${p.suspensao?'var(--red)':'var(--line)'}">
    <div class="top">
      <span class="tag tipo">${esc(p.tipo)}</span>
      <span class="tag trib">${esc(p.tribunal)}</span>
      <span class="tag ramo">${esc(p.ramo)}</span>
      <span class="dot"></span><span style="font-size:12px;font-weight:700;color:var(--navy)">${esc(p.tema)}</span>
      <div style="flex:1"></div>${statusBadge(p)}
    </div>
    <h3>${esc(p.titulo)}</h3>
    <div class="q">${esc((p.tese||p.questao).slice(0,210))}${(p.tese||p.questao).length>210?'…':''}</div>
    <div class="meta">
      <span>Órgão: <b>${esc(p.orgao)}</b></span>
      <span>Relator(a): <b>${esc(p.relator)}</b></span>
      <span>Afetação: <b>${fmtD(p.dtAfetacao)}</b></span>
      ${p.suspensao?`<span class="susp">⏸ ${fmtN(p.sobrestados)} processos sobrestados</span>`:''}
    </div></div>`;
}

function renderAdv() {
  const r = applyFilters();
  $("#rc").textContent = fmtN(r.length);
  const pages = Math.max(1, Math.ceil(r.length / PG_SIZE));
  if (state.pagina > pages) state.pagina = 1;
  const ini = (state.pagina - 1) * PG_SIZE;
  const items = r.slice(ini, ini + PG_SIZE);
  const pag = renderPaginator(r.length, state.pagina, pages);
  $("#adv-results").innerHTML = r.length ? pag + items.map(cardAdv).join("") + pag :
    `<div class="empty"><div class="big">🔍</div>Nenhum precedente encontrado com os filtros atuais.</div>`;
  renderChips();
}

/* ---- render CIDADÃO ---- */
function renderCid() {
  let r = applyFilters();
  if (state.cidValendo) r = r.filter(p => VIGENTES.includes(p.status));
  const pages = Math.max(1, Math.ceil(r.length / PG_SIZE));
  if (state.pagina > pages) state.pagina = 1;
  const ini = (state.pagina - 1) * PG_SIZE;
  const items = r.slice(ini, ini + PG_SIZE);
  const pag = renderPaginator(r.length, state.pagina, pages);
  const cards = items.map(p => {
    const vig = VIGENTES.includes(p.status);
    return `<div class="cid-card ${vig?'':'nv'}" data-id="${p.id}">
      <span class="status ${STATUS_CLASS[p.status]}">${vig?'✅ Já está valendo':'⏳ '+esc(p.status)}</span>
      <h3>${esc(p.titulo)}</h3>
      <div class="plain">${esc(p.cidadao||p.questao)}</div>
      <div style="margin-top:9px;font-size:11.5px;color:var(--muted)">
        ${esc(p.tribunalNome||tribBySigla(p.tribunal).nome)} &middot; ${esc(p.ramo)} &middot; ${esc(p.tema)}</div>
    </div>`;
  }).join("");
  $("#cid-results").innerHTML = r.length ? pag + cards + pag :
    `<div class="empty"><div class="big">📭</div>Não encontramos decisões para esta busca.<br>Tente outras palavras.</div>`;
}

function renderGer() {
  const r = applyFilters();
  const comTese = r.filter(p => p.tese).length;
  const aguard = r.filter(p => ["Aguardando julgamento", "Pendente de afetação"].includes(p.status)).length;
  const transit = r.filter(p => p.status === "Trânsito em julgado").length;
  const cancel = r.filter(p => p.status === "Cancelado").length;
  const sobr = r.reduce((s, p) => s + (p.sobrestados || 0), 0);
  const totalParadigmas = r.reduce((s, p) => s + ((p.paradigmas || []).length), 0);
  const julg = r.filter(p => p.dtAfetacao && p.dtJulgamento);
  let tempoMed = "—";
  if (julg.length) {
    const dias = julg.reduce((s, p) => s + (new Date(p.dtJulgamento) - new Date(p.dtAfetacao)) / 864e5, 0) / julg.length;
    tempoMed = (dias / 365).toFixed(1) + " anos";
  }
  const fmtCompact = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(0) + 'mil' : n;
  const prontosAplicar = r.filter(p => p.status === "Trânsito em julgado" && p.tese).length;
  const radarRetrat = r.filter(p => p.status === "Acórdão publicado" && p.tese).length;
  const sobrAtivo = r.filter(p => p.suspensao && ["Aguardando julgamento", "Acórdão publicado"].includes(p.status)).length;
  const modulCount = r.filter(p => p.modulacao).length;
  const revisaoCount = r.filter(p => p.status === "Em revisão").length;
  const hoje = new Date("2026-06-10");
  const julgados90 = r.filter(p => {
    if (!p.dtJulgamento) return false;
    const d = new Date(p.dtJulgamento);
    return !isNaN(d) && (hoje - d) / 864e5 <= 90;
  }).length;
  $("#kpis").innerHTML = `
    <div class="kpi" style="border-top:3px solid var(--accent)"><div class="lbl">Universo</div><div class="val">${fmtN(r.length)}</div><div class="sub">teses no recorte</div></div>
    <div class="kpi gr"><div class="lbl">📗 Aplicar agora</div><div class="val">${fmtN(prontosAplicar)}</div><div class="sub">trânsito + tese</div></div>
    <div class="kpi" style="border-top:3px solid #2f6fed"><div class="lbl">📡 Radar retratação</div><div class="val">${fmtN(radarRetrat)}</div><div class="sub">acórdão publicado</div></div>
    <div class="kpi am"><div class="lbl">⏸️ Sobrestar</div><div class="val">${fmtN(sobrAtivo)}</div><div class="sub">suspensão vigente</div></div>
    <div class="kpi pu"><div class="lbl">🔄 Modulação</div><div class="val">${fmtN(modulCount)}</div><div class="sub">atenção temporal</div></div>
    <div class="kpi" style="border-top:3px solid #d24a3f"><div class="lbl">📕 Em revisão</div><div class="val">${fmtN(revisaoCount)}</div><div class="sub">cuidado p/ aplicar</div></div>
    <div class="kpi gd"><div class="lbl">📅 Últimos 90d</div><div class="val">${fmtN(julgados90)}</div><div class="sub">janela retratação</div></div>`;
  if (!window.Chart) {
    $$(".panel .cv").forEach(c => c.innerHTML = '<div style="padding:30px;text-align:center;color:var(--muted);font-size:12px">Gráfico indisponível — sem conexão para carregar a biblioteca.</div>');
  } else {
    drawCharts(r);
  }
  renderRankings(r);
  renderGargalos(r);
  renderModulacaoEUf(r);
  renderVPPainel(r);
}

/* === PAINÉIS VICE-PRESIDÊNCIA === */
function renderVPPainel(r) {
  const hoje = new Date("2026-06-10");
  const fmtTema = p => `<td><b>${esc(p.tema)}</b></td><td>${esc(p.tribunal)}</td><td>${esc((p.titulo||"").slice(0,90))}${(p.titulo||"").length>90?"…":""}</td>`;
  const tableHTML = (titulo, linhas, cols, emptyMsg) => {
    const hd = cols.map(c => `<th>${c}</th>`).join("");
    return `<thead><tr>${hd}</tr></thead><tbody>${linhas.length?linhas.join(""):'<tr><td colspan="'+cols.length+'" style="text-align:center;color:var(--muted);padding:18px">'+emptyMsg+'</td></tr>'}</tbody>`;
  };
  // 1) Fila aplicação imediata
  const aplic = r.filter(p => p.status === "Trânsito em julgado" && p.tese && (p.sobrestados || 0) > 0)
    .sort((a, b) => (b.sobrestados || 0) - (a.sobrestados || 0)).slice(0, 15);
  const aplicRows = aplic.map(p => `<tr data-id="${p.id}">${fmtTema(p)}<td>${fmtD(p.dtJulgamento)}</td><td style="text-align:right;font-weight:700;color:var(--green)">${fmtN(p.sobrestados)}</td></tr>`);
  $("#vpAplicar").innerHTML = tableHTML("", aplicRows, ["Tema", "Tribunal", "Título", "Julgado em", "Sobrestados ➜ destravar"], "Nenhum tema prontos para destrava neste recorte.");
  // 2) Radar de julgamento iminente
  const radar = r.filter(p => p.status === "Acórdão publicado" && p.tese)
    .sort((a, b) => (b.dtJulgamento || "").localeCompare(a.dtJulgamento || "")).slice(0, 15);
  const radarRows = radar.map(p => `<tr data-id="${p.id}">${fmtTema(p)}<td>${fmtD(p.dtJulgamento)}</td><td><span class="status s-publicado">Publicado</span></td></tr>`);
  $("#vpRadar").innerHTML = tableHTML("", radarRows, ["Tema", "Tribunal", "Título", "Publicado em", "Status"], "Sem teses publicadas no recorte.");
  // 3) Sobrestamento ativo
  const sobr = r.filter(p => p.suspensao && ["Aguardando julgamento", "Acórdão publicado"].includes(p.status))
    .sort((a, b) => (b.sobrestados || 0) - (a.sobrestados || 0)).slice(0, 15);
  const sobrRows = sobr.map(p => `<tr data-id="${p.id}">${fmtTema(p)}<td>${esc(p.abrangencia||"-")}</td><td style="text-align:right;font-weight:700">${fmtN(p.sobrestados||0)}</td></tr>`);
  $("#vpSobrest").innerHTML = tableHTML("", sobrRows, ["Tema", "Tribunal", "Título", "Abrangência", "Sobrestados"], "Nenhuma suspensão ativa neste recorte.");
  // 4) Modulação
  const modul = r.filter(p => p.modulacao).slice(0, 15);
  const modulRows = modul.map(p => `<tr data-id="${p.id}">${fmtTema(p)}<td>${fmtD(p.dtJulgamento)}</td><td><span class="status s-revisao">⚠️ Modulado</span></td></tr>`);
  $("#vpModul").innerHTML = tableHTML("", modulRows, ["Tema", "Tribunal", "Título", "Julgado em", "Aviso"], "Nenhum tema com modulação no recorte.");
  // 5) Últimos 90 dias
  const recente = r.filter(p => {
      if (!p.dtJulgamento) return false;
      const d = new Date(p.dtJulgamento);
      return !isNaN(d) && (hoje - d) / 864e5 <= 90;
    })
    .sort((a, b) => (b.dtJulgamento || "").localeCompare(a.dtJulgamento || "")).slice(0, 15);
  const recRows = recente.map(p => {
    const d = new Date(p.dtJulgamento);
    const dias = Math.round((hoje - d) / 864e5);
    return `<tr data-id="${p.id}">${fmtTema(p)}<td>${fmtD(p.dtJulgamento)}</td><td><span class="status s-publicado">há ${dias}d</span></td></tr>`;
  });
  $("#vpRecente").innerHTML = tableHTML("", recRows, ["Tema", "Tribunal", "Título", "Julgado em", "Recência"], "Nenhum julgamento nos últimos 90 dias.");
  // 6) Em revisão
  const revisao = r.filter(p => p.status === "Em revisão").slice(0, 15);
  const revRows = revisao.map(p => `<tr data-id="${p.id}">${fmtTema(p)}<td>${esc(p.relator||"-")}</td><td><span class="status s-revisao">Em revisão</span></td></tr>`);
  $("#vpRevisao").innerHTML = tableHTML("", revRows, ["Tema", "Tribunal", "Título", "Relator", "Status"], "Nenhum tema em revisão no recorte.");
}

function renderGargalos(r) {
  const g = r.filter(p => p.status === "Aguardando julgamento")
    .sort((a, b) => (b.sobrestados || 0) - (a.sobrestados || 0)).slice(0, 12);
  $("#gargalos").innerHTML = `<thead><tr><th>Tema</th><th>Título</th><th>Tribunal</th>
    <th>Tipo</th><th>Afetado em</th><th style="text-align:right">Sobrestados</th></tr></thead><tbody>` +
    (g.length ? g.map(p => `<tr data-id="${p.id}"><td><b>${esc(p.tema)}</b></td>
      <td>${esc((p.titulo||'').slice(0,80))}${(p.titulo||'').length>80?'…':''}</td>
      <td>${esc(p.tribunal)}</td><td><span class="tag tipo">${esc(p.tipo)}</span></td>
      <td>${fmtD(p.dtAfetacao)}</td>
      <td style="text-align:right;font-weight:700">${fmtN(p.sobrestados)}</td></tr>`).join("") :
      '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px">Sem gargalos no recorte atual.</td></tr>') + `</tbody>`;
}

function renderRankings(r) {
  // Top relatores
  const rel = countBy(r.filter(p => p.relator && p.relator !== '—' && p.relator !== '-'), p => p.relator.trim());
  const topRel = topN(rel, 15);
  const maxR = topRel[0] ? topRel[0][1] : 1;
  $("#rkRel").innerHTML = topRel.map((x, i) => `<div class="rk"><span class="num">${i+1}</span>
    <span class="lab" title="${esc(x[0])}">${esc(x[0].length>34?x[0].slice(0,34)+'…':x[0])}</span>
    <span class="bar"><i style="width:${100*x[1]/maxR}%"></i></span>
    <span class="vl">${fmtN(x[1])}</span></div>`).join("") || '<div style="color:var(--muted);font-size:12px;padding:10px">Sem dados.</div>';

  // Top legislações
  const legCnt = {};
  r.forEach(p => (p.legislacao || []).forEach(l => {
    const k = (l || '').trim().slice(0, 50);
    if (k) legCnt[k] = (legCnt[k] || 0) + 1;
  }));
  const topLeg = topN(legCnt, 15);
  const maxL = topLeg[0] ? topLeg[0][1] : 1;
  $("#rkLeg").innerHTML = topLeg.map((x, i) => `<div class="rk"><span class="num">${i+1}</span>
    <span class="lab" title="${esc(x[0])}">${esc(x[0])}</span>
    <span class="bar"><i style="width:${100*x[1]/maxL}%"></i></span>
    <span class="vl">${fmtN(x[1])}</span></div>`).join("") || '<div style="color:var(--muted);font-size:12px;padding:10px">Nenhuma legislação registrada.</div>';

  // Sobrestados por tribunal
  const sobrTrib = {};
  r.forEach(p => {
    if ((p.sobrestados || 0) > 0) sobrTrib[p.tribunal] = (sobrTrib[p.tribunal] || 0) + p.sobrestados;
  });
  const topSobr = topN(sobrTrib, 15);
  const maxS = topSobr[0] ? topSobr[0][1] : 1;
  $("#rkSobr").innerHTML = topSobr.map((x, i) => `<div class="rk"><span class="num">${i+1}</span>
    <span class="lab">${esc(x[0])}</span>
    <span class="bar"><i style="width:${100*x[1]/maxS}%"></i></span>
    <span class="vl">${fmtN(x[1])}</span></div>`).join("") || '<div style="color:var(--muted);font-size:12px;padding:10px">Nenhum processo sobrestado no recorte.</div>';
}

function renderModulacaoEUf(r) {
  // Modulação de efeitos
  const mod = r.filter(p => p.modulacao).length;
  const susp = r.filter(p => p.suspensao).length;
  const nac = r.filter(p => p.abrangencia === 'Nacional').length;
  $("#painelModulacao").innerHTML = `
    <div style="margin-bottom:10px">🔄 <b>${fmtN(mod)}</b> precedentes com modulação de efeitos
      <span style="color:var(--muted);font-size:11.5px">(${r.length?(100*mod/r.length).toFixed(1):0}%)</span></div>
    <div style="margin-bottom:10px">⏸️ <b>${fmtN(susp)}</b> determinaram suspensão de processos
      <span style="color:var(--muted);font-size:11.5px">(${r.length?(100*susp/r.length).toFixed(1):0}%)</span></div>
    <div>🌎 <b>${fmtN(nac)}</b> com abrangência nacional
      <span style="color:var(--muted);font-size:11.5px">(${r.length?(100*nac/r.length).toFixed(1):0}%)</span></div>`;

  // Cobertura UF
  const uf = {};
  r.forEach(p => {
    const u = p.uf || tribBySigla(p.tribunal).uf;
    if (u) uf[u] = (uf[u] || 0) + 1;
  });
  const ufList = topN(uf, 27);
  const maxUf = ufList[0] ? ufList[0][1] : 1;
  if (ufList.length) {
    $("#painelUf").innerHTML = ufList.map(([u, n]) => `<div class="minibar">
      <div class="l">${esc(u)}</div>
      <div class="b"><i style="width:${100*n/maxUf}%"></i></div>
      <div class="v">${fmtN(n)}</div></div>`).join("");
  } else {
    $("#painelUf").innerHTML = '<div style="color:var(--muted);font-size:12px;padding:10px">Sem UF identificada nos precedentes do recorte (a maioria é dos Tribunais Superiores).</div>';
  }
}

function drawCharts(r) {
  Object.values(charts).forEach(c => c && c.destroy());
  const C = {
    navy: "#10243f",
    accent: "#2f6fed",
    gold: "#c7972f",
    green: "#1f9d57",
    teal: "#138a86",
    amber: "#d98a1e",
    red: "#d24a3f",
    purple: "#7a52c7",
    muted: "#9aa4b4",
    pink: "#e54a8e",
    cyan: "#34b3d8",
    lime: "#7eb73a",
    brown: "#8b6f47"
  };
  const pal = [C.accent, C.gold, C.green, C.teal, C.purple, C.amber, C.red, C.navy, C.pink, C.cyan, C.lime, C.brown, C.muted];
  Chart.defaults.font.family = "'Segoe UI',sans-serif";
  Chart.defaults.font.size = 11;

  // 1. Top 15 tribunais
  const trib = countBy(r, p => p.tribunal);
  const tribS = topN(trib, 15);
  charts.t = new Chart($("#chTrib"), {
    type: "bar",
    data: {
      labels: tribS.map(x => x[0]),
      datasets: [{
        label: "Precedentes",
        data: tribS.map(x => x[1]),
        backgroundColor: tribS.map((x, i) => i < 3 ? C.gold : C.accent),
        borderRadius: 4
      }]
    },
    options: {
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: c => fmtN(c.parsed.y) + " precedentes"
          }
        }
      },
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0,
            callback: v => fmtN(v)
          }
        }
      }
    }
  });

  // 2. Segmento de justiça
  const seg = countBy(r, p => p.segmento);
  charts.seg = new Chart($("#chSeg"), {
    type: "doughnut",
    data: {
      labels: Object.keys(seg),
      datasets: [{
        data: Object.values(seg),
        backgroundColor: [C.accent, C.gold, C.green, C.teal, C.purple, C.amber, C.red]
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "right",
          labels: {
            boxWidth: 12,
            padding: 9,
            font: {
              size: 11.5
            }
          }
        },
        tooltip: {
          callbacks: {
            label: c => c.label + ": " + fmtN(c.parsed) + " (" + (100 * c.parsed / r.length).toFixed(1) + "%)"
          }
        }
      }
    }
  });

  // 3. Ramo do direito
  const ramo = countBy(r, p => p.ramo);
  charts.r = new Chart($("#chRamo"), {
    type: "doughnut",
    data: {
      labels: Object.keys(ramo),
      datasets: [{
        data: Object.values(ramo),
        backgroundColor: pal
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "right",
          labels: {
            boxWidth: 11,
            padding: 7,
            font: {
              size: 11
            }
          }
        },
        tooltip: {
          callbacks: {
            label: c => c.label + ": " + fmtN(c.parsed)
          }
        }
      }
    }
  });

  // 4. Tipo de precedente
  const tipo = countBy(r, p => p.tipo);
  const tipoSorted = topN(tipo, 15);
  charts.tp = new Chart($("#chTipo"), {
    type: "bar",
    data: {
      labels: tipoSorted.map(x => x[0]),
      datasets: [{
        data: tipoSorted.map(x => x[1]),
        backgroundColor: C.teal,
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: "y",
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: c => fmtN(c.parsed.x) + " precedentes"
          }
        }
      },
      maintainAspectRatio: false,
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            precision: 0,
            callback: v => fmtN(v)
          }
        }
      }
    }
  });

  // 5. Status (funil/pipeline)
  const stOrder = ["Pendente de afetação", "Aguardando julgamento", "Acórdão publicado", "Em revisão", "Trânsito em julgado", "Cancelado"];
  const stColors = {
    "Pendente de afetação": C.muted,
    "Aguardando julgamento": C.amber,
    "Acórdão publicado": C.teal,
    "Em revisão": C.purple,
    "Trânsito em julgado": C.green,
    "Cancelado": C.red
  };
  const st = countBy(r, p => p.status);
  const stLabels = stOrder.filter(s => st[s]);
  charts.s = new Chart($("#chStatus"), {
    type: "bar",
    data: {
      labels: stLabels,
      datasets: [{
        data: stLabels.map(k => st[k]),
        backgroundColor: stLabels.map(k => stColors[k] || C.accent),
        borderRadius: 5
      }]
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: c => fmtN(c.parsed.x) + " (" + (100 * c.parsed.x / r.length).toFixed(1) + "%)"
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            callback: v => fmtN(v)
          }
        }
      }
    }
  });

  // 6. Evolução anual (afetação x julgamento)
  const anoA = countBy(r.filter(p => p.dtAfetacao), p => p.dtAfetacao.slice(0, 4));
  const anoJ = countBy(r.filter(p => p.dtJulgamento), p => p.dtJulgamento.slice(0, 4));
  const anoK = [...new Set([...Object.keys(anoA), ...Object.keys(anoJ)])].sort();
  charts.a = new Chart($("#chAno"), {
    type: "line",
    data: {
      labels: anoK,
      datasets: [{
          label: "Afetados",
          data: anoK.map(k => anoA[k] || 0),
          borderColor: C.amber,
          backgroundColor: "rgba(217,138,30,.18)",
          fill: true,
          tension: .32,
          pointRadius: 3,
          pointBackgroundColor: C.amber
        },
        {
          label: "Julgados",
          data: anoK.map(k => anoJ[k] || 0),
          borderColor: C.green,
          backgroundColor: "rgba(31,157,87,.18)",
          fill: true,
          tension: .32,
          pointRadius: 3,
          pointBackgroundColor: C.green
        }
      ]
    },
    options: {
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 12,
            padding: 10
          }
        },
        tooltip: {
          mode: "index",
          intersect: false
        }
      },
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0,
            callback: v => fmtN(v)
          }
        }
      }
    }
  });

  // 7. Tempo médio até julgar — por tipo
  const tempo = {};
  r.filter(p => p.dtAfetacao && p.dtJulgamento).forEach(p => {
    const dias = (new Date(p.dtJulgamento) - new Date(p.dtAfetacao)) / 864e5;
    if (dias > 0) {
      tempo[p.tipo] = tempo[p.tipo] || [];
      tempo[p.tipo].push(dias);
    }
  });
  const tempoLabels = Object.keys(tempo).sort((a, b) => tempo[b].reduce((s, x) => s + x, 0) / tempo[b].length - tempo[a].reduce((s, x) => s + x, 0) / tempo[a].length);
  const tempoVals = tempoLabels.map(k => +(tempo[k].reduce((s, x) => s + x, 0) / tempo[k].length / 365).toFixed(2));
  charts.tempo = new Chart($("#chTempo"), {
    type: "bar",
    data: {
      labels: tempoLabels,
      datasets: [{
        data: tempoVals,
        backgroundColor: C.purple,
        borderRadius: 5
      }]
    },
    options: {
      indexAxis: "y",
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: c => c.parsed.x.toFixed(2) + " anos em média (" + fmtN(tempo[c.label].length) + " precedentes)"
          }
        }
      },
      maintainAspectRatio: false,
      scales: {
        x: {
          beginAtZero: true,
          title: {
            display: true,
            text: "anos"
          }
        }
      }
    }
  });

  // 8. Tese firmada x tipo
  const tipoT = {},
    tipoSemT = {};
  r.forEach(p => {
    const k = p.tipo;
    if (p.tese) tipoT[k] = (tipoT[k] || 0) + 1;
    else tipoSemT[k] = (tipoSemT[k] || 0) + 1;
  });
  const tlabs = [...new Set([...Object.keys(tipoT), ...Object.keys(tipoSemT)])].sort((a, b) => ((tipoT[b] || 0) + (tipoSemT[b] || 0)) - ((tipoT[a] || 0) + (tipoSemT[a] || 0)));
  charts.tese = new Chart($("#chTese"), {
    type: "bar",
    data: {
      labels: tlabs,
      datasets: [{
          label: "Com tese firmada",
          data: tlabs.map(k => tipoT[k] || 0),
          backgroundColor: C.green,
          borderRadius: 3
        },
        {
          label: "Sem tese",
          data: tlabs.map(k => tipoSemT[k] || 0),
          backgroundColor: C.amber,
          borderRadius: 3
        }
      ]
    },
    options: {
      indexAxis: "y",
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 11,
            padding: 8
          }
        },
        tooltip: {
          mode: "index",
          intersect: false
        }
      },
      maintainAspectRatio: false,
      scales: {
        x: {
          stacked: true,
          beginAtZero: true,
          ticks: {
            callback: v => fmtN(v)
          }
        },
        y: {
          stacked: true
        }
      }
    }
  });
}

/* ---- chips de filtros ativos ---- */
function renderChips() {
  const c = [];
  const add = (lab, fn) => c.push(`<span class="chip">${esc(lab)}<b data-rm='${JSON.stringify(fn)}'>×</b></span>`);
  if (state.busca) add("Busca: " + state.busca, {
    t: "busca"
  });
  state.tipo.forEach(v => add(v, {
    t: "tipo",
    v
  }));
  state.segmento.forEach(v => add(v, {
    t: "segmento",
    v
  }));
  state.tribunal.forEach(v => add("Tribunal: " + v, {
    t: "tribunal",
    v
  }));
  state.ramo.forEach(v => add(v, {
    t: "ramo",
    v
  }));
  state.status.forEach(v => add(v, {
    t: "status",
    v
  }));
  if (state.uf) add("UF: " + state.uf, {
    t: "uf"
  });
  if (state.orgao) add("Órgão: " + state.orgao, {
    t: "orgao"
  });
  if (state.assunto) add("Assunto", {
    t: "assunto"
  });
  if (Array.isArray(state.relator) && state.relator.length) state.relator.forEach(v => add("Relator: " + v, {
    t: "relator",
    v
  }));
  if (state.tese) add(state.tese === "sim" ? "Com tese" : "Sem tese", {
    t: "tese"
  });
  if (state.susp) add(state.susp === "sim" ? "Com suspensão" : "Sem suspensão", {
    t: "susp"
  });
  if (state.sitdet) add("Situação: " + state.sitdet, {
    t: "sitdet"
  });
  if (state.modulacao) add("Com modulação", {
    t: "modulacao"
  });
  if (state.sobrestados) add("≥ " + fmtN(state.sobrestados) + " sobrestados", {
    t: "sobrestados"
  });
  if (state.de || state.ate) add("Período", {
    t: "data"
  });
  const box = $("#activeChips");
  box.innerHTML = c.length ? c.join("") + `<span class="chip clear" id="chipClear">Limpar filtros</span>` : "";
}

/* ---- ANDAMENTO DETALHADO (aba do drawer) ---- */
function renderAndamentoDetalhado(p) {
  const labels = {
    textoDecisaoAdmissao: ['📄 Decisão de Admissão', 'adm'],
    textoEmentaAdmissao: ['📄 Ementa de Admissão', 'adm'],
    textoAcordaoAdmissao: ['📄 Acórdão de Admissão', 'adm'],
    textoEmentaMerito: ['⚖️ Ementa de Mérito', 'eme'],
    textoAcordaoMerito: ['📜 Acórdão de Mérito', 'aco'],
    textoDecisaoSuspensao: ['⏸️ Decisão de Suspensão', 'sus'],
    textoEmenta: ['⚖️ Ementa', 'eme'],
    textoDecisao: ['📄 Decisão', 'dec'],
    textoFundRelevantes: ['💡 Fundamentos Relevantes', 'fun']
  };
  const t = p.textos || {};
  const keys = Object.keys(labels).filter(k => t[k]);
  let html = '';
  if (keys.length) {
    html += keys.map(k => {
      const [lab, cls] = labels[k];
      const v = t[k];
      const id = 'and-' + Math.random().toString(36).slice(2, 8);
      const longo = v.length > 800;
      return `<div class="andbox ${cls}"><div class="ablab">${lab} <span style="color:var(--muted);font-weight:600;margin-left:auto">(${v.length.toLocaleString('pt-BR')} caracteres)</span></div>
        <div class="abtxt" id="${id}">${esc(v)}</div>
        ${longo?`<button class="abmore" onclick="document.getElementById('${id}').classList.toggle('expand');this.textContent=document.getElementById('${id}').classList.contains('expand')?'– Recolher':'+ Ver tudo'">+ Ver tudo</button>`:''}</div>`;
    }).join("");
  } else {
    html += '<div class="empty"><div class="big">📭</div>Sem andamento detalhado disponível para este precedente na API do PDPJ.</div>';
  }
  // Link inteiro teor
  if (p.linkInteiroTeor) {
    html += `<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line)">
      <a href="${p.linkInteiroTeor}" target="_blank" rel="noopener" class="linkofic">
        🔗 Abrir inteiro teor no portal oficial &rarr;
      </a>
      <div style="font-size:11px;color:var(--muted);margin-top:7px">Link direto para a página oficial do tribunal.</div>
    </div>`;
  }
  return html;
}

function renderDadosBrutos(p) {
  const fields = ['id', 'tipo', 'tribunal', 'tribunalNome', 'segmento', 'uf', 'tema', 'numero', 'ramo', 'status',
    'situacaoDetalhada', 'dtAfetacao', 'dtJulgamento', 'dtTransito', 'suspensao', 'abrangencia', 'sobrestados',
    'modulacao', 'linkInteiroTeor', 'orgao', 'relator', 'paradigmas', 'legislacao', 'temasCitados', 'fonte'
  ];
  let rows = fields.filter(f => p[f] !== undefined && p[f] !== '' && p[f] !== null).map(f => {
    let v = p[f];
    if (Array.isArray(v)) v = v.join(', ');
    else if (typeof v === 'boolean') v = v ? 'Sim' : 'Não';
    return `<tr><td style="font-weight:700;color:var(--accent-d);padding:6px 10px;border-bottom:1px solid var(--line);width:35%;font-size:11.5px">${esc(f)}</td>
      <td style="padding:6px 10px;border-bottom:1px solid var(--line);font-size:12px">${esc(String(v))}</td></tr>`;
  }).join("");
  return `<div style="background:#fafbfc;border:1px solid var(--line);border-radius:9px;overflow:hidden">
    <table style="width:100%;border-collapse:collapse">${rows}</table></div>`;
}

/* ---- CHECKLIST OPERACIONAL VICE-PRESIDÊNCIA ---- */
function vpChecklist(p) {
  const hoje = new Date("2026-06-10");
  const items = [];
  // 1) Pode aplicar a tese?
  if (p.status === "Trânsito em julgado" && p.tese) {
    items.push(['ok', 'APLICAR', 'Tese transitada em julgado — vinculação plena. Pode ser aplicada na admissibilidade e juízo de retratação.']);
  } else if (p.status === "Acórdão publicado" && p.tese) {
    items.push(['warn', 'APLICAR COM CAUTELA', 'Acórdão publicado mas não transitado — aplicável, sujeito a embargos. Acompanhar trânsito.']);
  } else if (p.status === "Em revisão") {
    items.push(['danger', 'NÃO CONSOLIDAR', 'Tema em revisão — não consolide aplicação até definição.']);
  } else if (p.status === "Cancelado") {
    items.push(['danger', 'NÃO APLICAR', 'Precedente cancelado — não vincula.']);
  } else if (!p.tese) {
    items.push(['warn', 'AGUARDAR', 'Tese ainda não firmada — apenas sobrestar processos que tratem do tema.']);
  }
  // 2) Determina suspensão?
  if (p.suspensao) {
    const ab = p.abrangencia || 'sem definição';
    items.push(['warn', 'SOBRESTAR PROCESSOS', 'Determinou suspensão ' + (ab.toLowerCase()) + '. Recursos sobre o tema devem aguardar definição.']);
  } else {
    items.push(['info', 'SEM SUSPENSÃO', 'Não houve determinação de sobrestamento.']);
  }
  // 3) Modulação?
  if (p.modulacao) {
    items.push(['warn', 'MODULAÇÃO DE EFEITOS', 'Há modulação temporal — verifique a data de eficácia antes de aplicar.']);
  }
  // 4) Retratação dentro do prazo?
  if (p.dtJulgamento) {
    const d = new Date(p.dtJulgamento);
    const dias = Math.round((hoje - d) / 864e5);
    if (!isNaN(d) && dias <= 90 && dias >= 0) {
      items.push(['info', 'JANELA DE RETRATAÇÃO', 'Julgado há ' + dias + ' dias — recursos enviados antes podem voltar para retratação.']);
    }
  }
  // 5) Sobrestados rastreados
  if (p.sobrestados > 0) {
    items.push(['ok', 'OPORTUNIDADE', 'Há ' + (p.sobrestados).toLocaleString('pt-BR') + ' processos sobrestados rastreados — destrava possível.']);
  }
  const cores = {
    ok: '#1f9d57',
    warn: '#d98a1e',
    danger: '#d24a3f',
    info: '#2f6fed'
  };
  const ic = {
    ok: '✅',
    warn: '⚠️',
    danger: '⛔',
    info: 'ℹ️'
  };
  const html = items.map(it => `<div style="background:#fafbfc;border:1px solid var(--line);border-left:4px solid ${cores[it[0]]};border-radius:9px;padding:11px 13px;margin-bottom:8px">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:15px">${ic[it[0]]}</span>
      <b style="font-size:11.5px;color:${cores[it[0]]};letter-spacing:.4px">${it[1]}</b></div>
    <div style="font-size:12.5px;color:var(--text);line-height:1.55">${it[2]}</div></div>`).join("");
  return `<div class="sec" style="background:linear-gradient(135deg,#f9f1f4,#fff);border:1px solid #e5cdd5;border-radius:12px;padding:14px 16px;margin-bottom:18px">
    <div class="lab" style="color:#7a1f3a;margin-bottom:10px;font-size:12px">📋 CHECKLIST OPERACIONAL VICE-PRESIDÊNCIA</div>
    ${html}</div>`;
}

/* ---- detalhe ---- */
function openDetail(id) {
  const p = PRECEDENTES.find(x => x.id === id);
  if (!p) return;
  const t = tribBySigla(p.tribunal);
  const steps = [
    ["Afetação", p.dtAfetacao],
    ["Julgamento", p.dtJulgamento],
    ["Trânsito em julgado", p.dtTransito]
  ];
  const rel = p.relacionados.map(rid => {
    const x = PRECEDENTES.find(q => q.id === rid);
    return x ? `<span class="pill rel" data-goto="${x.id}">${esc(x.tribunal)} · ${esc(x.tema)}</span>` : "";
  }).join("") || "<span style='color:var(--muted);font-size:12px'>Nenhum vínculo cadastrado.</span>";
  $("#drawer").innerHTML = `
    <div class="dhead"><button class="x" id="dx">×</button>
      <div class="dt"><span class="tag tipo">${esc(p.tipo)}</span>
        <span class="tag trib">${esc(p.tribunal)}</span><span class="tag ramo">${esc(p.ramo)}</span></div>
      <h2>${esc(p.tema)} — ${esc(p.titulo)}</h2>
      <div class="sub">${esc(p.tribunalNome||t.nome)} · ${esc(p.orgao)}</div>
      <div style="margin-top:10px">${statusBadge(p)}
        ${p.suspensao?`<span class="susp" style="margin-left:6px">⏸ Suspensão ${esc(p.abrangencia)}</span>`:''}</div>
    </div>
    <div class="dbody">
      <div class="dtabs">
        <button class="on" data-pane="geral">📋 Visão Geral</button>
        <button data-pane="andamento">📜 Andamento Detalhado</button>
        <button data-pane="dados">📊 Dados Brutos</button>
      </div>
      <div class="dpane on" data-pane="geral">
      ${vpChecklist(p)}
      <div class="sec"><div class="lab">⚖ Questão submetida a julgamento</div>
        <div class="txt">${esc(p.questao)}</div></div>
      <div class="sec"><div class="lab">✅ Tese firmada</div>
        ${p.tese?`<div class="tese-box">${esc(p.tese)}</div>`:
        '<div class="txt" style="color:var(--amber);font-weight:600">Tese ainda não firmada — precedente em julgamento.</div>'}</div>
      <div class="sec"><div class="lab">🕒 Linha do tempo</div>
        <div class="timeline">${steps.map(s=>`<div class="tl-step ${s[1]?'done':''}">
          <div class="pt"></div><div class="tl-lab">${s[0]}</div>
          <div class="tl-dt">${fmtD(s[1])}</div></div>`).join("")}</div></div>
      <div class="sec"><div class="lab">📋 Dados do precedente</div>
        <div class="kv">
          <div class="it"><div class="k">Relator(a)</div><div class="v">${esc(p.relator)}</div></div>
          <div class="it"><div class="k">Órgão julgador</div><div class="v">${esc(p.orgao)}</div></div>
          <div class="it"><div class="k">Processos sobrestados</div><div class="v">${fmtN(p.sobrestados)}</div></div>
          <div class="it"><div class="k">Abrangência da suspensão</div><div class="v">${esc(p.abrangencia)}</div></div>
          <div class="it"><div class="k">Modulação de efeitos</div><div class="v">${p.modulacao?"Sim":"Não"}</div></div>
          <div class="it"><div class="k">Situação detalhada</div><div class="v">${esc(p.situacaoDetalhada||"—")}</div></div>
          <div class="it"><div class="k">Identificador</div><div class="v">${esc(p.id)}</div></div>
        </div></div>
      <div class="sec"><div class="lab">📑 Processos paradigma</div>
        <div>${p.paradigmas.map(x=>`<span class="pill">${esc(x)}</span>`).join("")}</div></div>
      <div class="sec"><div class="lab">📜 Legislação relacionada</div>
        <div>${p.legislacao.map(x=>`<span class="pill lei">${esc(x)}</span>`).join("")}</div></div>
      <div class="sec"><div class="lab">🔗 Precedentes relacionados</div><div>${rel}</div></div>
      <div class="sec"><div class="lab">👤 Em linguagem simples</div>
        <div class="txt">${esc(p.cidadao||"—")}</div></div>
    </div>
      </div><!-- /pane geral -->
      <div class="dpane" data-pane="andamento">
        ${renderAndamentoDetalhado(p)}
      </div>
      <div class="dpane" data-pane="dados">
        ${renderDadosBrutos(p)}
      </div>
`;
  $("#overlay").classList.add("on");
  $("#drawer").classList.add("on");
  $("#dx").onclick = closeDetail;
  $$("#drawer [data-goto]").forEach(e => e.onclick = () => {
    closeDetail();
    setTimeout(() => openDetail(e.dataset.goto), 120);
  });
}

function closeDetail() {
  $("#overlay").classList.remove("on");
  $("#drawer").classList.remove("on");
}

/* ---- render geral ---- */
function render() {
  state.pagina = 1; /* qualquer filtro novo volta pra página 1 */
  updateCounts();
  if (view === "advogado") renderAdv();
  else if (view === "cidadao") renderCid();
  else renderGer();
}

function renderSamePage() {
  /* navegação de página: não reseta o state.pagina */
  if (view === "advogado") renderAdv();
  else if (view === "cidadao") renderCid();
}

/* ---- eventos ---- */
function wire() {
  $("#gsearch").addEventListener("input", e => {
    state.busca = e.target.value;
    if ($("#cidsearch")) $("#cidsearch").value = e.target.value;
    render();
  });
  $("#cidsearch").addEventListener("input", e => {
    state.busca = e.target.value;
    $("#gsearch").value = e.target.value;
    render();
  });
  document.addEventListener("change", e => {
    const k = e.target.getAttribute && e.target.getAttribute("data-k");
    if (k) {
      const v = e.target.value;
      if (e.target.checked) state[k].push(v);
      else state[k] = state[k].filter(x => x !== v);
      render();
    }
  });
  $("#f-uf").onchange = e => {
    state.uf = e.target.value;
    render();
  };
  $("#f-orgao").onchange = e => {
    state.orgao = e.target.value;
    render();
  };
  $("#f-assunto").onchange = e => {
    state.assunto = e.target.value;
    render();
  };
  /* handler antigo de relator removido — agora é via dropdown PBI */
  $("#f-tese").onchange = e => {
    state.tese = e.target.value;
    render();
  };
  $("#f-susp").onchange = e => {
    state.susp = e.target.value;
    render();
  };
  $("#f-sitdet").onchange = e => {
    state.sitdet = e.target.value;
    render();
  };
  $("#f-modulacao").onchange = e => {
    state.modulacao = e.target.checked;
    render();
  };
  $("#f-datacampo").onchange = e => {
    state.datacampo = e.target.value;
    render();
  };
  $("#f-de").onchange = e => {
    state.de = e.target.value;
    render();
  };
  $("#f-ate").onchange = e => {
    state.ate = e.target.value;
    render();
  };
  $("#f-sobrestados").oninput = e => {
    state.sobrestados = e.target.value;
    render();
  };
  $("#sortsel").onchange = e => {
    state.sort = e.target.value;
    render();
  };
  $("#tribSearch").oninput = e => {
    const q = e.target.value.toLowerCase();
    $$("#f-tribunal [data-tribrow]").forEach(el => {
      el.style.display = el.getAttribute("data-tribrow").includes(q) ? "" : "none";
    });
  };
  $("#clearAll").onclick = clearAll;
  $("#cid-valendo").onchange = e => {
    state.cidValendo = e.target.checked;
    render();
  };
  // views
  $$(".views button").forEach(b => b.onclick = () => {
    $$(".views button").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    view = b.dataset.view;
    document.body.className = "view-" + view;
    $("#view-cidadao").style.display = view === "cidadao" ? "" : "none";
    $("#view-advogado").style.display = view === "advogado" ? "" : "none";
    $("#view-gerencial").style.display = view === "gerencial" ? "" : "none";
    render();
  });
  // delegação cliques cards
  document.addEventListener("click", e => {
    // Trocar abas do drawer
    const tabBtn = e.target.closest('.dtabs button');
    if (tabBtn) {
      tabBtn.closest('.dtabs').querySelectorAll('button').forEach(b => b.classList.remove('on'));
      tabBtn.classList.add('on');
      const pane = tabBtn.dataset.pane;
      document.querySelectorAll('.dpane').forEach(p => p.classList.toggle('on', p.dataset.pane === pane));
      return;
    }
    const pgbtn = e.target.closest("[data-pg]");
    if (pgbtn && !pgbtn.disabled) {
      state.pagina = parseInt(pgbtn.dataset.pg) || 1;
      renderSamePage();
      window.scrollTo({
        top: document.querySelector(".toolbar,.hero")?.offsetTop - 80 || 0,
        behavior: "smooth"
      });
      return;
    }
    const card = e.target.closest("[data-id]");
    if (card && !e.target.closest(".x")) {
      openDetail(card.dataset.id);
      return;
    }
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      const f = JSON.parse(rm.getAttribute("data-rm"));
      removeFilter(f);
    }
    if (e.target.id === "chipClear") clearAll();
    const qc = e.target.closest("[data-cidramo]");
    if (qc) {
      const r = qc.dataset.cidramo;
      if (state.ramo.includes(r)) state.ramo = state.ramo.filter(x => x !== r);
      else state.ramo = [r];
      $$('[data-cidramo]').forEach(x => x.classList.toggle("on", state.ramo.includes(x.dataset.cidramo)));
      syncChecks();
      render();
    }
  });
  $("#overlay").onclick = closeDetail;
  // import/export
  $("#importJson").onchange = importJson;
  $("#downloadModelo").onclick = () => downloadFile("precedentes-modelo.json",
    JSON.stringify(PRECEDENTES, null, 2));
  $("#exportCsv").onclick = exportCsv;
}

/* ---- init ---- */
if (typeof PRECEDENTES_REAIS !== "undefined" && Array.isArray(PRECEDENTES_REAIS) && PRECEDENTES_REAIS.length) {
  PRECEDENTES = PRECEDENTES_REAIS.map(normalize);
}
/* PRÉ-FILTRO FIXO: apenas Justiça do Trabalho (TST + TRTs) */
PRECEDENTES = PRECEDENTES.filter(p => p.segmento === "Justiça do Trabalho" || (p.tribunal || "").startsWith("TST") || (p.tribunal || "").startsWith("TRT"));
if ($("#dbcount")) $("#dbcount").textContent = PRECEDENTES.length.toLocaleString("pt-BR");
buildFilters();
buildAllPBIFilters();
wirePBIFilters();
updateCounts();
wire();
render();
