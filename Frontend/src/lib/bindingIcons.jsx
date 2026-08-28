/**
 * Integration icons, keyed by the binding key a tool declares in
 * `requiredBindings`. Kept here rather than in ConnectionsPage so the agent
 * detail panel and the Integrations page can't drift into showing the same
 * connection two different ways.
 *
 * A key with no entry still renders — a neutral plug glyph and a humanised
 * label — so a new binding added to the catalog never shows up blank.
 */
import React from 'react';

const FILES = {
  ecommerce_platform: { label: 'Shopify',          src: '/shopify.svg' },
  email:              { label: 'Gmail',            src: '/gmail.svg' },
  calendar:           { label: 'Google Calendar',  src: '/googlecalendar.svg' },
  sheets:             { label: 'Google Sheets',    src: '/google.svg' },
  higgsfield:         { label: 'Higgsfield',       src: '/higgsfield.svg' },
};

// Bindings that aren't a third-party account — they're something you supply.
const DRAWN = {
  phone: {
    label: 'Phone number',
    path: 'M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013 4.18 2 2 0 015.18 2h3a2 2 0 012 1.72c.1.97.35 1.9.7 2.81a2 2 0 01-.45 2.11L9.32 9.74a16 16 0 006.94 6.94l1.1-1.1a2 2 0 012.11-.45c.9.35 1.84.59 2.81.7A2 2 0 0122 16.92z',
  },
  knowledge_base: {
    label: 'Knowledge base',
    path: 'M4 19.5A2.5 2.5 0 016.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z',
  },
  competitor_urls: {
    label: 'Competitor URLs',
    path: 'M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71',
  },
};

const FALLBACK = 'M12 2a3 3 0 013 3v4h1a2 2 0 012 2v3a6 6 0 01-5 5.91V22h-2v-2.09A6 6 0 016 14v-3a2 2 0 012-2h1V5a3 3 0 013-3z';

export function bindingLabel(key) {
  return FILES[key]?.label
    || DRAWN[key]?.label
    || String(key).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export default function BindingIcon({ binding, size = 18 }) {
  const file = FILES[binding];
  if (file) {
    return <img src={file.src} alt="" width={size} height={size} style={{ display: 'block', borderRadius: 3 }} />;
  }
  const drawn = DRAWN[binding];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
      <path d={drawn?.path || FALLBACK} />
    </svg>
  );
}
