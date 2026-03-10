require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.BIBLE_API_KEY;
const BASE_URL = process.env.BIBLE_API_URL || 'https://api.scripture.api.bible/v1';

if (!API_KEY || API_KEY === 'your_api_key_here') {
  console.warn('\n⚠️  WARNING: No API key set. Open .env and add your BIBLE_API_KEY.\n');
}

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// Proxy all /api/bible/* requests to api.bible
app.get('/api/bible/*', async (req, res) => {
  if (!API_KEY || API_KEY === 'your_api_key_here') {
    return res.status(503).json({ error: 'API key not configured. Add BIBLE_API_KEY to your .env file.' });
  }

  const apiPath = req.params[0];
  const queryString = new URLSearchParams(req.query).toString();
  const url = `${BASE_URL}/${apiPath}${queryString ? '?' + queryString : ''}`;

  try {
    const response = await fetch(url, {
      headers: { 'api-key': API_KEY }
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    res.json(data);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(500).json({ error: 'Failed to reach API.Bible' });
  }
});

app.listen(PORT, () => {
  console.log(`\n✦ Scripture Reader running at http://localhost:${PORT}\n`);
});
