import React from 'react';

// Small card-brand mark used wherever we show "this card is on file".
// Falls back to a generic card glyph for brands we don't have a mark for.
export function CardBrandMark({ brand, size = 22 }) {
  const w = size * 1.5, h = size;
  if (brand === 'mastercard') {
    return (
      <div style={{ position: 'relative', width: w, height: h, flexShrink: 0 }}>
        <div style={{ width: h, height: h, borderRadius: '50%', background: '#EB001B', position: 'absolute', left: 0 }} />
        <div style={{ width: h, height: h, borderRadius: '50%', background: '#F79E1B', position: 'absolute', right: 0, opacity: 0.85, mixBlendMode: 'screen' }} />
      </div>
    );
  }
  if (brand === 'visa') {
    return (
      <div style={{ width: w, height: h, borderRadius: 4, background: 'var(--n-cta-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <span style={{ fontSize: h * 0.55, fontWeight: 800, fontStyle: 'italic', color: '#1a1f71', letterSpacing: '-0.03em' }}>VISA</span>
      </div>
    );
  }
  if (brand === 'amex' || brand === 'american_express') {
    return (
      <div style={{ width: w, height: h, borderRadius: 4, background: '#2E77BC', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <span style={{ fontSize: h * 0.4, fontWeight: 800, color: 'var(--n-on-surface)', letterSpacing: '0.02em' }}>AMEX</span>
      </div>
    );
  }
  if (brand === 'discover') {
    return (
      <div style={{ width: w, height: h, borderRadius: 4, background: '#f47216', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <span style={{ fontSize: h * 0.32, fontWeight: 800, color: 'var(--n-on-surface)', letterSpacing: '-0.01em' }}>DISC</span>
      </div>
    );
  }
  // Generic fallback
  return (
    <svg width={w} height={h} viewBox="0 0 24 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" style={{ flexShrink: 0, opacity: 0.7 }}>
      <rect x="1" y="1" width="22" height="14" rx="2"/><path d="M1 6h22"/>
    </svg>
  );
}

export function formatCardLabel(card) {
  if (!card) return null;
  const brandLabel = (card.brand || 'Card').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return `${brandLabel} •••• ${card.last4}`;
}
