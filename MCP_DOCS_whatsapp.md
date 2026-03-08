# Documentação do Servidor MCP (Model Context Protocol)

Esta aplicação fornece um servidor MCP que permite que agentes de IA (como Claude Desktop, Trae, etc.) interajam diretamente com sua API Evolution Messenger.

## 🌍 URL da Aplicação
A aplicação está rodando em: `https://evo.profleonardoalves.com/`

## 🛠️ Configuração do Cliente MCP

Para usar estas ferramentas no seu cliente MCP (ex: `claude_desktop_config.json`), adicione a seguinte configuração:

```json
{
  "mcpServers": {
    "evolution-messenger": {
      "command": "node",
      "args": ["path/to/server/mcp.js"],
      "env": {
        "MCP_BASE_URL": "https://evo.profleonardoalves.com",
        "MCP_TOKEN": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkODk0YTFlOS05MDEwLTQxODMtYTlkYy1mM2ExMjVjZjg4ZDciLCJyb2xlIjoiYWRtaW4iLCJlbWFpbCI6Imxlb2FhbHZzQGdtYWlsLmNvbSIsImlhdCI6MTc3Mjk4NDIxMCwiZXhwIjoxNzczMDI3NDEwfQ.lJ8sqlar52s74-bgsZKjxXxOL-_FZc97UowhzvrQdnw"
      }
    }
  }
}
```

> **Nota:** Você precisa gerar um token JWT válido na aplicação (login) para usar como `MCP_TOKEN`. Caso a aplicação esteja aberta publicamente ou em desenvolvimento local, verifique as configurações de autenticação.

---

## 🧰 Ferramentas Disponíveis

O servidor MCP expõe as seguintes ferramentas para automação:

### 1. `send_message`
Envia uma mensagem de WhatsApp (texto ou template).

*   **Parâmetros:**
    *   `to` (string, obrigatório): Número do destinatário (ex: `5562999999999`).
    *   `body` (string, opcional): Conteúdo da mensagem de texto.
    *   `templateId` (string, opcional): ID do template a ser usado.
    *   `variables` (object, opcional): Variáveis para substituir no template (ex: `{"nome": "João"}`).
    *   `instanceId` (string, opcional): ID da instância de envio.

### 2. `schedule_message`
Agenda o envio de mensagens para múltiplos destinatários.

*   **Parâmetros:**
    *   `runAt` (string, obrigatório): Data/hora do envio (ISO 8601).
    *   `recipients` (array de strings, obrigatório): Lista de números de telefone.
    *   `templateId` (string, obrigatório): ID do template.
    *   `variables` (object, opcional): Variáveis do template.
    *   `instanceId` (string, opcional): ID da instância.

### 3. `list_schedules`
Lista todos os agendamentos pendentes ou realizados.

*   **Retorno:** Lista de objetos de agendamento.

### 4. `cancel_schedule`
Cancela um agendamento específico.

*   **Parâmetros:**
    *   `id` (string, obrigatório): ID do agendamento a ser cancelado.

### 5. `list_contacts`
Retorna a lista de contatos cadastrados/importados na base.

*   **Retorno:** Lista de contatos com nome e telefone.

### 6. `list_templates`
Lista todos os templates de mensagem disponíveis.

*   **Retorno:** Lista de templates com ID, nome e conteúdo.

### 7. `health`
Verificação simples de saúde do serviço MCP.

---

## 🚀 Como Executar Localmente (Desenvolvimento)

Se você possui o código fonte e deseja rodar o MCP conectado ao seu servidor local:

1.  Certifique-se de que o servidor principal está rodando (`npm run dev`).
2.  Execute o servidor MCP:
    ```bash
    npm run mcp
    ```
    *(Isso iniciará o servidor usando Stdio, pronto para ser conectado por um cliente MCP)*.
