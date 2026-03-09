import { test, expect } from '@playwright/test';

test.describe('Login flow for student student@demo.com', () => {

  test('should login successfully', async ({ page }) => {
    console.log('Navigating to login page...');
    await page.goto('http://localhost:3005');

    console.log('Selecting Estudante role...');
    await page.click('text=Estudante');

    console.log('Filling credentials...');
    await page.fill('input[name="email"]', 'student@demo.com');
    await page.fill('input[name="password"]', 'demo123');
  
    // Clear matricula just in case (though it should be optional now if email matches)
    const matriculaInput = page.locator('input[name="matricula"]');
    if (await matriculaInput.isVisible()) {
        await matriculaInput.fill('');
    }

    // 4. Click Login
    console.log('Clicking Login...');
    await page.click('button[type="submit"]');

    // 5. Wait for Response
    // We expect redirection to /student or an alert
    try {
        // Check for successful redirection
        await expect(page).toHaveURL(/\/student/, { timeout: 10000 });
        console.log('Login Successful! Redirected to /student');
        await page.screenshot({ path: 'login-success.png' });
    } catch (error) {
        console.log('Login did not redirect immediately. Checking for errors...');
        
        // Check for alert dialog
        page.on('dialog', async dialog => {
            console.log(`Alert message: ${dialog.message()}`);
            await dialog.dismiss();
        });

        // Take screenshot of failure state
        await page.screenshot({ path: 'login-failure.png' });
        
        // Check if we are still on login page
        if (page.url().includes('3005')) {
            console.log('Still on login page.');
        }
        
        throw error;
    }
  });
});
