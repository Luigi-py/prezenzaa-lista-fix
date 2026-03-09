import { test, expect, request } from '@playwright/test';

test.describe('Vercel Deployment Diagnosis', () => {
  
  test('DNS Resolution and Basic Connectivity', async ({ page, baseURL }) => {
    const TARGET_URL = baseURL || 'http://localhost:3000';
    console.log(`Testing connectivity to: ${TARGET_URL}`);
    try {
      const response = await page.goto(TARGET_URL, { timeout: 10000 });
      console.log(`Status Code: ${response?.status()}`);
      console.log(`Status Text: ${response?.statusText()}`);
      console.log(`URL: ${response?.url()}`);
      
      // Check for Vercel 404 specific headers or body
      const content = await page.content();
      if (content.includes('Code: NOT_FOUND') || content.includes('404: NOT_FOUND')) {
        console.error('CRITICAL: Vercel 404 Error Page detected.');
      }
      
      expect(response?.status()).toBe(200);
    } catch (error) {
      console.error('Connection failed:', error);
      throw error;
    }
  });

  test('Server Response Headers', async ({ request, baseURL }) => {
    const TARGET_URL = baseURL || 'http://localhost:3000';
    const response = await request.get(TARGET_URL);
    const headers = response.headers();
    console.log('Response Headers:', JSON.stringify(headers, null, 2));
    
    // Check if it's served by Vercel (only relevant if actually deployed)
    // expect(headers['server']).toContain('Vercel'); 
  });

  test('Static Asset Availability', async ({ request, baseURL }) => {
    const TARGET_URL = baseURL || 'http://localhost:3000';
    // Try to fetch a known static asset (e.g., favicon or next.svg if standard)
    // Or just check if the main page returns HTML
    const response = await request.get(TARGET_URL);
    const contentType = response.headers()['content-type'];
    console.log('Main Page Content-Type:', contentType);
    expect(contentType).toContain('text/html');
  });

});
