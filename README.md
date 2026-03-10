# Scripture Reader

A clean, minimal Bible reading time calculator. Select any passage, see how long it takes to read at 200 wpm, then build a spread-out reading schedule by days, weeks, or months.

## Setup

### 1. Get a free API key
Go to [scripture.api.bible](https://scripture.api.bible), create an account, and grab your API key.

### 2. Add your API key
Open the `.env` file and replace the placeholder:

```
BIBLE_API_KEY=your_actual_key_here
```

### 3. Install dependencies
```bash
npm install
```

### 4. Start the server
```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Development (auto-restart on changes)
```bash
npm run dev
```

## How it works
- The Express server proxies all requests to API.Bible, keeping your key hidden from the browser
- The frontend talks only to `/api/bible/...` on your local server — no key ever leaves the server
- Word count is based on plain text content; reading speed is fixed at 200 wpm

## File structure
```
scripture-reader/
├── .env              ← your API key goes here
├── server.js         ← Express proxy server
├── package.json
└── public/
    ├── index.html    ← app shell
    ├── style.css     ← all styles
    └── app.js        ← all frontend logic
```
