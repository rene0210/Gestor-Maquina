/* ============================================================================
   GERENCIADOR DE MÁQUINAS - RENDERER
   4 páginas: Dashboard, Máquinas, Integrações, LGPD
   ============================================================================ */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

// Estado
let API = null;
let machines = [];
let timerStatus = null;
const statusEl = new Map();
// Último status conhecido por máquina (id -> 'online' | 'offline' | 'unknown')
const statusMap = new Map();
// Filtro de status da página Máquinas (todas | online | offline | unknown)
let filtroStatus = 'todas';
// Notificações de integrações (dashboard)
let notificacoes = [];

// Métodos de acesso remoto
const NOMES_METODO = {
  anydesk: 'AnyDesk',
  windows: 'Assist. Remota (Windows)',
  vnc: 'VNC',
  rdp: 'RDP (IP local)'
};

function opcoesMetodo(atual) {
  return Object.keys(NOMES_METODO)
    .map((k) => `<option value="${k}" ${k === atual ? 'selected' : ''}>${NOMES_METODO[k]}</option>`)
    .join('');
}

// ============================================================================
// ESPERAR API DO ELECTRON
// ============================================================================
function getAPI() {
  return window.electronAPI || null;
}

function aguardarAPI(callback, tentativas = 0, maxTentativas = 100) {
  API = getAPI();
  if (API) {
    callback();
    return;
  }
  if (tentativas >= maxTentativas) {
    console.warn('API não disponível - modo limitado');
    API = null;
    callback();
    return;
  }
  setTimeout(() => aguardarAPI(callback, tentativas + 1, maxTentativas), 100);
}

// ============================================================================
// UTILITÁRIOS
// ============================================================================
function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function validarIP(ip) {
  if (!ip) return false;
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  for (let i = 1; i <= 4; i++) {
    if (parseInt(m[i], 10) > 255) return false;
  }
  return true;
}

// ============================================================================
// FECHAR QUALQUER MODAL
// ============================================================================
function fecharModal(id) {
  const el = $(id);
  if (el) {
    el.classList.add('hidden');
    el.style.display = 'none';
  }
}

function abrirModal(id) {
  const el = $(id);
  if (el) {
    el.classList.remove('hidden');
    el.style.display = 'flex';
  }
}

function setupModalClose(modalId, overlayId, closeBtnId, cancelBtnId) {
  const overlay = $(overlayId);
  const closeBtn = $(closeBtnId);
  const cancelBtn = $(cancelBtnId);

  function fechar() {
    fecharModal(modalId);
  }

  if (overlay) overlay.addEventListener('click', fechar);
  if (closeBtn) closeBtn.addEventListener('click', fechar);
  if (cancelBtn) cancelBtn.addEventListener('click', fechar);
}

function setTexto(sel, texto) {
  const el = $(sel);
  if (el) el.textContent = texto;
}

// ============================================================================
// NAVEGAÇÃO ENTRE PÁGINAS
// ============================================================================
const PAGINAS = {
  dashboard: {
    nav: '#navDashboard',
    titulo: 'Dashboard',
    sub: 'Gráfico de status e notificações das integrações'
  },
  maquinas: {
    nav: '#navMaquinas',
    titulo: 'Máquinas',
    sub: 'Gerencie, filtre e pesquise todas as máquinas cadastradas'
  },
  integracoes: {
    nav: '#navIntegracao',
    titulo: 'Integrações',
    sub: 'Zabbix, Grafana e mapeamento de status das máquinas'
  },
  lgpd: {
    nav: '#navLgpd',
    titulo: 'LGPD / Privacidade',
    sub: 'Exportação de dados e log de auditoria'
  }
};

function irParaPagina(nome) {
  const info = PAGINAS[nome];
  if (!info) return;

  $$('.page').forEach((p) => p.classList.remove('active'));
  const pagina = $('#page-' + nome);
  if (pagina) pagina.classList.add('active');

  $$('.nav-item').forEach((n) => n.classList.remove('active'));
  const nav = $(info.nav);
  if (nav) nav.classList.add('active');

  setTexto('#pageTitle', info.titulo);
  setTexto('#pageSubtitle', info.sub);

  // Fecha o menu lateral (modo mobile)
  const sidebar = $('#sidebar');
  if (sidebar) sidebar.classList.remove('aberta');

  if (nome === 'integracoes') carregarPaginaIntegracoes();
  if (nome === 'lgpd') carregarPaginaLgpd();
}

// ============================================================================
// LGPD - MODAL INICIAL
// ============================================================================
function initLGPD() {
  const modal = $('#modalLgpd');
  const chk = $('#chkLgpd');
  const btnAceitar = $('#btnAceitarLgpd');
  const btnRecusar = $('#btnRecusarLgpd');

  if (!modal || !chk || !btnAceitar || !btnRecusar) {
    iniciarApp();
    return;
  }

  abrirModal('#modalLgpd');

  function atualizarBotao() {
    btnAceitar.disabled = !chk.checked;
  }

  chk.addEventListener('change', atualizarBotao);
  atualizarBotao();

  btnAceitar.onclick = (e) => {
    e.stopPropagation();
    if (API && API.saveConsent) {
      API.saveConsent({ lgpd: true, termos: true }).catch(() => {});
    }
    fecharModal('#modalLgpd');
    iniciarApp();
  };

  btnRecusar.onclick = (e) => {
    e.stopPropagation();
    if (API && API.saveConsent) {
      API.saveConsent({ lgpd: false, termos: false }).catch(() => {});
    }
    fecharModal('#modalLgpd');
    iniciarApp();
  };

  // Fechar por overlay ou ESC também apenas fecha o termo (não bloqueia o app)
  const overlay = $('#modalOverlayLgpd');
  if (overlay) overlay.onclick = () => fecharModal('#modalLgpd');
}

// Verifica consentimento: se já aceito, vai direto ao dashboard
function verificarConsentimento() {
  if (!API || !API.getConsent) {
    iniciarApp();
    return;
  }
  API.getConsent()
    .then((c) => {
      if (c && c.lgpd) {
        iniciarApp();
      } else {
        initLGPD();
      }
    })
    .catch(() => {
      initLGPD();
    });
}

// ============================================================================
// APP PRINCIPAL
// ============================================================================
function iniciarApp() {
  if (API && API.getMachines) {
    API.getMachines().then((ms) => {
      machines = ms || [];
      render();
      pingTodas();
    }).catch(() => {
      machines = [];
      render();
    });
  } else {
    machines = [];
    render();
  }
  carregarNotificacoes();
  setupEventos();
}

function setupEventos() {
  const btnAdd = $('#btnAdd');
  const btnAtualizar = $('#btnAtualizarStatus');
  const filtroBusca = $('#filtroBusca');

  // Menu mobile
  const btnMenu = $('#btnMenu');
  if (btnMenu) {
    btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const sidebar = $('#sidebar');
      if (sidebar) sidebar.classList.toggle('aberta');
    });
  }

  // Fecha o menu mobile ao clicar fora
  document.addEventListener('click', (e) => {
    const sidebar = $('#sidebar');
    const btnMenuEl = $('#btnMenu');
    if (!sidebar || !sidebar.classList.contains('aberta')) return;
    if (sidebar.contains(e.target) || (btnMenuEl && btnMenuEl.contains(e.target))) return;
    sidebar.classList.remove('aberta');
  });

  if (btnAdd) {
    btnAdd.addEventListener('click', (e) => {
      e.stopPropagation();
      abrirModalCadastro();
    });
  }

  if (btnAtualizar) {
    btnAtualizar.addEventListener('click', async (e) => {
      e.stopPropagation();
      btnAtualizar.disabled = true;
      btnAtualizar.textContent = 'Atualizando...';
      await pingTodas();
      btnAtualizar.disabled = false;
      btnAtualizar.textContent = '🔄 Atualizar';
    });
  }

  // Busca unificada: nome, IP ou setor
  if (filtroBusca) filtroBusca.addEventListener('input', render);

  // Abas de status (Todas / Online / Offline / Não verificado)
  $$('.status-tab').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      definirFiltroStatus(tab.dataset.status || 'todas');
    });
  });

  // Cards de métricas = atalhos para o filtro de status
  $$('.click-metric').forEach((card) => {
    const ativar = () => {
      irParaPagina('maquinas');
      definirFiltroStatus(card.dataset.status || 'todas');
    };
    card.addEventListener('click', ativar);
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ativar();
      }
    });
  });

  // Legenda do gráfico = atalho para a lista correspondente
  $$('.legend-click').forEach((item) => {
    item.addEventListener('click', () => {
      irParaPagina('maquinas');
      definirFiltroStatus(item.dataset.status || 'todas');
    });
  });

  // Navegação da sidebar
  const navs = [
    { id: '#navDashboard', pagina: 'dashboard' },
    { id: '#navMaquinas', pagina: 'maquinas' },
    { id: '#navIntegracao', pagina: 'integracoes' },
    { id: '#navLgpd', pagina: 'lgpd' }
  ];
  navs.forEach((n) => {
    const el = $(n.id);
    if (el) {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        irParaPagina(n.pagina);
      });
    }
  });

  // Sidebar - Sair
  const navSair = $('#navSair');
  if (navSair) {
    navSair.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!confirm('Tem certeza que deseja sair?')) return;
      if (window.__WEB__) {
        alert('Versão web: feche a aba do navegador para sair.');
      } else {
        window.close();
      }
    });
  }

  // Rodapé: links legais levam para a página LGPD
  ['#footerTermos', '#footerPrivacidade', '#footerLgpd'].forEach((sel) => {
    const el = $(sel);
    if (el) {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        irParaPagina('lgpd');
      });
    }
  });

  // Redesenha o gráfico ao redimensionar a janela (muda viewBox compacto)
  let timerResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(timerResize);
    timerResize = setTimeout(() => {
      const { online, offline, desconhecido } = contagemStatus();
      desenharGrafico(online, offline, desconhecido);
    }, 150);
  });

  // ESC fecha apenas o modal que está aberto (não fecha todos de uma vez)
  // e não interfere quando o usuário está digitando em campos de texto
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // Não fecha se estiver digitando em input/textarea
      if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
        return;
      }
      // Fecha apenas o modal que estiver visível
      const modais = ['#modalLgpd', '#modal', '#modalImportar'];
      modais.forEach((m) => {
        const el = $(m);
        if (el && el.style.display !== 'none' && el.style.display !== '') {
          fecharModal(m);
        }
      });
    }
  });
}

// ============================================================================
// STATUS
// ============================================================================
async function pingTodas() {
  if (!API || !API.pingMachine) return;
  for (const m of machines) {
    try {
      const online = await API.pingMachine(m.ip);
      // null/undefined = verificação indisponível (ex.: versão web não faz ping)
      if (online === null || online === undefined) setStatus(m.id, 'unknown');
      else setStatus(m.id, online ? 'online' : 'offline');
    } catch {
      setStatus(m.id, 'unknown');
    }
  }
}

function setStatus(machineId, status) {
  statusMap.set(machineId, status);
  const el = statusEl.get(machineId);
  if (el) {
    if (status === 'online') {
      el.textContent = '🟢 Online';
      el.style.color = '#15803d';
      el.style.fontWeight = '600';
    } else if (status === 'unknown') {
      el.textContent = '⚪ Não verificado';
      el.style.color = '#64748b';
      el.style.fontWeight = '600';
    } else {
      el.textContent = '🔴 Offline';
      el.style.color = '#dc2626';
      el.style.fontWeight = '600';
    }
  }
  atualizarMetricas();
}

// ============================================================================
// MÉTRICAS E GRÁFICO DE STATUS
// ============================================================================
function contagemStatus() {
  const lista = machines || [];
  let online = 0;
  let offline = 0;
  let desconhecido = 0;

  lista.forEach((m) => {
    const s = statusMap.get(m.id);
    if (s === 'online') online++;
    else if (s === 'offline') offline++;
    else desconhecido++;
  });

  return { total: lista.length, online, offline, desconhecido };
}

function atualizarMetricas() {
  const { total, online, offline, desconhecido } = contagemStatus();

  const setores = new Set(
    (machines || [])
      .map((m) => (m.setor || '').trim())
      .filter((s) => s !== '')
  );

  setTexto('#metTotal', String(total));
  setTexto('#metOnline', String(online));
  setTexto('#metOffline', String(offline));
  setTexto('#metSetores', String(setores.size));
  setTexto('#chartOnlineCount', String(online));
  setTexto('#chartOfflineCount', String(offline));
  setTexto('#chartCheckingCount', String(desconhecido));

  // Contadores das abas de status
  setTexto('#cntTodas', String(total));
  setTexto('#cntOnline', String(online));
  setTexto('#cntOffline', String(offline));
  setTexto('#cntUnknown', String(desconhecido));

  desenharGrafico(online, offline, desconhecido);
}

function desenharGrafico(online, offline, desconhecido) {
  const svg = $('#chartStatus');
  if (!svg) return;

  // Em telas estreitas usa um viewBox compacto para o texto não encolher demais
  const larguraContainer = svg.clientWidth || (svg.parentElement ? svg.parentElement.clientWidth : 0) || 0;
  const compacto = larguraContainer > 0 && larguraContainer < 420;

  const W = compacto ? 340 : 600;
  const H = 200;
  const larguraUtil = W - (compacto ? 130 : 170);
  const alturaBarra = 26;
  const rotuloX = 0;
  const barraX = compacto ? 110 : 120;
  const fonteRotulo = compacto ? 12 : 13;
  const fonteValor = compacto ? 13 : 14;

  const barras = [
    { rotulo: 'Online', valor: online, cor: '#16a34a' },
    { rotulo: 'Offline', valor: offline, cor: '#dc2626' },
    { rotulo: 'Não verificado', valor: desconhecido, cor: '#94a3b8' }
  ];

  const max = Math.max(1, ...barras.map((b) => b.valor));
  let html = '';

  barras.forEach((b, i) => {
    const y = 22 + i * 56;
    const proporcao = b.valor / max;
    const largura = b.valor > 0 ? Math.max(8, Math.round(proporcao * larguraUtil)) : 0;

    html += `<rect x="${barraX}" y="${y}" width="${larguraUtil}" height="${alturaBarra}" rx="6" fill="#f1f5f9"></rect>`;
    if (largura > 0) {
      html += `<rect x="${barraX}" y="${y}" width="${largura}" height="${alturaBarra}" rx="6" fill="${b.cor}"></rect>`;
    }
    html += `<text x="${rotuloX}" y="${y + 18}" font-size="${fonteRotulo}" font-weight="600" fill="#334155">${b.rotulo}</text>`;
    html += `<text x="${barraX + larguraUtil + 10}" y="${y + 18}" font-size="${fonteValor}" font-weight="700" fill="#0f172a">${b.valor}</text>`;
  });

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.innerHTML = html;
}

// ============================================================================
// RENDER (página Máquinas)
// ============================================================================
function definirFiltroStatus(status) {
  filtroStatus = status || 'todas';
  $$('.status-tab').forEach((t) => {
    t.classList.toggle('active', (t.dataset.status || 'todas') === filtroStatus);
  });
  render();
}

// Aplica o filtro de status + busca unificada (nome, IP ou setor)
function maquinasFiltradas() {
  const campo = $('#filtroBusca');
  const termo = (campo ? campo.value : '').trim().toLowerCase();

  return (machines || []).filter((m) => {
    // Filtro de status (abas / atalhos de métricas / legenda)
    if (filtroStatus !== 'todas') {
      const s = statusMap.get(m.id) || 'unknown';
      if (s !== filtroStatus) return false;
    }
    // Busca unificada
    if (!termo) return true;
    return (
      String(m.nome || '').toLowerCase().includes(termo) ||
      String(m.ip || '').toLowerCase().includes(termo) ||
      String(m.setor || '').toLowerCase().includes(termo)
    );
  });
}

function render() {
  const grid = $('#grid');
  const vazio = $('#vazio');
  if (!grid) return;

  grid.innerHTML = '';

  const lista = maquinasFiltradas();

  if (!lista || lista.length === 0) {
    if (vazio) vazio.style.display = 'block';
    const vazioTexto = vazio ? vazio.querySelector('.vazio-text') : null;
    const vazioSub = vazio ? vazio.querySelector('.vazio-sub') : null;
    if ((machines || []).length === 0) {
      if (vazioTexto) vazioTexto.textContent = 'Nenhuma máquina cadastrada';
      if (vazioSub) vazioSub.textContent = 'Cadastre uma nova máquina ou importe um arquivo CSV.';
    } else {
      if (vazioTexto) vazioTexto.textContent = 'Nenhuma máquina encontrada';
      if (vazioSub) vazioSub.textContent = 'Ajuste a busca ou o filtro de status selecionado.';
    }
    atualizarMetricas();
    return;
  }
  if (vazio) vazio.style.display = 'none';

  lista.forEach((m) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-header" style="cursor:pointer;">
        <span class="card-title">${escapeHtml(m.nome || 'Sem nome')}</span>
        <span id="stat-${m.id}" style="font-size:0.85rem;">⚪ Verificando...</span>
      </div>
      <div class="card-body">
        <div class="linha"><strong>IP:</strong> <span class="mono">${escapeHtml(m.ip || '-')}</span></div>
        <div class="linha"><strong>Setor:</strong> ${escapeHtml(m.setor || '-')}</div>
        ${m.anydesk ? `<div class="linha"><strong>ID remoto:</strong> <span class="mono">${escapeHtml(m.anydesk)}</span></div>` : ''}
        ${m.descricao ? `<div class="linha"><strong>Descrição:</strong> ${escapeHtml(m.descricao)}</div>` : ''}
      </div>
      <div class="card-actions">
        <select class="sel-metodo" title="Método de acesso remoto">${opcoesMetodo(m.metodo || 'anydesk')}</select>
        <button class="btn-abrir" title="Abrir acesso remoto com o método selecionado">
          ▶ Abrir acesso
        </button>
        <button class="btn-editar" data-id="${escapeHtml(m.id || '')}" title="Editar">✏ Editar</button>
        <button class="btn-excluir" data-id="${escapeHtml(m.id || '')}" title="Excluir">🗑 Excluir</button>
      </div>
    `;
    grid.appendChild(card);

    statusEl.set(m.id, card.querySelector('#stat-' + m.id));

    // Restaura o último status conhecido (evita voltar para "Verificando..." ao re-renderizar)
    if (statusMap.has(m.id)) setStatus(m.id, statusMap.get(m.id));

    const selMetodo = card.querySelector('.sel-metodo');

    // Trocar o método do card atualiza a máquina (salva como padrão)
    if (selMetodo) {
      selMetodo.addEventListener('click', (e) => e.stopPropagation());
      selMetodo.addEventListener('change', (e) => {
        e.stopPropagation();
        const anterior = m.metodo || 'anydesk';
        const novo = selMetodo.value;
        m.metodo = novo;
        if (API && API.saveMachines) {
          API.saveMachines(machines)
            .catch(() => {
              // Se não salvou, reverte para não divergir da persistência
              m.metodo = anterior;
              selMetodo.value = anterior;
            });
        }
      });
    }

    // Duplo clique no card abre acesso remoto com o método configurado
    card.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      abrirRemoto(m);
    });

    // Botão Abrir acesso remoto
    const btnAbrir = card.querySelector('.btn-abrir');
    if (btnAbrir) {
      btnAbrir.addEventListener('click', (e) => {
        e.stopPropagation();
        abrirRemoto(m, selMetodo ? selMetodo.value : null);
      });
    }

    // Botão Editar
    const btnEditar = card.querySelector('.btn-editar');
    if (btnEditar) {
      btnEditar.addEventListener('click', (e) => {
        e.stopPropagation();
        editarMaquina(m);
      });
    }

    // Botão Excluir
    const btnExcluir = card.querySelector('.btn-excluir');
    if (btnExcluir) {
      btnExcluir.addEventListener('click', (e) => {
        e.stopPropagation();
        excluirMaquina(m.id);
      });
    }
  });

  atualizarMetricas();
}

// ============================================================================
// ABRIR ACESSO REMOTO (AnyDesk / Assistência Remota / VNC / RDP)
// ============================================================================
function abrirRemoto(m, metodoForcado) {
  if (!API || !API.openRemote) return;
  if (!m) return;

  const metodo = metodoForcado || m.metodo || 'anydesk';
  const nome = NOMES_METODO[metodo] || metodo;

  // Validação por método antes de acionar o processo
  if (metodo === 'anydesk' && !(m.anydesk || '').trim()) {
    alert('Esta máquina não possui identificador AnyDesk cadastrado.\nEdite a máquina e informe o ID.');
    return;
  }
  if (metodo !== 'anydesk' && !validarIP(m.ip)) {
    alert(`O método "${nome}" precisa de um IP válido.\nEdite a máquina e corrija o endereço IP.`);
    return;
  }

  API.openRemote({ metodo, ip: m.ip, identificador: m.anydesk || '' })
    .then((r) => {
      if (!r || !r.ok) {
        alert(
          'Não foi possível abrir o acesso remoto.\n' +
          'Método: ' + nome + '\n' +
          (m.ip ? 'IP: ' + m.ip + '\n' : '') +
          'Erro: ' + ((r && r.error) || 'desconhecido')
        );
      }
    })
    .catch((err) => {
      alert('Erro ao abrir acesso remoto: ' + (err && err.message ? err.message : err));
    });
}

// ============================================================================
// CADASTRAR / EDITAR MÁQUINA
// ============================================================================
function abrirModalCadastro(m = null) {
  const modal = $('#modal');
  const form = $('#formMaquina');
  const titulo = $('#modalTitulo');
  const idInput = $('#maquinaId');
  const nomeInput = $('#nome');
  const ipInput = $('#ip');
  const anydeskInput = $('#anydesk');
  const metodoInput = $('#metodo');
  const setorInput = $('#setor');
  const descInput = $('#descricao');

  if (!modal) return;

  // Limpar formulário
  if (form) form.reset();
  if (idInput) idInput.value = '';
  if (titulo) titulo.textContent = m ? 'Editar Máquina' : 'Adicionar Máquina';
  if (metodoInput) metodoInput.value = (m && m.metodo) || 'anydesk';

  if (m) {
    if (idInput) idInput.value = m.id || '';
    if (nomeInput) nomeInput.value = m.nome || '';
    if (ipInput) ipInput.value = m.ip || '';
    if (anydeskInput) anydeskInput.value = m.anydesk || '';
    if (setorInput) setorInput.value = m.setor || '';
    if (descInput) descInput.value = m.descricao || '';
  }

  atualizarCampoIdentificador();
  abrirModal('#modal');
}

// Alterna o campo "Identificador" conforme o método escolhido
function atualizarCampoIdentificador() {
  const metodo = $('#metodo') ? $('#metodo').value : 'anydesk';
  const campo = $('#campoIdentificador');
  const input = $('#anydesk');
  const obrig = $('#obrigatorioIdentificador');
  if (!campo || !input) return;

  if (metodo === 'anydesk') {
    campo.style.display = '';
    if (obrig) obrig.style.display = '';
    input.placeholder = 'Ex: 123 456 789';
  } else {
    // Nos demais métodos o acesso é feito pelo IP — identificador é opcional
    campo.style.display = '';
    if (obrig) obrig.style.display = 'none';
    input.placeholder = 'Opcional para este método (o acesso é feito pelo IP)';
  }
}

function setupModalCadastro() {
  const form = $('#formMaquina');
  const metodoSelect = $('#metodo');

  setupModalClose('#modal', '#modalOverlay', '#btnCloseModal', '#btnCancelar');

  if (metodoSelect) {
    metodoSelect.addEventListener('change', atualizarCampoIdentificador);
  }

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const nome = $('#nome').value.trim();
      const ip = $('#ip').value.trim();
      const anydesk = $('#anydesk').value.trim();
      const metodo = $('#metodo') ? $('#metodo').value : 'anydesk';
      const setor = $('#setor').value.trim();
      const descricao = $('#descricao').value.trim();
      const id = $('#maquinaId').value || Date.now().toString();

      if (!nome || !ip) {
        alert('Preencha os campos obrigatórios: Nome e IP.');
        return;
      }
      if (!validarIP(ip)) {
        alert('IP inválido.');
        return;
      }
      if (metodo === 'anydesk' && !anydesk) {
        alert('Para o método AnyDesk o identificador é obrigatório.\nOu escolha outro método de acesso (usa o IP).');
        return;
      }

      const maquina = { id, nome, ip, anydesk, metodo, setor, descricao };

      let lista = machines;
      const existente = lista.findIndex((m) => m.id === id);
      if (existente >= 0) {
        lista[existente] = maquina;
      } else {
        lista = [...lista, maquina];
      }

      if (API && API.saveMachines) {
        API.saveMachines(lista).then(() => {
          machines = lista;
          render();
          pingTodas();
          fecharModal('#modal');
        });
      } else {
        machines = lista;
        render();
        pingTodas();
        fecharModal('#modal');
      }
    });
  }
}

function editarMaquina(m) {
  abrirModalCadastro(m);
}

function excluirMaquina(id) {
  if (!confirm('Tem certeza que deseja excluir esta máquina?')) return;
  machines = machines.filter((m) => m.id !== id);
  if (API && API.saveMachines) {
    API.saveMachines(machines).then(() => render());
  } else {
    render();
  }
}

// ============================================================================
// IMPORTAÇÃO CSV
// ============================================================================
function setupModalImportacao() {
  const btnImportar = $('#btnImportar');
  const inputCsv = $('#inputCsv');
  const btnConfirmar = $('#btnConfirmarImport');
  const btnCancelar = $('#btnCancelarImport');

  setupModalClose('#modalImportar', '#modalOverlayImportar', '#btnCloseImport', '#btnCancelarImport');

  if (btnImportar) {
    btnImportar.addEventListener('click', (e) => {
      e.stopPropagation();
      inputCsv.value = '';
      inputCsv.click();
    });
  }

  if (inputCsv) {
    inputCsv.addEventListener('change', (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      const leitor = new FileReader();
      leitor.onload = (ev) => {
        try {
          const texto = ev.target.result;
          const linhas = texto.split(/\r\n|\n/).filter((l) => l.trim() !== '');
          if (linhas.length === 0) return;

          const primeira = linhas[0].toLowerCase();
          const temCabecalho = primeira.includes('nome') || primeira.includes('ip') || primeira.includes('anydesk');
          const inicio = temCabecalho ? 1 : 0;
          const resultados = [];

          for (let i = inicio; i < linhas.length; i++) {
            const colunas = [];
            let atual = '';
            let dentroAspas = false;
            for (const ch of linhas[i]) {
              if (ch === '"') dentroAspas = !dentroAspas;
              else if (ch === ',' && !dentroAspas) {
                colunas.push(atual);
                atual = '';
              } else {
                atual += ch;
              }
            }
            colunas.push(atual);

            // Colunas: nome, ip, identificador, setor, descricao[, metodo]
            const [nome, ip, anydesk, setor, descricao, metodoCol] = colunas.map((c) => c.trim());
            const metodoAceito = ['anydesk', 'windows', 'vnc', 'rdp'];
            const metodoNormalizado = (metodoCol || '').toLowerCase();
            const metodo = metodoAceito.includes(metodoNormalizado) ? metodoNormalizado : 'anydesk';
            resultados.push({
              id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
              nome: nome || '',
              ip: ip || '',
              anydesk: anydesk || '',
              setor: setor || '',
              descricao: descricao || '',
              metodo
            });
          }

          // Identificador só é obrigatório para AnyDesk
          const validas = resultados.filter((m) =>
            m.nome && m.ip && validarIP(m.ip) &&
            (m.metodo !== 'anydesk' || (m.anydesk && m.anydesk.trim()))
          );
          const invalidas = resultados.length - validas.length;

          $('#nomeArquivo').textContent = arquivo.name;
          $('#resumoImport').innerHTML = `<strong>${validas.length}</strong> máquina(s) válida(s)` + (invalidas ? ` · ${invalidas} ignorada(s)` : '');
          $('#btnConfirmarImport').disabled = validas.length === 0;

          // Armazenar para confirmação
          window._dadosImportacao = validas;
          window._substituirImport = false;
        } catch (err) {
          alert('Erro ao ler CSV: ' + err.message);
        }
      };
      leitor.readAsText(arquivo, 'UTF-8');
    });
  }

  // Radio substituir
  const radios = $$('input[name="opImport"]');
  radios.forEach((r) => {
    r.addEventListener('change', (e) => {
      window._substituirImport = e.target.value === 'substituir';
    });
  });

  if (btnConfirmar) {
    btnConfirmar.addEventListener('click', async () => {
      const dados = window._dadosImportacao || [];
      if (dados.length === 0) return;
      const substituir = window._substituirImport || false;

      let lista = substituir ? [] : machines;
      const idsExistentes = new Set(lista.map((m) => m.id));
      dados.forEach((m) => {
        if (!idsExistentes.has(m.id)) {
          lista.push(m);
          idsExistentes.add(m.id);
        }
      });

      if (API && API.saveMachines) {
        await API.saveMachines(lista);
      }
      machines = lista;
      render();
      pingTodas();
      fecharModal('#modalImportar');
      window._dadosImportacao = [];
      $('#btnConfirmarImport').disabled = true;
      $('#nomeArquivo').textContent = '—';
      $('#resumoImport').innerHTML = '';
      inputCsv.value = '';
    });
  }

  if (btnCancelar) {
    btnCancelar.addEventListener('click', () => {
      inputCsv.value = '';
      $('#btnConfirmarImport').disabled = true;
      $('#nomeArquivo').textContent = '—';
      $('#resumoImport').innerHTML = '';
      window._dadosImportacao = [];
    });
  }
}

// ============================================================================
// NOTIFICAÇÕES DE INTEGRAÇÕES (Dashboard)
// ============================================================================
async function carregarNotificacoes() {
  if (API && API.getNotifications) {
    try {
      const lista = await API.getNotifications();
      if (Array.isArray(lista)) notificacoes = lista;
    } catch {
      // mantém a lista atual
    }
  }
  renderizarNotificacoes();
}

async function adicionarNotificacao(tipo, titulo, detalhe) {
  const item = {
    tipo: tipo || 'info',
    titulo: titulo || 'Notificação',
    detalhe: detalhe || '',
    tempo: Date.now()
  };
  notificacoes.unshift(item);
  if (notificacoes.length > 100) notificacoes.length = 100;
  renderizarNotificacoes();
  if (API && API.saveNotifications) {
    try {
      await API.saveNotifications(notificacoes);
    } catch {
      // falha na persistência não interrompe a UI
    }
  }
}

function renderizarNotificacoes() {
  const el = $('#listaNotificacoes');
  if (!el) return;

  if (!notificacoes.length) {
    el.innerHTML =
      '<div class="notif-empty">Nenhuma notificação de integração até o momento.<br>' +
      'Resultados de testes do Zabbix e do Grafana aparecerão aqui.</div>';
    return;
  }

  el.innerHTML = notificacoes.map((n) => {
    const icone = n.tipo === 'success' ? '✅' : n.tipo === 'error' ? '❌' : 'ℹ️';
    let hora = '';
    try {
      hora = new Date(n.tempo).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch {
      hora = '';
    }
    return (
      `<div class="notif-item notif-${n.tipo || 'info'}">` +
      `<span class="notif-icon">${icone}</span>` +
      `<div class="notif-body">` +
      `<div class="notif-title">${escapeHtml(n.titulo)}</div>` +
      `<div class="notif-detail">${escapeHtml(n.detalhe)}</div>` +
      `</div>` +
      `<span class="notif-time">${escapeHtml(hora)}</span>` +
      `</div>`
    );
  }).join('');
}

// ============================================================================
// PÁGINA DE INTEGRAÇÕES
// ============================================================================
let config = { zabbix: {}, grafana: {}, mapeamento: {}, intervalo: 30 };

async function carregarConfig() {
  if (API && API.getConfig) {
    try {
      const salva = await API.getConfig();
      if (salva && typeof salva === 'object') {
        config = {
          zabbix: salva.zabbix || {},
          grafana: salva.grafana || {},
          mapeamento: salva.mapeamento || {},
          intervalo: salva.intervalo || 30
        };
      }
    } catch {
      // mantém a configuração atual em caso de erro
    }
  }
}

function preencherCamposConfig() {
  if (!config) config = { zabbix: {}, grafana: {}, mapeamento: {}, intervalo: 30 };
  if (!config.zabbix) config.zabbix = {};
  if (!config.grafana) config.grafana = {};
  const setVal = (sel, v) => { const el = $(sel); if (el) el.value = v; };
  setVal('#cfgZabbixUrl', config.zabbix.url || '');
  setVal('#cfgZabbixUser', config.zabbix.user || '');
  setVal('#cfgZabbixPass', config.zabbix.pass || '');
  setVal('#cfgGrafanaUrl', config.grafana.url || '');
  setVal('#cfgGrafanaKey', config.grafana.apiKey || '');
  setVal('#cfgIntervalo', config.intervalo || 30);
}

function atualizarStatusIntegracoes() {
  const zOk = !!(config.zabbix && config.zabbix.url);
  const gOk = !!(config.grafana && config.grafana.url);

  const sz = $('#statusZabbix');
  if (sz) {
    sz.textContent = zOk ? 'Configurada' : 'Não configurada';
    sz.classList.toggle('ativa', zOk);
  }
  const sg = $('#statusGrafana');
  if (sg) {
    sg.textContent = gOk ? 'Configurada' : 'Não configurada';
    sg.classList.toggle('ativa', gOk);
  }

  // Mapeamento: alguma máquina saindo do ping local?
  const mapa = config.mapeamento || {};
  const usados = new Set(Object.values(mapa).filter((v) => v && v !== 'ping'));
  const sm = $('#statusMapeamento');
  if (sm) {
    if (usados.size > 0) {
      sm.textContent = Array.from(usados).map((u) => String(u).toUpperCase()).join(' · ');
      sm.classList.add('ativa');
    } else {
      sm.textContent = 'Ping local';
      sm.classList.remove('ativa');
    }
  }
}

function mostrarAlerta(sel, tipo, texto) {
  const el = $(sel);
  if (!el) return;
  el.hidden = false;
  el.className = 'integra-alert ' + (tipo || 'info');
  el.textContent = texto;
}

function limparAlerta(sel) {
  const el = $(sel);
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}

async function carregarPaginaIntegracoes() {
  await carregarConfig();
  preencherCamposConfig();
  atualizarStatusIntegracoes();
  renderizarMapeamento();
}

// Lista de mapeamento de status por máquina
function renderizarMapeamento() {
  const el = $('#listaMapeamento');
  if (!el) return;

  const lista = machines || [];
  if (lista.length === 0) {
    el.innerHTML = '<div class="item">Nenhuma máquina cadastrada ainda.</div>';
    return;
  }

  const mapa = config.mapeamento || {};
  const fontes = [
    { v: 'ping', t: 'Ping local' },
    { v: 'zabbix', t: 'Zabbix' },
    { v: 'grafana', t: 'Grafana' }
  ];

  el.innerHTML = lista.map((m) => {
    const atual = mapa[m.id] || 'ping';
    const opcoes = fontes.map((f) =>
      `<option value="${f.v}" ${f.v === atual ? 'selected' : ''}>${f.t}</option>`
    ).join('');
    return (
      `<div class="mapa-linha">` +
      `<span class="nome" title="${escapeHtml(m.nome)}">${escapeHtml(m.nome || 'Sem nome')}</span>` +
      `<select data-id="${escapeHtml(m.id || '')}" class="mapa-select">${opcoes}</select>` +
      `</div>`
    );
  }).join('');

  el.querySelectorAll('.mapa-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      if (!config.mapeamento) config.mapeamento = {};
      config.mapeamento[sel.dataset.id] = sel.value;
      atualizarStatusIntegracoes();
    });
  });
}

function setupPaginaIntegracoes() {
  // ---- Salvar configurações ----
  const btnSalvar = $('#btnSalvarConfig');
  if (btnSalvar) {
    btnSalvar.addEventListener('click', async () => {
      config.zabbix = {
        url: ($('#cfgZabbixUrl') ? $('#cfgZabbixUrl').value.trim() : ''),
        user: ($('#cfgZabbixUser') ? $('#cfgZabbixUser').value.trim() : ''),
        pass: ($('#cfgZabbixPass') ? $('#cfgZabbixPass').value.trim() : '')
      };
      config.grafana = {
        url: ($('#cfgGrafanaUrl') ? $('#cfgGrafanaUrl').value.trim() : ''),
        apiKey: ($('#cfgGrafanaKey') ? $('#cfgGrafanaKey').value.trim() : '')
      };
      config.intervalo = parseInt($('#cfgIntervalo') ? $('#cfgIntervalo').value : '30', 10) || 30;

      if (API && API.saveConfig) {
        try {
          await API.saveConfig(config);
        } catch (err) {
          mostrarAlerta('#alertZabbix', 'erro', 'Erro ao salvar: ' + (err && err.message ? err.message : err));
          return;
        }
      }
      atualizarStatusIntegracoes();
      const msg = $('#msgConfigSalva');
      if (msg) {
        msg.textContent = '✅ Configurações salvas!';
        setTimeout(() => { msg.textContent = ''; }, 4000);
      }
    });
  }

  // ---- Testar Zabbix ----
  const btnTestZabbix = $('#btnTestZabbix');
  if (btnTestZabbix) {
    btnTestZabbix.addEventListener('click', async () => {
      if (!API || !API.testZabbix) return;
      btnTestZabbix.disabled = true;
      mostrarAlerta('#alertZabbix', 'info', 'Testando conexão com o Zabbix...');
      try {
        const r = await API.testZabbix({
          url: $('#cfgZabbixUrl').value.trim(),
          user: $('#cfgZabbixUser').value.trim(),
          password: $('#cfgZabbixPass').value.trim()
        });
        if (r && r.ok) {
          mostrarAlerta('#alertZabbix', 'ok', '✅ Conexão com o Zabbix realizada com sucesso!');
          await adicionarNotificacao('success', 'Zabbix: conexão OK', $('#cfgZabbixUrl').value.trim() || 'Sem URL');
          atualizarStatusIntegracoes();
        } else {
          const erro = (r && r.error) || 'desconhecido';
          mostrarAlerta('#alertZabbix', 'erro', '❌ Erro ao conectar: ' + erro);
          await adicionarNotificacao('error', 'Zabbix: falha na conexão', erro);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        mostrarAlerta('#alertZabbix', 'erro', '❌ Erro ao conectar: ' + msg);
        await adicionarNotificacao('error', 'Zabbix: falha na conexão', msg);
      } finally {
        btnTestZabbix.disabled = false;
      }
    });
  }

  // ---- Listar hosts Zabbix ----
  const btnListHosts = $('#btnListHostsZabbix');
  if (btnListHosts) {
    btnListHosts.addEventListener('click', async () => {
      if (!API || !API.zabbixHosts) return;
      btnListHosts.disabled = true;
      mostrarAlerta('#alertZabbix', 'info', 'Consultando hosts do Zabbix...');
      try {
        const r = await API.zabbixHosts({
          url: $('#cfgZabbixUrl').value.trim(),
          user: $('#cfgZabbixUser').value.trim(),
          password: $('#cfgZabbixPass').value.trim()
        });
        const listaEl = $('#listaHostsZabbix');
        if (r && r.ok) {
          const hosts = r.hosts || [];
          if (listaEl) {
            listaEl.hidden = false;
            listaEl.innerHTML = hosts.length
              ? hosts.map((h) =>
                  `<div class="item"><strong>${escapeHtml(h.name)}</strong> (${escapeHtml(h.hostid)})<br>` +
                  `IP: ${escapeHtml((h.interfaces && h.interfaces[0] && h.interfaces[0].ip) || '—')}</div>`
                ).join('')
              : '<div class="item">Nenhum host encontrado.</div>';
          }
          mostrarAlerta('#alertZabbix', 'ok', `✅ ${hosts.length} host(s) encontrado(s).`);
          await adicionarNotificacao('success', 'Zabbix: hosts listados', hosts.length + ' host(s)');
        } else {
          const erro = (r && r.error) || 'desconhecido';
          mostrarAlerta('#alertZabbix', 'erro', '❌ Erro: ' + erro);
          await adicionarNotificacao('error', 'Zabbix: falha ao listar hosts', erro);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        mostrarAlerta('#alertZabbix', 'erro', '❌ Erro: ' + msg);
        await adicionarNotificacao('error', 'Zabbix: falha ao listar hosts', msg);
      } finally {
        btnListHosts.disabled = false;
      }
    });
  }

  // ---- Testar Grafana ----
  const btnTestGrafana = $('#btnTestGrafana');
  if (btnTestGrafana) {
    btnTestGrafana.addEventListener('click', async () => {
      if (!API || !API.testGrafana) return;
      btnTestGrafana.disabled = true;
      mostrarAlerta('#alertGrafana', 'info', 'Testando conexão com o Grafana...');
      try {
        const r = await API.testGrafana({
          url: $('#cfgGrafanaUrl').value.trim(),
          apiKey: $('#cfgGrafanaKey').value.trim()
        });
        if (r && r.ok) {
          mostrarAlerta('#alertGrafana', 'ok', '✅ Conexão com o Grafana realizada com sucesso!');
          await adicionarNotificacao('success', 'Grafana: conexão OK', $('#cfgGrafanaUrl').value.trim() || 'Sem URL');
          atualizarStatusIntegracoes();
        } else {
          const erro = (r && r.error) || 'desconhecido';
          mostrarAlerta('#alertGrafana', 'erro', '❌ Erro ao conectar: ' + erro);
          await adicionarNotificacao('error', 'Grafana: falha na conexão', erro);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        mostrarAlerta('#alertGrafana', 'erro', '❌ Erro ao conectar: ' + msg);
        await adicionarNotificacao('error', 'Grafana: falha na conexão', msg);
      } finally {
        btnTestGrafana.disabled = false;
      }
    });
  }

  // ---- Listar dashboards Grafana ----
  const btnListDash = $('#btnListDashboardsGrafana');
  if (btnListDash) {
    btnListDash.addEventListener('click', async () => {
      if (!API || !API.grafanaDashboards) return;
      btnListDash.disabled = true;
      mostrarAlerta('#alertGrafana', 'info', 'Consultando dashboards do Grafana...');
      try {
        const r = await API.grafanaDashboards({
          url: $('#cfgGrafanaUrl').value.trim(),
          apiKey: $('#cfgGrafanaKey').value.trim()
        });
        const listaEl = $('#listaDashboardsGrafana');
        if (r && r.ok) {
          const dashes = r.dashboards || [];
          if (listaEl) {
            listaEl.hidden = false;
            listaEl.innerHTML = dashes.length
              ? dashes.map((d) => `<div class="item"><strong>${escapeHtml(d.title)}</strong></div>`).join('')
              : '<div class="item">Nenhum dashboard encontrado.</div>';
          }
          mostrarAlerta('#alertGrafana', 'ok', `✅ ${dashes.length} dashboard(s) encontrado(s).`);
          await adicionarNotificacao('success', 'Grafana: dashboards listados', dashes.length + ' dashboard(s)');
        } else {
          const erro = (r && r.error) || 'desconhecido';
          mostrarAlerta('#alertGrafana', 'erro', '❌ Erro: ' + erro);
          await adicionarNotificacao('error', 'Grafana: falha ao listar dashboards', erro);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        mostrarAlerta('#alertGrafana', 'erro', '❌ Erro: ' + msg);
        await adicionarNotificacao('error', 'Grafana: falha ao listar dashboards', msg);
      } finally {
        btnListDash.disabled = false;
      }
    });
  }

  // ---- Limpar notificações (dashboard) ----
  const btnLimpar = $('#btnLimparNotif');
  if (btnLimpar) {
    btnLimpar.addEventListener('click', async () => {
      notificacoes = [];
      renderizarNotificacoes();
      if (API && API.saveNotifications) {
        try {
          await API.saveNotifications([]);
        } catch {
          // ignora erro de persistência
        }
      }
    });
  }
}

// ============================================================================
// PÁGINA LGPD (sem exclusão de dados)
// ============================================================================
async function carregarPaginaLgpd() {
  const el = $('#listaAuditoria');
  if (!el) return;

  if (API && API.getAudit) {
    try {
      const dados = await API.getAudit();
      let linhas = [];

      if (Array.isArray(dados)) {
        // Desktop: [{ timestamp, usuario, acao, detalhe }] / Web: [{ data, acao, detalhe }]
        linhas = dados.map((l) => {
          const quando = l.timestamp || l.data || '';
          const quem = l.usuario || 'web';
          const acao = l.acao || '';
          const detalhe = l.detalhe || '';
          return `${quando} | ${quem} | ${acao} | ${detalhe}`;
        });
      } else if (typeof dados === 'string') {
        linhas = dados.split(/\r?\n/);
      }

      linhas = linhas.filter((l) => l.trim() !== '').slice(-60).reverse();
      el.innerHTML = linhas.length
        ? linhas.map((l) => `<div class="linha">${escapeHtml(l)}</div>`).join('')
        : '<div class="linha">Nenhuma ação registrada ainda.</div>';
      return;
    } catch {
      // cai para a mensagem abaixo
    }
  }
  el.innerHTML = '<div class="linha">Log de auditoria indisponível nesta versão.</div>';
}

function setupPaginaLgpd() {
  // Exportar dados (JSON)
  const btnExportar = $('#btnExportarDados');
  if (btnExportar) {
    btnExportar.addEventListener('click', async () => {
      if (API && API.exportMachines) {
        const dados = await API.exportMachines();
        const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'maquinas_export.json';
        a.click();
      }
    });
  }

  // Exportar auditoria (TXT)
  const btnExportarAud = $('#btnExportarAuditoria');
  if (btnExportarAud) {
    btnExportarAud.addEventListener('click', async () => {
      if (API && API.exportAudit) {
        const texto = await API.exportAudit();
        const blob = new Blob([texto], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'auditoria.txt';
        a.click();
      }
    });
  }
}

// ============================================================================
// INICIALIZAÇÃO (chamada apenas uma vez)
// ============================================================================
let inicializado = false;

function start() {
  if (inicializado) return;
  inicializado = true;

  aguardarAPI(() => {
    setupModalCadastro();
    setupModalImportacao();
    setupPaginaIntegracoes();
    setupPaginaLgpd();

    // Termo LGPD: mostra apenas na primeira vez; depois entra direto no dashboard
    verificarConsentimento();
  });
}

document.addEventListener('DOMContentLoaded', start);
