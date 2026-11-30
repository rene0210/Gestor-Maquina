const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');
const util = require('util');
const crypto = require('crypto');

const execPromise = util.promisify(exec);

const DATA_FILE = path.join(app.getPath('userData'), 'machines.json');
const CONFIG_FILE = path.join(app.getPath('userData'), 'config.json');
const AUDIT_FILE = path.join(app.getPath('userData'), 'audit.log');
const CONSENT_FILE = path.join(app.getPath('userData'), 'consent.json');
const NOTIF_FILE = path.join(app.getPath('userData'), 'notifications.json');

// ---------- Utilitários de criptografia ----------
// Chave derivada do caminho de dados do usuário + nome do app (único por instalação)
function getEncryptionKey() {
  const material = app.getPath('userData') + '|Gerenciador de Máquinas|v1.0.0';
  return crypto.createHash('sha256').update(material).digest();
}

function encryptText(text) {
  if (!text) return text;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decryptText(encrypted) {
  if (!encrypted) return encrypted;
  try {
    const parts = encrypted.split(':');
    if (parts.length !== 2) return encrypted; // não está criptografado
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(parts[1], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return encrypted;
  }
}

// ---------- Leitura / escrita de arquivos ----------
function readJsonFile(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const data = fs.readFileSync(file, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    return fallback;
  }
}

function writeJsonFile(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function readMachines() {
  return readJsonFile(DATA_FILE, []);
}

function writeMachines(machines) {
  writeJsonFile(DATA_FILE, machines);
}

function readConfig() {
  const config = readJsonFile(CONFIG_FILE, {});
  // Descriptografa campos sensíveis antes de entregar ao renderer
  if (config.zabbix && config.zabbix.pass) {
    config.zabbix.pass = decryptText(config.zabbix.pass);
  }
  if (config.grafana && config.grafana.apiKey) {
    config.grafana.apiKey = decryptText(config.grafana.apiKey);
  }
  return config;
}

function writeConfig(config) {
  // Criptografa campos sensíveis antes de salvar
  const paraSalvar = { ...config };
  if (paraSalvar.zabbix && paraSalvar.zabbix.pass) {
    paraSalvar.zabbix.pass = encryptText(paraSalvar.zabbix.pass);
  }
  if (paraSalvar.grafana && paraSalvar.grafana.apiKey) {
    paraSalvar.grafana.apiKey = encryptText(paraSalvar.grafana.apiKey);
  }
  writeJsonFile(CONFIG_FILE, paraSalvar);
}

function appendAudit(acao, detalhe, usuario = 'sistema') {
  const timestamp = new Date().toISOString();
  const linha = `${timestamp} | ${usuario} | ${acao} | ${detalhe}\n`;
  try {
    fs.appendFileSync(AUDIT_FILE, linha, 'utf8');
  } catch {
    // ignora falha de log
  }
}

function lerConsentimento() {
  return readJsonFile(CONSENT_FILE, { lgpd: false, termos: false, data: null });
}

function gravarConsentimento(consentimento) {
  consentimento.data = new Date().toISOString();
  writeJsonFile(CONSENT_FILE, consentimento);
}

// ---------- Validações ----------
function validarIP(ip) {
  if (!ip || typeof ip !== 'string') return false;
  // IPv4 simples
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const m = ip.match(ipv4);
  if (!m) return false;
  for (let i = 1; i <= 4; i++) {
    const octeto = parseInt(m[i], 10);
    if (octeto < 0 || octeto > 255) return false;
  }
  return true;
}

// Métodos de acesso remoto suportados
const METODOS_ACESSO = ['anydesk', 'windows', 'vnc', 'rdp'];
const NOMES_METODO = {
  anydesk: 'AnyDesk',
  windows: 'Assistência Remota do Windows',
  vnc: 'VNC',
  rdp: 'Área de Trabalho Remota (RDP)'
};

function validarMaquina(m) {
  const erros = [];
  const metodo = m.metodo || 'anydesk';
  if (!m.nome || m.nome.trim().length < 1) erros.push('Nome é obrigatório');
  if (m.nome && m.nome.length > 100) erros.push('Nome muito longo (máx. 100)');
  if (!m.ip || !validarIP(m.ip)) erros.push('IP inválido');
  if (!METODOS_ACESSO.includes(metodo)) erros.push('Método de acesso inválido');
  // Identificador só é obrigatório para AnyDesk (os demais usam o IP)
  if (metodo === 'anydesk') {
    if (!m.anydesk || m.anydesk.trim().length < 1) erros.push('Identificador AnyDesk é obrigatório');
  }
  if (m.anydesk && m.anydesk.length > 100) erros.push('Identificador muito longo');
  if (m.setor && m.setor.length > 100) erros.push('Setor muito longo');
  if (m.descricao && m.descricao.length > 500) erros.push('Descrição muito longa');
  return erros;
}

// ---------- Janela principal ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 1150,
    height: 760,
    minWidth: 850,
    minHeight: 550,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: process.env.NODE_ENV === 'development' // desativa DevTools em produção
    }
  });

  win.loadFile(path.join(__dirname, '..', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ---------- IPC: Máquinas ----------
ipcMain.handle('machines:get', () => {
  appendAudit('READ', 'Listagem de máquinas solicitada');
  return readMachines();
});

ipcMain.handle('machines:save', async (event, machines) => {
  if (!Array.isArray(machines)) {
    throw new Error('Dados inválidos');
  }
  for (const m of machines) {
    const erros = validarMaquina(m);
    if (erros.length > 0) {
      throw new Error(erros.join('; '));
    }
  }
  writeMachines(machines);
  appendAudit('WRITE', `Salvou ${machines.length} máquina(s)`);
  return { ok: true };
});

ipcMain.handle('machines:exportar', () => {
  const maquinas = readMachines();
  appendAudit('EXPORT', 'Exportação de dados solicitada');
  return maquinas;
});

// ---------- IPC: Notificações de integrações (dashboard) ----------
ipcMain.handle('notifications:get', () => {
  const lista = readJsonFile(NOTIF_FILE, []);
  return Array.isArray(lista) ? lista : [];
});

ipcMain.handle('notifications:save', (event, lista) => {
  if (!Array.isArray(lista)) throw new Error('Dados inválidos');
  // Mantém apenas os últimos 100 registros
  const limpa = lista.slice(0, 100);
  writeJsonFile(NOTIF_FILE, limpa);
  return { ok: true };
});

// ---------- IPC: Acesso remoto ----------
// Lança um programa do Windows sem bloquear (fire-and-forget)
function lancarPrograma(comando, args) {
  return new Promise((resolve, reject) => {
    const filho = spawn(comando, args, { detached: true, stdio: 'ignore', windowsHide: false });
    filho.on('error', (err) => reject(err));
    filho.on('spawn', () => {
      filho.unref();
      resolve();
    });
  });
}

function mapearErroPrograma(metodo, err) {
  if (err && err.code === 'ENOENT') {
    if (metodo === 'windows') return 'Assistência Remota do Windows (msra.exe) não encontrada neste sistema.';
    if (metodo === 'rdp') return 'Conexão de Área de Trabalho Remota (mstsc.exe) não encontrada.';
    if (metodo === 'vnc') return 'Cliente VNC não encontrado. Instale um visualizador VNC (ex.: TightVNC, UltraVNC, RealVNC) e tente novamente.';
    return 'Programa não encontrado.';
  }
  return (err && err.message) || 'Erro desconhecido';
}

/**
 * Abre acesso remoto pela máquina.
 * dados: { metodo: 'anydesk'|'windows'|'vnc'|'rdp', ip: string, identificador: string }
 * Compatível também com a forma antiga: string (ID AnyDesk).
 */
ipcMain.handle('machine:open-remote', async (event, dados) => {
  // Compatibilidade: chamada antiga passava apenas o ID do AnyDesk
  if (typeof dados === 'string') {
    dados = { metodo: 'anydesk', identificador: dados, ip: '' };
  }
  if (!dados || typeof dados !== 'object') {
    return { ok: false, error: 'Parâmetros inválidos' };
  }

  const metodo = METODOS_ACESSO.includes(dados.metodo) ? dados.metodo : 'anydesk';
  const ip = String(dados.ip || '').trim();
  const identificador = String(dados.identificador || '').trim();
  const nome = NOMES_METODO[metodo];

  // Validações por método
  if (metodo === 'anydesk') {
    const seguro = identificador.replace(/[^a-zA-Z0-9\s\.]/g, '').trim();
    if (!seguro) return { ok: false, error: 'Identificador AnyDesk vazio ou inválido' };
    try {
      appendAudit('REMOTE_ACCESS', `AnyDesk: abrindo "${seguro}"`);
      await shell.openExternal(`anydesk://${encodeURIComponent(seguro)}`);
      return { ok: true, metodo };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // Windows / VNC / RDP dependem de IP válido
  if (!validarIP(ip)) {
    return { ok: false, error: `IP inválido para abrir via ${nome}` };
  }

  try {
    if (metodo === 'windows') {
      // Assistência Remota do Windows: msra.exe /offerra <ip>
      appendAudit('REMOTE_ACCESS', `Assistência Remota (msra): ${ip}`);
      await lancarPrograma('msra.exe', ['/offerra', ip]);
      return { ok: true, metodo };
    }

    if (metodo === 'rdp') {
      // Área de Trabalho Remota: mstsc /v:<ip>
      appendAudit('REMOTE_ACCESS', `Área de Trabalho Remota (mstsc): ${ip}`);
      await lancarPrograma('mstsc.exe', ['/v:' + ip]);
      return { ok: true, metodo };
    }

    if (metodo === 'vnc') {
      // VNC: tenta primeiro o protocolo vnc:// (abre o visualizador padrão registrado)
      appendAudit('REMOTE_ACCESS', `VNC: ${ip}`);
      try {
        await shell.openExternal(`vnc://${ip}`);
        return { ok: true, metodo };
      } catch {
        // Sem protocolo registrado: tenta clientes comuns na linha de comando
        const clientes = [
          { cmd: 'vncviewer.exe', args: [ip] },
          { cmd: 'tvnviewer.exe', args: [ip] },
          { cmd: 'winvnc.exe', args: ['-connect', ip] }
        ];
        let ultimoErro = null;
        for (const c of clientes) {
          try {
            await lancarPrograma(c.cmd, c.args);
            return { ok: true, metodo };
          } catch (err) {
            ultimoErro = err;
          }
        }
        throw ultimoErro || new Error('Cliente VNC não encontrado');
      }
    }

    return { ok: false, error: 'Método de acesso desconhecido' };
  } catch (err) {
    const msg = mapearErroPrograma(metodo, err);
    appendAudit('REMOTE_ACCESS_FAIL', `${nome} (${ip || identificador}): ${msg}`);
    return { ok: false, error: msg };
  }
});

// Compatibilidade com o canal antigo
ipcMain.handle('machine:open-anydesk', async (event, anydeskId) => {
  if (!anydeskId || typeof anydeskId !== 'string') {
    return { ok: false, error: 'Identificador inválido' };
  }
  const seguro = String(anydeskId).replace(/[^a-zA-Z0-9\s\.]/g, '').trim();
  if (!seguro) {
    return { ok: false, error: 'Identificador vazio após sanitização' };
  }
  try {
    appendAudit('REMOTE_ACCESS', `Tentativa de abrir acesso remoto: ${seguro}`);
    const url = `anydesk://${encodeURIComponent(seguro)}`;
    await shell.openExternal(url);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---------- IPC: Ping ----------
ipcMain.handle('machine:ping', async (event, ip) => {
  if (!validarIP(ip)) {
    return false;
  }
  try {
    await execPromise(`ping -n 1 -w 1500 ${ip}`, { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
});

// ---------- IPC: Configurações (Zabbix / Grafana) ----------
ipcMain.handle('config:get', () => {
  appendAudit('READ', 'Configurações de integração solicitadas');
  return readConfig();
});

ipcMain.handle('config:save', async (event, config) => {
  if (!config || typeof config !== 'object') {
    throw new Error('Configuração inválida');
  }
  writeConfig(config);
  appendAudit('WRITE', 'Configurações de integração salvas');
  return { ok: true };
});

ipcMain.handle('integra:test-zabbix', async (event, { url, user, password }) => {
  appendAudit('INTEGRATION_TEST', 'Teste de conexão Zabbix');
  // implementação simplificada (mantida do anterior)
  try {
    const https = require('https');
    const http = require('http');
    const requestJson = (urlStr, options = {}) => {
      return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;
        const opts = {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          timeout: 10000,
          rejectUnauthorized: false
        };
        const req = lib.request(opts, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
            catch { resolve({ status: res.statusCode, body: data }); }
          });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        if (options.body) req.write(JSON.stringify(options.body));
        req.end();
      });
    };
    const loginUrl = url.endsWith('/') ? url + 'api_jsonrpc.php' : url + '/api_jsonrpc.php';
    const resp = await requestJson(loginUrl, {
      method: 'POST',
      body: { jsonrpc: '2.0', method: 'user.login', params: { user, password }, id: 1 }
    });
    if (resp.status !== 200 || resp.body.error) {
      return { ok: false, error: resp.body.error?.message || `HTTP ${resp.status}` };
    }
    const token = resp.body.result;
    const hostsResp = await requestJson(loginUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: { jsonrpc: '2.0', method: 'host.get', params: { output: ['hostid', 'name', 'status'], limit: 5 }, id: 2, auth: token }
    });
    if (hostsResp.body.error) {
      return { ok: false, error: hostsResp.body.error.message };
    }
    return { ok: true, hosts: hostsResp.body.result || [] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('integra:zabbix-hosts', async (event, { url, user, password }) => {
  appendAudit('INTEGRATION_READ', 'Listagem de hosts Zabbix');
  // reutiliza lógica acima simplificada
  try {
    const https = require('https');
    const http = require('http');
    const requestJson = (urlStr, options = {}) => {
      return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;
        const opts = {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          timeout: 10000,
          rejectUnauthorized: false
        };
        const req = lib.request(opts, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
            catch { resolve({ status: res.statusCode, body: data }); }
          });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        if (options.body) req.write(JSON.stringify(options.body));
        req.end();
      });
    };
    const loginUrl = url.endsWith('/') ? url + 'api_jsonrpc.php' : url + '/api_jsonrpc.php';
    const login = await requestJson(loginUrl, {
      method: 'POST',
      body: { jsonrpc: '2.0', method: 'user.login', params: { user, password }, id: 1 }
    });
    if (login.body.error) return { ok: false, error: login.body.error.message };
    const token = login.result;
    const hostsResp = await requestJson(loginUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: { jsonrpc: '2.0', method: 'host.get', params: { output: ['hostid', 'name', 'status'], selectInterfaces: ['ip'], limit: 100 }, id: 2, auth: token }
    });
    if (hostsResp.body.error) return { ok: false, error: hostsResp.body.error.message };
    return { ok: true, hosts: hostsResp.body.result || [] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('integra:zabbix-status', async (event, { url, user, password, hostid }) => {
  appendAudit('INTEGRATION_STATUS', `Consulta status Zabbix host: ${hostid}`);
  try {
    const https = require('https');
    const http = require('http');
    const requestJson = (urlStr, options = {}) => {
      return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;
        const opts = {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          timeout: 10000,
          rejectUnauthorized: false
        };
        const req = lib.request(opts, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
            catch { resolve({ status: res.statusCode, body: data }); }
          });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        if (options.body) req.write(JSON.stringify(options.body));
        req.end();
      });
    };
    const loginUrl = url.endsWith('/') ? url + 'api_jsonrpc.php' : url + '/api_jsonrpc.php';
    const login = await requestJson(loginUrl, {
      method: 'POST',
      body: { jsonrpc: '2.0', method: 'user.login', params: { user, password }, id: 1 }
    });
    if (login.body.error) return { ok: false, error: login.body.error.message };
    const token = login.result;
    const hostResp = await requestJson(loginUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: { jsonrpc: '2.0', method: 'host.get', params: { hostids: hostid, output: ['hostid', 'name', 'status'], selectInterfaces: ['ip'] }, id: 2, auth: token }
    });
    if (hostResp.body.error) return { ok: false, error: hostResp.body.error.message };
    const hosts = hostResp.body.result || [];
    if (!hosts.length) return { ok: true, online: false };
    return { ok: true, online: hosts[0].status === '0' || hosts[0].status === 0 };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('integra:test-grafana', async (event, { url, apiKey }) => {
  appendAudit('INTEGRATION_TEST', 'Teste de conexão Grafana');
  try {
    const https = require('https');
    const http = require('http');
    const requestJson = (urlStr, options = {}) => {
      return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;
        const opts = {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          timeout: 10000,
          rejectUnauthorized: false
        };
        const req = lib.request(opts, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
            catch { resolve({ status: res.statusCode, body: data }); }
          });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        if (options.body) req.write(JSON.stringify(options.body));
        req.end();
      });
    };
    const apiUrl = url.endsWith('/') ? url + 'api/datasources' : url + '/api/datasources';
    const resp = await requestJson(apiUrl, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: 'API Key inválida ou sem permissão' };
    }
    if (resp.status !== 200) {
      return { ok: false, error: `HTTP ${resp.status}` };
    }
    return { ok: true, datasources: resp.body || [] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('integra:grafana-dashboards', async (event, { url, apiKey }) => {
  appendAudit('INTEGRATION_READ', 'Listagem de dashboards Grafana');
  try {
    const https = require('https');
    const http = require('http');
    const requestJson = (urlStr, options = {}) => {
      return new Promise((resolve, reject) => {
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;
        const opts = {
          hostname: parsed.hostname,
          port: parsed.port || (isHttps ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          timeout: 10000,
          rejectUnauthorized: false
        };
        const req = lib.request(opts, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
            catch { resolve({ status: res.statusCode, body: data }); }
          });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        if (options.body) req.write(JSON.stringify(options.body));
        req.end();
      });
    };
    const apiUrl = url.endsWith('/') ? url + 'api/search?type=dash-db' : url + '/api/search?type=dash-db';
    const resp = await requestJson(apiUrl, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: 'API Key inválida ou sem permissão' };
    }
    return { ok: true, dashboards: resp.body || [] };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---------- IPC: Consentimento LGPD ----------
ipcMain.handle('consent:get', () => lerConsentimento());

ipcMain.handle('consent:save', async (event, consentimento) => {
  gravarConsentimento(consentimento);
  appendAudit('CONSENT', `Consentimento LGPD gravado: ${JSON.stringify(consentimento)}`);
  return { ok: true };
});

// ---------- IPC: Auditoria ----------
ipcMain.handle('audit:get', () => {
  try {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    const linhas = fs.readFileSync(AUDIT_FILE, 'utf-8').split('\n').filter(l => l.trim());
    return linhas.map(l => {
      const partes = l.split(' | ');
      return { timestamp: partes[0], usuario: partes[1], acao: partes[2], detalhe: partes[3] };
    });
  } catch {
    return [];
  }
});

ipcMain.handle('audit:export', () => {
  appendAudit('EXPORT', 'Exportação de log de auditoria');
  try {
    if (!fs.existsSync(AUDIT_FILE)) return '';
    return fs.readFileSync(AUDIT_FILE, 'utf-8');
  } catch {
    return '';
  }
});
