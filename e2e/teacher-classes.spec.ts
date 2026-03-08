import { test, expect } from '@playwright/test';

test.describe('Teacher Classes Management', () => {
    test.setTimeout(120000);
    
    const teacherEmail = 'teacher@grupoalves.net';
    const password = '123456';
    const className = `Class Test ${Date.now()}`;
    const updatedClassName = `Updated Class ${Date.now()}`;

    test.beforeEach(async ({ page }) => {
        // Login as teacher
        await page.goto('http://localhost:3005');
        await page.click('text=Professor');
        await page.fill('input[type="email"]', teacherEmail);
        await page.fill('input[type="password"]', password);
        await page.click('button[type="submit"]');
        await page.waitForURL('**/teacher');
    });

    test('should create, edit and delete a class with gamification', async ({ page }) => {
        // 1. Create Class
        await page.click('text=Criar Nova Turma');
        
        // Fill form
        await page.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await page.fill('input[placeholder="Ex: Matemática"]', 'Matemática Avançada');
        await page.fill('input[placeholder="2024.1"]', '2024.2');
        await page.fill('input[type="number"]', '2024'); // Year
        
        // Enable Gamification
        const gamificationCheckbox = page.locator('text=Habilitar Gamificação');
        await gamificationCheckbox.click();
        
        // Check Points input visibility and fill
        await expect(page.locator('text=Pontos por Presença')).toBeVisible();
        await page.fill('input[type="number"]', '20'); // Change from default 10
        
        await page.click('button:has-text("Salvar Turma")');
        
        // 2. Verify List
        await expect(page.locator(`text=${className}`)).toBeVisible();

        // 3. Edit Class (Go to Details -> Settings)
        await page.click(`text=${className}`); // Navigate to details
        await page.waitForURL('**/teacher/class/**');
        
        await page.click('text=Configurações');
        await page.fill('textarea[placeholder="Descrição da disciplina..."]', "Descrição Teste");
        // Note: Name editing might not be in Settings tab directly in my implementation?
        // Let's check Teacher Class Details page.
        // It has updateClassSettings. Does it have name input?
        // Assuming it does or we edit description.
        // Let's edit description.
        
        await page.click('button:has-text("Salvar Alterações")');
        
        // 4. Delete Class
        // We need to handle confirm dialog
        page.on('dialog', async dialog => {
            await dialog.accept();
        });

        await page.click('button:has-text("Excluir Turma")');
        
        // Verify Redirect to Dashboard
        await page.waitForURL('**/teacher');
        // Verify Deletion
        await expect(page.locator(`text=${className}`)).toBeHidden();
    });
});
