# Padrões de Interface: Mensagens e Feedback (Toasts)

Este documento define o padrão para exibição de mensagens de feedback (sucesso, erro, aviso, informação) na aplicação Prezenzaa, substituindo o uso de `alert()` nativo e modais ad-hoc.

## Visão Geral

Utilizamos um sistema de **Toasts** (notificações flutuantes) para fornecer feedback não bloqueante ao usuário. O sistema é centralizado no `ToastContext` e acessível através do hook `useToast`.

## Tipos de Mensagem

| Tipo      | Cor (Fundo/Texto) | Ícone (Lucide) | Uso Recomendado                                                                 |
| :-------- | :---------------- | :------------- | :------------------------------------------------------------------------------ |
| **success** | Verde (`bg-green-50`) | `CheckCircle`  | Confirmação de ações bem-sucedidas (ex: "Salvo com sucesso").                   |
| **error**   | Vermelho (`bg-red-50`) | `AlertCircle`  | Falhas de operação, erros de validação ou problemas de conexão.                 |
| **warning** | Amarelo (`bg-yellow-50`) | `AlertTriangle`| Alertas importantes que não impedem o funcionamento, mas requerem atenção.      |
| **info**    | Azul (`bg-blue-50`)   | `Info`         | Informações neutras ou dicas de uso.                                            |

## Implementação

### 1. Setup (Já configurado no RootLayout)

A aplicação deve ser envolvida pelo `ToastProvider`:

```tsx
// src/app/layout.tsx
import { ToastProvider } from "@/contexts/ToastContext";

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
```

### 2. Uso nos Componentes

Importe o hook `useToast` e utilize a função `addToast`.

```tsx
"use client";
import { useToast } from "@/contexts/ToastContext";

export function MyComponent() {
  const { addToast } = useToast();

  const handleSave = async () => {
    try {
      await saveData();
      // Sucesso
      addToast("Dados salvos com sucesso!", "success"); 
    } catch (error) {
      // Erro
      addToast("Erro ao salvar dados.", "error");
    }
  };

  const handleWarning = () => {
    // Aviso (ex: validação)
    addToast("Atenção: O campo X é obrigatório.", "warning");
  };

  return <button onClick={handleSave}>Salvar</button>;
}
```

## Acessibilidade (A11y)

*   O container de toasts possui `pointer-events-none` para não bloquear cliques na interface subjacente, enquanto os toasts individuais possuem `pointer-events-auto`.
*   Cada toast possui `role="alert"` para ser anunciado imediatamente por leitores de tela.
*   Botão de fechar possui `aria-label="Close"`.

## Migração de Código Legado

Ao encontrar `alert()` ou `confirm()`:

1.  **`alert("Mensagem")`**: Substitua por `addToast("Mensagem", "info/success/error")`.
2.  **`confirm("Mensagem")`**: O `useToast` **não** substitui diálogos de confirmação bloqueantes. Continue usando `confirm()` nativo ou migre para um componente de Modal de Confirmação (UI Blocking) se necessário, mas o feedback pós-ação deve usar Toast.

Exemplo de migração:

**Antes:**
```tsx
if (success) {
  alert("Salvo!");
} else {
  alert("Erro!");
}
```

**Depois:**
```tsx
const { addToast } = useToast();
// ...
if (success) {
  addToast("Salvo com sucesso!", "success");
} else {
  addToast("Erro ao salvar.", "error");
}
```
