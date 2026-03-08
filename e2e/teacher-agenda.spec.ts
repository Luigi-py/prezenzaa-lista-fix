import { test, expect } from '@playwright/test';

test.describe('Teacher Agenda Management', () => {
    test.setTimeout(60000);
    
    const teacherEmail = 'teacher@grupoalves.net';
    const password = '123456';
    const eventTitle = `Event Test ${Date.now()}`;
    const updatedTitle = `Updated ${Date.now()}`;

    test.beforeEach(async ({ page }) => {
        // Login as teacher
        await page.goto('http://localhost:3005');
        await page.click('text=Professor');
        await page.fill('input[type="email"]', teacherEmail);
        await page.fill('input[type="password"]', password);
        await page.click('button[type="submit"]');
        await page.waitForURL('**/teacher');
        await page.click('text=Agenda');
    });

    test('should create, view, and edit an event', async ({ page }) => {
        // 1. Create Event
        await page.click('text=Novo Compromisso');
        await page.fill('input[placeholder="Ex: Entrega de Trabalho"]', eventTitle);
        await page.fill('textarea', 'Descrição do evento de teste');
        
        // Select target (Class)
        // Assuming default is "class" and select is populated
        // Just fill date/time to avoid conflicts (use far future)
        const futureDate = new Date();
        futureDate.setFullYear(futureDate.getFullYear() + 1);
        const dateStr = futureDate.toISOString().split('T')[0];
        
        await page.fill('input[type="date"]', dateStr);
        await page.fill('input[type="time"]', '10:00');
        
        // Select Class ID (assuming dropdown exists and has values, otherwise we select first option)
        const select = page.locator('select').nth(1); // Second select is targetId when class is selected
        // We need to wait for options or just select index 1 if available
        await select.selectOption({ index: 1 });

        await page.click('button:has-text("Agendar")');
        
        // 2. Verify View
        // Wait for modal close
        await expect(page.locator('text=Novo Compromisso').first()).toBeVisible(); // Button visible again
        // Check if event is listed
        await expect(page.locator(`text=${eventTitle}`)).toBeVisible();

        // 3. Edit Event
        // Find the card and click edit button (hidden by opacity usually, but playwright can click force)
        const card = page.locator('div', { hasText: eventTitle }).last(); // Ensure specific card container
        // Trigger hover to make button visible or just force click
        await card.hover();
        await card.locator('button[title="Editar Evento"]').click();
        
        // Change title
        await expect(page.locator('text=Editar Compromisso')).toBeVisible();
        await page.fill('input[placeholder="Ex: Entrega de Trabalho"]', updatedTitle);
        await page.click('button:has-text("Salvar Alterações")');
        
        // Verify Update
        await expect(page.locator(`text=${updatedTitle}`)).toBeVisible();
        await expect(page.locator(`text=${eventTitle}`)).toBeHidden();
    });

    test('should handle schedule conflicts', async ({ page }) => {
        // Attempt to create event at same time as existing (assuming previous test ran or data exists)
        // We create one, then another at same time
        const conflictTitle = `Conflict ${Date.now()}`;
        
        await page.click('text=Novo Compromisso');
        await page.fill('input[placeholder="Ex: Entrega de Trabalho"]', conflictTitle);
        
        const futureDate = new Date();
        futureDate.setFullYear(futureDate.getFullYear() + 1);
        const dateStr = futureDate.toISOString().split('T')[0];
        
        await page.fill('input[type="date"]', dateStr);
        await page.fill('input[type="time"]', '12:00'); // Different time from previous test
        
        const select = page.locator('select').nth(1);
        await select.selectOption({ index: 1 });
        
        await page.click('button:has-text("Agendar")');
        await expect(page.locator(`text=${conflictTitle}`)).toBeVisible();
        
        // Create Second Event Same Time
        await page.click('text=Novo Compromisso');
        await page.fill('input[placeholder="Ex: Entrega de Trabalho"]', conflictTitle + " 2");
        await page.fill('input[type="date"]', dateStr);
        await page.fill('input[type="time"]', '12:00');
        await select.selectOption({ index: 1 });
        
        // Listen for alert
        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('Conflito de horário');
            await dialog.accept();
        });
        
        await page.click('button:has-text("Agendar")');
    });
});
