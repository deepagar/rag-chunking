// server.js
// The backend. It receives PDFs and questions from the browser,
// and it is the only place that uses your secret API key.

// Load .env first, so OPENAI_API_KEY exists before other files create the OpenAI client
require('dotenv').config();

const path = require('path');
const express = require('express');
const multer = require('multer');       // receives uploaded files
const pdfParse = require('pdf-parse');  // extracts text from PDFs
const OpenAI = require('openai');
const { chunkText } = require('./chunker');
const { embedTexts, findRelevantChunks, MIN_SCORE } = require('./retriever');

// Change this if OpenAI retires the model
const CHAT_MODEL = 'gpt-4o-mini';

const app = express();
const client = new OpenAI();

// Keep uploads in memory (not on disk), limit size to 20 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

app.use(express.json());
// Serve everything in public/ (index.html, client.js, styles.css) to the browser
app.use(express.static(path.join(__dirname, 'public')));

// Stored in memory. This is simple for learning, and it resets when the server restarts.
let store = { fileName: null, chunks: [] };

// POST /api/upload: receive a PDF, split it into chunks, and embed them
app.post('/api/upload', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF was uploaded.' });
    }

    const chunkSize = Number(req.body.chunkSize) || 500;
    const overlap = req.body.overlap === undefined ? 50 : Number(req.body.overlap);

    const parsed = await pdfParse(req.file.buffer);
    const pieces = chunkText(parsed.text, chunkSize, overlap);

    if (pieces.length === 0) {
      return res.status(400).json({
        error: 'No readable text found. Scanned PDFs (images of text) are not supported.',
      });
    }

    // One API call embeds all chunks at once
    const vectors = await embedTexts(pieces.map((p) => p.text));
    pieces.forEach((p, i) => (p.embedding = vectors[i]));

    store = { fileName: req.file.originalname, chunks: pieces };

    // Send chunks to the browser, but not the embeddings (they are long lists of numbers)
    res.json({
      fileName: store.fileName,
      pages: parsed.numpages,
      chunkSize,
      overlap,
      chunks: pieces.map((p) => ({ id: p.id, start: p.start, text: p.text })),
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

// POST /api/ask: find relevant chunks, then answer using only those chunks
app.post('/api/ask', async (req, res) => {
  try {
    const question = (req.body.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Please type a question.' });
    }
    if (store.chunks.length === 0) {
      return res.status(400).json({ error: 'Upload a PDF first.' });
    }

    const [questionVector] = await embedTexts([question]);
    const { found, matches } = findRelevantChunks(questionVector, store.chunks);

    if (!found) {
      return res.status(404).json({
        error: `I couldn't find anything about that in "${store.fileName}". Try different words.`,
      });
    }

    const context = matches
      .map((m) => `[Chunk ${m.chunk.id}]\n${m.chunk.text}`)
      .join('\n\n');

    const completion = await client.chat.completions.create({
      model: CHAT_MODEL,
      messages: [
        {
          role: 'system',
          content:
            'Answer the question using ONLY the chunks provided. ' +
            'If the chunks do not contain the answer, say you cannot find it in the document.',
        },
        { role: 'user', content: `Chunks:\n${context}\n\nQuestion: ${question}` },
      ],
    });

    res.json({
      answer: completion.choices[0].message.content,
      sources: matches.map((m) => ({
        id: m.chunk.id,
        score: Number(m.score.toFixed(3)),
        text: m.chunk.text,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Render sets PORT automatically when you deploy. Locally, we use 3000.
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});