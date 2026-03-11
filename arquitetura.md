# Arquitetura do Sistema Prezenzaa

## Visão Geral
O Prezenzaa é uma plataforma de gestão de frequência escolar que utiliza geolocalização e códigos de acesso para validar a presença de alunos em sala de aula. O sistema oferece interfaces para professores (gestão de turmas, sessões e relatórios) e alunos (registro de presença, visualização de estatísticas e gamificação).

## Diagrama de Componentes (Conceitual)

```mermaid
graph TD
    Client[Cliente Web (Next.js)] -->|HTTPS| API[Server Actions / API Routes]
    API -->|Leitura/Escrita| DB[(Firebase Firestore)]
    API -->|Auth| Auth[Firebase Authentication]
    API -->|SMTP| Email[Servidor de Email]
    API -->|Integração| WA[WhatsApp API (Simulado/Externo)]
    
    subgraph Frontend
        TeacherUI[Painel do Professor]
        StudentUI[Portal do Aluno]
        SharedUI[Componentes UI]
    end
    
    subgraph Backend (Serverless)
        AuthActions[Ações de Autenticação]
        TeacherActions[Ações do Professor]
        StudentActions[Ações do Aluno]
        AuditService[Serviço de Auditoria]
        CronJobs[Tarefas Agendadas]
    end
```

## Fluxo de Dados

1.  **Registro de Presença:**
    *   O Professor cria uma sessão (`createSession`) -> Firestore (`sessions`).
    *   O Aluno acessa o portal -> Geolocalização verificada no cliente.
    *   O Aluno insere o código -> Validação no Servidor (`registerAttendance`) -> Firestore (`attendance`).
    *   O sistema atualiza a sessão em tempo real com os alunos presentes.

2.  **Fechamento de Aula:**
    *   O Professor encerra a sessão (`closeSession`).
    *   O sistema consolida a lista de presença.
    *   O sistema gera um relatório de auditoria (`audit.ts`).
    *   O sistema envia um e-mail com o relatório e a lista de faltosos para o professor.
    *   O sistema atualiza estatísticas de gamificação (XP, Badges).

## Tecnologias Utilizadas

*   **Framework:** Next.js 15+ (App Router, Server Actions)
*   **Linguagem:** TypeScript
*   **Banco de Dados:** Firebase Firestore (NoSQL)
*   **Autenticação:** Firebase Authentication
*   **Estilização:** Tailwind CSS
*   **Componentes UI:** Shadcn/UI (baseado em Radix UI), Lucide React (ícones)
*   **Gráficos:** Recharts
*   **Manipulação de Arquivos:** `fs/promises` (Node.js) para logs de auditoria
*   **Email:** Nodemailer

## Estrutura de Pastas

```
/
├── auditoria/          # Relatórios de presença gerados (txt)
├── docs/               # Documentação do projeto
├── public/             # Arquivos estáticos
├── src/
│   ├── actions/        # Server Actions (Lógica de Backend)
│   │   ├── auth.ts     # Autenticação e Login
│   │   ├── teacher.ts  # Gestão de turmas e sessões
│   │   └── student.ts  # Registro de presença e dashboard
│   ├── app/            # Rotas da aplicação (Next.js App Router)
│   │   ├── api/        # API Routes (REST endpoints se necessário)
│   │   ├── student/    # Páginas do Aluno
│   │   └── teacher/    # Páginas do Professor
│   ├── components/     # Componentes React Reutilizáveis
│   │   ├── ui/         # Componentes base (Botões, Inputs, Cards)
│   │   └── ...
│   ├── lib/            # Bibliotecas e Utilitários
│   │   ├── firebase-admin.ts # Inicialização do Firebase Admin
│   │   ├── audit.ts    # Lógica de relatórios e email
│   │   └── utils.ts    # Helpers gerais
│   └── contexts/       # Contextos React (Estado Global)
├── package.json        # Dependências e Scripts
└── ...
```

## Dependências Externas

*   **Firebase:** Necessário projeto no Firebase Console com Firestore e Authentication habilitados.
*   **SMTP:** Servidor de e-mail para envio de relatórios (configurado via variáveis de ambiente).

## Configurações Necessárias (.env)

O sistema requer as seguintes variáveis de ambiente:

```env
# Firebase Admin SDK
FIREBASE_PROJECT_ID=...
FIREBASE_CLIENT_EMAIL=...
FIREBASE_PRIVATE_KEY=...

# Firebase Client (Opcional se usar apenas Server Actions admin)
NEXT_PUBLIC_FIREBASE_API_KEY=...

# SMTP (Envio de E-mail)
SMTP_HOST=smtpi.prezenzaa.com.br
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...

# Configuração Geral
NODE_ENV=development|production
```

## Padrões de Código

1.  **Server Actions:** Toda a lógica de mutação de dados e acesso ao banco de dados reside em `src/actions`.
2.  **Segurança:** Validação de permissões e sessão é feita dentro das Server Actions.
3.  **Tipagem:** Uso estrito de TypeScript interfaces para modelos de dados (User, Class, Session).
4.  **Tratamento de Erros:** Blocos `try/catch` em todas as ações assíncronas, retornando objetos padronizados `{ success: boolean, message?: string }`.
5.  **Logs:** Logs de console estruturados com prefixos (e.g., `[AUDIT]`, `[EMAIL]`) para rastreabilidade.

## Procedimento de Rollback

Em caso de falha crítica na produção:

1.  Identificar o commit estável anterior via Git.
2.  Executar `git checkout <commit-hash>`.
3.  Reinstalar dependências: `npm ci`.
4.  Reconstruir o projeto: `npm run build`.
5.  Reiniciar o serviço (PM2, Docker ou Vercel Rollback).
6.  Verificar logs para garantir estabilidade.
