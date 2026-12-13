import React, { useState, useRef, useMemo } from 'react';
import { NODE_COLORS } from '../lib/nodeColors.js';

// Drop-in replacement for a <textarea> (or, with multiline={false}, a
// single-line <input>) that adds a "/"-triggered mention menu with two
// sources:
//   - `mentions` (an agent's Knowledge files) → inserts [[filename]]
//   - `/output` → a second-level picker over this workflow's AI nodes →
//     inserts {{nodeId.text}}, the token the engine already resolves via
//     collectVars' per-node namespacing (see integrations.js) — no backend
//     changes needed, this is purely a friendlier way to type what
//     `{{n2.text}}` already means.
//
// The stored value keeps these literal tokens (that's what the backend's
// regex/resolveVars match on), but neither a <textarea> nor an <input> can
// style part of their own text — so both would otherwise just show raw
// brackets. Instead this renders two overlapping layers: a highlight layer
// underneath showing the real text with mentions as colored chips (blue for
// a knowledge file, matching the referenced node's own canvas color for an
// {{id.text}} token — e.g. purple for an AI node), and the actual input on
// top with its text made fully transparent (background too) so only its
// caret and native text-selection show — every keystroke, selection, and
// the caret-tracking menu below still runs against a completely normal
// <textarea>/<input>.
//
// Caret-relative positioning for the mention menu uses the standard "mirror
// div" technique: an offscreen div with identical font metrics is filled
// with the text up to the caret, and a marker span inside it tells us where
// the caret actually renders on screen.
const MIRROR_STYLE_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'boxSizing', 'whiteSpace', 'wordWrap',
];

// Same metrics as the mirror above, plus the ones the highlight layer needs
// to sit pixel-for-pixel under the input (border so the two boxes are the
// same size, background/color so it actually reads as the input surface).
const OVERLAY_STYLE_PROPS = [...MIRROR_STYLE_PROPS, 'border', 'borderRadius', 'background', 'color'];

function getCaretCoords(el, multiline) {
  const div = document.createElement('div');
  const computed = window.getComputedStyle(el);
  MIRROR_STYLE_PROPS.forEach(prop => { div.style[prop] = computed[prop]; });
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.whiteSpace = multiline ? 'pre-wrap' : 'pre';
  div.style.wordWrap = 'break-word';
  div.style.width = multiline ? `${el.clientWidth}px` : 'auto';
  div.style.top = '0';
  div.style.left = '-9999px';

  const caretPos = el.selectionStart;
  const before = el.value.substring(0, caretPos);
  const marker = document.createElement('span');
  marker.textContent = '​'; // zero-width space, just needs a box to measure

  div.textContent = before;
  div.appendChild(marker);
  document.body.appendChild(div);
  const lineHeight = parseInt(computed.lineHeight || '16', 10);
  // Subtract scroll offsets so the menu tracks the caret's actual on-screen
  // position once the field has scrolled, not its position in the full
  // (unscrolled) text content.
  const coords = {
    top: multiline ? marker.offsetTop + lineHeight - el.scrollTop : lineHeight - el.scrollTop,
    left: marker.offsetLeft - el.scrollLeft,
  };
  document.body.removeChild(div);
  return coords;
}

// Splits on [[label]] and {{nodeId.text}} tokens, rendering each as a
// colored chip and everything else as plain text. Pure React elements, not
// dangerouslySetHTML — labels came from real filenames/node labels, but no
// need to trust them as markup.
function renderHighlighted(text, nodeById) {
  const parts = text.split(/(\[\[[^\]]+\]\]|\{\{\w+\.text\}\})/g);
  return parts.map((part, i) => {
    const fileMatch = part.match(/^\[\[([^\]]+)\]\]$/);
    if (fileMatch) {
      return (
        <span key={i} style={{ background: 'rgba(91,138,255,0.22)', color: '#7ea6ff', borderRadius: 4, padding: '0 3px', margin: '0 -3px' }}>
          {part}
        </span>
      );
    }
    const nodeMatch = part.match(/^\{\{(\w+)\.text\}\}$/);
    if (nodeMatch) {
      const node = nodeById.get(nodeMatch[1]);
      if (node) {
        const c = NODE_COLORS[node.type] || NODE_COLORS.action;
        return (
          <span key={i} title={part} style={{ background: `${c.border}33`, color: c.text, borderRadius: 4, padding: '0 3px', margin: '0 -3px' }}>
            {node.label || 'Untitled step'}
          </span>
        );
      }
    }
    return part ? <React.Fragment key={i}>{part}</React.Fragment> : null;
  });
}

export default function MentionTextarea({ value, onChange, mentions = [], nodes = [], placeholder, rows, style, multiline = true }) {
  const [menu, setMenu] = useState(null); // { start, query, coords, maxLeft } | null
  const inputRef = useRef(null);
  const highlightRef = useRef(null);

  const nodeById = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const aiNodes = useMemo(() => nodes.filter(n => n.type === 'ai'), [nodes]);

  const isOutputMode = !!menu && menu.query.toLowerCase().startsWith('output');
  const outputSubQuery = isOutputMode ? menu.query.slice('output'.length).toLowerCase() : '';

  const filteredFiles = useMemo(() => {
    if (!menu || isOutputMode) return [];
    const q = menu.query.toLowerCase();
    return mentions.filter(m => m.label.toLowerCase().includes(q)).slice(0, 8);
  }, [menu, mentions, isOutputMode]);

  // Besides another step's result, /output can reference the item currently
  // being processed. That's what a loop (or a list_upload trigger, which runs
  // the whole workflow once per row) actually hands downstream — so an email's
  // "to" field can say "the row's email" instead of the author having to know
  // that {{Email}} is the canonical key normalizeContactRows writes.
  const rowSources = useMemo(() => {
    const hasRows = nodes.some(n => n.type === 'loop')
      || nodes.some(n => n.type === 'trigger' && n.triggerType === 'list_upload');
    if (!hasRows) return [];
    return [
      { id: '__row_email', label: "This row's email address", token: '{{Email}}', kind: 'row' },
      { id: '__row_name',  label: "This row's name",          token: '{{Name}}',  kind: 'row' },
      { id: '__row_all',   label: 'This whole row',           token: '{{current}}', kind: 'row' },
    ];
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    if (!isOutputMode) return [];
    const rows = rowSources.filter(r => r.label.toLowerCase().includes(outputSubQuery));
    const steps = aiNodes.filter(n => (n.label || '').toLowerCase().includes(outputSubQuery));
    return [...rows, ...steps].slice(0, 8);
  }, [isOutputMode, outputSubQuery, aiNodes, rowSources]);

  function syncScroll() {
    if (highlightRef.current && inputRef.current) {
      highlightRef.current.scrollTop = inputRef.current.scrollTop;
      highlightRef.current.scrollLeft = inputRef.current.scrollLeft;
    }
  }

  function handleChange(e) {
    const val = e.target.value;
    onChange(e);

    const caretPos = e.target.selectionStart;
    const before = val.substring(0, caretPos);
    // Allow dots/hyphens/spaces after "/output" so its node-label sub-filter
    // can be a few words ("/output write coffee"); a plain file mention stays
    // single-word — a space there just means you finished typing and moved on.
    const match = before.match(/(?:^|\s)\/(output(?:\s[\w-]*)*|[\w.-]*)$/i);
    if (match) {
      const start = caretPos - match[1].length - 1;
      setMenu({ start, query: match[1], coords: getCaretCoords(e.target, multiline), maxLeft: Math.max(0, e.target.clientWidth - 240) });
    } else {
      setMenu(null);
    }
  }

  function insertToken(token, displayLenHint) {
    const el = inputRef.current;
    if (!el || !menu) return;
    const before = value.slice(0, menu.start);
    const after = value.slice(menu.start + 1 + menu.query.length);
    const nextValue = `${before}${token} ${after}`;
    onChange({ target: { value: nextValue } });
    setMenu(null);
    requestAnimationFrame(() => {
      const pos = before.length + token.length + 1;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  }

  const insertMention = item => insertToken(`[[${item.label}]]`);
  const insertNodeOutput = node => insertToken(node.token || `{{${node.id}.text}}`);

  function handleKeyDown(e) {
    if (!menu) return;
    if (e.key === 'Escape') { setMenu(null); return; }
    if (e.key === 'Enter') {
      if (isOutputMode && filteredNodes.length > 0) { e.preventDefault(); insertNodeOutput(filteredNodes[0]); return; }
      if (!isOutputMode && filteredFiles.length > 0) { e.preventDefault(); insertMention(filteredFiles[0]); return; }
    }
    // Any navigation key moves the caret without firing onChange, which
    // would otherwise leave `menu.start` pointing at a stale position —
    // a later Enter/click would then insert the mention in the wrong spot.
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') setMenu(null);
  }

  const overlayStyle = {};
  OVERLAY_STYLE_PROPS.forEach(k => { if (style?.[k] !== undefined) overlayStyle[k] = style[k]; });

  const sharedElProps = {
    ref: inputRef,
    value,
    onChange: handleChange,
    onScroll: syncScroll,
    onKeyDown: handleKeyDown,
    onClick: () => setMenu(null),
    onBlur: () => setTimeout(() => setMenu(null), 150),
    style: {
      ...style,
      position: 'relative', background: 'transparent', color: 'transparent',
      caretColor: style?.color || '#eee',
    },
  };

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={highlightRef}
        aria-hidden="true"
        style={{
          ...overlayStyle,
          position: 'absolute', inset: 0,
          margin: 0, overflow: 'hidden',
          whiteSpace: multiline ? 'pre-wrap' : 'nowrap',
          wordWrap: 'break-word', wordBreak: 'break-word',
          pointerEvents: 'none',
        }}
      >
        {value ? renderHighlighted(value, nodeById) : (
          <span style={{ color: 'rgba(255,255,255,0.28)' }}>{placeholder}</span>
        )}
      </div>
      {multiline
        ? <textarea {...sharedElProps} placeholder="" rows={rows} />
        : <input {...sharedElProps} placeholder="" type="text" />}
      {menu && (
        <div style={{
          position: 'absolute', top: menu.coords.top, left: Math.min(menu.coords.left, menu.maxLeft), zIndex: 20,
          width: 240, maxHeight: 200, overflowY: 'auto',
          background: '#161616', border: '1px solid #232323', borderRadius: 8,
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)', padding: 4,
        }}>
          {isOutputMode ? (
            aiNodes.length === 0 ? (
              <div style={{ fontSize: 10, color: '#505050', padding: '8px 9px' }}>
                No AI steps in this workflow yet.
              </div>
            ) : filteredNodes.length === 0 ? (
              <div style={{ fontSize: 10, color: '#505050', padding: '8px 9px' }}>No matches.</div>
            ) : (
              <>
                <div style={{ fontSize: 9, color: '#505050', padding: '4px 9px 6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Use output from…</div>
                {filteredNodes.map((n, i) => {
                  const c = n.kind === 'row' ? { text: '#30d0b0' } : (NODE_COLORS[n.type] || NODE_COLORS.action);
                  return (
                    <div
                      key={n.id}
                      onMouseDown={e => { e.preventDefault(); insertNodeOutput(n); }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 7,
                        fontSize: 11, color: i === 0 ? '#fff' : '#bbb', padding: '7px 9px', borderRadius: 6,
                        cursor: 'pointer', background: i === 0 ? '#1f1f1f' : 'transparent',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}
                    >
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: c.text, flexShrink: 0 }} />
                      {n.label || 'Untitled step'}
                    </div>
                  );
                })}
              </>
            )
          ) : mentions.length === 0 && !'output'.startsWith(menu.query.toLowerCase()) ? (
            <div style={{ fontSize: 10, color: '#505050', padding: '8px 9px' }}>
              No knowledge files yet — upload one in the Knowledge tab. Type <b>/output</b> to reference an AI step instead.
            </div>
          ) : filteredFiles.length === 0 ? (
            <div style={{ fontSize: 10, color: '#505050', padding: '8px 9px' }}>
              No matches. Type <b>/output</b> to reference an AI step's result instead.
            </div>
          ) : (
            filteredFiles.map((m, i) => (
              <div
                key={m.id}
                onMouseDown={e => { e.preventDefault(); insertMention(m); }}
                style={{
                  fontSize: 11, color: i === 0 ? '#fff' : '#bbb', padding: '7px 9px', borderRadius: 6,
                  cursor: 'pointer', background: i === 0 ? '#1f1f1f' : 'transparent',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}
              >
                {m.label}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
