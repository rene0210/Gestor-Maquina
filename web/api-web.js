/* ============================================================================
   GERENCIADOR DE MÁQUINAS - API WEB (hospedagem)
   Substitui o electronAPI do Electron para funcionar em navegador.
   Dados armazenados em localStorage (mesma estrutura lógica do desktop).
   ============================================================================ */
(function () {
  'use strict';

  // Marca que está rodando na web (usado pelo renderer para ajustes)
  window.__WEB__ = true;

  // ----------------------------------------------------------------------------
  // Persistência (localStorage)
  // ----------------------------------------------------------------------------
  const CHAVES = {
    machines: 'gm_machines',
    config: 'gm_config',
    consent: 'gm_consent',
    audit: 'gm_audit',
    notificacoes: 'gm_notificacoes'
  };

  function lerJSON(chave, padrao) {
    try {
      const bruto = localStorage.getItem(chave);
      if (bruto === null || bruto === undefined || bruto === '') return padrao;
      return JSON.parse(bruto);
    } catch {
      return padrao;
    }
  }

  function gravarJSON(chave, valor) {
    try {
      localStorage.setItem(chave, JSON.stringify(valoresSanitizados(valor)));
      return true;
    } catch (e) {
      console.error('Falha ao gravar no localStorage:', e);
      return false;
    }
  }

  // Remove funções/ciclos antes de serializar
  function valoresSanitizados(v) {
    return JSON.parse(JSON.stringify(v === undefined ? null : v));
  }

  function auditar(acao, detalhe) {
    const log = lerJSON(CHAVES.audit, []);
    log.push({
      data: new Date().toISOString(),
      usuario: 'web',
      acao: acao,
      detalhe: detalhe
    });
    // Mantém apenas os últimos 500 registros
    while (log.length > 500) log.shift();
    gravarJSON(CHAVES.audit, log);
  }

  // ----------------------------------------------------------------------------
  // Validações (espelham o main.js do desktop)
  // ----------------------------------------------------------------------------
  function validarIP(ip) {
    if (!ip) return false;
    const m = String(ip).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return false;
    for (let i = 1; i <= 4; i++) {
      const oct = parseInt(m[i], 10);
      if (oct < 0 || oct > 255) return false;
    }
    return true;
  }

  const METODOS = ['anydesk', 'windows', 'vnc', 'rdp'];

  function validarMaquina(m) {
    const erros = [];
    const metodo = m.metodo || 'anydesk';
    if (!m.nome || String(m.nome).trim().length < 1) erros.push('Nome é obrigatório');
    if (m.nome && m.nome.length > 100) erros.push('Nome muito longo (máx. 100)');
    if (!m.ip || !validarIP(m.ip)) erros.push('IP inválido');
    if (!METODOS.includes(metodo)) erros.push('Método de acesso inválido');
    if (metodo === 'anydesk' && (!m.anydesk || !String(m.anydesk).trim())) {
      erros.push('Identificador AnyDesk é obrigatório');
    }
    if (m.anydesk && m.anydesk.length > 100) erros.push('Identificador muito longo');
    if (m.setor && m.setor.length > 100) erros.push('Setor muito longo');
    if (m.descricao && m.descricao.length > 500) erros.push('Descrição muito longa');
    return erros;
  }

  // ----------------------------------------------------------------------------
  // Acesso remoto no navegador
  // ----------------------------------------------------------------------------
  function abrirProtocolo(url) {
    // Abre o protocolo registrado no sistema (AnyDesk, VNC, etc.)
    window.location.href = url;
  }

  async function copiarParaAreaTransferencia(texto) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
        return true;
      }
    } catch {
      // ignora - fallback abaixo
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function abrirRemotoWeb(dados) {
    if (typeof dados === 'string') {
      dados = { metodo: 'anydesk', identificador: dados, ip: '' };
    }
    if (!dados || typeof dados !== 'object') {
      return { ok: false, error: 'Parâmetros inválidos' };
    }

    const metodo = METODOS.includes(dados.metodo) ? dados.metodo : 'anydesk';
    const ip = String(dados.ip || '').trim();
    const identificador = String(dados.identificador || '').trim();

    if (metodo === 'anydesk') {
      const seguro = identificador.replace(/[^a-zA-Z0-9\s\.]/g, '').trim();
      if (!seguro) return { ok: false, error: 'Identificador AnyDesk vazio ou inválido' };
      auditar('REMOTE_ACCESS', `AnyDesk (web): ${seguro}`);
      abrirProtocolo('anydesk://' + encodeURIComponent(seguro));
      return { ok: true, metodo };
    }

    if (!validarIP(ip)) {
      return { ok: false, error: 'Endereço IP inválido para este método' };
    }

    if (metodo === 'vnc') {
      auditar('REMOTE_ACCESS', `VNC (web): ${ip}`);
      abrirProtocolo('vnc://' + ip);
      return { ok: true, metodo };
    }

    // Assistência Remota (Windows) e RDP: o navegador NÃO pode executar
    // programas locais — copia o comando e mostra instruções.
    const comando = metodo === 'windows'
      ? 'msra /offerra ' + ip
      : 'mstsc /v:' + ip;

    auditar('REMOTE_ACCESS', `${metodo} (web, comando copiado): ${comando}`);
    const copiado = await copiarParaAreaTransferencia(comando);

    alert(
      'O navegador não pode abrir este programa diretamente.\n\n' +
      'Comando ' + (copiado ? 'copiado para a área de transferência' : 'para copiar manualmente') + ':\n\n' +
      comando + '\n\n' +
      'Cole no menu Executar (Win + R) desta máquina para conectar a ' + ip + '.'
    );
    return { ok: true, metodo };
  }

  // ----------------------------------------------------------------------------
  // Integrações Zabbix / Grafana (via fetch - pode depender de CORS no servidor)
  // ----------------------------------------------------------------------------
  function erroAmigavel(err, contexto) {
    const msg = (err && err.message) || String(err || 'desconhecido');
    if (/Failed to fetch|NetworkError|Load failed|CORS/i.test(msg)) {
      return contexto + ': bloqueio de CORS/rede. Libere o acesso no servidor ' +
        '(Zabbix: frontend.tls, ou proxy reverso com cabeçalhos CORS).';
    }
    return contexto + ': ' + msg;
  }

  async function chamarZabbix(url, metodoRpc, params, token) {
    const base = String(url || '').trim().replace(/\/+$/, '');
    const resposta = await fetch(base + '/api_jsonrpc.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json-rpc' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: metodoRpc,
        params: params,
        id: Date.now(),
        auth: token || undefined
      })
    });
    if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
    const json = await resposta.json();
    if (json.error) throw new Error(json.error.message || 'Erro Zabbix');
    return json.result;
  }

  async function chamarGrafana(url, caminho, apiKey) {
    const base = String(url || '').trim().replace(/\/+$/, '');
    const resposta = await fetch(base + caminho, {
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Accept': 'application/json'
      }
    });
    if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
    return resposta.json();
  }

  // ----------------------------------------------------------------------------
  // API exposta (mesma superfície do preload.js do Electron)
  // ----------------------------------------------------------------------------
  window.electronAPI = {

    // ---- Máquinas ----
    getMachines: async function () {
      return lerJSON(CHAVES.machines, []);
    },

    saveMachines: async function (machines) {
      if (!Array.isArray(machines)) throw new Error('Dados inválidos');
      for (const m of machines) {
        const erros = validarMaquina(m);
        if (erros.length > 0) throw new Error(erros.join('; '));
      }
      if (!gravarJSON(CHAVES.machines, machines)) {
        throw new Error('Não foi possível salvar (armazenamento indisponível)');
      }
      auditar('WRITE', 'Salvou ' + machines.length + ' máquina(s)');
      return { ok: true };
    },

    exportMachines: async function () {
      auditar('EXPORT', 'Exportação de dados solicitada');
      return lerJSON(CHAVES.machines, []);
    },

    // ---- Notificações de integrações (dashboard) ----
    getNotifications: async function () {
      const lista = lerJSON(CHAVES.notificacoes, []);
      return Array.isArray(lista) ? lista : [];
    },

    saveNotifications: async function (lista) {
      if (!Array.isArray(lista)) throw new Error('Dados inválidos');
      // Mantém apenas os últimos 100 registros
      gravarJSON(CHAVES.notificacoes, lista.slice(0, 100));
      return { ok: true };
    },

    // ---- Acesso remoto ----
    openRemote: abrirRemotoWeb,
    openRemoteLegacy: function (id) {
      return abrirRemotoWeb({ metodo: 'anydesk', identificador: id, ip: '' });
    },

    // ---- Ping (indisponível no navegador) ----
    pingMachine: async function () {
      return null; // renderer exibe "Não verificado"
    },

    // ---- Configurações ----
    getConfig: async function () {
      return lerJSON(CHAVES.config, {});
    },

    saveConfig: async function (cfg) {
      if (!cfg || typeof cfg !== 'object') throw new Error('Configuração inválida');
      gravarJSON(CHAVES.config, cfg);
      auditar('WRITE', 'Configurações de integração salvas');
      return { ok: true };
    },

    // ---- Integrações ----
    testZabbix: async function (dados) {
      try {
        auditar('INTEGRATION_TEST', 'Teste de conexão Zabbix');
        const token = await chamarZabbix(dados.url, 'user.login', {
          user: dados.user,
          password: dados.password
        });
        await chamarZabbix(dados.url, 'host.get', {
          output: ['hostid', 'name', 'status'],
          limit: 5
        }, token);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: erroAmigavel(err, 'Zabbix') };
      }
    },

    zabbixHosts: async function (dados) {
      try {
        const token = await chamarZabbix(dados.url, 'user.login', {
          user: dados.user,
          password: dados.password
        });
        const hosts = await chamarZabbix(dados.url, 'host.get', {
          output: ['hostid', 'name', 'status'],
          selectInterfaces: ['ip'],
          limit: 100
        }, token);
        return { ok: true, hosts: hosts || [] };
      } catch (err) {
        return { ok: false, error: erroAmigavel(err, 'Zabbix') };
      }
    },

    zabbixStatus: async function () {
      return { ok: false, error: 'Consulta de status indisponível na versão web' };
    },

    testGrafana: async function (dados) {
      try {
        auditar('INTEGRATION_TEST', 'Teste de conexão Grafana');
        await chamarGrafana(dados.url, '/api/org', dados.apiKey);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: erroAmigavel(err, 'Grafana') };
      }
    },

    grafanaDashboards: async function (dados) {
      try {
        const lista = await chamarGrafana(dados.url, '/api/dashboards/search', dados.apiKey);
        return {
          ok: true,
          dashboards: (lista || []).map(function (d) {
            return { title: d.title, uid: d.uid, url: d.url };
          })
        };
      } catch (err) {
        return { ok: false, error: erroAmigavel(err, 'Grafana') };
      }
    },

    // ---- Consentimento LGPD ----
    getConsent: async function () {
      return lerJSON(CHAVES.consent, { lgpd: false, termos: false, data: null });
    },

    saveConsent: async function (consentimento) {
      const registro = Object.assign({}, consentimento || {});
      registro.data = new Date().toISOString();
      gravarJSON(CHAVES.consent, registro);
      auditar('CONSENT', 'Consentimento LGPD gravado');
      return { ok: true };
    },

    // ---- Auditoria ----
    getAudit: async function () {
      return lerJSON(CHAVES.audit, []);
    },

    exportAudit: async function () {
      const log = lerJSON(CHAVES.audit, []);
      return log.map(function (l) {
        return (l.data || '') + ' | ' + (l.usuario || 'web') + ' | ' +
               (l.acao || '') + ' | ' + (l.detalhe || '');
      }).join('\n');
    }
  };
})();
