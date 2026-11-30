const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Máquinas
  getMachines: () => ipcRenderer.invoke('machines:get'),
  saveMachines: (machines) => ipcRenderer.invoke('machines:save', machines),
  exportMachines: () => ipcRenderer.invoke('machines:exportar'),

  // Notificações de integrações (dashboard)
  getNotifications: () => ipcRenderer.invoke('notifications:get'),
  saveNotifications: (lista) => ipcRenderer.invoke('notifications:save', lista),

  // Acesso remoto (AnyDesk, Assistência Remota Windows, VNC, RDP por IP)
  openRemote: (dados) => ipcRenderer.invoke('machine:open-remote', dados),
  openRemoteLegacy: (id) => ipcRenderer.invoke('machine:open-anydesk', id),

  // Ping
  pingMachine: (ip) => ipcRenderer.invoke('machine:ping', ip),

  // Configurações
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),

  // Integrações
  testZabbix: (data) => ipcRenderer.invoke('integra:test-zabbix', data),
  zabbixHosts: (data) => ipcRenderer.invoke('integra:zabbix-hosts', data),
  zabbixStatus: (data) => ipcRenderer.invoke('integra:zabbix-status', data),
  testGrafana: (data) => ipcRenderer.invoke('integra:test-grafana', data),
  grafanaDashboards: (data) => ipcRenderer.invoke('integra:grafana-dashboards', data),

  // Consentimento LGPD
  getConsent: () => ipcRenderer.invoke('consent:get'),
  saveConsent: (consentimento) => ipcRenderer.invoke('consent:save', consentimento),

  // Auditoria
  getAudit: () => ipcRenderer.invoke('audit:get'),
  exportAudit: () => ipcRenderer.invoke('audit:export')
});
