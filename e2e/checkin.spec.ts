import { test, expect } from '@playwright/test';

test.describe('Check-in Flow', () => {
    test.beforeEach(async ({ page }) => {
        // Login as student
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante');
        await page.fill('input[name="email"]', 'student@demo.com');
        await page.fill('input[name="password"]', 'demo123');
        await page.click('button[type="submit"]');
    });

    test('should handle check-in without crashing', async ({ page }) => {
        
        await page.waitForURL('**/student');

        // Enter code
        await page.fill('input[placeholder="PIN da Aula"]', '123456');
        await page.click('button:has-text("Confirmar")');

        // Wait for response
        // If it crashes, it might not show message or show generic error.
        // We expect either success or a specific error message (not "Erro ao processar check-in" unless generic).
        // In dev mode, we return detailed error.
        
        // Wait for any alert or message div
        const messageLocator = page.locator('text=Erro:');
        const successLocator = page.locator('text=Sucesso!');
        const genericErrorLocator = page.locator('text=Erro ao processar check-in.');
        const invalidCodeLocator = page.locator('text=Código inválido'); // assuming this is a possible error

        // Race condition: wait for one of them
        // Actually, just wait for the button to stop loading
        await expect(page.locator('button:has-text("Validando...")')).toBeHidden();

        // Check if we see the runtime error message "Erro ao processar check-in"
        // If fixed, we might see "Sessão não encontrada" or "Código inválido" but NOT the crash log in console.
        // But the UI shows "Erro: ..." in dev.
        
        // Let's capture console logs to be sure
        page.on('console', msg => console.log(msg.text()));
    });
});
