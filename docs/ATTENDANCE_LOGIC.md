
# Critérios de Negócio e Lógica de Contagem de Frequência

## Visão Geral
Este documento descreve os critérios técnicos e de negócio utilizados para contabilizar aulas e presenças no sistema Prezenzaa, visando garantir a consistência entre as visões do Professor e do Aluno.

## 1. Definição de Aula Válida
Uma aula (sessão) é considerada **VÁLIDA** e contabilizada nas estatísticas se atender aos seguintes critérios:
1.  Foi criada pelo professor.
2.  Teve seu status finalizado como **CLOSED** (encerrada manualmente ou automaticamente com presença).
3.  **OU** está com status **OPEN** (em andamento) - neste caso, ela conta como "aula ocorrida" para fins de cálculo em tempo real.
4.  Possui **pelo menos 1 aluno presente** (registrado no array `presentStudents`).

Uma aula é considerada **INVÁLIDA** (e ignorada nas estatísticas) se:
1.  Tiver status **CANCELLED** ou **VOID**.
2.  Isso ocorre automaticamente se a aula for encerrada com **0 presenças** (e a verificação de segurança não encontrar registros órfãos).

## 2. Processo de Registro de Presença (Check-in)
O check-in do aluno é um processo atômico (transacional):
1.  O aluno envia o código (PIN) e localização.
2.  O sistema valida o PIN e a distância (se geolocalização estiver ativa).
3.  **Transação Atômica:**
    - Cria um documento na coleção `attendance` (log imutável).
    - Adiciona o ID do aluno ao array `presentStudents` no documento da `session`.
    - Se qualquer um falhar, tudo é revertido. Isso garante que não existam registros órfãos em condições normais.

## 3. Processo de Fechamento de Aula (Professor)
Ao clicar em "Encerrar":
1.  O sistema verifica a quantidade de alunos em `presentStudents`.
2.  **Cenário A: > 0 Alunos**
    - A aula é marcada como `CLOSED`.
    - Se a frequência for baixa (< 10% da turma), um aviso é exibido, mas a aula é validada.
3.  **Cenário B: 0 Alunos**
    - **Safety Net (Rede de Segurança):** O sistema consulta a coleção `attendance` buscando registros para esta sessão (caso tenha havido erro na sincronização do array).
    - **Se encontrar registros:** A aula é **RECUPERADA**. Os alunos são adicionados ao array, e o status vira `CLOSED` (com aviso de recuperação).
    - **Se NÃO encontrar registros:** A aula é marcada como `CANCELLED` (anulada).

## 4. Lógica de Relatórios

### Visão do Aluno (`/student/attendance`)
- **Filtro:** Exclui sessões `CANCELLED` ou `VOID`. Inclui `OPEN` e `CLOSED`.
- **Cálculo de Presença:**
    - Verifica se o `uid` ou `matricula` do aluno está no array `presentStudents` da sessão.
    - Se estiver: **Presente**.
    - Se não estiver (e a aula for válida): **Ausente**.
- **Percentual:**
    - Baseado no "Total de Aulas Configuradas" da turma (se definido) ou no total de aulas ocorridas.
    - Fórmula: `(Total Configurado - Faltas Reais) / Total Configurado`.

### Visão do Professor (Relatórios)
- **Filtro:** Exclui sessões `CANCELLED` ou `VOID`.
- **Contagem:** Soma apenas as sessões válidas.
- **Inconsistências:** Se uma aula antiga estiver erroneamente como `CANCELLED` (devido a bugs anteriores), o professor pode usar o botão **Recalcular (🔄)** no histórico para forçar a verificação da "Rede de Segurança" e validar a aula.

## 5. Critérios de Exibição
- **Aulas em Andamento (OPEN):** Aparecem para o aluno. Se ele já fez check-in, conta presença. Se não, conta falta momentânea (que vira presença ao fazer check-in).
- **Aulas Canceladas:** Desaparecem de ambas as visões para não poluir a estatística com testes ou aulas vazias.

---
**Atualizado em:** 08/03/2026
**Versão do Sistema:** 1.0.0-beta.2
