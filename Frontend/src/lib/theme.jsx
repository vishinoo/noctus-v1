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
  bg:      '#000',
  card:    '#0a0a0a',
  card2:   '#111',
  border:  '#1a1a1a',
  muted:   '#0d0d0d',
  text:    '#f8fafc',
  sub:     'rgba(255,255,255,0.46)',
  dim:     '#1e1e1e',
  blue:    '#5B8AFF',
  blueGlow:'rgba(91,138,255,0.12)',
  green:   '#22c55e',
  red:     '#ef4444',
  amber:   '#f59e0b',
  purple:  '#8b5cf6',
  font:    "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  // Glass card surface — the app-wide card background.
  //
  // This is now an OPAQUE gradient, not a translucent one, and no card pairs
  // it with backdrop-filter any more. The translucent+blur version is what
  // caused cards to strobe in and out: the app puts ~100 backdrop-filter
  // surfaces on screen (Discover alone composited 164 GPU layers), and each
  // one forces its own layer that the compositor has to keep, re-sample and
  // re-blur. Past the GPU's layer budget, layers get evicted and repaint as
  // empty for a frame — which reads as random modules flickering.
  //
  // Visually this is the same recipe as cardSolid below, which was already
  // introduced for exactly this reason on the repeated grids. Keeping ONE
  // token means a card can't accidentally opt back into the expensive path.
  glass:     'linear-gradient(165deg, rgba(30,32,40,0.92), rgba(16,17,23,0.94))',
  glassLine: 'rgba(255,255,255,0.10)',
  glassLineHover: 'rgba(255,255,255,0.22)',
  glint:     'inset 0 1px 0 rgba(255,255,255,0.08), 0 16px 40px rgba(0,0,0,0.4)',
  glintLg:   'inset 0 1px 0 rgba(255,255,255,0.08), 0 24px 60px rgba(0,0,0,0.45)',
  // Same glass "look" as GT.glass, but opaque enough to skip backdrop-filter
  // entirely. Real blur is fine for one-off surfaces (a header, a modal) but
  // a grid of dozens of scrolling cards each sampling+blurring the pixels
  // behind them in real time is a genuine scroll-jank source — cards render
  // late, flat-color badges (no filter) paint first, so blurred surfaces
  // visibly "pop in" behind them. Use this for any card type that repeats
  // more than a handful of times on screen (agent grids, marketplace lists).
  cardSolid: 'linear-gradient(165deg, rgba(30,32,40,0.92), rgba(16,17,23,0.94))',
};

// Page-wide night sky — desaturated navy/charcoal, not a saturated
// blue-purple wash. Keep it this restrained: an earlier, punchier version
// tested fine on its own but made icons and sparkline charts hard to read
// once real content sat on top of it.
export const BG_GRADIENT =
  'radial-gradient(1200px 700px at 12% -15%, rgba(48,56,82,0.14), transparent 62%),' +
  'radial-gradient(1000px 650px at 92% -5%, rgba(40,46,72,0.11), transparent 60%),' +
  'radial-gradient(1100px 750px at 50% 120%, rgba(26,30,50,0.16), transparent 62%),' +
  'radial-gradient(700px 500px at 60% 35%, rgba(14,16,28,0.32), transparent 65%),' +
  '#03040a';

// Same family, subtler — for the sidebar and other narrow/persistent chrome
// that's visible on every page (a full-strength BG_GRADIENT there would be
// too heavy repeated edge-to-edge across the whole app).
export const RAIL_GRADIENT =
  'radial-gradient(500px 460px at 15% -10%, rgba(48,56,82,0.16), transparent 65%),' +
  'radial-gradient(420px 460px at 50% 118%, rgba(26,30,50,0.14), transparent 65%), #03040a';

// A glass card's standard inline-style object — spread this into a card's
// style prop, then layer on padding/layout-specific props per call site.
export const glassCard = (extra = {}) => ({
  background: GT.glass,
  border: `1px solid ${GT.glassLine}`,
  boxShadow: GT.glint,
  borderRadius: 14,
  ...extra,
});

// ── Night sky — soft color clouds behind a page ───────────────────────────
// Pure CSS: blurred radial-gradient blobs. Sits behind content via z-index:0
// — the page must give its content position:relative; zIndex:1 for the
// layering to work (NightSky itself only owns z-index 0).
//
// These clouds are deliberately STATIC. They used to drift on infinite
// transform loops, which read as "free" (compositor-only) but is not free
// here: this app layers ~100 backdrop-filter surfaces over this background,
// 20+ on a single page. A backdrop-filter surface has to re-sample and
// re-blur whatever sits behind it every time that changes — so an animation
// that never ends means every glass card in the app is re-blurred on every
// frame, forever, even on an idle screen. That overruns the browser's
// backdrop-filter layer budget, and evicted layers repaint as empty for a
// frame: random cards visibly strobing in and out. Keeping the backdrop
// static lets the browser cache each blurred backdrop instead.
//
// If drift ever comes back, it has to come back with the glass surfaces
// converted to GT.cardSolid first (see that token) — not before.
export function NightSky() {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 0, pointerEvents: 'none' }}>
      <div style={{
        position: 'absolute', top: '-15%', left: '-20%', width: '65%', height: '70%',
        borderRadius: '50%', filter: 'blur(60px)',
        background: 'radial-gradient(ellipse, rgba(180,190,215,0.16), transparent 68%)',
      }} />
      <div style={{
        position: 'absolute', top: '25%', left: '-35%', width: '70%', height: '60%',
        borderRadius: '50%', filter: 'blur(70px)',
        background: 'radial-gradient(ellipse, rgba(255,255,255,0.09), transparent 70%)',
      }} />
      <div style={{
        position: 'absolute', bottom: '-20%', left: '-25%', width: '75%', height: '65%',
        borderRadius: '50%', filter: 'blur(65px)',
        background: 'radial-gradient(ellipse, rgba(150,160,190,0.13), transparent 68%)',
      }} />
      <div style={{
        position: 'absolute', top: '5%', right: '-25%', width: '60%', height: '55%',
        borderRadius: '50%', filter: 'blur(65px)',
        background: 'radial-gradient(ellipse, rgba(165,170,195,0.11), transparent 70%)',
      }} />
    </div>
  );
}
