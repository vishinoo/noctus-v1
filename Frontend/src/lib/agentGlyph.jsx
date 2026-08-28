/**
 * Agent glyphs — the little faced shapes that stand in for an avatar.
 *
 * No emoji. Each agent gets one of six shapes and a palette slot, both derived
 * from a hash of its id, so the same agent always looks the same on every
 * screen without anything being stored. Tools use the same component at a
 * smaller size, which is what makes the tool list read as belonging to the
 * card it came from.
 */
import React from 'react';

// Six silhouettes in a 100×100 box. Eyes are drawn on top separately so they
// sit consistently regardless of shape.
// Six silhouettes in a 100×100 box. All sized to roughly the same optical
// weight as the circle — the capsule used to be 60 wide against the circle's
// 84 and read as a narrow egg next to its siblings, which is the difference
// between these looking like one family and looking like a bug.
const SHAPES = [
  // circle
  { render: c => <circle cx="50" cy="50" r="42" fill={c} />, eyeY: 47 },
  // rounded square
  { render: c => <rect x="9" y="9" width="82" height="82" rx="24" fill={c} />, eyeY: 47 },
  // wide rounded rectangle
  { render: c => <rect x="5" y="16" width="90" height="68" rx="24" fill={c} />, eyeY: 49 },
  // triangle — eyes ride lower, the apex is too narrow for them
  { render: c => <path d="M50 8 L94 84 Q97 91 89 91 L11 91 Q3 91 6 84 Z" fill={c} />, eyeY: 62 },
  // pentagon
  { render: c => <path d="M50 6 L93 36 L77 88 L23 88 L7 36 Z" fill={c} />, eyeY: 51 },
  // capsule — widened; it was 60 and looked like a different species
  { render: c => <rect x="14" y="10" width="72" height="80" rx="34" fill={c} />, eyeY: 47 },
];

// Deterministic, order-independent, and stable across reloads — a plain
// string hash rather than an index, so inserting an agent doesn't reshuffle
// everyone else's face.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function glyphIndex(id) {
  return hash(id) % SHAPES.length;
}

export default function AgentGlyph({ id = '', accent = '#5B8AFF', size = 46, title }) {
  const shape = SHAPES[glyphIndex(id)];
  const spread = 15 + (hash(id + 'e') % 4);
  const y = shape.eyeY;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title || 'Agent'}>
      {shape.render(accent)}
      {/* One eye style, not two. Mixing happy curves with plain dots made the
          roster look broken rather than varied — the shape already carries the
          variation. Flat, thick, no pupils: it has to survive at 20px. */}
      <g stroke="#0b0b0f" strokeWidth="9" strokeLinecap="round" fill="none">
        <path d={`M${50 - spread - 9} ${y + 4} q9 -13 18 0`} />
        <path d={`M${50 + spread - 9} ${y + 4} q9 -13 18 0`} />
      </g>
    </svg>
  );
}

/**
 * Indy's glyph — deliberately not one of the six.
 *
 * Indy isn't staff, so it shouldn't wear the staff uniform. Three things set
 * it apart at a glance:
 *   - a rounded diamond, a shape no agent can be assigned
 *   - a light gradient, where every agent is a flat saturated colour
 *   - flatter, wider eyes: the same family, a calmer expression
 *
 * Fixed, not hashed — there is only ever one Indy.
 */
export function IndyGlyph({ size = 46, title = 'Indy' }) {
  // Unique per mount so two Indy glyphs on one page can't collide on the
  // gradient id (the launcher and the panel header render together).
  const gid = React.useId();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#DCE4FF" />
          <stop offset="100%" stopColor="#A9BCFF" />
        </linearGradient>
      </defs>
      {/* Rounded diamond. */}
      <path
        d="M50 6 L86 42 Q94 50 86 58 L50 94 L14 58 Q6 50 14 42 Z"
        fill={`url(#${gid})`}
      />
      {/* Flatter and wider than an agent's eyes — the same family, a calmer
          expression. Kept 18 units apart: at this stroke width the round caps
          of two closer arcs overlap and read as one band. */}
      <g stroke="#12121c" strokeWidth="8" strokeLinecap="round" fill="none">
        <path d="M27 52 q7 -7 14 0" />
        <path d="M59 52 q7 -7 14 0" />
      </g>
    </svg>
  );
}
