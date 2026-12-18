// client.js
// Runs in the browser. It handles clicks, sends requests to server.js,
// and displays the results. It never sees your API key.

const pdfFile = document.getElementById('pdfFile');
const chunkSizeInput = document.getElementById('chunkSize');
const overlapInput = document.getElementById('overlap');
const uploadBtn = document.getElementById('uploadBtn');
const uploadStatus = document.getElementById('uploadStatus');
const chunksDiv = document.getElementById('chunks');
const questionInput = document.getElementById('question');
const askBtn = document.getElementById('askBtn');
const askStatus = document.getElementById('askStatus');
const answerDiv = document.getElementById('answer');

// Show a message under a button. Errors appear in red.
function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.className = isError ? 'status error' : 'status';
}

// Disable a button while a request runs, so users can't click twice
function setBusy(button, busy) {
  button.disabled = busy;
}

// Show every chunk so you can see how the PDF was split
function renderChunks(chunks) {
  chunksDiv.innerHTML = '';
  chunks.forEach((chunk) => {
    const box = document.createElement('div');
    box.className = 'chunk';

    const title = document.createElement('strong');
    title.textContent = `Chunk ${chunk.id} (starts at character ${chunk.start})`;

    const body = document.createElement('p');
    body.textContent = chunk.text; // textContent keeps PDF text as plain text

    box.append(title, body);
    chunksDiv.append(box);
  });
}

async function uploadPdf() {
  const file = pdfFile.files[0];
  if (!file) {
    setStatus(uploadStatus, 'Choose a PDF first.', true);
    return;
  }

  // The browser sends the file and both settings in one request
  const formData = new FormData();
  formData.append('pdf', file);
  formData.append('chunkSize', chunkSizeInput.value);
  formData.append('overlap', overlapInput.value);

  setBusy(uploadBtn, true);
  setStatus(uploadStatus, 'uploading and processing...');

  try {
    const response = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);

    setStatus(uploadStatus, `Done: ${data.chunks.length} chunks from ${data.fileName}`);
    renderChunks(data.chunks);
  } catch (err) {
    setStatus(uploadStatus, err.message, true);
  } finally {
    setBusy(uploadBtn, false);
  }
}

async function askQuestion() {
  const question = questionInput.value.trim();
  if (!question) {
    setStatus(askStatus, 'Type a question first.', true);
    return;
  }

  setBusy(askBtn, true);
  setStatus(askStatus, 'thinking...');
  answerDiv.innerHTML = '';

  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await response.json();

    // 404 means "not found in the chunks". We show it as a normal error message.
    if (!response.ok) throw new Error(data.error);

    setStatus(askStatus, '');
    answerDiv.textContent = data.answer;

    // The chunks the answer came from, collapsed by default
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `Sources (${data.sources.length} chunks)`;
    details.append(summary);

    data.sources.forEach((s) => {
      const p = document.createElement('p');
      p.textContent = `Chunk ${s.id} (similarity ${s.score}): ${s.text}`;
      details.append(p);
    });
    answerDiv.append(details);
  } catch (err) {
    setStatus(askStatus, err.message, true);
  } finally {
    setBusy(askBtn, false);
  }
}

uploadBtn.addEventListener('click', uploadPdf);
askBtn.addEventListener('click', askQuestion);
questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') askQuestion();
});