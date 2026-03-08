
import { test, expect } from '@playwright/test';

test.describe('Report Consistency Check', () => {
    let teacherContext;
    let studentContext;
    let className;
    let sessionACode;
    
    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `Consistency ${Date.now()}`; // Short name
    });

    test('Consistency between Student View and Teacher Report', async () => {
        const teacherPage = await teacherContext.newPage();
        const studentPage = await studentContext.newPage();

        // --- TEACHER SETUP ---
        await teacherPage.goto('http://localhost:3002');
        await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com');
        await teacherPage.fill('input[type="password"]', 'teste123');
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');

        // Create Class
        await teacherPage.click('text=Criar Nova Turma'); // Using the card text
        await teacherPage.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await teacherPage.fill('input[placeholder="Ex: Matemática"]', 'Test Subject');
        await teacherPage.fill('input[placeholder="2024.1"]', '2026.1');
        await teacherPage.click('button:has-text("Salvar Turma")');
        
        // Wait for class to appear and click "Gerenciar" or the card
        await teacherPage.waitForSelector(`h3:has-text("${className}")`);
        await teacherPage.click(`h3:has-text("${className}")`); // Click the card body to go to details
        
        // Add Student
        await teacherPage.waitForSelector('text=Adicionar Estudante');
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        
        // Fill Student Modal
        // Assuming order: Name, Matricula, Email
        const inputs = teacherPage.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('João Silva');
        await inputs.nth(1).fill('2026001');
        await inputs.nth(2).fill('aluno@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        
        // Handle Alert
        teacherPage.on('dialog', dialog => dialog.accept());
        // Wait for student in list
        await teacherPage.waitForSelector('text=João Silva');

        // Go back to Dashboard to start session
        await teacherPage.click('button:has-text("Voltar para Dashboard")');
        
        // Start Session A
        // Find the "Iniciar Chamada" button inside the card for this class
        // We need to target the specific card.
        // The card contains the class name.
        const classCard = teacherPage.locator(`div:has(h3:has-text("${className}"))`);
        await classCard.locator('button:has-text("Iniciar Chamada")').click();
        
        // Wait for Active Session Card
        await teacherPage.waitForSelector('text=Sessão Ativa');
        const pinElement = teacherPage.locator('span.font-mono');
        sessionACode = await pinElement.innerText();
        console.log('Session A Code:', sessionACode);

        // --- STUDENT ACTION ---
        await studentPage.goto('http://localhost:3002');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        // Check-in
        await studentPage.fill('input[placeholder="Digite o código"]', sessionACode);
        await studentPage.click('button:has-text("Registrar Presença")');
        
        // Wait for confirmation modal
        await studentPage.waitForSelector('text=Presença confirmada!');
        await studentPage.click('button:has-text("Fechar")');

        // --- TEACHER CLOSE SESSION A ---
        await teacherPage.bringToFront();
        await teacherPage.click('button:has-text("Encerrar")');
        // Wait for modal "Sucesso"
        await teacherPage.waitForSelector('text=Sucesso');
        await teacherPage.click('button:has-text("Entendido")');

        // --- TEACHER START SESSION B ---
        // Start another session
        await classCard.locator('button:has-text("Iniciar Chamada")').click();
        await teacherPage.waitForSelector('text=Sessão Ativa');
        // Don't need code, just close it immediately (nobody joins)
        await teacherPage.click('button:has-text("Encerrar")');
        // Wait for modal "Aula cancelada" or similar (returns success but message might vary)
        await teacherPage.waitForSelector('text=Sucesso'); // or Warning?
        // closeSession returns {success: true, message: "Aula cancelada..."}
        // The modal title depends on success/warning.
        // If 0 attendance, it returns success.
        await teacherPage.click('button:has-text("Entendido")');

        // --- VERIFY REPORTS ---
        // 1. Student View
        await studentPage.bringToFront();
        await studentPage.click('a[href="/student/attendance"]');
        await studentPage.waitForSelector(`text=${className}`);
        
        // Should show 1 presence
        // Verify stats.
        // The card for this class should say "100%" or "1 Presenças"
        const studentCard = studentPage.locator(`div:has(h3:has-text("${className}"))`);
        await expect(studentCard).toContainText('100%'); 
        // Or check presence count if displayed

        // 2. Teacher View
        await teacherPage.bringToFront();
        // Go to Class Details -> Analytics
        await classCard.locator('h3').click(); // Go to details
        await teacherPage.click('button:has-text("Relatórios")');
        
        // Verify Table
        // Should show João Silva with 100% attendance.
        // Should show "Total de Aulas: 1" (Session A). Session B should be ignored.
        
        // Check "Total de Aulas" card
        const totalClassesCard = teacherPage.locator('div:has-text("Total de Aulas")').last(); // Might match multiple
        // Better selector: The card inside ClassReports
        await expect(teacherPage.locator('text=Total de Aulas').locator('..').locator('p.text-2xl')).toHaveText('1');

        // Check Student Row
        const row = teacherPage.locator('tr:has-text("João Silva")');
        await expect(row).toContainText('100%');
        await expect(row).toContainText('1'); // Presenças
        await expect(row).toContainText('0'); // Faltas
    });
});
