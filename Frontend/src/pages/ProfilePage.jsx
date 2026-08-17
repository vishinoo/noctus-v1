import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { Avatar } from '../components/AppShell.jsx';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const INDUSTRIES = [
  'Accounting Firm / CPA','Law Firm','Dental Practice','Medical Practice',
  'Insurance Agency','Financial Advisory','Consulting Firm','HVAC / Plumbing',
  'Electrical','Landscaping / Lawn Care','Cleaning Services','Construction / Contracting',
  'Real Estate Agency','Fitness / Gym / Studio','Marketing Agency','Restaurant / Food',
  'Retail / E-Commerce','SaaS / Software','HR / Recruitment','Content / Media','Other',
];

function resizeImage(file, maxPx = 256) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(maxPx / img.width, maxPx / img.height, 1);
        const c = document.createElement('canvas');
        c.width  = Math.round(img.width  * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.88));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function ProfilePage() {
  const { user, setUser } = useStore();
  const navigate = useNavigate();
  const fileRef  = useRef(null);

  const [name,        setName]        = useState('');
  const [avatar,      setAvatar]      = useState(null);
  const [company,     setCompany]     = useState('');
  const [description, setDescription] = useState('');
  const [industry,    setIndustry]    = useState('');
  const [saving,      setSaving]      = useState(false);
  const [published,   setPublished]   = useState([]);
  const [loadingPub,  setLoadingPub]  = useState(true);
  const [dragging,    setDragging]    = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name && !user.name.includes('@') ? user.name : '');
    setAvatar(user.avatar || null);
    setCompany(user.companyName || '');
    setDescription(user.companyDescription || '');
    setIndustry(user.industry || '');
  }, [user?.uid]);

  useEffect(() => {
    api.get('/agents/published')
      .then(r => setPublished(r.data.agents || []))
      .catch(() => {})
      .finally(() => setLoadingPub(false));
  }, []);

  async function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    setAvatar(await resizeImage(file));
  }

  async function handleSave() {
    if (!name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      const { data } = await api.put('/auth/profile', {
        name: name.trim(),
        avatar,
        companyName: company,
        companyDescription: description,
        industry,
      });
      setUser(data.user);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const inp  = { width: '100%', background: GT.glass, backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', border: `1px solid ${GT.glassLine}`, borderRadius: 9, padding: '10px 13px', color: '#e8e8e8', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.15s' };
  const lbl  = { fontSize: 10, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase', display: 'block', marginBottom: 5 };
  const row  = { marginBottom: 16 };

  return (
    <div style={{ height: '100%', overflowY: 'auto', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky />
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '28px 24px 60px', position: 'relative', zIndex: 1 }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: GT.sub, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          </button>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Edit Profile</h1>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>

          {/* ── Left: Profile info ── */}
          <div>
            <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 14, padding: '22px 22px 24px', marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 18 }}>Profile</div>

              {/* Avatar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 22 }}>
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
                  style={{ position: 'relative', cursor: 'pointer', flexShrink: 0 }}
                >
                  <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', border: `2px dashed ${dragging ? GT.glassLineHover : GT.glassLine}`, transition: 'border-color 0.15s' }}>
                    {avatar
                      ? <img src={avatar} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : <div style={{ width: '100%', height: '100%', background: 'rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, color: GT.sub }}>
                          {name ? name[0].toUpperCase() : '?'}
                        </div>
                    }
                  </div>
                  <div style={{ position: 'absolute', bottom: 0, right: 0, width: 20, height: 20, borderRadius: '50%', background: '#222', border: '1.5px solid #111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#aaa" strokeWidth="2.5" strokeLinecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#aaa', marginBottom: 3 }}>Profile photo</div>
                  <div style={{ fontSize: 11, color: GT.sub, lineHeight: 1.5 }}>JPG or PNG · Click or drag to upload</div>
                  {avatar && (
                    <button onClick={() => setAvatar(null)} style={{ marginTop: 4, background: 'none', border: 'none', color: '#f06060', fontSize: 11, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>
                      Remove photo
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
              </div>

              <div style={row}>
                <label style={lbl}>Display name</label>
                <input style={inp} value={name} onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                  onFocus={e => e.target.style.borderColor = GT.glassLineHover}
                  onBlur={e => e.target.style.borderColor = GT.glassLine} />
              </div>

              <div style={row}>
                <label style={lbl}>Email</label>
                <input style={{ ...inp, color: GT.sub, cursor: 'default' }} value={user?.email || ''} readOnly />
              </div>
            </div>

            {/* Company info */}
            <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 14, padding: '22px 22px 24px' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 18 }}>Company</div>

              <div style={row}>
                <label style={lbl}>Company name</label>
                <input style={inp} value={company} onChange={e => setCompany(e.target.value)}
                  placeholder="Acme Inc."
                  onFocus={e => e.target.style.borderColor = GT.glassLineHover}
                  onBlur={e => e.target.style.borderColor = GT.glassLine} />
              </div>

              <div style={row}>
                <label style={lbl}>Industry</label>
                <select style={{ ...inp, cursor: 'pointer' }} value={industry} onChange={e => setIndustry(e.target.value)}
                  onFocus={e => e.target.style.borderColor = GT.glassLineHover}
                  onBlur={e => e.target.style.borderColor = GT.glassLine}>
                  <option value="">Select industry…</option>
                  {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
              </div>

              <div style={{ ...row, marginBottom: 0 }}>
                <label style={lbl}>What does your business do?</label>
                <textarea style={{ ...inp, minHeight: 80, resize: 'vertical', lineHeight: 1.55 }}
                  value={description} onChange={e => setDescription(e.target.value)}
                  placeholder="Briefly describe your business…"
                  onFocus={e => e.target.style.borderColor = GT.glassLineHover}
                  onBlur={e => e.target.style.borderColor = GT.glassLine} />
              </div>
            </div>
          </div>

          {/* ── Right: Published agents ── */}
          <div>
            <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 14, padding: '22px 22px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase' }}>Published agents</div>
                <button onClick={() => navigate('/publish')}
                  style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 20, background: 'transparent', border: `1px solid ${GT.glassLine}`, color: GT.sub, cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.15s, border-color 0.15s' }}
                  onMouseEnter={e => { e.currentTarget.style.color = '#aaa'; e.currentTarget.style.borderColor = GT.glassLineHover; }}
                  onMouseLeave={e => { e.currentTarget.style.color = GT.sub; e.currentTarget.style.borderColor = GT.glassLine; }}>
                  + Publish new
                </button>
              </div>

              {loadingPub ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '32px 0' }}>
                  <div style={{ width: 16, height: 16, border: '2px solid #1a1a1a', borderTopColor: '#555', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                </div>
              ) : published.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0' }}>
                  <div style={{ width: 42, height: 42, borderRadius: 12, border: `1px solid ${GT.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', color: 'rgba(255,255,255,0.3)' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.3)', marginBottom: 4 }}>No published agents</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.22)', lineHeight: 1.5 }}>Build an agent and share it with the community</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {published.map(a => <PublishedAgentRow key={a.id} agent={a} onView={() => navigate(`/discover/${a.id}`)} />)}
                </div>
              )}
            </div>

            {/* Public profile link */}
            <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 14, padding: '18px 22px', marginTop: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: GT.sub, marginBottom: 2 }}>Public profile</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', lineHeight: 1.5 }}>Your published agents are visible on the marketplace under your name.</div>
              </div>
              <button onClick={() => navigate('/discover')}
                style={{ fontSize: 11, padding: '6px 14px', borderRadius: 20, background: 'transparent', border: `1px solid ${GT.glassLine}`, color: GT.sub, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', transition: 'color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.color = '#aaa'}
                onMouseLeave={e => e.currentTarget.style.color = GT.sub}>
                View marketplace →
              </button>
            </div>
          </div>
        </div>

        {/* Save bar */}
        <div style={{ marginTop: 28, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={() => navigate(-1)}
            style={{ padding: '10px 22px', borderRadius: 10, border: `1px solid ${GT.glassLine}`, background: 'transparent', color: GT.sub, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.15s' }}
            onMouseEnter={e => e.currentTarget.style.color = '#aaa'}
            onMouseLeave={e => e.currentTarget.style.color = GT.sub}>
            Cancel
          </button>
          <button onClick={handleSave} disabled={saving || !name.trim()}
            style={{ padding: '10px 26px', borderRadius: 10, border: 'none', background: saving || !name.trim() ? 'rgba(255,255,255,0.08)' : '#fff', color: saving || !name.trim() ? GT.sub : '#000', fontSize: 13, fontWeight: 700, cursor: saving || !name.trim() ? 'default' : 'pointer', fontFamily: 'inherit', transition: 'background 0.15s, color 0.15s' }}
            onMouseEnter={e => { if (!saving && name.trim()) e.currentTarget.style.background = '#e8e8e8'; }}
            onMouseLeave={e => { if (!saving && name.trim()) e.currentTarget.style.background = '#fff'; }}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      <style>{`@keyframes spin{to{transform:rotate(360deg)}} textarea{resize:vertical}`}</style>
    </div>
  );
}

function PublishedAgentRow({ agent, onView }) {
  return (
    <div onClick={onView} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10, background: GT.glass, backdropFilter: 'blur(10px)', border: `1px solid ${GT.glassLine}`, cursor: 'pointer', transition: 'border-color 0.15s' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = GT.glassLineHover}
      onMouseLeave={e => e.currentTarget.style.borderColor = GT.glassLine}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 16 }}>
        {agent.icon || '🤖'}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.title}</div>
        <div style={{ fontSize: 10, color: GT.sub, marginTop: 2 }}>{agent.category} · {(agent.installs || 0).toLocaleString()} installs</div>
      </div>
      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', flexShrink: 0 }}>${agent.price?.toFixed(2) || '0.00'}/run</div>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
    </div>
  );
}
