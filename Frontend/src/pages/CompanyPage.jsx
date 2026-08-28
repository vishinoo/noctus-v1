import React, { useState, useEffect } from 'react';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const FIELD_GROUPS = [
  {
    label: 'Business Identity',
    fields: [
      { key: 'name',            label: 'Company Name',       placeholder: 'Acme Electrical Services', type: 'text' },
      { key: 'industry',        label: 'Industry',           placeholder: 'Residential Electrical Contracting', type: 'text' },
      { key: 'description',     label: 'What You Do',        placeholder: 'We install and repair electrical systems for homeowners in Austin TX', type: 'textarea' },
      { key: 'website',         label: 'Website',            placeholder: 'https://acmeelectric.com', type: 'url' },
      { key: 'phone',           label: 'Business Phone',     placeholder: '+1 512 555 1234', type: 'tel' },
    ],
  },
  {
    label: 'Customers & Revenue',
    fields: [
      { key: 'targetCustomer',  label: 'Target Customer',    placeholder: 'Homeowners aged 35-60, 1500-3500 sq ft homes, North Austin', type: 'text' },
      { key: 'serviceArea',     label: 'Service Area',       placeholder: 'Austin, TX and surrounding suburbs within 25 miles', type: 'text' },
      { key: 'avgJobValue',     label: 'Average Job Value ($)', placeholder: '850', type: 'number' },
      { key: 'monthlyRevenue',  label: 'Monthly Revenue ($)', placeholder: '45000', type: 'number' },
      { key: 'businessHours',   label: 'Business Hours',     placeholder: 'Mon-Fri 7am-6pm, Sat 8am-2pm', type: 'text' },
    ],
  },
];

function Field({ field, value, onChange }) {
  const inputStyle = {
    width: '100%', background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 8,
    padding: '9px 12px', color: '#fff', fontSize: 13, fontFamily: 'inherit',
    outline: 'none', transition: 'border-color 0.15s', boxSizing: 'border-box',
  };

  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: GT.sub, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {field.label}
      </label>
      {field.type === 'textarea' ? (
        <textarea
          value={value || ''}
          onChange={e => onChange(field.key, e.target.value)}
          placeholder={field.placeholder}
          rows={3}
          style={{ ...inputStyle, resize: 'vertical', minHeight: 72, lineHeight: 1.5 }}
          onFocus={e => e.target.style.borderColor = 'var(--n-ink-7)'}
          onBlur={e => e.target.style.borderColor = 'var(--n-border)'}
        />
      ) : (
        <input
          type={field.type}
          value={value || ''}
          onChange={e => onChange(field.key, e.target.value)}
          placeholder={field.placeholder}
          style={inputStyle}
          onFocus={e => e.target.style.borderColor = 'var(--n-ink-7)'}
          onBlur={e => e.target.style.borderColor = 'var(--n-border)'}
        />
      )}
    </div>
  );
}

function ServiceRow({ service, idx, onChange, onRemove }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <input
        value={service.name || ''}
        onChange={e => onChange(idx, 'name', e.target.value)}
        placeholder="Service name (e.g. Panel Upgrade)"
        style={{
          flex: 2, background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 8,
          padding: '8px 10px', color: 'var(--n-on-surface)', fontSize: 12, fontFamily: 'inherit', outline: 'none',
        }}
        onFocus={e => e.target.style.borderColor = 'var(--n-ink-7)'}
        onBlur={e => e.target.style.borderColor = 'var(--n-border)'}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
        <span style={{ fontSize: 12, color: 'var(--n-ink-7)' }}>$</span>
        <input
          value={service.avgPrice || ''}
          onChange={e => onChange(idx, 'avgPrice', e.target.value)}
          placeholder="Avg price"
          type="number"
          style={{
            width: '100%', background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 8,
            padding: '8px 10px', color: 'var(--n-on-surface)', fontSize: 12, fontFamily: 'inherit', outline: 'none',
          }}
          onFocus={e => e.target.style.borderColor = 'var(--n-ink-7)'}
          onBlur={e => e.target.style.borderColor = 'var(--n-border)'}
        />
      </div>
      <button onClick={() => onRemove(idx)} style={{
        width: 28, height: 28, borderRadius: 6, background: 'transparent', border: '1px solid #1a1a1a',
        color: 'var(--n-ink-7)', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>×</button>
    </div>
  );
}

export default function CompanyPage() {
  const [form, setForm] = useState({});
  const [services, setServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/company').then(({ data }) => {
      const c = data.company || {};
      setForm(c);
      setServices(c.services || []);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  function handleChange(key, val) {
    setForm(prev => ({ ...prev, [key]: val }));
  }

  function addService() {
    setServices(prev => [...prev, { name: '', avgPrice: '' }]);
  }

  function updateService(idx, key, val) {
    setServices(prev => prev.map((s, i) => i === idx ? { ...s, [key]: val } : s));
  }

  function removeService(idx) {
    setServices(prev => prev.filter((_, i) => i !== idx));
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanServices = services.filter(s => s.name?.trim()).map(s => ({
        name: s.name.trim(),
        avgPrice: s.avgPrice ? Number(s.avgPrice) : undefined,
      }));
      await api.put('/company', { ...form, services: cleanServices });
      toast.success('Company context saved');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  const completeness = (() => {
    const checks = ['name', 'industry', 'serviceArea', 'targetCustomer', 'avgJobValue'];
    const filled = checks.filter(k => form[k]).length;
    return Math.round((filled / checks.length) * 100);
  })();

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: BG_GRADIENT, color: GT.sub }}>
      <div style={{ width: 14, height: 14, border: '1.5px solid #222', borderTopColor: 'var(--n-ink-7)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return (
    <div style={{ flex: 1, overflowY: 'auto', position: 'relative', background: BG_GRADIENT, color: 'var(--n-on-surface)' }}>
      <NightSky />
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '48px 24px 80px', position: 'relative', zIndex: 1 }}>

        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>Company Context</h1>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: GT.sub }}>
            This information is injected into every agent execution. The more you fill in, the more personalized every AI response will be.
          </p>

          {/* Completeness bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 4, background: 'var(--n-card2)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${completeness}%`, height: '100%', background: completeness < 60 ? '#a07800' : '#3d9e3d', borderRadius: 4, transition: 'width 0.4s' }} />
            </div>
            <span style={{ fontSize: 11, color: completeness < 60 ? '#a07800' : '#3d9e3d', fontWeight: 600, minWidth: 36 }}>{completeness}%</span>
          </div>
        </div>

        <form onSubmit={save}>
          {FIELD_GROUPS.map(group => (
            <div key={group.label} style={{ marginBottom: 36 }}>
              <h2 style={{ margin: '0 0 16px', fontSize: 11, fontWeight: 700, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {group.label}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {group.fields.map(f => (
                  <Field key={f.key} field={f} value={form[f.key]} onChange={handleChange} />
                ))}
              </div>
            </div>
          ))}

          {/* Services */}
          <div style={{ marginBottom: 36 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 11, fontWeight: 700, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Services Offered
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
              {services.map((s, i) => (
                <ServiceRow key={i} service={s} idx={i} onChange={updateService} onRemove={removeService} />
              ))}
            </div>
            <button type="button" onClick={addService} style={{
              padding: '8px 14px', borderRadius: 8, background: 'transparent',
              border: '1px dashed #222', color: 'var(--n-ink-7)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
              transition: 'border-color 0.15s, color 0.15s',
            }}
              onMouseOver={e => { e.currentTarget.style.borderColor = 'var(--n-ink-7)'; e.currentTarget.style.color = 'var(--n-ink-4)'; }}
              onMouseOut={e => { e.currentTarget.style.borderColor = 'var(--n-line)'; e.currentTarget.style.color = 'var(--n-ink-7)'; }}
            >
              + Add service
            </button>
          </div>

          {/* Save */}
          <button
            type="submit"
            disabled={saving}
            style={{
              width: '100%', padding: '12px 0', borderRadius: 8, fontWeight: 600, fontSize: 14,
              background: saving ? 'var(--n-card2)' : 'var(--n-cta-bg)', color: saving ? 'var(--n-ink-7)' : 'var(--n-cta-fg)',
              border: 'none', cursor: saving ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s, color 0.15s', fontFamily: 'inherit',
            }}
          >
            {saving ? 'Saving…' : 'Save Company Context'}
          </button>
        </form>
      </div>
    </div>
  );
}
