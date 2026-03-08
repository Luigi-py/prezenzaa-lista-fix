import { test, expect } from '@playwright/test';

test.describe('Student Subjects Details', () => {
    test.beforeEach(async ({ page }) => {
        // Login as student
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante', { force: true });
        await page.fill('input[type="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[type="password"]', '123456');
        await page.click('button[type="submit"]');
        await page.waitForURL('**/student');
    });

    test('should open subject details modal and load content without error', async ({ page }) => {
        await page.goto('http://localhost:3005/student/subjects');
        
        // Wait for subjects to load
        await expect(page.locator('text=Minhas Disciplinas')).toBeVisible();
        
        // Click "Ver Detalhes" on the first subject card
        const firstCardBtn = page.locator('button:has-text("Ver Detalhes")').first();
        
        if (await firstCardBtn.count() > 0) {
            await firstCardBtn.click();
            
            // Wait for modal
            await expect(page.locator('h2:has-text("Detalhes da Disciplina")')).toBeVisible();
            
            // Verify NO error message
            await expect(page.locator('text=Erro ao carregar detalhes')).toBeHidden();
            
            // Check for content sections
            await expect(page.locator('text=Conteúdo Programático')).toBeVisible();
            await expect(page.locator('text=Bibliografia Básica')).toBeVisible();
            
            // Close modal
            await page.click('button:has-text("Fechar")');
            await expect(page.locator('h2:has-text("Detalhes da Disciplina")')).toBeHidden();
        }
    });

    test('should display teacher name correctly', async ({ page }) => {
        await page.goto('http://localhost:3005/student/subjects');
        
        // Wait for subjects to load
        await expect(page.locator('text=Minhas Disciplinas')).toBeVisible();
        
        // Check if "Professor:" text is present in any card or tooltip
        // We look for any element containing "Professor"
        const teacherText = page.locator('text=Professor').first();
        await expect(teacherText).toBeVisible();
    });
});
