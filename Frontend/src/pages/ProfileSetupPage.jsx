import React, { useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import toast from 'react-hot-toast';

function resizeImage(file, maxPx = 256) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(maxPx / img.width, maxPx / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width  = Math.round(img.width  * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function ProfileSetupPage() {
  const { user, setUser } = useStore();
  const navigate          = useNavigate();
  const [searchParams]    = useSearchParams();
  const isEdit            = searchParams.get('edit') === 'true';
  const fileRef           = useRef(null);

  // Pre-populate from current user when editing
  const validName = user?.name && !user.name.includes('@') ? user.name : '';
  const [name,     setName]    = useState(validName);
  const [avatar,   setAvatar]  = useState(user?.avatar || null);
  const [saving,   setSaving]  = useState(false);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const data = await resizeImage(file);
    setAvatar(data);
  }

  async function handleSave() {
    if (!name.trim()) { toast.error('Enter your name first'); return; }
    setSaving(true);
    try {
      const { data } = await api.put('/auth/profile', {
        name: name.trim(),
        ...(avatar ? { avatar } : {}),
      });
      setUser(data.user);
      if (isEdit) {
        navigate('/home', { replace: true });
      } else {
        // First-time: continue to full onboarding (company, agents, integrations)
        navigate('/onboarding', { replace: true });
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  }

  const initials = name.trim()
    ? name.trim().split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  return (
    <div style={{ minHeight: '100vh', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', animation: 'fadeUp 0.3s ease both' }}>

        <img src="/noctusg_logo2.png" style={{ width: 44, height: 44, objectFit: 'contain', marginBottom: 28 }} alt="Noctus" />

        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--n-on-surface)', margin: '0 0 6px' }}>
          {isEdit ? 'Edit your profile' : 'Set up your profile'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--n-on-surface-30)', marginBottom: 32, lineHeight: 1.6 }}>
          {isEdit ? 'Update your name or photo.' : "You're in. Add your name and a photo."}
        </p>

        {/* Avatar picker */}
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
          style={{
            width: 96, height: 96, borderRadius: '50%', cursor: 'pointer', marginBottom: 12,
            background: avatar ? 'transparent' : 'var(--n-card2)',
            border: `2px dashed ${dragging ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
            transition: 'border-color 0.15s', position: 'relative',
          }}
        >
          {avatar ? (
            <img src={avatar} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{ fontSize: 26, fontWeight: 700, color: 'rgba(255,255,255,0.2)' }}>{initials}</div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="2" strokeLinecap="round">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
            </div>
          )}
          {avatar && (
            <div
              className="avatar-overlay"
              style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0, transition: 'opacity 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.opacity = 1}
              onMouseLeave={e => e.currentTarget.style.opacity = 0}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
        <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.18)', marginBottom: 24 }}>
          Click or drag to upload a photo
        </p>

        {/* Name input */}
        <input
          type="text"
          placeholder="Your full name"
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleSave(); }}
          autoFocus
          style={{
            width: '100%', padding: '13px 15px', borderRadius: 10, boxSizing: 'border-box',
            background: 'var(--n-tint-5)', border: '1px solid var(--n-lift-10)',
            color: 'var(--n-on-surface)', fontSize: 15, fontFamily: 'inherit', outline: 'none',
            marginBottom: 10, transition: 'border-color 0.15s',
          }}
          onFocus={e => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
          onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
        />

        <button
          onClick={handleSave}
          disabled={saving || !name.trim()}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            width: '100%', padding: '14px 20px', borderRadius: 10,
            background: saving || !name.trim() ? 'var(--n-tint-8)' : 'var(--n-cta-bg)',
            color: saving || !name.trim() ? 'rgba(255,255,255,0.25)' : '#000',
            border: 'none', fontSize: 14, fontWeight: 700,
            cursor: saving || !name.trim() ? 'default' : 'pointer', fontFamily: 'inherit',
            transition: 'background 0.15s, color 0.15s',
          }}
          onMouseEnter={e => { if (!saving && name.trim()) e.currentTarget.style.background = 'var(--n-on-surface)'; }}
          onMouseLeave={e => { if (!saving && name.trim()) e.currentTarget.style.background = '#fff'; }}
        >
          {saving ? <><Spinner /> Saving…</> : isEdit ? 'Save changes' : 'Continue →'}
        </button>

        {isEdit && (
          <button
            onClick={() => navigate(-1)}
            style={{ marginTop: 12, background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Cancel
          </button>
        )}
      </div>

      <style>{`
        @keyframes fadeUp { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes spin   { to { transform: rotate(360deg) } }
        input::placeholder { color: rgba(255,255,255,0.2) }
      `}</style>
    </div>
  );
}

function Spinner() {
  return (
    <div style={{ width: 14, height: 14, border: '2px solid rgba(0,0,0,0.2)', borderTopColor: 'var(--n-ink-6)', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />
  );
}
