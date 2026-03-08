# Especificação Técnica: Cadastro de Conteúdo Educacional (Materiais)

## 1. Visão Geral
Este documento descreve a implementação do registro automático de timestamp e fluxo de criação de conteúdo educacional (Materiais) na plataforma Prezenzaa.

## 2. Banco de Dados (Firestore)

### Coleção: `classes/{classId}/materials`

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `id` | String | Sim | Identificador único do material (Auto-generated) |
| `title` | String | Sim | Título do conteúdo |
| `type` | String | Sim | Tipo de mídia (`pdf`, `image`, `video`, `link`) |
| `url` | String | Sim | Link para o recurso |
| `createdAt` | String (ISO) | Sim | **Timestamp Imutável**. Gerado pelo servidor no momento da criação. |
| `targetMatricula` | String | Não | Matrícula do aluno específico (Opcional). Se vazio, visível para todos. |

### Indexação
Para otimizar a listagem cronológica, recomenda-se o seguinte índice composto (caso a coleção cresça significativamente):
- Collection: `materials` (Subcollection)
- Fields: `createdAt` (DESC)

## 3. Implementação Backend (`src/actions/teacher.ts`)

### `addMaterial`
Responsável por criar o registro.

**Regras de Negócio:**
1. **Timestamp Server-Side:** O campo `createdAt` é preenchido automaticamente com `new Date().toISOString()` no servidor.
2. **Validação de Data Futura:** O sistema verifica se o timestamp gerado não excede o tempo atual + 1 minuto (tolerância de clock skew).
3. **Imutabilidade:** O campo `createdAt` é definido apenas na criação (`add`). Não existe rota de atualização para este campo.
4. **Vínculo Opcional (Email/Matrícula):** O campo `targetMatricula` permite associar o conteúdo a um aluno específico sem exigir o email no momento do cadastro, atendendo ao requisito de "email opcional". A vinculação ocorre pela matrícula, que é um identificador estável.

```typescript
// Exemplo de Implementação
const now = new Date();
if (now.getTime() > Date.now() + 60000) throw new Error("Data futura inválida");

await db.collection(...).add({
    ...data,
    createdAt: now.toISOString(),
    targetMatricula: data.targetMatricula || null
});
```

## 4. Interface de Usuário

### Formatação de Data
O timestamp é exibido no formato local brasileiro: `DD/MM/YYYY HH:mm`.

```typescript
new Date(material.createdAt).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
})
```

### Cadastro
O formulário de "Adicionar Material" inclui um campo opcional para "Matrícula do Aluno". Isso permite que o professor direcione o conteúdo (ex: feedback, recuperação) para um aluno específico.

## 5. Testes e Validação

### Casos de Teste (Sugestão para `teacher.test.ts`)
1. **Criação com Sucesso:** Criar material e verificar se `createdAt` existe e é recente.
2. **Imutabilidade:** Tentar atualizar `createdAt` (via API, não implementado, garantindo segurança).
3. **Formatação:** Verificar se a data exibida no frontend corresponde ao formato `dd/MM/yyyy HH:mm`.
4. **Vinculação:** Criar material com `targetMatricula` e verificar se o campo foi persistido.

## 6. Endpoints (Server Actions)

- **Action:** `addMaterial(classId, materialData)`
  - **Input:** `{ title, type, url, targetMatricula? }`
  - **Output:** `{ success: true, material: { ... } }`

- **Action:** `getMaterials(classId)`
  - **Output:** `Material[]` (Ordenado por `createdAt` DESC)
