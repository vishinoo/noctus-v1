import React, { useState, useRef } from 'react';
import api from '../lib/api.js';
import toast from 'react-hot-toast';

const CATEGORIES = ['Sales', 'Communication', 'Finance', 'Marketing', 'Support', 'E-Commerce', 'Reputation', 'HR', 'Analytics', 'Strategy', 'Scheduling', 'Content', 'Operations', 'CX'];

export default function PublishPage() {
  const [step, setStep] = useState(0);
  const [parsed, setParsed] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('0.05');
  const [tags, setTags] = useState('');
  const [publishing, setPublishing] = useState(false);
  const fileRef = useRef();

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('workflow', file);
      const { data } = await api.post('/agents/upload-workflow', form);
      setParsed(data);
      setTitle(data.name || '');
      setTags(data.tags?.join(', ') || '');
      setStep(1);
    } catch (err) {
      toast.error('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handlePublish() {
    if (!title || !description || !category) return toast.error('Please fill in all required fields');
    setPublishing(true);
    try {
      const { data } = await api.post('/agents/publish', {
        workflowId: parsed?.id,
        title,
        description,
        category,
        price: parseFloat(price) || 0.05,
        tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      });
      toast.success('Agent published to marketplace!');
      setStep(2);
    } catch (err) {
      toast.error('Publish failed: ' + err.message);
    } finally {
      setPublishing(false);
    }
  }

  const inputStyle = { width: '100%', background: '#050505', border: '1px solid #1a1a1a', borderRadius: 8, padding: '9px 12px', color: '#fff', fontSize: 12, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', transition: 'border-color 0.15s' };
  const labelStyle = { fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.4)', display: 'block', marginBottom: 5 };
  const focusIn = e => e.target.style.borderColor = '#2a2a2a';
  const focusOut = e => e.target.style.borderColor = '#1a1a1a';

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#000' }}>
      <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0 }}>
        <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Publish Agent</h1>
        <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>Share your agent with the NOCTUS marketplace</div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        <div style={{ maxWidth: 540, display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Step indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
            {['Upload workflow', 'Configure listing', 'Published'].map((s, i) => (
              <React.Fragment key={s}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700,
                    background: i < step ? '#4cd97a' : i === step ? '#fff' : '#111',
                    color: i < step ? '#000' : i === step ? '#000' : '#444',
                    flexShrink: 0,
                  }}>
                    {i < step ? (
                      <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <polyline points="1.5 5 4 7.5 8.5 2.5" />
                      </svg>
                    ) : i + 1}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: i === step ? 600 : 400, color: i === step ? '#fff' : '#444' }}>{s}</span>
                </div>
                {i < 2 && <div style={{ flex: 1, height: 1, background: '#1a1a1a', margin: '0 10px' }} />}
              </React.Fragment>
            ))}
          </div>

          {/* Step 0 — Upload */}
          {step === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Upload your workflow</div>
                <div style={{ fontSize: 12, color: '#555' }}>Upload a JSON workflow file exported from the node editor.</div>
              </div>
              <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleFileUpload} />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                style={{ width: '100%', border: '1.5px dashed #1a1a1a', borderRadius: 12, padding: '48px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, background: 'none', cursor: uploading ? 'default' : 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s' }}
                onMouseOver={e => !uploading && (e.currentTarget.style.borderColor='#333')}
                onMouseOut={e => e.currentTarget.style.borderColor='#1a1a1a'}
              >
                {uploading ? (
                  <>
                    <div style={{ width: 28, height: 28, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                    <div style={{ fontSize: 12, color: '#555' }}>Parsing workflow…</div>
                  </>
                ) : (
                  <>
                    <div style={{ width: 44, height: 44, borderRadius: 10, background: '#0a0a0a', border: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5B8AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Click to upload workflow JSON</div>
                      <div style={{ fontSize: 11, color: '#555', marginTop: 4 }}>Export from the node editor, then upload here</div>
                    </div>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Step 1 — Configure */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Configure your listing</div>
                <div style={{ fontSize: 12, color: '#555' }}>This is how your agent will appear in the marketplace.</div>
              </div>

              {parsed && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, background: 'rgba(76,217,122,0.06)', border: '1px solid rgba(76,217,122,0.2)' }}>
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#4cd97a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <polyline points="2 8 6 12 14 4" />
                  </svg>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: '#4cd97a' }}>Workflow parsed successfully</div>
                    <div style={{ fontSize: 10, color: 'rgba(76,217,122,0.6)', marginTop: 2 }}>{parsed.nodeCount} nodes · {parsed.integrations?.join(', ')}</div>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Title <span style={{ color: '#f06060' }}>*</span></label>
                  <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Missed Call Rescue Agent" style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={labelStyle}>Description <span style={{ color: '#f06060' }}>*</span></label>
                  <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe what this agent does and who it's for…" rows={3}
                    style={{ ...inputStyle, resize: 'none' }} onFocus={focusIn} onBlur={focusOut} />
                </div>
                <div>
                  <label style={labelStyle}>Category <span style={{ color: '#f06060' }}>*</span></label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {CATEGORIES.map(c => (
                      <button key={c} onClick={() => setCategory(c)} style={{
                        fontSize: 11, padding: '5px 12px', borderRadius: 20, border: `1px solid ${category === c ? '#fff' : '#1a1a1a'}`, background: category === c ? '#fff' : 'transparent', color: category === c ? '#000' : 'rgba(255,255,255,0.45)', fontWeight: category === c ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                      }}>{c}</button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={labelStyle}>Price per execution ($)</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: '#555', pointerEvents: 'none' }}>$</span>
                      <input type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} style={{ ...inputStyle, paddingLeft: 22 }} onFocus={focusIn} onBlur={focusOut} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Tags (comma-separated)</label>
                    <input value={tags} onChange={e => setTags(e.target.value)} placeholder="sms, calls, automation" style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setStep(0)} style={{ padding: '9px 16px', borderRadius: 20, border: '1px solid #1a1a1a', background: '#0a0a0a', color: '#888', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>← Back</button>
                <button
                  onClick={handlePublish}
                  disabled={publishing || !title || !description || !category}
                  style={{ flex: 1, padding: '9px', borderRadius: 20, border: 'none', background: '#fff', color: '#000', fontSize: 12, fontWeight: 700, cursor: publishing || !title || !description || !category ? 'default' : 'pointer', fontFamily: 'inherit', opacity: publishing || !title || !description || !category ? 0.4 : 1, transition: 'opacity 0.15s' }}
                >
                  {publishing ? 'Publishing…' : 'Publish to marketplace →'}
                </button>
              </div>
            </div>
          )}

          {/* Step 2 — Success */}
          {step === 2 && (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '40px 0' }}>
              <div style={{ fontSize: 48 }}>🎉</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>Agent published!</div>
              <div style={{ fontSize: 13, color: '#555' }}>
                <strong style={{ color: '#fff' }}>{title}</strong> is now live in the NOCTUS marketplace. Other users can discover and install it.
              </div>
              <button
                onClick={() => { setStep(0); setParsed(null); setTitle(''); setDescription(''); setCategory(''); setTags(''); setPrice('0.05'); }}
                style={{ padding: '9px 24px', borderRadius: 20, border: 'none', background: '#fff', color: '#000', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
              >Publish another</button>
            </div>
          )}

        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
