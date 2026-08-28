import React, { useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import NodeEditor from '../components/NodeEditor.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const CATEGORIES = ['Sales', 'Communication', 'Finance', 'Marketing', 'Support', 'E-Commerce', 'Reputation', 'HR', 'Analytics', 'Strategy', 'Scheduling', 'Content', 'Operations', 'CX'];

// Cost per single execution by node type
const NODE_COSTS = {
  // Trigger costs
  missed_call: 0.005, inbound_voice: 0.02, inbound_message: 0.0075,
  email_received: 0, shopify_cart_abandoned: 0, shopify_order_delivered: 0,
  cron_daily: 0, cron_weekly: 0, webhook: 0, form_submit: 0,
  // Node type costs
  ai: 0.002, loop: 0.008, condition: 0,
  // Action costs
  email: 0, sms: 0.0075, slack: 0, crm: 0, calendar: 0, sheets: 0,
  shopify: 0, web_search: 0.001, web_fetch: 0, scrape: 0.005,
  escalate: 0, wait: 0, memory_write: 0, memory_read: 0,
  rss_fetch: 0, generic: 0, save_contact: 0,
};

function getNodeCost(node) {
  if (node.type === 'trigger') return NODE_COSTS[node.triggerType] || 0;
  if (node.type === 'action')  return NODE_COSTS[node.actionType]  || 0;
  return NODE_COSTS[node.type] || 0;
}

function calcWorkflowCost(workflow) {
  const nodes = workflow?.nodes || [];
  const base = nodes.reduce((s, n) => s + getNodeCost(n), 0);
  return { base, withMarkup: base * 1.25 };
}

const ICONS = ['⚡','🤖','📞','📧','💼','🛒','📊','🎯','🔗','💬','🔍','📅','📈','🚀','💡','🔧','🎪','🌐','💰','🏆'];

const inputStyle = { width: '100%', background: '#050505', border: '1px solid #1a1a1a', borderRadius: 8, padding: '9px 12px', color: '#fff', fontSize: 12, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', transition: 'border-color 0.15s' };
const labelStyle = { fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.4)', display: 'block', marginBottom: 5 };
const focusIn  = e => e.target.style.borderColor = 'var(--n-line-2)';
const focusOut = e => e.target.style.borderColor = 'var(--n-border)';

export default function PublishPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0); // 0=choose, 1=build, 2=configure, 3=done
  const [buildMode, setBuildMode] = useState(null); // 'editor' | 'upload' | 'quickcreate'
  const [workflow, setWorkflow] = useState({ nodes: [], edges: [] });
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const fileRef = useRef();

  // Listing config
  const [title, setTitle]           = useState('');
  const [icon, setIcon]             = useState('⚡');
  const [description, setDescription] = useState('');
  const [category, setCategory]     = useState('');
  const [tags, setTags]             = useState('');
  const [listingType, setListingType] = useState('marketplace'); // 'marketplace' | 'internal'
  const [price, setPrice]           = useState('');

  const cost = calcWorkflowCost(workflow);
  const minPrice = parseFloat((cost.withMarkup).toFixed(4));
  const displayPrice = price ? parseFloat(price) : null;
  const priceOk = listingType === 'internal' || (displayPrice !== null && displayPrice >= minPrice);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('workflow', file);
      const { data } = await api.post('/agents/upload-workflow', form);
      setWorkflow(data.workflow || { nodes: data.nodes || [], edges: data.edges || [] });
      if (data.name) setTitle(data.name);
      if (data.tags) setTags(data.tags.join(', '));
      setStep(2);
    } catch (err) {
      toast.error('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handlePublish() {
    if (!title.trim()) return toast.error('Title is required');
    if (!description.trim()) return toast.error('Description is required');
    if (!category) return toast.error('Choose a category');
    if (listingType === 'marketplace' && (displayPrice === null || displayPrice < minPrice)) {
      return toast.error(`Minimum price is $${minPrice.toFixed(4)}`);
    }
    setPublishing(true);
    try {
      await api.post('/agents/publish', {
        workflow,
        title: title.trim(),
        description: description.trim(),
        category,
        icon,
        tags: tags.split(',').map(t => t.trim()).filter(Boolean),
        price: listingType === 'internal' ? 0 : (displayPrice || minPrice),
        internalOnly: listingType === 'internal',
      });
      toast.success('Agent published!');
      setStep(3);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Publish failed');
    } finally {
      setPublishing(false);
    }
  }

  function reset() {
    setStep(0); setBuildMode(null);
    setWorkflow({ nodes: [], edges: [] });
    setTitle(''); setIcon('⚡'); setDescription('');
    setCategory(''); setTags(''); setListingType('marketplace'); setPrice('');
  }

  // ── Step 0: Choose build method ────────────────────────────────────────────
  if (step === 0) return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative' }}>
      <NightSky />
      <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Publish Agent</h1>
        <div style={{ fontSize: 11, color: GT.sub, marginTop: 2 }}>Choose how you want to create your agent</div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, maxWidth: 720, width: '100%' }}>
          {[
            {
              id: 'editor',
              icon: (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#5B8AFF" strokeWidth="1.5" strokeLinecap="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>
                  <rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>
                </svg>
              ),
              label: 'Build from scratch',
              desc: 'Open a blank canvas and wire up your nodes',
            },
            {
              id: 'upload',
              icon: (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#4cd97a" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              ),
              label: 'Upload JSON',
              desc: 'Import a workflow file exported from the node editor',
            },
            {
              id: 'quickcreate',
              icon: (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#a070e0" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                </svg>
              ),
              label: 'Quick Create',
              desc: 'Describe it in plain language — AI builds the full wired workflow (Pro)',
            },
          ].map(opt => (
            <button key={opt.id} onClick={() => {
              if (opt.id === 'quickcreate') { navigate('/quick-create'); return; }
              setBuildMode(opt.id); setStep(1);
            }}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '32px 20px', borderRadius: 14, border: `1px solid ${GT.glassLine}`, background: GT.glass, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s', textAlign: 'center' }}
              onMouseOver={e => { e.currentTarget.style.borderColor = GT.glassLineHover; }}
              onMouseOut={e => { e.currentTarget.style.borderColor = GT.glassLine; }}>
              <div style={{ width: 64, height: 64, borderRadius: 14, background: 'var(--n-inset)', border: `1px solid ${GT.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {opt.icon}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--n-on-surface)', marginBottom: 5 }}>{opt.label}</div>
                <div style={{ fontSize: 11, color: GT.sub, lineHeight: 1.5 }}>{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // ── Step 1: Build ──────────────────────────────────────────────────────────
  if (step === 1) {
    if (buildMode === 'upload') return (
      <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative' }}>
      <NightSky />
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
          <button onClick={() => setStep(0)} style={{ background: 'none', border: 'none', color: GT.sub, cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', padding: 0 }}>← Back</button>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Upload Workflow</h1>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, position: 'relative', zIndex: 1 }}>
          <div style={{ maxWidth: 420, width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Upload your workflow JSON</div>
              <div style={{ fontSize: 12, color: GT.sub }}>Export from the node editor then upload here.</div>
            </div>
            <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleFileUpload} />
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              style={{ width: '100%', border: '1.5px dashed #1a1a1a', borderRadius: 12, padding: '48px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, background: 'none', cursor: uploading ? 'default' : 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s' }}
              onMouseOver={e => !uploading && (e.currentTarget.style.borderColor='var(--n-ink-7)')}
              onMouseOut={e => e.currentTarget.style.borderColor='var(--n-border)'}>
              {uploading ? (
                <><div style={{ width: 28, height: 28, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} /><div style={{ fontSize: 12, color: GT.sub }}>Parsing…</div></>
              ) : (
                <>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5B8AFF" strokeWidth="1.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Click to upload workflow JSON</div>
                    <div style={{ fontSize: 11, color: GT.sub, marginTop: 4 }}>Exported from node editor</div>
                  </div>
                </>
              )}
            </button>
          </div>
        </div>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );

    if (buildMode === 'editor') return (
      <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative' }}>
      <NightSky />
        <div style={{ padding: '10px 14px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
          <button onClick={() => setStep(0)} style={{ background: 'none', border: 'none', color: GT.sub, cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', padding: 0 }}>← Back</button>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Build Workflow</span>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* Cost preview */}
            {workflow.nodes?.length > 0 && (
              <span style={{ fontSize: 11, color: GT.sub }}>
                Est. cost: <span style={{ color: cost.withMarkup > 0 ? '#4cd97a' : GT.sub }}>${cost.withMarkup.toFixed(4)}/run</span>
              </span>
            )}
            <button onClick={() => setStep(2)}
              style={{ fontSize: 11, padding: '5px 16px', borderRadius: 7, background: 'var(--n-cta-bg)', border: 'none', color: 'var(--n-cta-fg)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
              Next: Configure →
            </button>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'hidden', position: 'relative', zIndex: 1 }}>
          <ErrorBoundary
            message="The node editor hit an error. Your work isn't lost — go back and re-enter the editor to reload it fresh."
            onReset={() => setStep(0)}
          >
            <NodeEditor workflow={workflow} onWorkflowChange={setWorkflow} onSaveWithoutInstance={() => setStep(2)} />
          </ErrorBoundary>
        </div>
      </div>
    );

    if (buildMode === 'quickcreate') return (
      <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative' }}>
      <NightSky />
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
          <button onClick={() => setStep(0)} style={{ background: 'none', border: 'none', color: GT.sub, cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', padding: 0 }}>← Back</button>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Quick Create</h1>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1 }}>
          <div style={{ textAlign: 'center', color: 'var(--n-on-surface-30)', fontSize: 12 }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#2a2a2a" strokeWidth="1.5" strokeLinecap="round" style={{ marginBottom: 12 }}>
              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
            </svg>
            <div>Quick create templates coming soon</div>
          </div>
        </div>
      </div>
    );
  }

  // ── Step 2: Configure listing ──────────────────────────────────────────────
  if (step === 2) return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative' }}>
      <NightSky />
      <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
        <button onClick={() => setStep(buildMode === 'upload' ? 0 : 1)} style={{ background: 'none', border: 'none', color: GT.sub, cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', padding: 0 }}>← Back</button>
        <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Configure listing</h1>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px', position: 'relative', zIndex: 1 }}>
        <div style={{ maxWidth: 580, display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Icon + Title row */}
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            {/* Icon picker */}
            <div>
              <label style={labelStyle}>Icon</label>
              <div style={{ position: 'relative' }}>
                <button style={{ width: 60, height: 60, borderRadius: 12, border: `1px solid ${GT.glassLine}`, background: GT.glass, fontSize: 28, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  onClick={e => { e.currentTarget.nextSibling.style.display = e.currentTarget.nextSibling.style.display === 'none' ? 'grid' : 'none'; }}>
                  {icon}
                </button>
                <div style={{ display: 'none', position: 'absolute', top: 68, left: 0, zIndex: 50, background: 'var(--n-card2)', border: '1px solid #1a1a1a', borderRadius: 10, padding: 10, gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, width: 180 }}>
                  {ICONS.map(ic => (
                    <button key={ic} onClick={() => { setIcon(ic); document.activeElement?.blur?.(); }}
                      style={{ width: 30, height: 30, fontSize: 18, background: ic === icon ? 'var(--n-border)' : 'none', border: 'none', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {/* Title */}
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Title <span style={{ color: '#f06060' }}>*</span></label>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Missed Call Rescue Agent"
                style={{ ...inputStyle, fontSize: 15, fontWeight: 700 }} onFocus={focusIn} onBlur={focusOut} />
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={labelStyle}>About <span style={{ color: '#f06060' }}>*</span></label>
            <textarea value={description} onChange={e => setDescription(e.target.value)}
              placeholder="Describe what this agent does, who it's for, and what results it delivers…"
              rows={4} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }} onFocus={focusIn} onBlur={focusOut} />
          </div>

          {/* Category */}
          <div>
            <label style={labelStyle}>Category <span style={{ color: '#f06060' }}>*</span></label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CATEGORIES.map(c => (
                <button key={c} onClick={() => setCategory(c)} style={{
                  fontSize: 11, padding: '5px 12px', borderRadius: 20,
                  border: `1px solid ${category === c ? '#fff' : 'var(--n-border)'}`,
                  background: category === c ? 'var(--n-cta-bg)' : 'transparent',
                  color: category === c ? 'var(--n-cta-fg)' : 'var(--n-on-surface-45)',
                  fontWeight: category === c ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                }}>{c}</button>
              ))}
            </div>
          </div>

          {/* Tags */}
          <div>
            <label style={labelStyle}>Tags <span style={{ color: GT.sub, fontWeight: 400 }}>(comma-separated)</span></label>
            <input value={tags} onChange={e => setTags(e.target.value)} placeholder="sms, automation, follow-up"
              style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
          </div>

          {/* Listing type */}
          <div>
            <label style={labelStyle}>Distribution</label>
            <div style={{ display: 'flex', gap: 10 }}>
              {[
                { id: 'marketplace', label: 'Marketplace', desc: 'Listed publicly for others to install' },
                { id: 'internal',    label: 'Internal use only', desc: 'Only accessible within your account' },
              ].map(opt => (
                <button key={opt.id} onClick={() => setListingType(opt.id)} style={{
                  flex: 1, padding: '12px 14px', borderRadius: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                  border: `1px solid ${listingType === opt.id ? '#fff' : 'var(--n-border)'}`,
                  background: listingType === opt.id ? 'var(--n-lift-6)' : GT.glass, transition: 'all 0.15s',
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: listingType === opt.id ? 'var(--n-on-surface)' : GT.sub, marginBottom: 3 }}>{opt.label}</div>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.36)', lineHeight: 1.4 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Pricing (only for marketplace) */}
          {listingType === 'marketplace' && (
            <div style={{ padding: 16, borderRadius: 12, background: GT.glass, border: `1px solid ${GT.glassLine}` }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 12 }}>Pricing</div>

              {/* Cost breakdown */}
              {workflow.nodes?.length > 0 && (
                <div style={{ marginBottom: 14, padding: 12, borderRadius: 8, background: 'rgba(0,0,0,0.22)', border: '1px solid var(--n-lift-6)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.36)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>Cost breakdown</div>
                  {workflow.nodes.map((n, i) => {
                    const c = getNodeCost(n);
                    if (c === 0) return null;
                    return (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--n-ink-5)', marginBottom: 3 }}>
                        <span>{n.label}</span>
                        <span>${c.toFixed(4)}</span>
                      </div>
                    );
                  })}
                  <div style={{ borderTop: '1px solid #1a1a1a', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span style={{ color: GT.sub }}>Base cost</span>
                    <span style={{ color: 'var(--n-ink-4)' }}>${cost.base.toFixed(4)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 3 }}>
                    <span style={{ color: GT.sub }}>+ 25% platform</span>
                    <span style={{ color: '#4cd97a', fontWeight: 700 }}>Min ${cost.withMarkup.toFixed(4)}/run</span>
                  </div>
                </div>
              )}

              <div>
                <label style={labelStyle}>Price per execution ($) <span style={{ color: '#f06060' }}>*</span></label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: GT.sub, pointerEvents: 'none' }}>$</span>
                  <input type="number" min={minPrice} step="0.0001" value={price}
                    onChange={e => setPrice(e.target.value)}
                    placeholder={minPrice > 0 ? minPrice.toFixed(4) : '0.05'}
                    style={{ ...inputStyle, paddingLeft: 22 }} onFocus={focusIn} onBlur={focusOut} />
                </div>
                {minPrice > 0 && (
                  <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.36)', marginTop: 5 }}>
                    Minimum ${minPrice.toFixed(4)}/run based on workflow cost + 25% platform margin
                  </div>
                )}
                {displayPrice !== null && displayPrice < minPrice && (
                  <div style={{ fontSize: 10, color: '#f06060', marginTop: 5 }}>
                    Price must be at least ${minPrice.toFixed(4)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Publish button */}
          <button onClick={handlePublish} disabled={publishing || !title.trim() || !description.trim() || !category || (listingType === 'marketplace' && !priceOk)}
            style={{
              padding: '11px', borderRadius: 10, border: 'none',
              background: 'var(--n-cta-bg)', color: 'var(--n-cta-fg)', fontSize: 13, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
              opacity: (publishing || !title.trim() || !description.trim() || !category || (listingType === 'marketplace' && !priceOk)) ? 0.4 : 1,
              transition: 'opacity 0.15s',
            }}>
            {publishing ? 'Publishing…' : listingType === 'internal' ? 'Save for internal use' : 'Publish to marketplace →'}
          </button>
        </div>
      </div>
    </div>
  );

  // ── Step 3: Success ────────────────────────────────────────────────────────
  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: BG_GRADIENT, overflow: 'hidden', position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
      <NightSky />
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 40, maxWidth: 380, position: 'relative', zIndex: 1 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(76,217,122,0.08)', border: '1px solid rgba(76,217,122,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4cd97a" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{listingType === 'internal' ? 'Saved!' : 'Published!'}</div>
        <div style={{ fontSize: 13, color: GT.sub, lineHeight: 1.6 }}>
          <strong style={{ color: 'var(--n-on-surface)' }}>{icon} {title}</strong> is {listingType === 'internal' ? 'saved to your account' : 'live in the NOCTUS marketplace'}.
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button onClick={reset}
            style={{ padding: '9px 20px', borderRadius: 20, border: `1px solid ${GT.glassLine}`, background: GT.glass, color: GT.sub, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
            Publish another
          </button>
          <button onClick={() => navigate('/marketplace')}
            style={{ padding: '9px 20px', borderRadius: 20, border: 'none', background: 'var(--n-cta-bg)', color: 'var(--n-cta-fg)', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            View marketplace →
          </button>
        </div>
      </div>
    </div>
  );
}
