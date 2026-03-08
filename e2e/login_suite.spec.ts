import { test, expect } from '@playwright/test';

test.describe('Login Functionality', () => {
    
    test.beforeEach(async ({ page }) => {
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante');
    });

    test('Should login successfully with valid credentials', async ({ page }) => {
        console.log('[TEST] Attempting valid login...');
        await page.fill('input[name="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[name="password"]', '123456');
        
        // Ensure matricula is empty to test auto-claim
        await page.fill('input[name="matricula"]', '');

        await page.click('button[type="submit"]');

        // Verify redirection
        await expect(page).toHaveURL(/\/student/, { timeout: 10000 });
        console.log('[PASS] Login successful.');
    });

    test('Should show error with invalid password', async ({ page }) => {
        console.log('[TEST] Attempting invalid password...');
        await page.fill('input[name="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[name="password"]', 'wrongpass');
        
        // Handle alert
        let alertMessage = '';
        page.on('dialog', async dialog => {
            alertMessage = dialog.message();
            console.log(`[ALERT] ${alertMessage}`);
            await dialog.dismiss();
        });

        await page.click('button[type="submit"]');
        
        // Wait a bit for server response
        await page.waitForTimeout(2000);
        
        // Since we use window.alert, checking the variable
        // In a real app, we should use UI toasts, but here we validate the alert content if possible
        // Or check we are still on the same page
        expect(page.url()).toContain('3005');
        expect(page.url()).not.toContain('/student');
        console.log('[PASS] Blocked invalid login.');
    });

    test('Should validate empty fields', async ({ page }) => {
        console.log('[TEST] Attempting empty fields...');
        // Just click submit
        await page.click('button[type="submit"]');
        
        // HTML5 validation usually prevents submission or shows tooltip
        // Playwright can check validity
        const emailInput = page.locator('input[name="email"]');
        const isValid = await emailInput.evaluate((e: HTMLInputElement) => e.checkValidity());
        
        expect(isValid).toBe(false);
        console.log('[PASS] HTML5 validation prevented submission.');
    });
});
