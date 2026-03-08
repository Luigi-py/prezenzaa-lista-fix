import { test, expect } from '@playwright/test';

test.describe('Student Portal Navigation', () => {
    test.beforeEach(async ({ page }) => {
        // Login
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante', { force: true });
        await page.fill('input[type="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[type="password"]', '123456');
        await page.click('button[type="submit"]');
        await page.waitForURL('**/student');
    });

    test('should navigate to Subjects page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/subjects');
        await expect(page.locator('h1')).toContainText('Minhas Disciplinas');
        await expect(page.locator('input[placeholder="Buscar disciplina..."]')).toBeVisible();
    });

    test('should navigate to Calendar page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/calendar');
        await expect(page.locator('h1')).toContainText('Calendário Acadêmico');
        await expect(page.locator('text=Novo Evento')).toBeVisible();
    });

    test('should navigate to Grades page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/grades');
        await expect(page.locator('h1')).toContainText('Boletim Acadêmico');
        await expect(page.locator('text=Média Geral')).toBeVisible();
    });

    test('should navigate to Materials page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/materials');
        await expect(page.locator('h1')).toContainText('Materiais Didáticos');
        await expect(page.locator('select')).toBeVisible();
    });

    test('should navigate to Settings page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/settings');
        await expect(page.locator('h1')).toContainText('Configurações da Conta');
        await expect(page.locator('text=Dados Pessoais')).toBeVisible();
    });

    test('should navigate to ID Card page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/id-card');
        await expect(page.locator('h1')).toContainText('Carteirinha Digital');
        await expect(page.locator('text=Baixar Carteirinha (HD)')).toBeVisible();
    });

    test('should navigate to Attendance page', async ({ page }) => {
        await page.goto('http://localhost:3005/student/attendance');
        await expect(page.locator('h1')).toContainText('Histórico de Frequência');
        await expect(page.locator('text=Presença Geral')).toBeVisible();
    });
});
