# POLÍTICA DE SEGURANÇA — Gerenciador de Máquinas

**Versão:** 1.0.0  
**Data:** 09/11/2026

---

## 1. Escopo

Este documento descreve as medidas de segurança implementadas no aplicativo **Gerenciador de Máquinas** para proteger os dados armazenados localmente e prevenir vulnerabilidades comuns.

## 2. Arquitetura e Modelo de Execução

- Aplicativo desktop baseado em **Electron** executando localmente no Windows;
- `contextIsolation: true` — o processo de renderização não tem acesso direto ao Node.js;
- `nodeIntegration: false` — impede execução de código Node no contexto da página;
- `devTools` desativado em builds de produção;
- Comunicação entre renderer e processo principal via **IPC (Inter-Process Communication)** com validação em todas as entradas.

## 3. Criptografia

- Senhas de integração Zabbix e API Keys do Grafana são criptografadas com **AES-256-CBC** antes de serem gravadas em disco;
- Chave de criptografia derivada do caminho de dados do usuário + identificador do aplicativo (único por instalação);
- Arquivos de dados (`machines.json`, `config.json`) armazenados na pasta `userData` do sistema operacional.

## 4. Validação e Sanitização de Entrada

Todos os dados recebidos pelo processo principal são validados:

- **IP**: validação rigorosa de IPv4 (quatro octetos de 0 a 255);
- **Nome**: máximo 100 caracteres, obrigatório;
- **Identificador remoto**: máximo 100 caracteres, obrigatório;
- **Setor**: máximo 100 caracteres;
- **Descrição**: máximo 500 caracteres;
- **Identificador de acesso remoto**: sanitizado (remoção de caracteres perigosos) antes de ser passado para `shell.openExternal`;
- Validação duplicada no lado do cliente e no lado do servidor (main process).

## 5. Proteção contra XSS e Injeção

- Todo conteúdo renderizado na interface passa por `escapeHtml` (substituição de `&`, `<`, `>`, `"`, `'`);
- Atributos HTML passam por `escapeAttr`;
- Content Security Policy (CSP) aplicada via meta tag:
  ```
  default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self';
  ```
- Cabeçalho `X-Content-Type-Options: nosniff`.

## 6. Auditoria

Todas as ações relevantes são registradas em arquivo local (`audit.log`) com timestamp, usuário e descrição da ação:

- Leitura/gravação de máquinas;
- Exportação e exclusão de dados;
- Testes de conexão com integrações;
- Gravação de consentimento LGPD.

O log pode ser exportado pelo usuário a qualquer momento.

## 7. Dependências

O projeto utiliza as seguintes dependências de produção (via Electron):

- electron (runtime);
- electron-builder (empacotamento).

Todas as dependências são instaladas via `npm install`. Recomenda-se executar periodicamente `npm audit` e atualizar pacotes vulneráveis.

## 8. Recomendações ao Usuário

- Mantenha o sistema operacional atualizado;
- Utilize senhas fortes para integrações com Zabbix/Grafana;
- Não compartilhe o arquivo de configuração ou o log de auditoria com terceiros;
- Certifique-se de possuir autorização prévia para acessar máquinas remotamente;
- O uso de antivírus e firewall é recomendado no ambiente onde o aplicativo é executado.

## 9. Relato de Vulnerabilidades

Se você identificar uma vulnerabilidade de segurança, entre em contato com o desenvolvedor responsável antes de divulgar publicamente.

---

**Última atualização:** 09/11/2026
