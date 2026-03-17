# Changelog
## [1.3.0] - 2026-03-17

### Added
- `src/lib/pii-sanitizer.ts`: Utilitário de sanitização de PII com hashing SHA-256 para emails, nomes, telefones, matrículas, IPs e UIDs. Compatível com line endings Windows.
- `src/lib/dual-logger.ts`: Sistema de dual-write para logs — gera `local.*` (PII bruto, gitignored) e arquivo regular (sanitizado, seguro para git).
- `scripts/sanitize-existing-logs.js`: Script one-time para gerar versões sanitizadas dos arquivos de log existentes.
- Regras LGPD no `.gitignore`: `local.*` e `auditoria/` agora são ignorados pelo git.

### Security
- **Remoção de senha SMTP hardcoded** (`Isabelly@2016`) de `src/lib/audit.ts` e `scripts/generate-daily-report.ts`. Agora exige variável de ambiente `SMTP_PASS`.
- **Remoção de email admin hardcoded** (`leoaalvs@gmail.com`) de `src/actions/teacher.ts` e `scripts/generate-daily-report.ts`. Substituído por `AUDIT_ADMIN_EMAIL` e `REPORT_TARGET_EMAIL`.
- **Remoção de número WhatsApp hardcoded** de `src/actions/teacher.ts`. Substituído por `AUDIT_WHATSAPP_NUMBER`.
- **Remoção de credenciais hardcoded** dos testes E2E (`e2e/login-teacher.spec.ts`, `e2e/material-visibility.spec.ts`, `e2e/material-control.spec.ts`). Substituído por variáveis `E2E_TEACHER_EMAIL`, `E2E_TEACHER_PASSWORD`, `E2E_STUDENT_EMAIL`, `E2E_STUDENT_PASSWORD`.
- **Remoção de credenciais expostas** em `RELATORIO_TESTES.md` (email + senha em texto plano substituídos por `[REDACTED]`).
- **Remoção de email hardcoded** de `scripts/check-prod-user.js`. Substituído por `CHECK_USER_EMAIL`.
- **Remoção de email/nome real** de `src/actions/studentDashboard.test.ts`. Substituído por dados genéricos de demo.

### Fixed
- **Sanitização de PII em 18+ console.log** em arquivos de produção:
  - `src/actions/auth.ts`: Remoção de email, matrícula, UID e dump JSON completo de dados de usuário dos logs.
  - `src/actions/teacher.ts`: Remoção de email em link de redefinição de senha e nome de aluno em erros de importação.
  - `src/actions/attendance.ts`: Remoção de número de telefone do log de envio WhatsApp.
  - `src/actions/repair.ts`: Remoção de matrícula, nome e mapeamento UID dos logs de reparo.
  - `src/app/api/v1/classes/[id]/reports/route.ts`: Remoção de matrícula, displayName e email de 5 pontos de log.
  - `src/lib/audit.ts`: Remoção de email do destinatário e configuração SMTP dos logs de erro.

### Changed
- **Arquivos de dados PII renomeados** para padrão `local.*` (gitignored):
  - `import_process.log` → `local.import_process.log` (bruto) + `import_process.log` (sanitizado com hashes).
  - `lista_telefones.txt` → `local.lista_telefones.txt` + versão sanitizada.
  - `lista_telefones_v2.txt` → `local.lista_telefones_v2.txt` + versão sanitizada.
  - `relatorio_diario_completo.txt` → `local.relatorio_diario_completo.txt` + versão sanitizada.
  - `import_report_*.json` → `local.import_report_*.json` + versões sanitizadas.
- `scripts/generate-daily-report.ts`: Agora usa `writeDual()` para gerar ambas versões (local + sanitizada) dos relatórios de telefones e presença.
- `src/lib/audit.ts`: SMTP transporter agora exige todas as variáveis de ambiente (sem fallback inseguro).
- `.gitignore`: Adicionadas regras para `local.*` e `auditoria/`.

## [1.2.16] - 2026-03-12

### Changed
- Bump de versão para 1.2.16.
- Atualização e deploy de rotina.

## [1.2.15] - 2026-03-12

### Changed
- Bump de versão para 1.2.15.
- Atualização e deploy de rotina.

## [1.2.14] - 2026-03-12

### Changed
- Bump de versão para 1.2.14.
- Atualização e deploy de rotina.

## [1.2.13] - 2026-03-12

### Changed
- Bump de versão para 1.2.13.
- Atualização e deploy de rotina.

## [1.2.12] - 2026-03-12

### Changed
- Bump de versão para 1.2.12.
- Atualização e deploy de rotina.

## [1.2.11] - 2026-03-12

### Changed
- Bump de versão para 1.2.11.
- Atualização e deploy de rotina.

## [1.2.10] - 2026-03-12

### Changed
- Bump de versão para 1.2.10.
- Correção no diretório de relatórios de auditoria (/tmp em produção).
- Melhorias gerais de estabilidade.

## [1.2.8] - 2026-03-12

### Changed
- Release consolidado v1.2.8.
- Atualizações de segurança e estabilidade.
- Sincronização de deploy em produção.

## [1.1.7] - 2026-03-12

### Changed
- Bump de versão para 1.1.7.
- Manutenção de rotina e sincronização de deploy. 

## [1.1.6] - 2026-03-12

### Added
- Página de diagnóstico de ambiente (`/diagnose`) para verificação de variáveis.
- Validação aprimorada de configuração do Firebase Admin.

### Changed
- Bump de versão para 1.1.6. 

## [1.1.5] - 2026-03-12

### Changed
- Bump de versão para sincronização com repositório remoto.
- Verificação e consolidação do ambiente de produção. 

## [1.1.4] - 2026-03-12

### Changed
- Release de manutenção e estabilidade.
- Atualização de documentação e scripts de CI/CD.
- Consolidação das correções de integridade de presença. 


## [1.1.3] - 2026-03-11

### Added
- Sistema de "Soft Delete" para alunos: Agora, ao remover um aluno da turma, ele é marcado como "Inativo" em vez de ser excluído permanentemente, preservando o histórico de frequência.
- Indicador visual "Inativo" na lista de frequência para alunos removidos.
- Reativação automática de alunos inativos ao importá-los novamente via CSV ou manualmente.

### Fixed
- Correção crítica na função `recalculateSession`: Agora ela preserva dados existentes na sessão se a coleção de auditoria estiver vazia, prevenindo perda de dados em caso de dessincronização.
- Correção na lógica de restauração de sessões canceladas: Sessões marcadas indevidamente como `CANCELLED` são restauradas para `CLOSED` se tiverem dados de presença recuperáveis.
- Melhoria na robustez do cálculo de estatísticas (`AnalyticsService`) para garantir que todos os alunos matriculados sejam contabilizados, mesmo se houver falhas parciais de dados.

### Changed
- Atualização de dependências e scripts de validação.
