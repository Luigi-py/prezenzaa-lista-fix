import { test, expect } from '@playwright/test';

test.describe('Material View and Download Control', () => {
    test.setTimeout(60000);
    
    const teacherEmail = process.env.E2E_TEACHER_EMAIL || 'teacher@demo.com';
    const studentEmail = process.env.E2E_STUDENT_EMAIL || 'student@demo.com';
    const password = process.env.E2E_STUDENT_PASSWORD || 'demo123';
    
    const pdfTitle = `PDF Material ${Date.now()}`;
    const linkTitle = `Link Material ${Date.now()}`;

    test('Student sees Download only for PDF', async ({ browser }) => {
        // 1. Teacher creates materials
        const teacherContext = await browser.newContext();
        const teacherPage = await teacherContext.newPage();
        
        await teacherPage.goto('http://localhost:3005');
        await teacherPage.click('text=Professor');
        await teacherPage.fill('input[type="email"]', teacherEmail);
        await teacherPage.fill('input[type="password"]', password);
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');
        
        // Go to first class
        await teacherPage.click('text=Ver Detalhes >> nth=0');
        await teacherPage.click('button:has-text("Conteúdo")');
        
        // Add PDF
        await teacherPage.click('text=Adicionar Material');
        await teacherPage.fill('input[value=""]', pdfTitle);
        await teacherPage.selectOption('select', 'pdf');
        await teacherPage.fill('input[type="date"]', new Date().toISOString().split('T')[0]);
        await teacherPage.fill('input[placeholder="http://..."]', 'http://example.com/file.pdf');
        await teacherPage.click('button:has-text("Adicionar")');
        await expect(teacherPage.locator(`text=${pdfTitle}`)).toBeVisible();

        // Add Link
        await teacherPage.click('text=Adicionar Material');
        await teacherPage.fill('input[value=""]', linkTitle);
        await teacherPage.selectOption('select', 'link'); // or image/video
        await teacherPage.fill('input[type="date"]', new Date().toISOString().split('T')[0]);
        await teacherPage.fill('input[placeholder="http://..."]', 'http://example.com');
        await teacherPage.click('button:has-text("Adicionar")');
        await expect(teacherPage.locator(`text=${linkTitle}`)).toBeVisible();

        // 2. Student checks permissions
        const studentContext = await browser.newContext();
        const studentPage = await studentContext.newPage();
        
        await studentPage.goto('http://localhost:3005');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', 'student@demo.com');
        await studentPage.fill('input[type="password"]', 'demo123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');
        
        // Check Dashboard (Latest Materials)
        // Note: Dashboard might verify limited items. If not visible, check Materials page.
        await studentPage.click('text=Materiais'); // Go to dedicated page
        
        // Check PDF Item
        const pdfRow = studentPage.locator('div.group', { hasText: pdfTitle });
        await expect(pdfRow).toBeVisible();
        await expect(pdfRow.locator('text=Visualizar')).toBeVisible();
        await expect(pdfRow.locator('button[title="Download (PDF)"]')).toBeVisible();
        
        // Check Link Item
        const linkRow = studentPage.locator('div.group', { hasText: linkTitle });
        await expect(linkRow).toBeVisible();
        await expect(linkRow.locator('text=Visualizar')).toBeVisible();
        await expect(linkRow.locator('button[title="Download (PDF)"]')).toBeHidden();

        // Cleanup (Teacher)
        await teacherPage.bringToFront();
        
        // Delete PDF
        const pdfTeacherRow = teacherPage.locator('div.border', { hasText: pdfTitle });
        await pdfTeacherRow.locator('button[title="Excluir"]').click();
        
        // Delete Link
        const linkTeacherRow = teacherPage.locator('div.border', { hasText: linkTitle });
        await linkTeacherRow.locator('button[title="Excluir"]').click();
    });
});
