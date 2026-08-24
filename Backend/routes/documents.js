import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { verifyToken } from '../middleware/auth.js';
import { safeErrorMessage } from '../lib/errors.js';

export const documentRoutes = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter(req, file, cb) {
    const allowed = [
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/json',
      'text/markdown',
    ];
    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(pdf|txt|csv|doc|docx|json|md)$/i)) {
      cb(null, true);
    } else {
      const err = new Error('Unsupported file type. Allowed: PDF, TXT, CSV, DOC, DOCX, JSON, MD');
      err.status = 400;
      cb(err);
    }
  },
});

// In-memory store per user uid → [document]
const store = new Map();

const MAX_DOCS_PER_USER = 20;
const MAX_TOTAL_BYTES_PER_USER = 50 * 1024 * 1024;

function getUserDocs(uid) {
  if (!store.has(uid)) store.set(uid, []);
  return store.get(uid);
}

// Extract readable text from buffer depending on mime type
function extractText(buffer, mimetype, filename) {
  if (
    mimetype === 'text/plain' ||
    mimetype === 'text/csv' ||
    mimetype === 'text/markdown' ||
    mimetype === 'application/json' ||
    filename.match(/\.(txt|csv|md|json)$/i)
  ) {
    return buffer.toString('utf8');
  }
  // For PDF/DOC we store the raw buffer as base64 and label it binary
  // A real impl would use pdf-parse or mammoth here
  return null;
}

// POST /api/documents — upload a file
documentRoutes.post('/', verifyToken, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const docs = getUserDocs(req.user.uid);
    const totalBytes = docs.reduce((sum, d) => sum + d.size, 0);
    if (docs.length >= MAX_DOCS_PER_USER || totalBytes + req.file.size > MAX_TOTAL_BYTES_PER_USER) {
      return res.status(413).json({ error: 'Storage limit reached' });
    }

    const text = extractText(req.file.buffer, req.file.mimetype, req.file.originalname);
    const doc = {
      id: uuidv4(),
      name: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      uploadedAt: new Date().toISOString(),
      // Store text if extractable, otherwise base64 blob
      text: text || null,
      blob: text ? null : req.file.buffer.toString('base64'),
    };

    getUserDocs(req.user.uid).push(doc);

    res.json({
      document: {
        id: doc.id,
        name: doc.name,
        size: doc.size,
        mimeType: doc.mimeType,
        uploadedAt: doc.uploadedAt,
        hasText: !!doc.text,
      },
    });
  } catch (err) {
if (err.status === 400) {
      return res.status(400).json({ error: err.message });
    }
    console.error('[documents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents — list user's documents (no content)
documentRoutes.get('/', verifyToken, (req, res) => {
  const docs = getUserDocs(req.user.uid).map(d => ({
    id: d.id,
    name: d.name,
    size: d.size,
    mimeType: d.mimeType,
    uploadedAt: d.uploadedAt,
    hasText: !!d.text,
  }));
  res.json({ documents: docs });
});

// GET /api/documents/:id/content — get document text for agents
documentRoutes.get('/:id/content', verifyToken, (req, res) => {
  const doc = getUserDocs(req.user.uid).find(d => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document not found' });
  res.json({
    id: doc.id,
    name: doc.name,
    mimeType: doc.mimeType,
    text: doc.text,
    blob: doc.blob,
    hasText: !!doc.text,
  });
});

// DELETE /api/documents/:id
documentRoutes.delete('/:id', verifyToken, (req, res) => {
  const uid = req.user.uid;
  const docs = getUserDocs(uid);
  const idx = docs.findIndex(d => d.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  docs.splice(idx, 1);
  res.json({ success: true });
});
