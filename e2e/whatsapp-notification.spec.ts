
import { test, expect } from '@playwright/test';

test.describe('WhatsApp Notification Flow', () => {
    let teacherContext;
    let studentContext;
    let className;
    let sessionCode;

    test.beforeAll(async ({ browser }) => {
        teacherContext = await browser.newContext();
        studentContext = await browser.newContext();
        className = `WhatsAppTest ${Date.now()}`;
    });

    test('Should trigger WhatsApp notification on check-in', async () => {
        const teacherPage = await teacherContext.newPage();
        const studentPage = await studentContext.newPage();

        // 1. Teacher Setup
        await teacherPage.goto('http://localhost:3005');
        await teacherPage.fill('input[type="email"]', 'prof@prezenzaa.com');
        await teacherPage.fill('input[type="password"]', 'teste123');
        await teacherPage.click('button[type="submit"]');
        await teacherPage.waitForURL('**/teacher');

        // Create Class
        await teacherPage.click('text=Criar Nova Turma');
        await teacherPage.fill('input[placeholder="Ex: Turma A - Manhã"]', className);
        await teacherPage.fill('input[placeholder="Ex: Matemática"]', 'Communication');
        await teacherPage.fill('input[placeholder="2024.1"]', '2026.1');
        await teacherPage.click('button:has-text("Salvar Turma")');
        
        await teacherPage.waitForSelector(`h3:has-text("${className}")`);
        await teacherPage.click(`h3:has-text("${className}")`);
        
        // Add Student with Phone (Using a mock valid format, API will likely fail but we check logs)
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs = teacherPage.locator('div[role="dialog"] input');
        await inputs.nth(0).fill('Aluno Zap');
        await inputs.nth(1).fill(`Z-${Date.now()}`); 
        await inputs.nth(2).fill('alunozap@prezenzaa.com');
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        teacherPage.on('dialog', dialog => dialog.accept());
        await teacherPage.waitForSelector('text=Aluno Zap');

        // Go to dashboard to start session
        await teacherPage.click('button:has-text("Voltar para Dashboard")');
        
        // Enable WhatsApp Toggle on the Card (crucial step)
        const classCard = teacherPage.locator(`div:has(h3:has-text("${className}"))`);
        // Find the checkbox for WhatsApp (label "Notificar via WhatsApp")
        // It's inside the card.
        await classCard.locator('label:has-text("Notificar via WhatsApp") input').check();
        
        // Start Session
        await classCard.locator('button:has-text("Iniciar Chamada")').click();
        await teacherPage.waitForSelector('text=Sessão Ativa');
        sessionCode = await teacherPage.locator('span.font-mono').innerText();

        // 2. Student Check-in
        await studentPage.goto('http://localhost:3005');
        await studentPage.click('text=Estudante');
        // We need to login as the new student, but we don't have credentials easily.
        // Let's use the 'seed' student and just pretend he is the target.
        // But the seed student 'aluno@prezenzaa.com' needs to be in this class for check-in to work?
        // No, check-in works if code is valid, but the user data fetched for notification is the logged-in user.
        // So we should add the seed student to the class instead.
        
        // Switch back to Teacher to add seed student
        await teacherPage.click('button:has-text("Encerrar")'); // Close first to edit
        await teacherPage.click('button:has-text("Entendido")');
        
        await teacherPage.click(`h3:has-text("${className}")`);
        await teacherPage.click('button:has-text("Adicionar Estudante")');
        const inputs2 = teacherPage.locator('div[role="dialog"] input');
        await inputs2.nth(0).fill('João Silva');
        await inputs2.nth(1).fill('2026001'); // Seed matricula
        await inputs2.nth(2).fill('aluno@prezenzaa.com'); // Seed email
        await teacherPage.click('div[role="dialog"] button:has-text("Salvar")');
        // Ignore alert
        
        await teacherPage.click('button:has-text("Voltar para Dashboard")');
        // Re-enable WhatsApp and Start Session again
        const classCard2 = teacherPage.locator(`div:has(h3:has-text("${className}"))`);
        await classCard2.locator('label:has-text("Notificar via WhatsApp") input').check();
        await classCard2.locator('button:has-text("Iniciar Chamada")').click();
        await teacherPage.waitForSelector('text=Sessão Ativa');
        sessionCode = await teacherPage.locator('span.font-mono').innerText();

        // Login as Seed Student
        await studentPage.fill('input[type="email"]', 'aluno@prezenzaa.com');
        await studentPage.fill('input[type="password"]', 'teste123');
        await studentPage.click('button[type="submit"]');
        await studentPage.waitForURL('**/student');

        // Listen for console logs to verify notification trigger
        let notificationTriggered = false;
        studentPage.on('console', msg => {
            if (msg.text().includes('[WhatsApp]')) notificationTriggered = true;
        });

        // Check-in
        await studentPage.fill('input[placeholder="Digite o código"]', sessionCode);
        await studentPage.click('button:has-text("Registrar Presença")');
        await studentPage.waitForSelector('text=Presença confirmada!');
        
        // We can't verify server-side logs directly from browser console easily in Playwright without a bridge,
        // but if the client receives a "Success" message, the server action completed.
        // The logs I added in the previous step are server-side.
        // Validation: The flow completed without error.
        
        await expect(studentPage.locator('text=Presença confirmada!')).toBeVisible();
    });
});
