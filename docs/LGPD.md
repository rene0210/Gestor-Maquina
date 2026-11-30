# CONFORMIDADE LGPD — Gerenciador de Máquinas

**Lei 13.709/2018 — Lei Geral de Proteção de Dados Pessoais**  
**Versão:** 1.0.0  
**Data:** 09/11/2026

---

## 1. Base Legal

O tratamento de dados realizado por este aplicativo se baseia no **consentimento do titular** (artigo 7º, I, da LGPD), obtido na primeira execução por meio da tela de consentimento, e no **legítimo interesse** do operador do sistema para gestão de ativos de TI (artigo 7º, IX).

## 2. Dados Tratados

| Categoria | Exemplo | Local de armazenamento |
|-----------|---------|------------------------|
| Nome da máquina | PC-01, Servidor-Financeiro | Arquivo JSON local |
| Endereço IP | 192.168.1.10 | Arquivo JSON local |
| Identificador remoto | AnyDesk ID, TeamViewer ID | Arquivo JSON local |
| Setor | TI, Financeiro, Vendas | Arquivo JSON local |
| Descrição | Observações livres | Arquivo JSON local |
| Credenciais de integração | URL, usuário, senha (Zabbix), API Key (Grafana) | Arquivo JSON local (criptografado) |

## 3. Direitos do Titular e Como Exercê-los

| Direito | Como exercer no aplicativo |
|---------|----------------------------|
| Confirmação da existência de tratamento | Visualizar a listagem no dashboard |
| Acesso aos dados | Botão "Exportar meus dados" (aba LGPD) |
| Correção de dados | Editar máquina via card ou botão + |
| Anonimização/bloqueio | Excluir máquina específica |
| Eliminação de dados | Botão "Excluir todos os dados" (aba LGPD) |
| Portabilidade | Exportar JSON de máquinas |
| Revogação do consentimento | Excluir todos os dados e não aceitar novo consentimento |

## 4. Segurança da Informação

- Criptografia AES-256-CBC para credenciais de integração;
- Validação de entrada (IPv4, tamanho de campos, caracteres perigosos);
- Sanitização de saída (escape HTML) para prevenir XSS;
- Content Security Policy (CSP) na interface;
- Log de auditoria de todas as ações de gravação, leitura, exportação e exclusão;
- DevTools desativado em produção;
- Certificados auto-assinados aceitos apenas para integrações locais configuradas pelo usuário.

## 5. Log de Auditoria

O aplicativo registra em arquivo local (`audit.log`) as seguintes ações:

- Leitura de listagem de máquinas;
- Gravação/edição de máquinas;
- Exportação de dados;
- Exclusão de dados;
- Testes de conexão com Zabbix/Grafana;
- Gravação de consentimento LGPD.

O log pode ser exportado a qualquer momento na aba LGPD.

## 6. Encarregado (DPO)

O responsável pelo tratamento de dados neste aplicativo é o operador da máquina onde o software está instalado. Em ambientes corporativos, procure o encarregado (DPO) da sua organização.

## 7. Internacionalização de Dados

Não há transferência internacional de dados. Todos os dados permanecem no computador local.

---

**Última atualização:** 09/11/2026
