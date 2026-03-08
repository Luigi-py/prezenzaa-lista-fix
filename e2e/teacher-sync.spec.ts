
import { test, expect } from '@playwright/test';

test.describe('Teacher Class Sync & Error Handling', () => {
    let teacherContext;
    let className;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        className = `SyncTest ${Date.now()}`;
    });

    test('Should load class details without error and allow sync', async () => {
        const page = await teacherContext.newPage();

        // 1. Login as Teacher
        await page.goto('http://localhost:3005');
        await page.fill('input[type="email"]', 'prof@prezenzaa.com');
        await page.fill('input[type="password"]', 'teste123');
        await page.click('button[type="submit"]');
        await page.waitForURL('**/teacher');

        // 2. Create a Class (to ensure we have one)
        await page.click('text=Criar Nova Turma');
        await page.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await page.fill('input[placeholder="Ex: Matemática"]', 'Sync Subject');
        await page.fill('input[placeholder="2024.1"]', '2026.1');
        await page.click('button:has-text("Salvar Turma")');
        
        // Wait for class card
        await page.waitForSelector(`h3:has-text("${className}")`);
        
        // 3. Enter Class Details
        await page.click(`h3:has-text("${className}")`);
        
        // 4. Verify Page Loaded (No crash)
        await expect(page.locator('h1')).toContainText(className);
        await expect(page.locator('text=Lista de Estudantes')).toBeVisible();

        // 5. Test Sync Button
        // Find the sync button (it has title "Sincronizar Lista")
        const syncBtn = page.locator('button[title="Sincronizar Lista"]');
        await expect(syncBtn).toBeVisible();
        
        // Click and verify loading state (spinner class)
        await syncBtn.click();
        // It might happen fast, so checking for spinner might be flaky, 
        // but we can check that the page didn't crash and is still interactive.
        await expect(page.locator('h1')).toBeVisible();
        
        // 6. Add a Student and Sync
        await page.click('button:has-text("Adicionar Estudante")');
        const inputs = page.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('Aluno Sync');
        await inputs.nth(1).fill(`S-${Date.now()}`); 
        await inputs.nth(2).fill('alunosync@teste.com');
        await page.click('div[role="dialog"] button:has-text("Salvar")');
        
        // Verify student appears
        await expect(page.locator('text=Aluno Sync')).toBeVisible();
        
        // Sync again to ensure it handles existing students
        await syncBtn.click();
        await expect(page.locator('text=Aluno Sync')).toBeVisible();
    });
});
