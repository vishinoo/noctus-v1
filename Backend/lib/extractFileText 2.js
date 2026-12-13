// Turns an uploaded file's raw buffer into plain text the AI engine can read.
// Every format collapses to a single string here — spreadsheet tabs render as
// CSV blocks — so the rest of the pipeline (extractKnowledge, __memory) never
// needs to know a given file wasn't already plain text.
//
// Libraries are dynamically imported per-format so a request for a .txt file
// never pays the cost of loading pdf.js/mammoth/xlsx.
export const SUPPORTED_KNOWLEDGE_EXTS = ['txt', 'md', 'csv', 'json', 'pdf', 'docx', 'xlsx', 'xls'];

export async function extractFileText(buffer, originalname) {
  const ext = originalname.split('.').pop()?.toLowerCase();

  if (ext === 'pdf') {
    // The legacy Node build avoids pdf.js's browser-only DOM/canvas paths —
    // text extraction doesn't need rendering, so the "cannot polyfill
    // DOMMatrix/Path2D" warnings it logs are harmless noise.
    const pdfjsLib = (await import('pdfjs-dist/legacy/build/pdf.js')).default;
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, disableFontFace: true }).promise;
    let text = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(it => it.str).join(' ') + '\n';
    }
    return text.trim();
  }

  if (ext === 'docx') {
    const mammoth = (await import('mammoth')).default;
    const { value } = await mammoth.extractRawText({ buffer });
    return value.trim();
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const XLSX = (await import('xlsx')).default;
    const wb = XLSX.read(buffer, { type: 'buffer' });
    return wb.SheetNames
      .map(name => `--- ${name} ---\n${XLSX.utils.sheet_to_csv(wb.Sheets[name])}`)
      .join('\n\n')
      .trim();
  }

  // txt/md/csv/json — already plain text
  return buffer.toString('utf-8');
}
