import React from 'react';

export default function NoctusSpinner() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <img src="/noctusg_logo2.png" alt="Noctus" style={{ width: 52, height: 52, objectFit: 'contain' }} />
      <div style={{ width: 16, height: 16, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
