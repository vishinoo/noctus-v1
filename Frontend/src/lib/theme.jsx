import React from 'react';

// ─────────────────────────────────────────────────────────────────────────
// Shared "night sky glass" design system — used across every page except
// Billing. One source of truth so the palette/gradient/animation only needs
// tuning in one place (this exact recipe went through several rounds of
// user feedback on HomePage before landing here: initial glass pass was too
// dark/flat, then the sky was too saturated blue-purple, then icons/text lost
// contrast against the glass — this is the corrected version of all three).
// ─────────────────────────────────────────────────────────────────────────

export const GT = {
  bg:      'var(--n-bg)',
  card:    'var(--n-card)',
  card2:   'var(--n-card2)',
  border:  'var(--n-border)',
  muted:   'var(--n-muted)',
  text:    'var(--n-text)',
  sub:     'var(--n-sub)',
  dim:     'var(--n-dim)',
  blue:    '#5B8AFF',
  blueGlow:'rgba(91,138,255,0.12)',
  green:   '#22c55e',
  red:     '#ef4444',
  amber:   '#f59e0b',
  purple:  '#8b5cf6',
  font:    "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  // Glass card surface — translucent gradient + soft top-edge glint, meant to
  // sit over the night-sky bg below so there's something real for the blur
  // to reveal. Desaturated on purpose — see BG_GRADIENT note below.
  // OPAQUE on purpose. This used to be translucent and every card paired it
  // with backdrop-filter, which forced ~100 GPU compositing layers on screen.
  // Past the compositor's layer budget those get evicted and repaint empty for
  // a frame — which is what read as cards flickering in and out. Over the dark
  // night-sky background this renders near-identically to the translucent
  // version, so the look survives; only the cost goes away.
  glass:     'var(--n-glass)',
  glassLine: 'var(--n-glass-line)',
  glassLineHover: 'var(--n-glass-line-h)',
  glint:     'var(--n-glint)',
  glintLg:   'var(--n-glint-lg)',
  // Same glass "look" as GT.glass, but opaque enough to skip backdrop-filter
  // entirely. Real blur is fine for one-off surfaces (a header, a modal) but
  // a grid of dozens of scrolling cards each sampling+blurring the pixels
  // behind them in real time is a genuine scroll-jank source — cards render
  // late, flat-color badges (no filter) paint first, so blurred surfaces
  // visibly "pop in" behind them. Use this for any card type that repeats
  // more than a handful of times on screen (agent grids, marketplace lists).
  cardSolid: 'var(--n-card-solid)',
};

// Page-wide night sky — desaturated navy/charcoal, not a saturated
// blue-purple wash. Keep it this restrained: an earlier, punchier version
// tested fine on its own but made icons and sparkline charts hard to read
// once real content sat on top of it.
// Page background. Same four-lobe composition in both themes — storm-lit
// night, or a clear high-altitude sky — so the layout reads identically and
// only the weather changes.
export const BG_GRADIENT = 'var(--n-bg-gradient)';

// Same family, subtler — for the sidebar and other narrow/persistent chrome
// that's visible on every page (a full-strength BG_GRADIENT there would be
// too heavy repeated edge-to-edge across the whole app).
export const RAIL_GRADIENT = 'var(--n-rail-gradient)';

// A glass card's standard inline-style object — spread this into a card's
// style prop, then layer on padding/layout-specific props per call site.
export const glassCard = (extra = {}) => ({
  background: GT.glass,
  backdropFilter: 'blur(18px) saturate(150%)',
  WebkitBackdropFilter: 'blur(18px) saturate(150%)',
  border: `1px solid ${GT.glassLine}`,
  boxShadow: GT.glint,
  borderRadius: 14,
  ...extra,
});

// ── Night sky — slow drifting color clouds behind a page ───────────────────
// Pure CSS: blurred radial-gradient blobs drifting on long transform loops
// (compositor-only, cheap), injects its own keyframes so any page can drop
// this in with zero setup. Sits behind content via z-index:0 — the page must
// give its content position:relative; zIndex:1 for the layering to work
// (NightSky itself only owns z-index 0).
// The moving backdrop. Four soft ellipses drifting on long, offset loops —
// in dark they read as storm cloud lit from below, in light as high cumulus on
// a clear day. Same geometry and timings; only the tints differ, so switching
// themes doesn't change how the page feels to move around in.
//
// Tints come from CSS vars rather than props so the swap costs no re-render.
export function NightSky() {
  const cloud = (i, style) => (
    <div key={i} className="gt-cloud-drift" style={{ position: 'absolute', borderRadius: '50%', ...style }} />
  );
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 0, pointerEvents: 'none' }}>
      {cloud(1, { top: '-15%', left: '-20%', width: '65%', height: '70%', filter: 'blur(60px)',
        background: 'radial-gradient(ellipse, var(--n-cloud-1), transparent 68%)',
        animation: 'gtCloudDrift1 130s linear infinite alternate' })}
      {cloud(2, { top: '25%', left: '-35%', width: '70%', height: '60%', filter: 'blur(70px)',
        background: 'radial-gradient(ellipse, var(--n-cloud-2), transparent 70%)',
        animation: 'gtCloudDrift2 175s linear infinite alternate' })}
      {cloud(3, { bottom: '-20%', left: '-25%', width: '75%', height: '65%', filter: 'blur(65px)',
        background: 'radial-gradient(ellipse, var(--n-cloud-3), transparent 68%)',
        animation: 'gtCloudDrift1 155s linear infinite alternate-reverse' })}
      {cloud(4, { bottom: '5%', right: '-30%', width: '68%', height: '58%', filter: 'blur(72px)',
        background: 'radial-gradient(ellipse, var(--n-cloud-4), transparent 70%)',
        animation: 'gtCloudDrift2 145s linear infinite alternate-reverse' })}
      <style>{`
        @keyframes gtCloudDrift1 { from{transform:translateX(0) translateY(0)} to{transform:translateX(60vw) translateY(3vh)} }
        @keyframes gtCloudDrift2 { from{transform:translateX(0) translateY(0)} to{transform:translateX(-55vw) translateY(-4vh)} }
        @media (prefers-reduced-motion: reduce) { .gt-cloud-drift { animation: none !important; } }
      `}</style>
    </div>
  );
}

