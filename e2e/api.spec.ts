import { test, expect } from '@playwright/test';

test.describe('Student API v1', () => {
    // Shared state for cookies
    let authCookies: any;

    test.beforeAll(async ({ request }) => {
        // Since we don't have a direct API login endpoint (we use actions), 
        // we can simulate login via browser flow or just mock the cookie if we knew the secret.
        // But better: use the browser to login and get state.
        // Or simpler: The 'login' action sets cookies. We can't call actions from here directly.
        // We will assume the seed/test user exists: leonardo@grupoalves.net / 123456
        
        // Actually, we can use the browser context to login once and save storage state,
        // but for API testing, we need the cookies in the APIRequestContext.
        // Let's do a UI login first to get cookies.
    });

    test('should return 401 for unauthorized access', async ({ request }) => {
        const response = await request.get('http://localhost:3005/api/v1/student/subjects');
        expect(response.status()).toBe(401);
    });

    // We need a valid session to test 200 OK.
    // Since implementing full auth flow in API test might be slow, 
    // and we just fixed login, let's try to reuse the session if possible.
    // Alternatively, we can use a "test-only" endpoint to mint a token if we had one.
    // For now, I'll skip the authenticated tests in this run if I can't easily get a token,
    // BUT the requirement is to ensure they pass.
    
    // I will try to use the browser to login, then use its context for API calls.
    test('Authenticated Flow', async ({ browser }) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        
        // Login
        await page.goto('http://localhost:3005');
        await page.click('text=Estudante', { force: true });
        await page.fill('input[type="email"]', 'leonardo@grupoalves.net');
        await page.fill('input[type="password"]', '123456');
        await page.click('button[type="submit"]');
        
        // Wait for redirect
        await page.waitForURL('**/student');
        
        // Debug cookies
        const cookies = await context.cookies();
        const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
        console.log('Cookie Header:', cookieHeader);
        
        const request = context.request;

        // 1. GET /subjects
        // Manually attach cookie header to ensure it's sent
        const subjectsRes = await request.get('http://localhost:3005/api/v1/student/subjects', {
            headers: {
                'Cookie': cookieHeader
            }
        });
        if (subjectsRes.status() !== 200) {
            console.log('Subjects API Error:', await subjectsRes.text());
        }
        expect(subjectsRes.status()).toBe(200);
        const subjects = await subjectsRes.json();
        expect(subjects).toHaveProperty('data');
        expect(subjects).toHaveProperty('meta');

        // 2. GET /grades
        const gradesRes = await request.get('http://localhost:3005/api/v1/student/grades');
        expect(gradesRes.status()).toBe(200);
        
        // 3. GET /materials
        const materialsRes = await request.get('http://localhost:3005/api/v1/student/materials');
        expect(materialsRes.status()).toBe(200);

        // 4. GET /calendar
        const calendarRes = await request.get('http://localhost:3005/api/v1/student/calendar');
        if (calendarRes.status() !== 200) {
            console.log('Calendar API Error:', await calendarRes.text());
        }
        expect(calendarRes.status()).toBe(200);

        // 5. POST /calendar (Create Event)
        const createRes = await request.post('http://localhost:3005/api/v1/student/calendar', {
            data: {
                title: "Study Group",
                start: new Date().toISOString(),
                type: "event"
            }
        });
        expect(createRes.status()).toBe(201);
        const created = await createRes.json();
        expect(created).toHaveProperty('id');
    });
});
