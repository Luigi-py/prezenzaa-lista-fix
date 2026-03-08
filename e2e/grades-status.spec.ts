
import { test, expect } from '@playwright/test';

test.describe('Student Grades Status Logic', () => {
    let teacherContext;
    let studentContext;
    let className;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `GradesTest ${Date.now()}`;
    });

    test('Status should remain "Cursando" until class is concluded', async () => {
        const teacherPage = await teacherContext.newPage();
        const studentPage = await studentContext.newPage();

        // 1. Teacher Setup
        await teacherPage.goto('http://localhost:3002');
        await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com');
        await teacherPage.fill('input[type="password"]', 'teste123');
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');

        // Create Class
        await teacherPage.click('text=Criar Nova Turma');
        await teacherPage.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await teacherPage.fill('input[placeholder="Ex: Matemática"]', 'Test Subject');
        await teacherPage.fill('input[placeholder="2024.1"]', '2026.1');
        await teacherPage.click('button:has-text("Salvar Turma")');
        
        await teacherPage.waitForSelector(`h3:has-text("${className}")`);
        await teacherPage.click(`h3:has-text("${className}")`);
        
        // Add Student
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs = teacherPage.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('Aluno Notas');
        await inputs.nth(1).fill('2026999'); 
        await inputs.nth(2).fill('aluno@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        teacherPage.on('dialog', dialog => dialog.accept());
        await teacherPage.waitForSelector('text=Aluno Notas');

        // Add Grade (High score)
        await teacherPage.click('button:has-text("Lançar Nota")'); // Need to find specific button
        // The button is an icon in the table row.
        await teacherPage.locator('tr:has-text("Aluno Notas") button[title="Lançar Nota"]').click();
        
        const gradeInputs = teacherPage.locator('div[role="dialog"] input');
        await gradeInputs.nth(0).fill('Prova Final'); // Title
        await gradeInputs.nth(1).fill('10'); // Score
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        await teacherPage.waitForSelector('text=Nota lançada com sucesso!');
        await teacherPage.click('button:has-text("Entendido")'); // Or close alert

        // 2. Student Check (Should be "Cursando" despite high grade)
        await studentPage.goto('http://localhost:3002');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        await studentPage.click('a[href="/student/grades"]');
        await studentPage.waitForSelector(`text=${className}`);
        
        // Check status badge
        const statusBadge = studentPage.locator(`div:has(h3:has-text("${className}"))`).locator('span:has-text("Cursando")');
        await expect(statusBadge).toBeVisible();
        await expect(statusBadge).toHaveClass(/text-blue-700/);

        // 3. Conclude Class (Teacher)
        await teacherPage.bringToFront();
        await teacherPage.click('button:has-text("Configurações")');
        // We need a "Conclude Class" button or mechanism. 
        // Currently UI doesn't have it explicitly in the snippet I saw earlier (only delete).
        // I will simulate it by calling the API or assume there is a way to set status.
        // Or I implement the UI button now? The prompt asked for "logic", implies backend.
        // I'll update the class directly via API call from the test context to simulate "Concluded".
        
        // Fetch class ID from URL
        const url = teacherPage.url();
        const classId = url.split('/').pop();
        
        // Use teacher context to patch
        await teacherPage.request.patch(`http://localhost:3002/api/v1/classes/${classId}`, {
            data: { status: 'CONCLUDED' }
        });

        // 4. Student Check (Should be "Aprovado")
        await studentPage.bringToFront();
        await studentPage.reload();
        await studentPage.waitForSelector(`text=${className}`);
        
        const approvedBadge = studentPage.locator(`div:has(h3:has-text("${className}"))`).locator('span:has-text("Aprovado")');
        await expect(approvedBadge).toBeVisible();
        await expect(approvedBadge).toHaveClass(/text-green-700/);
    });
});
