const fileInput = document.querySelector('#pdfFile');
const summarizeBtn = document.querySelector('#summarizeBtn');
const statusEl = document.querySelector('#status');
const previewEl = document.querySelector('#preview');
const summaryEl = document.querySelector('#summary');
const pdfjs = window.pdfjsLib;

if (pdfjs) {
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.js';
} else {
  statusEl.textContent = 'PDF engine failed to load.';
  summarizeBtn.disabled = true;
}

fileInput.addEventListener('change', () => {
  summarizeBtn.disabled = !fileInput.files.length;
  summaryEl.innerHTML = '';
  previewEl.textContent = '';
  statusEl.textContent = '';
});

async function extractPdfText(file) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += content.items.map((item) => item.str).join(' ') + '\n';
  }
  return fullText.trim();
}

summarizeBtn.addEventListener('click', async () => {
  const file = fileInput.files[0];
  if (!file || !pdfjs) return;

  statusEl.textContent = 'Reading PDF...';
  summaryEl.innerHTML = '';

  try {
    const text = await extractPdfText(file);
    previewEl.textContent = text.slice(0, 2000);
    statusEl.textContent = 'Summarizing...';

    const res = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, text })
    });

    if (!res.ok) throw new Error(await res.text());

    const data = await res.json();
    if (data.plain_language_summary) {
      const findings =
        Array.isArray(data.key_findings) && data.key_findings.length
          ? `<h3>Key Findings</h3><ul>${data.key_findings
              .map((item) => `<li>${item}</li>`)
              .join('')}</ul>`
          : '';
      const recs =
        Array.isArray(data.recommendations) && data.recommendations.length
          ? `<h3>Recommendations</h3><ul>${data.recommendations
              .map((item) => `<li>${item}</li>`)
              .join('')}</ul>`
          : '';
      const confidence = data.confidence_level
        ? `<p><strong>Confidence:</strong> ${data.confidence_level}</p>`
        : '';
      summaryEl.innerHTML = `<p>${data.plain_language_summary}</p>${findings}${recs}${confidence}`;
    } else {
      summaryEl.textContent = data.raw || 'No summary received.';
    }
    statusEl.textContent = 'Done.';
  } catch (error) {
    console.error(error);
    statusEl.textContent = error.message || 'Failed to summarize.';
  }
});

