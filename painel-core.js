/* 
=========================================================
PAINEL CORE — UTILITÁRIOS E CONSTANTES GLOBAIS
========================================================= 
*/

// 1. CONSTANTES DE DOMÍNIO
const TIPOS = ["Recurso Repetitivo", "Repercussão Geral", "Controle Concentrado", "IRDR", "IAC", "Pedido de Uniformização", "Representativo de Controvérsia", "Controvérsia", "Grupo Representativo", "Súmula / Enunciado", "Suspensão de IRDR"];
const STATUS = ["Trânsito em julgado", "Acórdão publicado", "Aguardando julgamento", "Em revisão", "Pendente de afetação", "Cancelado"];
const SEGMENTOS = ["Tribunais Superiores", "Justiça Federal", "Justiça Estadual", "Justiça do Trabalho", "Justiça Eleitoral", "Justiça Militar Estadual"];
const STATUS_CLASS = {
  "Trânsito em julgado": "s-transito",
  "Acórdão publicado": "s-publicado",
  "Aguardando julgamento": "s-aguardando",
  "Em revisão": "s-revisao",
  "Pendente de afetação": "s-pendente",
  "Cancelado": "s-cancelado"
};
const VIGENTES = ["Trânsito em julgado", "Acórdão publicado"];
const tribBySigla = s => TRIBUNAIS.find(t => t.sigla === s) || {
  nome: s,
  grupo: "",
  uf: ""
};

let state = {
  busca: "",
  tipo: [],
  segmento: [],
  tribunal: [],
  uf: "",
  orgao: "",
  relator: [],
  ramo: [],
  assunto: "",
  status: [],
  tese: "",
  susp: "",
  sitdet: "",
  modulacao: false,
  datacampo: "dtAfetacao",
  de: "",
  ate: "",
  sobrestados: "",
  sort: "recentes",
  cidRamo: "",
  cidValendo: false,
  pagina: 1,
  trans: "",
  repg: "",
  tema: [],
  paradigma: [],
  descricao: []
};

const PG_SIZE = 50;
let view = "advogado";

// 2. UTILITÁRIOS GLOBAIS (Obrigatório estar aqui em cima!)
const $ = s => document.querySelector(s),
  $$ = s => document.querySelectorAll(s);
const fmtN = n => (n || 0).toLocaleString("pt-BR");
const fmtD = d => d ? d.split("-").reverse().join("/") : "—";
const esc = s => (s || "").replace(/[&<>"]/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;"
} [c]));

let charts = {};

// 3. CONSTRUÇÃO DOS FILTROS
function chkList(el, items, key) {
  if (!el) return; // Segurança extra
  el.innerHTML = items.map(it => {
    const v = typeof it === "string" ? it : it.v,
      lab = typeof it === "string" ? it : it.lab;
    return `<label class="chk"><input type="checkbox" data-k="${key}" value="${esc(v)}"> ${esc(lab)}
      <span class="ct" data-ct="${esc(v)}">0</span></label>`;
  }).join("");
}

function buildPBIDropdown(key, getValueFn, getLabelFn) {
  const dd = document.querySelector('[data-pbi="' + key + '"]');
  if (!dd) return; // Se a tela não usa Power BI, ele sai quietinho.

  const cnt = {};
  PRECEDENTES.forEach(p => {
    const vs = getValueFn(p);
    (Array.isArray(vs) ? vs : [vs]).filter(Boolean).forEach(v => {
      const k = String(v);
      cnt[k] = (cnt[k] || 0) + 1;
    });
  });
  const items = Object.entries(cnt).sort((a, b) => {
    const na = parseInt(a[0]), nb = parseInt(b[0]);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a[0].localeCompare(b[0]);
  });
  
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

function updatePBILabel(key) {
  const dd = document.querySelector('[data-pbi="' + key + '"]');
  if (!dd) return;
  const val = dd.querySelector('.pbi-val');
  const sel = state[key] || [];
  if (!sel.length) val.textContent = 'Todos';
  else if (sel.length === 1) val.textContent = sel[0];
  else val.textContent = sel.length + ' selecionados';
}

function buildFilters() {
  const uni = (base, vals) => [...new Set([...base, ...vals])].filter(Boolean);
  
  /* --- 1. A Rota dos Filtros Clássicos (Sidebar Padrão) --- */
  if ($("#f-tipo")) chkList($("#f-tipo"), uni(TIPOS, PRECEDENTES.map(p => p.tipo)), "tipo");
  if ($("#f-segmento")) chkList($("#f-segmento"), uni(SEGMENTOS, PRECEDENTES.map(p => p.segmento)), "segmento");
  if ($("#f-status")) chkList($("#f-status"), uni(STATUS, PRECEDENTES.map(p => p.status)), "status");
  
  if ($("#f-sitdet")) {
    const sitdets = [...new Set(PRECEDENTES.map(p => p.situacaoDetalhada).filter(Boolean))].sort();
    $("#f-sitdet").innerHTML = '<option value="">Todas as situações</option>' + sitdets.map(s => `<option>${esc(s)}</option>`).join("");
  }

  const ramos = [...new Set(PRECEDENTES.map(p => p.ramo))].sort();
  if ($("#f-ramo")) chkList($("#f-ramo"), ramos, "ramo");
  if ($("#cid-ramos")) $("#cid-ramos").innerHTML = ramos.map(r => `<button class="qchip" data-cidramo="${esc(r)}">${esc(r)}</button>`).join("");

  if ($("#f-tribunal")) {
    let html = "";
    const grupos = [...new Set(TRIBUNAIS.map(t => t.grupo))];
    grupos.forEach(g => {
      html += `<div style="font-size:10.5px;font-weight:700;color:var(--muted);margin:7px 0 3px;text-transform:uppercase">${esc(g)}</div>`;
      TRIBUNAIS.filter(t => t.grupo === g).forEach(t => {
        html += `<label class="chk" data-tribrow="${esc((t.sigla+' '+t.nome).toLowerCase())}">
          <input type="checkbox" data-k="tribunal" value="${esc(t.sigla)}"> ${esc(t.sigla)} — ${esc(t.nome)}
          <span class="ct" data-ct="${esc(t.sigla)}">0</span></label>`;
      });
    });
    $("#f-tribunal").innerHTML = html;
  }

  if ($("#f-uf")) {
    const ufs = [...new Set(TRIBUNAIS.map(t => t.uf).filter(Boolean))].sort();
    $("#f-uf").innerHTML = '<option value="">Todas as UFs</option>' + ufs.map(u => `<option>${u}</option>`).join("");
  }
  
  if ($("#f-orgao")) {
    const orgaos = [...new Set(PRECEDENTES.map(p => p.orgao))].sort();
    $("#f-orgao").innerHTML = '<option value="">Todos os órgãos</option>' + orgaos.map(o => `<option>${esc(o)}</option>`).join("");
  }
  
  if ($("#f-assunto")) {
    const ass = [...new Set(PRECEDENTES.map(p => p.assunto))].sort();
    $("#f-assunto").innerHTML = '<option value="">Todos os assuntos</option>' + ass.map(a => `<option>${esc(a)}</option>`).join("");
  }
  
  if ($("#relatores")) {
    const rels = [...new Set(PRECEDENTES.map(p => p.relator).filter(r => r && r !== "—"))].sort();
    $("#relatores").innerHTML = rels.map(r => `<option value="${esc(r)}">`).join("");
  }

  /* --- 2. A Rota dos Filtros PowerBI (Especiais da VP) --- */
  buildPBIDropdown('tema', p => p.numero ? String(p.numero) : '');
  buildPBIDropdown('paradigma', p => (p.paradigmas || []));
  buildPBIDropdown('tribunal', p => p.tribunal);
  buildPBIDropdown('tipo', p => p.tipo);
  buildPBIDropdown('status', p => p.status);
  buildPBIDropdown('ramo', p => p.ramo);
  buildPBIDropdown('relator', p => p.relator && p.relator !== '—' && p.relator !== '-' ? p.relator : '');
  buildPBIDropdown('descricao', p => p.titulo);
}

// 4. MOTOR DE FILTRAGEM
function matchBusca(p, q) {
  if (!q) return true;
  const hay = (p.titulo + " " + p.questao + " " + p.tese + " " + p.assunto + " " + p.tema + " " + p.relator + " " +
    p.paradigmas.join(" ") + " " + p.legislacao.join(" ") + " " + p.id).toLowerCase();
  return q.toLowerCase().split(/\s+/).every(w => hay.includes(w));
}

function matchesFilters(p, except) {
  if (except !== "busca" && !matchBusca(p, state.busca)) return false;
  
  if (except !== "tipo" && state.tipo.length && !state.tipo.includes(p.tipo)) return false;
  if (except !== "status" && state.status.length && !state.status.includes(p.status)) return false;
  if (except !== "ramo" && state.ramo.length && !state.ramo.includes(p.ramo)) return false;
  if (except !== "segmento" && state.segmento.length && !state.segmento.includes(p.segmento || tribBySigla(p.tribunal).grupo)) return false;
  if (except !== "tribunal" && state.tribunal.length && !state.tribunal.includes(p.tribunal)) return false;
  
  if (except !== "relator" && state.relator && state.relator.length) {
    if (Array.isArray(state.relator)) {
      if (!state.relator.includes(p.relator)) return false;
    } else {
      if (!(p.relator || "").toLowerCase().includes(state.relator.toLowerCase())) return false;
    }
  }

  if (state.uf && (p.uf || tribBySigla(p.tribunal).uf) !== state.uf) return false;
  if (state.orgao && p.orgao !== state.orgao) return false;
  if (state.sitdet && p.situacaoDetalhada !== state.sitdet) return false;
  if (state.assunto && p.assunto !== state.assunto) return false;
  
  if (state.tese === "sim" && !p.tese) return false;
  if (state.tese === "nao" && p.tese) return false;
  if (state.susp === "sim" && !p.suspensao) return false;
  if (state.susp === "nao" && p.suspensao) return false;
  if (state.modulacao && !p.modulacao) return false;
  
  if (state.sobrestados && (p.sobrestados || 0) < Number(state.sobrestados)) return false;
  
  const dv = p[state.datacampo];
  if (state.de && (!dv || dv < state.de)) return false;
  if (state.ate && (!dv || dv > state.ate)) return false;

  // Gatilho das views específicas
  if (typeof applyFiltersExtras === "function") {
    if (!applyFiltersExtras(p)) return false;
  }

  return true;
}

function applyFilters() {
  let r = PRECEDENTES.filter(p => matchesFilters(p, null));
  r.sort((a, b) => {
    if (state.sort === "tema") return (parseInt(a.numero) || parseInt(a.tema) || 9999) - (parseInt(b.numero) || parseInt(b.tema) || 9999);
    if (state.sort === "sobrestados") return (b.sobrestados || 0) - (a.sobrestados || 0);
    const da = a.dtJulgamento || a.dtAfetacao || "",
      db = b.dtJulgamento || b.dtAfetacao || "";
    return state.sort === "antigos" ? da.localeCompare(db) : db.localeCompare(da);
  });
  return r;
}

/* =========================================================
   CONTROLE DE ESTADO E LIMPEZA DE FILTROS (Core)
   ========================================================= */

function removeFilter(f) {
  if (f.t === "busca") {
    state.busca = "";
    if ($("#gsearch")) $("#gsearch").value = "";
    if ($("#cidsearch")) $("#cidsearch").value = "";
  } 
  // Inclui na lista os arrays estendidos do Power BI (tema, paradigma, descricao, relator)
  else if (["tipo", "segmento", "tribunal", "ramo", "status", "relator", "tema", "paradigma", "descricao"].includes(f.t)) {
    state[f.t] = state[f.t].filter(x => x !== f.v);
  } 
  else if (f.t === "data") {
    state.de = "";
    state.ate = "";
    if ($("#f-de")) $("#f-de").value = "";
    if ($("#f-ate")) $("#f-ate").value = "";
  } 
  else {
    state[f.t] = f.t === "modulacao" ? false : "";
  }
  
  // Se a tela usar Power BI (VP), atualiza o rótulo do botão
  if (typeof updatePBILabel === "function") updatePBILabel(f.t);
  
  syncChecks();
  
  // A função render fica na view, então verificamos se ela existe antes de chamar
  if (typeof render === "function") render();
}

function clearAll() {
  // 1. Reseta o State com TODAS as chaves possíveis (inclusive as da VP)
  state = {
    busca: "", tipo: [], segmento: [], tribunal: [], uf: "", orgao: "",
    relator: [], ramo: [], assunto: "", status: [], tese: "", susp: "",
    sitdet: "", modulacao: false, datacampo: "dtAfetacao", de: "", ate: "",
    sobrestados: "", sort: state.sort, cidRamo: "", cidValendo: false, pagina: 1,
    trans: "", repg: "", tema: [], paradigma: [], descricao: []
  };
  
  // 2. Limpa formulários clássicos (Sidebar padrão)
  $$("input,select").forEach(el => {
    if (el.type === "checkbox") el.checked = false;
    else if (el.type === "file") {} 
    else if (el.tagName === "SELECT" && el.id !== "sortsel") el.selectedIndex = 0;
    else if (el.id !== "sortsel") el.value = "";
  });
  $$('[data-cidramo]').forEach(x => x.classList.remove("on"));

  // 3. Limpa formulários avançados Power BI (Se existirem na tela atual)
  document.querySelectorAll('.pbi-dd .pbi-val').forEach(v => v.textContent = 'Todos');
  document.querySelectorAll('.pbi-item input').forEach(c => c.checked = false);
  document.querySelectorAll('.pbi-toggle').forEach(t => {
    t.querySelectorAll('button').forEach(b => b.classList.remove('on'));
    const primeiroBotao = t.querySelector('button');
    if (primeiroBotao) primeiroBotao.classList.add('on');
  });

  if (typeof render === "function") render();
}

function syncChecks() {
  $$('input[data-k]').forEach(el => {
    const k = el.getAttribute("data-k");
    // Garante que a chave do estado é um array antes de checar (evita erros em campos textuais)
    if (Array.isArray(state[k])) {
      el.checked = state[k].includes(el.value);
    }
  });
}

// 5. FUNÇÕES DE SUPORTE E MATEMÁTICA
function countBy(arr, fn) {
  const m = {};
  arr.forEach(x => {
    const k = fn(x);
    if (k !== undefined && k !== null && k !== '') m[k] = (m[k] || 0) + 1
  });
  return m;
}

function topN(map, n) {
  return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n);
}

function statusBadge(p) {
  return `<span class="status ${STATUS_CLASS[p.status]}">${esc(p.status)}</span>`;
}

// 6. LÓGICA DE DADOS (Importação, Normalização e Contadores)
function normalize(p) {
  return Object.assign({
    tipo: "",
    tribunal: "",
    tema: "",
    titulo: "",
    ramo: "",
    assunto: "",
    orgao: "",
    relator: "—",
    status: "",
    questao: "",
    tese: "",
    paradigmas: [],
    legislacao: [],
    relacionados: [],
    dtAfetacao: "",
    dtJulgamento: "",
    dtTransito: "",
    suspensao: false,
    abrangencia: "",
    sobrestados: 0,
    modulacao: false,
    cidadao: "",
    id: ""
  }, p);
}

function importJson(e) {
  const f = e.target.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      let d = JSON.parse(rd.result);
      if (!Array.isArray(d)) d = d.precedentes || d.result || d.data || [];
      if (!Array.isArray(d) || !d.length) throw new Error("vazio");
      PRECEDENTES = d.map(normalize);
      buildFilters(); // A view específica chama isso
      updateCounts();
      if (typeof syncChecks === "function") syncChecks(); // A view específica chama isso
      if (typeof render === "function") render(); // A view específica chama isso
      $(".databar").innerHTML = "✅ <b>" + PRECEDENTES.length + " precedentes importados</b> do arquivo " + esc(f.name);
      $(".databar").style.background = "#e3f5ea";
      $(".databar").style.borderColor = "#aedcc0";
      $(".databar").style.color = "#157a43";
    } catch (err) {
      alert("Não foi possível ler o JSON. Verifique o formato.\n\n" + err.message);
    }
  };
  rd.readAsText(f, "utf-8");
}

function updateCounts() {
  const getVal = {
    tipo: p => p.tipo,
    status: p => p.status,
    ramo: p => p.ramo,
    segmento: p => p.segmento || tribBySigla(p.tribunal).grupo,
    tribunal: p => p.tribunal
  };
  const facet = {};
  Object.keys(getVal).forEach(g => {
    facet[g] = PRECEDENTES.filter(p => matchesFilters(p, g));
  });
  $$('[data-ct]').forEach(el => {
    const inp = el.parentElement.querySelector("input");
    if (!inp) return;
    const key = inp.getAttribute("data-k"),
      val = el.getAttribute("data-ct"),
      gv = getVal[key];
    if (!gv) return;
    const Y = PRECEDENTES.reduce((n, p) => n + (gv(p) === val ? 1 : 0), 0);
    const X = facet[key].reduce((n, p) => n + (gv(p) === val ? 1 : 0), 0);
    el.textContent = (X === Y) ? String(Y) : (X + "/" + Y);
    el.classList.toggle("z", X === 0 && Y > 0);
    el.parentElement.classList.toggle("dim", X === 0 && Y > 0);
  });
}

// 7. EXPORTAÇÃO E PAGINAÇÃO
function downloadFile(name, content) {
  const b = new Blob([content], {
    type: "application/octet-stream"
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
}

function exportCsv() {
  if (typeof applyFilters !== "function") return;
  const r = applyFilters(); 
  const cols = ["id", "tipo", "tribunal", "tema", "titulo", "ramo", "status", "relator", "orgao",
    "dtAfetacao", "dtJulgamento", "dtTransito", "suspensao", "sobrestados"
  ];
  const csv = [cols.join(";")].concat(r.map(p => cols.map(c => {
    let v = p[c];
    if (typeof v === "string") v = '"' + v.replace(/"/g, '""') + '"';
    return v;
  }).join(";"))).join("\n");
  downloadFile("precedentes-filtrados.csv", "\uFEFF" + csv);
}

function renderPaginator(total, atual, pages) {
  if (pages <= 1) return total > 0 ? `<div class="pagination"><span class="info">${total.toLocaleString('pt-BR')} resultado${total>1?'s':''}</span></div>` : '';
  const ini = (atual - 1) * PG_SIZE + 1,
    fim = Math.min(total, atual * PG_SIZE);
  let b = [];
  b.push(`<button data-pg="1" ${atual===1?'disabled':''} title="Primeira">&laquo;</button>`);
  b.push(`<button data-pg="${atual-1}" ${atual===1?'disabled':''} title="Anterior">&lsaquo;</button>`);
  let s = Math.max(1, atual - 2),
    e = Math.min(pages, atual + 2);
  if (s > 1) {
    b.push(`<button data-pg="1">1</button>`);
    if (s > 2) b.push(`<span class="gap">…</span>`);
  }
  for (let i = s; i <= e; i++) b.push(`<button data-pg="${i}" ${i===atual?'class="on"':''}>${i}</button>`);
  if (e < pages) {
    if (e < pages - 1) b.push(`<span class="gap">…</span>`);
    b.push(`<button data-pg="${pages}">${pages}</button>`);
  }
  b.push(`<button data-pg="${atual+1}" ${atual===pages?'disabled':''} title="Próxima">&rsaquo;</button>`);
  b.push(`<button data-pg="${pages}" ${atual===pages?'disabled':''} title="Última">&raquo;</button>`);
  return `<div class="pagination"><span class="info">${ini.toLocaleString('pt-BR')}–${fim.toLocaleString('pt-BR')} de <b>${total.toLocaleString('pt-BR')}</b></span>${b.join('')}</div>`;
}

// 8. FIO CONDUTOR GLOBAIS DE EVENTOS (Opcional - caso queira componentizar o Wire também)
function wireCore() {
  if ($("#importJson")) $("#importJson").onchange = importJson;
  if ($("#downloadModelo")) $("#downloadModelo").onclick = () => downloadFile("precedentes-modelo.json", JSON.stringify(PRECEDENTES, null, 2));
  if ($("#exportCsv")) $("#exportCsv").onclick = exportCsv;
  
  // Power BI Event Listeners (Só ativam se os dropdowns existirem)
  if (document.querySelector('.pbi-dd')) {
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
    document.addEventListener('change', e => {
      const cb = e.target.closest('.pbi-item input[type="checkbox"]');
      if (!cb) return;
      const k = cb.dataset.key, v = cb.value;
      state[k] = state[k] || [];
      if (cb.checked && !state[k].includes(v)) state[k].push(v);
      else state[k] = state[k].filter(x => x !== v);
      updatePBILabel(k);
      if (typeof render === "function") render();
    });
    document.addEventListener('input', e => {
      const inp = e.target.closest('.pbi-search input');
      if (!inp) return;
      const q = inp.value.toLowerCase();
      inp.closest('.pbi-pop').querySelectorAll('.pbi-item').forEach(it => {
        it.style.display = it.dataset.lab.includes(q) ? '' : 'none';
      });
    });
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
      if (typeof render === "function") render();
    });
  }
}