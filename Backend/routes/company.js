import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getCompany, upsertCompany } from '../data/company.js';
import { safeErrorMessage } from '../lib/errors.js';

export const companyRoutes = Router();

const ALLOWED_FIELDS = [
  'name', 'industry', 'serviceArea', 'description', 'phone', 'website',
  'services', 'team', 'avgJobValue', 'targetCustomer', 'businessHours', 'monthlyRevenue',
];

companyRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const company = await getCompany(req.user.uid);
    res.json({ company: company || {} });
  } catch (err) {
console.error('[company] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

companyRoutes.put('/', verifyToken, async (req, res) => {
  try {
    const patch = {};
    for (const key of ALLOWED_FIELDS) {
      if (req.body[key] !== undefined) patch[key] = req.body[key];
    }
    const company = await upsertCompany(req.user.uid, patch);
    res.json({ company });
  } catch (err) {
console.error('[company] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
