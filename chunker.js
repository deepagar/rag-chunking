// chunker.js
// Splits a long string into overlapping pieces.
// This file does no network calls, so you can test it for free.

function chunkText(text, chunkSize = 500, overlap = 50) {
  if (overlap >= chunkSize) {
    throw new Error('Overlap must be smaller than chunk size');
  }

  // Collapse line breaks and repeated spaces from PDF text into single spaces
  const clean = text.replace(/\s+/g, ' ').trim();

  const chunks = [];
  // How far to move forward each time. With size 500 and overlap 50,
  // each new chunk starts 450 characters after the previous one.
  const step = chunkSize - overlap;
  let start = 0;

  while (start < clean.length) {
    const end = start + chunkSize;
    chunks.push({
      id: chunks.length,
      start: start,
      text: clean.slice(start, end),
    });
    // Stop once a chunk reaches the end of the text
    if (end >= clean.length) break;
    start += step;
  }

  return chunks;
}

module.exports = { chunkText };