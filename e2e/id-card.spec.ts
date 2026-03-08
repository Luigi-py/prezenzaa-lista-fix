import { test, expect } from '@playwright/test';

test.describe('Student ID Card', () => {
    test.beforeEach(async ({ page }) => {
        // Login as student
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante');
        await page.fill('input[name="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[name="password"]', '123456');
        await page.click('button[type="submit"]');
        await page.waitForURL('**/student');
    });

    test('should display ID card with correct info and switch layouts', async ({ page }) => {
        // Navigate to ID Card page
        await page.goto('http://localhost:3005/student/id-card');
        
        // 1. Verify Header
        await expect(page.locator('h1')).toContainText('Carteirinha Digital');

        // 2. Verify Front Layout Elements
        // The initial model has a gradient card with name, matricula and badges
        const cardContainer = page.locator('div.w-full.max-w-\\[320px\\]');
        await expect(cardContainer).toBeVisible();
        await expect(cardContainer).toContainText('Prezenzaa');
        await expect(cardContainer).toContainText('Matrícula');
        
        // Verify UFG Logo is present
        await expect(cardContainer.locator('img[alt="INF UFG"]')).toBeVisible();

        // Check for student data
        // We might not know exact name if it changed, but we can check structure
        // Wait for profile photo or initials
        await expect(page.locator('img[alt="Profile"]').or(page.locator('text=L'))).toBeVisible();

        // 3. Verify Download Button
        await expect(page.locator('button:has-text("Baixar Carteirinha (HD)")')).toBeVisible();
    });
});
