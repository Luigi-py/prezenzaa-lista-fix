
import { test, expect } from '@playwright/test';

test.describe('Single Student Attendance Scenario', () => {
    let teacherContext;
    let studentContext;
    let className;
    let sessionCode;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `SingleStudent ${Date.now()}`;
    });

    test('Flow: Create Class -> 1 Student Checkin -> Close Session -> Verify Reports', async () => {
        const teacherPage = await teacherContext.newPage();
        const studentPage = await studentContext.newPage();

        // 1. Teacher Login & Create Class
        await teacherPage.goto('http://localhost:3002');
        await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com');
        await teacherPage.fill('input[type="password"]', 'teste123');
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');

        await teacherPage.click('text=Criar Nova Turma');
        await teacherPage.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await teacherPage.fill('input[placeholder="Ex: Matemática"]', 'Test Subject');
        await teacherPage.fill('input[placeholder="2024.1"]', '2026.1');
        await teacherPage.click('button:has-text("Salvar Turma")');
        
        await teacherPage.waitForSelector(`h3:has-text("${className}")`);
        await teacherPage.click(`h3:has-text("${className}")`);
        
        // Add 1 Student
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs = teacherPage.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('João Único');
        await inputs.nth(1).fill(`M-${Date.now()}`); // Unique matricula
        await inputs.nth(2).fill('joao.unico@teste.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        teacherPage.on('dialog', dialog => dialog.accept());
        await teacherPage.waitForSelector('text=João Único');

        // Start Session
        await teacherPage.click('button:has-text("Voltar para Dashboard")');
        const classCard = teacherPage.locator(`div:has(h3:has-text("${className}"))`);
        await classCard.locator('button:has-text("Iniciar Chamada")').click();
        await teacherPage.waitForSelector('text=Sessão Ativa');
        sessionCode = await teacherPage.locator('span.font-mono').innerText();
        console.log('Session Code:', sessionCode);

        // 2. Student Login (Create new user logic implied by checkin or use existing?)
        // The student added above doesn't have a password yet (unless system sends email).
        // BUT we can use the "seed" student 'aluno@prezenzaa.com' if we add HIM to the class instead.
        // Let's Add 'aluno@prezenzaa.com' to the class to simplify login.
        
        await teacherPage.click(`h3:has-text("${className}")`); // Go back to details
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs2 = teacherPage.locator('div[role="dialog"] input');
        await inputs2.nth(0).fill('Aluno Teste');
        await inputs2.nth(1).fill('2026001'); // Matches seed
        await inputs2.nth(2).fill('aluno@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        // Might fail if already in class? Or duplicate? logic handles it.
        // Actually 'aluno@prezenzaa.com' might be in another class, but that's fine.
        
        // Login as Aluno
        await studentPage.goto('http://localhost:3002');
        await studentPage.click('text=Estudante');
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        // Check-in
        await studentPage.fill('input[placeholder="Digite o código"]', sessionCode);
        await studentPage.click('button:has-text("Registrar Presença")');
        await studentPage.waitForSelector('text=Presença confirmada!');
        await studentPage.click('button:has-text("Fechar")');

        // Verify Student Report (While Session OPEN)
        await studentPage.click('a[href="/student/attendance"]');
        // Should verify it shows "Presente" even if open
        // Need to find the row for this class
        await expect(studentPage.locator(`text=${className}`)).toBeVisible();
        // It might show 100% or "1 / 1"
        
        // 3. Teacher Close Session
        await teacherPage.bringToFront();
        await teacherPage.click('button:has-text("Voltar para Dashboard")'); // Ensure dashboard
        await teacherPage.click('button:has-text("Encerrar")');
        
        // Expect Success (Not Warning, because 1 student present out of 2 total is 50%... wait)
        // We added 2 students (João Único and Aluno Teste).
        // Aluno Teste present. João Único absent.
        // 50% attendance.
        // Should be valid.
        // Modal might be Warning ("50% ausente"). But should allow closing.
        await teacherPage.waitForSelector('text=Atenção'); // Likely warning due to João missing
        await teacherPage.click('button:has-text("Entendido")');

        // 4. Verify Teacher Report
        await teacherPage.click(`h3:has-text("${className}")`);
        await teacherPage.click('button:has-text("Relatórios")');
        
        // Check total sessions = 1
        await expect(teacherPage.locator('text=Total de Aulas').locator('..').locator('p.text-2xl')).toHaveText('1');
        
        // Check Aluno Teste = Present
        const row = teacherPage.locator('tr:has-text("Aluno Teste")'); // Or João Silva if seed name
        // Seed name is "João Silva" for 'aluno@prezenzaa.com'
        const rowSeed = teacherPage.locator('tr:has-text("João Silva")');
        await expect(rowSeed).toContainText('100%'); // or 50% if we ran other tests? No, new class.
        
        // Check João Único = Absent
        const rowJoao = teacherPage.locator('tr:has-text("João Único")');
        await expect(rowJoao).toContainText('0%');
    });
});
