import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { listPendingApprovals, getApproval, countPendingApprovals } from '../data/approvals.js';
import { resumeAgentWorkflow } from '../engine/executor.js';

export const approvalRoutes = Router();

// ---- LIST PENDING ----

approvalRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
    const approvals = await listPendingApprovals(req.user.uid, limit);
    res.json({ approvals, count: approvals.length });
  } catch (err) {
    console.error('[approvals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- COUNT (for the dashboard's Needs Attention band) ----

approvalRoutes.get('/count', verifyToken, async (req, res) => {
  try {
    res.json({ count: await countPendingApprovals(req.user.uid) });
  } catch (err) {
    console.error('[approvals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- SINGLE ----

approvalRoutes.get('/:id', verifyToken, async (req, res) => {
  try {
    const approval = await getApproval(req.params.id, req.user.uid);
    // 404 on someone else's approval, never 403 — matches the ownership
    // convention used across agents.js and workflow.js.
    if (!approval || approval.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const { resumeState, ...safe } = approval;   // parked run state is never sent to the client
    res.json({ approval: safe });
  } catch (err) {
    console.error('[approvals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- DECIDE ----

approvalRoutes.post('/:id/decide', verifyToken, async (req, res) => {
  try {
    const { decision, note } = req.body || {};
    if (decision !== 'approved' && decision !== 'rejected') {
      return res.status(400).json({ error: "decision must be 'approved' or 'rejected'" });
    }

    // resumeAgentWorkflow re-runs the rest of the workflow inline. That is the
    // same shape as POST /agents/my/:id/run, which also holds the request open
    // for the length of the run.
    const result = await resumeAgentWorkflow(
      req.params.id, req.user.uid, decision,
      typeof note === 'string' ? note.slice(0, 1000) : undefined,
    );

    if (result?.notFound)       return res.status(404).json({ error: 'Not found' });
    if (result?.expired)        return res.status(410).json({ error: result.error });
    if (result?.alreadyDecided) return res.status(409).json({ error: result.error });

    res.json({ decision, result });
  } catch (err) {
    console.error('[approvals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
