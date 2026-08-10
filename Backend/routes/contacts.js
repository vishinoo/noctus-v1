/**
 * REST routes for the built-in CRM / contacts store.
 *
 * No external API — contacts are saved locally via data/contacts.js.
 * Agents write contacts automatically during workflow execution.
 * Users view and manage them here.
 *
 * Routes:
 *   GET    /api/contacts           — list contacts (latest first, default 200)
 *   POST   /api/contacts           — create or update a contact (de-duped by email)
 *   GET    /api/contacts/:id       — single contact
 *   DELETE /api/contacts/:id       — delete a contact
 *   GET    /api/contacts/export    — download as CSV
 */

import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { saveContact, getContacts, getContact, deleteContact, exportContactsCsv } from '../data/contacts.js';

export const contactRoutes = Router();

contactRoutes.use(verifyToken);

contactRoutes.get('/export', async (req, res) => {
  const csv = await exportContactsCsv(req.user.uid);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
  res.send(csv);
});

contactRoutes.get('/', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 200, 1000);
  const contacts = await getContacts(req.user.uid, limit);
  res.json(contacts);
});

contactRoutes.post('/', async (req, res) => {
  const { name, email, phone, company, notes, source } = req.body;
  if (!name && !email && !phone) {
    return res.status(400).json({ error: 'Provide at least one of: name, email, phone' });
  }
  const contact = await saveContact(req.user.uid, { name, email, phone, company, notes, source });
  res.json(contact);
});

contactRoutes.get('/:id', async (req, res) => {
  const contact = await getContact(req.user.uid, req.params.id);
  if (!contact) return res.status(404).json({ error: 'Contact not found' });
  res.json(contact);
});

contactRoutes.delete('/:id', async (req, res) => {
  await deleteContact(req.user.uid, req.params.id);
  res.json({ ok: true });
});
