# POLÍTICA DE PRIVACIDADE — Gerenciador de Máquinas

**Versão:** 1.0.0  
**Data:** 09/11/2026

---

## 1. Introdução

Esta Política de Privacidade explica como o aplicativo **Gerenciador de Máquinas** trata as informações que você fornece. O aplicativo é executado localmente no seu computador e não envia seus dados para servidores externos, exceto quando você configura voluntariamente integrações com Zabbix ou Grafana.

## 2. Dados Coletados

O aplicativo armazena localmente apenas as informações que você cadastra voluntariamente:

- Nome da máquina;
- Endereço IP;
- Identificador de acesso remoto (ex: AnyDesk ID, TeamViewer ID, RustDesk ID);
- Setor;
- Descrição / observações.

Quando você configura integrações, também são armazenadas localmente (e criptografadas):

- URL do Zabbix/Grafana;
- Usuário e senha do Zabbix;
- API Key do Grafana.

**Não coletamos** dados pessoais de identificação natural (nome, CPF, e-mail, telefone etc.), a menos que você os inclua voluntariamente nos campos de descrição.

## 3. Finalidade do Tratamento

Os dados são utilizados exclusivamente para:

- Listar e agrupar máquinas por setor;
- Verificar status online/offline via ping ou integrações;
- Abrir sessões de acesso remoto (por meio de software de terceiros instalado por você);
- Exportar e excluir dados a seu pedido.

## 4. Armazenamento e Segurança

- Todos os dados são salvos em arquivos JSON locais na pasta de dados do usuário do sistema operacional.
- Senhas de integração (Zabbix) e API Keys (Grafana) são **criptografadas** antes de serem gravadas no disco, utilizando AES-256-CBC com chave derivada da instalação local.
- Um arquivo de log de auditoria registra ações como leitura, gravação, exportação, exclusão e testes de integração. Esse log também é local.
- Não há transmissão automática de dados para a internet, exceto requisições explícitas que você inicia para testar ou consultar Zabbix/Grafana.

## 5. Compartilhamento

O aplicativo **não compartilha** seus dados com terceiros. As únicas comunicações externas são aquelas que você solicita diretamente ao:

- Testar conexão com Zabbix ou Grafana;
- Consultar hosts ou dashboards dessas plataformas;
- Abrir software de acesso remoto instalado localmente.

## 6. Seus Direitos (LGPD)

Conforme a Lei Geral de Proteção de Dados (LGPD — Lei 13.709/2018), você pode, a qualquer momento:

- **Acessar** seus dados: use o botão "Exportar meus dados" na aba LGPD para baixar um JSON com todas as máquinas cadastradas;
- **Corrigir** dados: edite qualquer máquina a qualquer momento;
- **Exportar** dados: função disponível no menu ⚙ Integrações > LGPD;
- **Excluir** dados: use o botão "Excluir todos os dados" para remover permanentemente todas as informações do seu computador;
- **Retirar o consentimento**: ao excluir todos os dados e não cadastrar novas máquinas, o tratamento cessa.

## 7. Retenção

Os dados são mantidos por tempo indeterminado, somente enquanto você utilizar o aplicativo e não os excluir.

## 8. Acesso Remoto a Terceiros

O aplicativo apenas abre o software de acesso remoto que você instalou. Não temos controle sobre o software de terceiros (AnyDesk, TeamViewer, RustDesc, etc.) e não acessamos suas sessões. Você é o único responsável pelo uso adequado e autorizado desses recursos.

## 9. Contato

Para exercer seus direitos ou obter esclarecimentos, consulte o desenvolvedor responsável pelo aplicativo ou o encarregado (DPO) da sua organização.

---

**Última atualização:** 09/11/2026
