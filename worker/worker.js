// worker/worker.js
require('dotenv').config();
const { Worker } = require('bullmq');
const Redis = require('ioredis');
const { Pool } = require('pg');
const { chromium } = require('playwright');

// Postgres pool
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Redis for BullMQ
const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });

// Worker listens to 'scrape' queue
const worker = new Worker('scrape', async (job) => {
  const { taskId, url, question } = job.data;

  // Mark as processing
  await pool.query(
    `UPDATE tasks SET status='processing', updated_at = NOW() WHERE id = $1`,
    [taskId]
  );

  try {
    // Validate URL
    try { new URL(url); } catch { throw new Error('Invalid URL'); }

    // Launch Playwright
    const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const content = await page.evaluate(() => {
      const main = document.querySelector('main') || document.body;
      const selectors = ['script', 'style', 'noscript', 'iframe'];
      selectors.forEach(s => main.querySelectorAll?.(s)?.forEach(n => n.remove()));
      return (main.innerText || '').slice(0, 12000);
    });

    await browser.close();

    // Build prompt
    const promptText = `
You are an assistant that reads website content and answers a user's question based only on that content.

--- SCRAPED CONTENT START ---
${content}
--- SCRAPED CONTENT END ---

User question:
${question}

Answer concisely and cite only info from the scraped content. If the answer cannot be determined from the content, say you could not find the information.
`;

    // Call Groq API (using built-in fetch)
    if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not set');

    const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: 'openai/gpt-oss-120b', // <-- Use a valid Groq model
    messages: [
      { role: 'system', content: 'You are a helpful assistant that answers concisely and accurately.' },
      { role: 'user', content: promptText }
    ],
    temperature: 0.0,
    max_tokens: 600
  })
});


    if (!groqResp.ok) {
      const errorText = await groqResp.text();
      throw new Error(`Groq API error: ${groqResp.status} ${errorText}`);
    }

    const groqJson = await groqResp.json();
    const answer = groqJson?.choices?.[0]?.message?.content?.trim() || 'No answer returned by model';

    // Save result to DB
    await pool.query(
      `UPDATE tasks SET status='completed', answer=$1, updated_at = NOW() WHERE id = $2`,
      [answer, taskId]
    );

    console.log('Job completed:', taskId);
  } catch (err) {
    console.error('Worker error for task', taskId, err.message || err);
    await pool.query(
      `UPDATE tasks SET status='failed', error=$1, updated_at = NOW() WHERE id = $2`,
      [(err.message || String(err)), taskId]
    );
    throw err;
  }
}, { connection: redis });

// Event logging
worker.on('completed', job => console.log('Completed job', job.id));
worker.on('failed', (job, err) => console.log('Failed job', job.id, err?.message));

console.log('Worker running...');
