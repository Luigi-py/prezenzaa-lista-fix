
import { test, expect } from '@playwright/test';

test.describe('Teacher Report Consistency', () => {
    let teacherContext;
    let studentContext;
    let className;
    let sessionCode;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `TestReport ${Date.now()}`;
    });

    test('Full consistency check: Create Class -> Student Checkin -> Verify Both Views', async () => {
        const teacherPage = await teacherContext.newPage();
        const studentPage = await studentContext.newPage();

        // 1. Teacher Setup
        await teacherPage.goto('http://localhost:3005');
        try {
            await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com', { timeout: 10000 });
        } catch (e) {
            console.log("Retrying navigation...");
            await teacherPage.goto('http://localhost:3005');
            await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com');
        }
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
        await inputs.nth(0).fill('Aluno Teste');
        await inputs.nth(1).fill('2026001'); // Using known matricula
        await inputs.nth(2).fill('aluno@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        teacherPage.on('dialog', dialog => dialog.accept());
        await teacherPage.waitForSelector('text=Aluno Teste');

        // Start Session
        await teacherPage.click('button:has-text("Voltar para Dashboard")');
        const classCard = teacherPage.locator(`div:has(h3:has-text("${className}"))`);
        await classCard.locator('button:has-text("Iniciar Chamada")').click();
        await teacherPage.waitForSelector('text=Sessão Ativa');
        sessionCode = await teacherPage.locator('span.font-mono').innerText();

        // 2. Student Check-in
        await studentPage.goto('http://localhost:3005');
        try {
            await studentPage.click('text=Estudante', { timeout: 10000 });
        } catch (e) {
            await studentPage.goto('http://localhost:3005');
            await studentPage.click('text=Estudante');
        }
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        await studentPage.fill('input[placeholder="Digite o código"]', sessionCode);
        await studentPage.click('button:has-text("Registrar Presença")');
        await studentPage.waitForSelector('text=Presença confirmada!');
        await studentPage.click('button:has-text("Fechar")');

        // 3. Close Session
        await teacherPage.bringToFront();
        await teacherPage.click('button:has-text("Encerrar")');
        await teacherPage.waitForSelector('text=Sucesso');
        await teacherPage.click('button:has-text("Entendido")');

        // 4. Verify Student Report
        await studentPage.bringToFront();
        await studentPage.click('a[href="/student/attendance"]');
        await expect(studentPage.locator(`text=${className}`)).toBeVisible();
        await expect(studentPage.locator(`text=${className}`).locator('..').locator('text=100%')).toBeVisible();

        // 5. Verify Teacher Report
        await teacherPage.bringToFront();
        await teacherPage.click(`h3:has-text("${className}")`);
        await teacherPage.click('button:has-text("Relatórios")');
        
        // Check Metrics
        await expect(teacherPage.locator('text=Total de Aulas').locator('..').locator('p.text-2xl')).toHaveText('1');
        
        // Check Student Table
        const row = teacherPage.locator('tr:has-text("Aluno Teste")');
        await expect(row).toBeVisible();
        await expect(row).toContainText('1'); // Presenças
        await expect(row).toContainText('100%');
    });
});
