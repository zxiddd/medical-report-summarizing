import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const pdfjsDist = path.join(__dirname, 'node_modules/pdfjs-dist');

app.use('/pdfjs', express.static(path.join(pdfjsDist, 'build')));
app.use(express.static(publicDir));
app.use(express.json({ limit: '6mb' }));

app.post('/api/summarize', async (req, res) => {
  try {
    const { text, filename = 'report.pdf' } = req.body || {};
    if (!text) return res.status(400).json({ error: 'Text is required' });
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: 'Missing OpenAI API key' });
    }

    const input = text.slice(0, 30000);
    const messages = [
      {
        role: 'system',
        content:
          'You are a medical report summarizer. Reply with JSON only containing: plain_language_summary (string, 1-3 short sentences in simple language), key_findings (array of short bullet strings), recommendations (array of short bullet strings), confidence_level (string: low, medium or high). Do not include explanations outside JSON.'
      },
      {
        role: 'user',
        content: `Filename: ${filename}\n\nReport Text:\n\n${input}`
      }
    ];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 700,
        messages
      })
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(response.status).json({ error: err });
    }

    const data = await response.json();
    const assistantText = data?.choices?.[0]?.message?.content?.trim();

    if (!assistantText) {
      return res.status(500).json({ error: 'No summary returned', details: data });
    }

    try {
      const parsed = JSON.parse(assistantText);
      return res.json(parsed);
    } catch {
      return res.json({ raw: assistantText });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to summarize', details: error.message });
  }
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

