// retriever.js
// Turns text into embeddings and finds the chunks most similar to a question.
// An embedding is a list of numbers that represents the meaning of some text.
// Texts with similar meanings get similar lists of numbers.

const OpenAI = require('openai');

// Reads OPENAI_API_KEY from the environment. server.js loads .env first.
const client = new OpenAI();

const EMBEDDING_MODEL = 'text-embedding-3-small';

// Similarity score from 0 to 1. Below this, we treat the answer as "not found".
// Start here and adjust after testing with your own PDFs.
const MIN_SCORE = 0.35;

// Ask OpenAI to convert a list of texts into a list of embeddings
async function embedTexts(texts) {
  const response = await client.embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
  });
  return response.data.map((item) => item.embedding);
}

// Cosine similarity: how closely two lists of numbers point in the same direction.
// 1 means identical meaning, values near 0 mean unrelated.
function cosineSimilarity(a, b) {
  let dot = 0;
  let lengthA = 0;
  let lengthB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    lengthA += a[i] * a[i];
    lengthB += b[i] * b[i];
  }
  return dot / (Math.sqrt(lengthA) * Math.sqrt(lengthB));
}

// Compare the question against every chunk and return the best matches
function findRelevantChunks(questionVector, chunks, topK = 4) {
  const scored = chunks
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(questionVector, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  // Nothing good enough: even the best match is too weak
  const found = scored.length > 0 && scored[0].score >= MIN_SCORE;
  return { found, matches: scored };
}

module.exports = { embedTexts, findRelevantChunks, MIN_SCORE };