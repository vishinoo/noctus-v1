import React, { useState, useEffect } from 'react';
import api from '../lib/api.js';
import toast from 'react-hot-toast';

// The Overview-tab equivalent of AgentInputForm, but for agents whose
// trigger is `list_upload` — there's no typed-in inputSchema to fill out,
// the "run" IS uploading a file. Same upload + batch-progress-polling logic
// NodeEditor.jsx's trigger-node config panel already has (handleListUpload /
// listBatch there), just surfaced here so running the agent doesn't require
// opening the Node Editor at all.
export default function ListUploadCard({ instanceId, disabled, disabledTitle, T, navigate }) {
  const [uploading, setUploading] = useState(false);
  const [batch, setBatch] = useState(null);

  useEffect(() => {
    if (!batch || batch.done || !instanceId) return;
    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/agents/my/${instanceId}/upload-list/${batch.batchId}`);
        setBatch(prev => prev ? { ...prev, ...data } : prev);
        if (data.done) clearInterval(timer);
      } catch { clearInterval(timer); }
    }, 3000);
    return () => clearInterval(timer);
  }, [batch?.batchId, batch?.done, instanceId]);

  async function handleUpload(file) {
    if (!file || !instanceId) return;
    setUploading(true);
    setBatch(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post(`/agents/my/${instanceId}/upload-list`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`${data.queued} contacts queued — running in the background`);
      setBatch({ batchId: data.batchId, total: data.queued, processed: 0, succeeded: 0, failed: 0, done: false });
    } catch (err) {
      if (err.response?.status === 402) { toast.error('Add a payment method before running a campaign'); navigate?.('/billing'); }
      else toast.error(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: T.pad, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Input</div>
      <div style={{ fontSize: 11, color: T.sub, lineHeight: 1.5 }}>
        This agent runs once per row of a contact list — upload a .csv or .xlsx with your recipients to start.
      </div>
      <label style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        padding: '14px', borderRadius: 8, border: `1.5px dashed ${T.border}`,
        cursor: (uploading || disabled) ? 'default' : 'pointer',
        color: (uploading || disabled) ? T.sub : '#ccc', fontSize: 12, fontWeight: 600, background: '#141414',
      }} title={disabled ? disabledTitle : undefined}>
        {uploading ? (
          <div style={{ width: 12, height: 12, border: '1.5px solid #333', borderTopColor: '#888', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        )}
        {uploading ? 'Uploading…' : 'Choose a .csv or .xlsx file'}
        <input type="file" accept=".csv,.txt,.xlsx,.xls" disabled={uploading || disabled}
          onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ''; }}
          style={{ display: 'none' }} />
      </label>
      {batch && (
        <div style={{ padding: '9px 10px', background: '#141414', border: `1px solid ${T.border}`, borderRadius: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: T.sub, marginBottom: 6 }}>
            <span>{batch.done ? 'Campaign complete' : 'Running…'}</span>
            <span>{batch.processed} / {batch.total}</span>
          </div>
          <div style={{ height: 4, borderRadius: 3, background: '#0a0a0a', overflow: 'hidden', marginBottom: batch.done ? 6 : 0 }}>
            <div style={{ height: '100%', width: `${batch.total ? (batch.processed / batch.total) * 100 : 0}%`, background: batch.done ? '#4cd97a' : '#5B8AFF', transition: 'width 0.4s ease' }} />
          </div>
          {batch.done && (
            <div style={{ fontSize: 9, color: T.sub }}>{batch.succeeded} succeeded, {batch.failed} failed</div>
          )}
        </div>
      )}
    </div>
  );
}
