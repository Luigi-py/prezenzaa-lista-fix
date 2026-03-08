import { test, expect } from '@playwright/test';

test.describe('Teacher Courses Management', () => {
    // Mock login or use existing flow
    // Assuming we have a teacher user: teacher@grupoalves.net / 123456 (or we create one)
    // Since I don't have the password for teacher, I'll rely on the existing teacher login if available, 
    // or skip the login step if I can reuse state.
    
    // For now, I will assume the teacher login works similar to student.
    
    test('should allow teacher to create a new course', async ({ page }) => {
        // Teacher Login
        await page.goto('http://localhost:3005');
        await page.click('text=Professor');
        await page.fill('input[type="email"]', 'teacher@grupoalves.net'); // Mock email
        await page.fill('input[type="password"]', '123456');
        await page.click('button[type="submit"]');
        
        // Wait for dashboard
        await page.waitForURL('**/teacher');

        // Navigate to Courses
        // Assuming there is a link in sidebar or I go directly
        await page.goto('http://localhost:3005/teacher/courses');
        
        // Open Modal
        await page.click('text=Novo Curso');
        
        // Fill Form
        await page.fill('input[value=""]', 'Engenharia de Dados'); // Name (first input)
        // Hard to target generic inputs without labels/ids, using placeholders or order
        
        // Use labels
        await page.fill('text=Nome do Curso', 'Engenharia de Dados');
        await page.fill('textarea', 'Curso focado em Big Data e Pipelines.');
        await page.fill('text=Coordenador', 'Dr. Silva');
        
        // Submit
        await page.click('button:has-text("Salvar")');
        
        // Verify
        await expect(page.locator('text=Engenharia de Dados')).toBeVisible();
    });
});
