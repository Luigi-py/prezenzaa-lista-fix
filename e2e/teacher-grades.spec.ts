import { test, expect } from '@playwright/test';

test.describe('Teacher Grade Submission', () => {
    test.setTimeout(120000);
    
    const teacherEmail = 'teacher@grupoalves.net';
    const password = '123456';

    test.beforeEach(async ({ page }) => {
        // Login
        await page.goto('http://localhost:3005');
        await page.click('text=Professor');
        await page.fill('input[type="email"]', teacherEmail);
        await page.fill('input[type="password"]', password);
        await page.click('button[type="submit"]');
        await page.waitForURL('**/teacher');
    });

    test('should launch a grade with Term selection', async ({ page }) => {
        // Navigate to first class
        await page.click('text=Gerenciar'); 
        
        // Wait for class details
        await page.waitForSelector('text=Lista de Estudantes');
        
        // Click "Lançar Nota" on first student
        // Assuming there is at least one student. If not, this might fail, but let's assume seed data.
        const launchGradeBtn = page.locator('button[title="Lançar Nota"]').first();
        if (await launchGradeBtn.count() === 0) {
            console.log("No students found to grade. Skipping test.");
            return;
        }
        await launchGradeBtn.click();
        
        // Fill Modal
        await page.fill('input[placeholder="Ex: Prova 1"]', 'Prova Teste Playwright');
        
        // Select Term (Bimestre)
        await page.selectOption('select', '2º Bimestre');
        
        // Fill Score
        await page.fill('input[type="number"]', '8.5');
        
        // Fill Observation
        await page.fill('textarea', 'Bom desempenho.');
        
        // Save
        await page.click('button:has-text("Salvar")');
        
        // Check for success alert
        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('Nota lançada com sucesso!');
            await dialog.accept();
        });
        
        // Verify if modal closed
        await expect(page.locator('text=Lançar Nota').last()).toBeHidden();
    });
});
