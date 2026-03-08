
import { test, expect } from '@playwright/test';

test.describe('Material Visibility Security Check', () => {
    let teacherContext;
    let studentContext;
    let className;
    let materialId;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `SecTest ${Date.now()}`;
    });

    test('Hidden material should NOT be accessible by student', async () => {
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
        await teacherPage.fill('input[placeholder="Ex: Matemática"]', 'Security Subject');
        await teacherPage.fill('input[placeholder="2024.1"]', '2026.1');
        await teacherPage.click('button:has-text("Salvar Turma")');
        
        await teacherPage.waitForSelector(`h3:has-text("${className}")`);
        await teacherPage.click(`h3:has-text("${className}")`);
        
        // Add Student (to ensure student sees the class)
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs = teacherPage.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('Aluno Teste');
        await inputs.nth(1).fill('2026001'); 
        await inputs.nth(2).fill('aluno@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        teacherPage.on('dialog', dialog => dialog.accept());
        await teacherPage.waitForSelector('text=Aluno Teste');

        // 2. Add HIDDEN Material
        await teacherPage.click('button:has-text("Conteúdo")');
        await teacherPage.click('button:has-text("Adicionar Material")');
        const matInputs = teacherPage.locator('div[role="dialog"] input');
        await matInputs.nth(0).fill('Secret Material'); // Title
        await matInputs.nth(2).fill('2026-03-08'); // Date
        await matInputs.nth(3).fill('http://secret.com'); // URL
        
        // Uncheck "Visível para alunos"
        // Need to find checkbox. It has label "Visível para alunos"
        await teacherPage.uncheck('input[type="checkbox"]');
        
        await teacherPage.click('div[role="dialog"] button:has-text("Adicionar")');
        
        // Wait for material in list with "Oculto" indicator or eye-off icon
        await teacherPage.waitForSelector('text=Secret Material');
        // Check for EyeOff icon or text (based on previous implementation)
        // Implementation shows "(Oculto)" text if hidden
        await expect(teacherPage.locator('text=Secret Material (Oculto)')).toBeVisible();

        // 3. Student Check
        await studentPage.goto('http://localhost:3002');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        // Check Dashboard (Materials Section)
        // Should NOT see "Secret Material"
        // Wait for dashboard load
        await studentPage.waitForSelector('text=Material Didático');
        
        // Explicitly wait a bit or verify absence
        await expect(studentPage.locator('text=Secret Material')).not.toBeVisible();

        // 4. API Direct Access Check
        // Use request context to hit the API directly
        const response = await studentPage.request.get('http://localhost:3002/api/v1/student/materials');
        const json = await response.json();
        
        // Verify JSON does NOT contain the secret material
        const secret = json.data.find(m => m.title === 'Secret Material');
        expect(secret).toBeUndefined();
    });
});
