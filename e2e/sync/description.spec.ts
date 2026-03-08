import { test, expect } from '@playwright/test';

test.describe('Real-time Description Sync', () => {
    test.setTimeout(120000);
    
    const teacherEmail = 'teacher@grupoalves.net';
    const studentEmail = 'student@grupoalves.net';
    const password = '123456';
    const className = `Sync Test ${Date.now()}`;
    const initialDesc = "Initial Description";
    const updatedDesc = "Updated Real-time Description " + Date.now();

    test.beforeAll(async ({ browser }) => {
        // Teacher creates class
        const page = await browser.newPage();
        await page.goto('http://localhost:3005');
        await page.click('text=Professor');
        await page.fill('input[type="email"]', teacherEmail);
        await page.fill('input[type="password"]', password);
        await page.click('button[type="submit"]');
        await page.waitForURL('**/teacher', { timeout: 60000 });
        
        await page.click('text=Criar Nova Turma');
        await page.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await page.fill('input[placeholder="Ex: Matemática"]', 'Sync Subject');
        await page.fill('input[placeholder="2024.1"]', '2024.2');
        await page.fill('input[type="number"]', '2024');
        await page.click('button:has-text("Salvar Turma")');
        // Wait for modal to close and class to appear
        await expect(page.locator('text=Nova Turma')).toBeHidden({ timeout: 15000 });
        await expect(page.locator(`text=${className}`)).toBeVisible({ timeout: 15000 });
        
        // Add student
        await page.click(`text=${className}`);
        await page.click('text=Adicionar Estudante');
        await page.fill('input[label="Nome Completo"]', 'Student Sync');
        await page.fill('input[label="Matrícula"]', 'SYNC001');
        await page.fill('input[label="Email"]', studentEmail);
        await page.click('button:has-text("Salvar")');
        
        // Set initial description
        await page.click('text=Configurações');
        await page.fill('textarea', initialDesc);
        await page.click('button:has-text("Salvar Alterações")');
        
        await page.close();
    });

    test('should sync description update from teacher to student in real-time', async ({ browser }) => {
        // 1. Open Student Window
        const studentContext = await browser.newContext();
        const studentPage = await studentContext.newPage();
        await studentPage.goto('http://localhost:3005');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', studentEmail);
        await studentPage.fill('input[type="password"]', password);
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');
        
        await studentPage.click('text=Minhas Disciplinas');
        await studentPage.click('text=Ver Detalhes'); // Opens modal
        await expect(studentPage.locator('text=Descrição')).toBeVisible();
        await expect(studentPage.locator(`text=${initialDesc}`)).toBeVisible();

        // 2. Open Teacher Window (Simulate concurrent session)
        const teacherContext = await browser.newContext();
        const teacherPage = await teacherContext.newPage();
        await teacherPage.goto('http://localhost:3005');
        await teacherPage.click('text=Professor');
        await teacherPage.fill('input[type="email"]', teacherEmail);
        await teacherPage.fill('input[type="password"]', password);
        await teacherPage.click('button[type="submit"]');
        
        await teacherPage.click(`text=${className}`);
        await teacherPage.click('text=Configurações');
        
        // 3. Update Description
        await teacherPage.fill('textarea', updatedDesc);
        await teacherPage.click('button:has-text("Salvar Alterações")');
        
        // 4. Verify Sync on Student Page (without refresh)
        // Wait a bit for polling (3s)
        await expect(studentPage.locator(`text=${updatedDesc}`)).toBeVisible({ timeout: 10000 });
        
        await studentContext.close();
        await teacherContext.close();
    });
});
