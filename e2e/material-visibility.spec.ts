import { test, expect } from '@playwright/test';

test.describe('Material Visibility', () => {
    test.setTimeout(60000); // Increase timeout to 60s
    // Shared state
    const teacherEmail = process.env.E2E_TEACHER_EMAIL || 'teacher@demo.com';
    const teacherPassword = process.env.E2E_TEACHER_PASSWORD || 'demo123';
    const studentEmail = process.env.E2E_STUDENT_EMAIL || 'student@demo.com';
    const studentPassword = process.env.E2E_STUDENT_PASSWORD || 'demo123';
    let materialTitle = `Material Test ${Date.now()}`;

    test('Teacher can create hidden material and Student cannot see it', async ({ browser }) => {
        // 1. Teacher Context
        const teacherContext = await browser.newContext();
        const teacherPage = await teacherContext.newPage();
        
        await teacherPage.goto('http://localhost:3005');
        await teacherPage.click('text=Professor');
        await teacherPage.fill('input[type="email"]', teacherEmail);
        await teacherPage.fill('input[type="password"]', teacherPassword);
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');
        
        // Go to first class
        await teacherPage.click('text=Ver Detalhes >> nth=0');
        await teacherPage.click('button:has-text("Conteúdo")');
        
        // Add Hidden Material
        await teacherPage.click('text=Adicionar Material');
        await teacherPage.fill('input[value=""]', materialTitle); // Title
        await teacherPage.fill('input[type="date"]', new Date().toISOString().split('T')[0]);
        // Uncheck visibility
        await teacherPage.uncheck('input[type="checkbox"]'); 
        await teacherPage.click('button:has-text("Adicionar")');
        
        // Verify in Teacher View
        await expect(teacherPage.locator(`text=${materialTitle}`)).toBeVisible();
        await expect(teacherPage.locator(`text=${materialTitle} (Oculto)`)).toBeVisible();

        // 2. Student Login
        const studentContext = await browser.newContext();
        const studentPage = await studentContext.newPage();
        
        await studentPage.goto('http://localhost:3005');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[name="email"]', 'student@demo.com');
        await studentPage.fill('input[name="password"]', 'demo123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');
        
        await studentPage.click('text=Materiais'); // Navigate to materials
        
        // Verify ABSENCE in Student View
        await expect(studentPage.locator(`text=${materialTitle}`)).toBeHidden();
        
        // 3. Teacher toggles visibility
        // Click the eye icon (title="Mostrar")
        // We need to find the specific row for our material. 
        // Locating by text and then finding the button inside the container/row
        const materialRow = teacherPage.locator('div.border', { hasText: materialTitle });
        await materialRow.locator('button[title="Mostrar"]').click();
        
        // Wait for update
        await expect(materialRow.locator(`text=${materialTitle} (Oculto)`)).toBeHidden();
        
        // 4. Student check again
        await studentPage.reload();
        await expect(studentPage.locator(`text=${materialTitle}`)).toBeVisible();
        
        // Cleanup
        await teacherPage.bringToFront();
        await materialRow.locator('button[title="Excluir"]').click();
        // Handle dialog
        teacherPage.on('dialog', dialog => dialog.accept());
    });
});
