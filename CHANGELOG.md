# Changelog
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
