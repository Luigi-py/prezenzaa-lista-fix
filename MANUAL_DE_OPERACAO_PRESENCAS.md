# Manual de Operação e Correção de Presenças - Prezenza App

Este documento detalha as correções implementadas para resolver o problema de carregamento de presenças e descreve os procedimentos operacionais para manter a integridade dos dados.

## 1. Diagnóstico do Problema

O problema de "tela em branco" e falha no cálculo de presenças foi causado por três fatores principais:
1.  **Inconsistência de UIDs:** Os alunos matriculados na turma tinham UIDs diferentes dos registrados nas sessões de chamada.
2.  **Índices Ausentes:** O Firestore rejeitava consultas complexas devido à falta de índices.
3.  **Dessincronização de Dados:** Sessões marcadas como `CLOSED` não tinham registros na coleção `attendance`.

## 2. Soluções Implementadas

### 2.1. Integridade da Lista de Alunos (Soft Delete)
Para garantir que a lista de alunos seja **imutável** e que nenhum histórico seja perdido:
- **Remoção de Alunos:** A função de remover aluno agora realiza uma **exclusão lógica (Soft Delete)**. O aluno é marcado como `Inativo` na turma, mas permanece na lista e nos relatórios históricos.
- **Visualização:** Alunos inativos aparecem na lista de frequência com um indicador "Inativo" e na cor cinza, preservando seus dados de presença anteriores.
- **Reativação:** Se um aluno inativo for readicionado (ex: importação de CSV), ele será automaticamente reativado, mantendo o histórico anterior.

### 2.2. Recálculo Não-Destrutivo
A função "Processar e Recalcular" foi blindada:
- Ela verifica tanto a sessão quanto a coleção de auditoria.
- Se encontrar dados em qualquer lugar, ela os preserva e sincroniza.
- Sessões canceladas indevidamente são restauradas automaticamente se tiverem dados.

### 2.3. Auto-Healing na Leitura
Ao carregar o relatório, o sistema verifica se há sessões sem registros espelhados e corrige automaticamente em segundo plano.

## 3. Procedimentos Operacionais

### Como remover um aluno?
Use o botão de lixeira na lista de estudantes. O sistema pedirá confirmação e marcará o aluno como **Inativo**. Ele continuará aparecendo nos relatórios para conferência histórica.

### Como corrigir "Total de Alunos 0"?
1. Verifique se os alunos estão matriculados na aba "Estudantes".
2. Clique em "Processar e Recalcular" (ícone de recarregar) para forçar a atualização dos índices e estatísticas.
3. Se o problema persistir, verifique se o professor logado é o titular da turma.

### Manutenção Técnica
- **Logs:** Monitorar logs com prefixo `[REPORTS]`, `[SYNC]` e `[AUDIT]`.
- **Soft Delete:** O campo `isActive` (boolean) no array `students` do documento da turma controla a visibilidade. `removedAt` guarda a data da exclusão.

## 4. Estrutura de Dados Validada

Confirmamos que a coleção `sessions` é capaz e está sendo usada para avaliar presenças corretamente:

```json
// Exemplo de estrutura válida em 'sessions'
{
  "id": "sessionId123",
  "status": "CLOSED",
  "date": Timestamp,
  "presentStudents": ["uid_aluno_1", "uid_aluno_2"], // Fonte primária de cálculo
  "absentStudents": ["uid_aluno_3"]
}
```

O sistema garante que esses dados sejam refletidos na coleção `attendance` para redundância.
