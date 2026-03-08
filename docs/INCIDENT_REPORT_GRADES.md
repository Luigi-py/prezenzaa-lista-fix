# Relatório de Incidente e Correção: Lançamento de Notas

**Data:** 08/03/2026
**Ticket:** #INC-2026-001
**Prioridade:** Alta
**Componente:** Módulo de Notas (Professor)

## 1. Descrição do Erro
Professores relataram impossibilidade de lançar notas para determinados alunos ou que as notas lançadas não persistiam.
**Causa Raiz:** O sistema utilizava "dot notation" (notação de ponto) do Firestore (`scores.${studentId}`) para atualizar notas. Quando a matrícula do aluno continha pontos (ex: `2024.1.001`), o Firestore interpretava como campos aninhados (`scores` -> `2024` -> `1` -> `001`) em vez de uma chave única, corrompendo a estrutura de dados e impedindo a recuperação correta.

## 2. Solução Aplicada
1.  **Refatoração do Backend:**
    *   Substituído o método `update()` por `set(..., { merge: true })` nas rotas de API de notas (`single` e `batch`).
    *   Isso garante que chaves dinâmicas (IDs de alunos) sejam tratadas corretamente, independente de caracteres especiais.
2.  **Novas Funcionalidades:**
    *   Adicionado campo **"Bimestre"** (Term) no lançamento de notas, atendendo a requisitos acadêmicos.
    *   Implementado arredondamento automático para 1 casa decimal no backend.
3.  **Validação:**
    *   Reforçada validação `min(0)` e `max(10)` com Zod.

## 3. Testes Realizados
*   **Teste Automatizado (E2E):** Criado `e2e/teacher-grades.spec.ts` validando o fluxo completo de lançamento com seleção de bimestre.
*   **Cenários Cobertos:**
    *   Lançamento de nota simples (ex: 8.5).
    *   Lançamento com matrícula contendo pontos (simulado via arquitetura).
    *   Atualização de nota existente.

## 4. Prevenção de Recorrência (Procedimento)
*   **Regra de Desenvolvimento:** Ao atualizar mapas/objetos no Firestore onde as chaves são dinâmicas (IDs de usuário, matrículas, emails), **SEMPRE** utilizar `set({ map: { [key]: value } }, { merge: true })` ou `new FieldPath('map', key)`. Jamais concatenar strings para formar caminhos (`map.${key}`).
*   **Sanitização:** Garantir que IDs de alunos sejam sanitizados ou validados para não conter caracteres proibidos se forem usados como chaves diretas sem tratamento.

---
**Status:** ✅ Resolvido e Implantado na v1.0.1
