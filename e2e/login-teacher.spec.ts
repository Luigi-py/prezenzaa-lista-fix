import { test, expect } from '@playwright/test';

test.describe('Fluxo de Autenticação de Professor', () => {
  
  test('Deve realizar login com sucesso e acessar dashboard de professor', async ({ page }) => {
    // 1. Navegar para a página de login
    await page.goto('/login');
    
    // Validar elementos visuais da página de login
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/senha/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /entrar|login/i })).toBeVisible();

    // 2. Preencher credenciais (from environment variables)
    const testEmail = process.env.E2E_TEACHER_EMAIL || 'teacher@demo.com';
    const testPassword = process.env.E2E_TEACHER_PASSWORD || 'demo123';
    await page.getByLabel(/email/i).fill(testEmail);
    await page.getByLabel(/senha/i).fill(testPassword);

    // 3. Submeter formulário
    await page.getByRole('button', { name: /entrar|login/i }).click();

    // 4. Verificar redirecionamento e acesso ao dashboard
    // Espera que a URL contenha '/teacher' ou vá para o dashboard
    await expect(page).toHaveURL(/\/teacher/, { timeout: 15000 });

    // 5. Confirmar funcionalidades específicas do perfil professor
    // Verifica se elementos do dashboard do professor estão visíveis
    await expect(page.getByText(/minhas turmas/i)).toBeVisible();
    
    // Tirar screenshot do sucesso
    await page.screenshot({ path: 'test-results/teacher-login-success.png' });
  });

  test('Deve exibir erro para credenciais incorretas', async ({ page }) => {
    await page.goto('/login');
    
    await page.getByLabel(/email/i).fill(process.env.E2E_TEACHER_EMAIL || 'teacher@demo.com');
    await page.getByLabel(/senha/i).fill('senha_errada_123');
    await page.getByRole('button', { name: /entrar|login/i }).click();

    // Verificar mensagem de erro
    // Ajustar o seletor conforme a implementação real do toast ou mensagem de erro
    await expect(page.getByText(/erro|inválid|incorret/i)).toBeVisible();
    
    // Tirar screenshot do erro
    await page.screenshot({ path: 'test-results/login-error.png' });
  });

});
