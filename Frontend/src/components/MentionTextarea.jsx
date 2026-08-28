import React, { useState, useRef, useMemo } from 'react';

// Drop-in replacement for a plain <textarea> that adds a "/"-triggered
// mention menu, listing `mentions` (e.g. an agent's knowledge files) and
// inserting `[[label]]` at the cursor when one is picked. Props match a
// normal textarea (value/onChange/placeholder/rows/style) so existing call
// sites only need to add `mentions` and swap the tag name.
//
// Caret-relative positioning uses the standard "mirror div" technique: an
// offscreen div with identical font metrics is filled with the text up to
// the caret, and a marker span inside it tells us where the caret actually
// renders on screen.
// Border is deliberately excluded here — it doesn't affect text layout, and
// including it while also sizing the mirror from `clientWidth` (which
// already excludes border) would double-subtract it under box-sizing:
// border-box, skewing the measured caret position.
const MIRROR_STYLE_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'boxSizing', 'whiteSpace', 'wordWrap',
];

function getCaretCoords(textarea) {
  const div = document.createElement('div');
  const computed = window.getComputedStyle(textarea);
  MIRROR_STYLE_PROPS.forEach(prop => { div.style[prop] = computed[prop]; });
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.whiteSpace = 'pre-wrap';
  div.style.wordWrap = 'break-word';
  div.style.width = `${textarea.clientWidth}px`;
  div.style.top = '0';
  div.style.left = '-9999px';

  const caretPos = textarea.selectionStart;
  const before = textarea.value.substring(0, caretPos);
  const marker = document.createElement('span');
  marker.textContent = '​'; // zero-width space, just needs a box to measure

  div.textContent = before;
  div.appendChild(marker);
  document.body.appendChild(div);
  const lineHeight = parseInt(computed.lineHeight || '16', 10);
  // Subtract scrollTop so the menu tracks the caret's actual on-screen
  // position once the textarea has scrolled, not its position in the
  // full (unscrolled) text content.
  const coords = { top: marker.offsetTop + lineHeight - textarea.scrollTop, left: marker.offsetLeft };
  document.body.removeChild(div);
  return coords;
}

export default function MentionTextarea({ value, onChange, onBlur, onSubmit, mentions = [], placeholder, rows, style }) {
  const [menu, setMenu] = useState(null); // { start, query, coords } | null
  const textareaRef = useRef(null);

  const filtered = useMemo(() => {
    if (!menu) return [];
    const q = menu.query.toLowerCase();
    return mentions.filter(m => m.label.toLowerCase().includes(q)).slice(0, 8);
  }, [menu, mentions]);

  function handleChange(e) {
    const val = e.target.value;
    onChange(e);

    const caretPos = e.target.selectionStart;
    const before = val.substring(0, caretPos);
    // Allow dots/hyphens in the query so filtering doesn't die the moment
    // someone types a file extension (e.g. "/pricing." while narrowing
    // toward "pricing.txt") — only a space or newline exits mention mode.
    const match = before.match(/(?:^|\s)\/([\w.-]*)$/);
    if (match) {
      const start = caretPos - match[1].length - 1;
      setMenu({ start, query: match[1], coords: getCaretCoords(e.target), maxLeft: Math.max(0, e.target.clientWidth - 220) });
    } else {
      setMenu(null);
    }
  }

  function insertMention(item) {
    const textarea = textareaRef.current;
    if (!textarea || !menu) return;
    const before = value.slice(0, menu.start);
    const after = value.slice(menu.start + 1 + menu.query.length);
    const token = `[[${item.label}]]`;
    const nextValue = `${before}${token} ${after}`;
    onChange({ target: { value: nextValue } });
    setMenu(null);
    requestAnimationFrame(() => {
      const pos = before.length + token.length + 1;
      textarea.focus();
      textarea.setSelectionRange(pos, pos);
    });
  }

  function handleKeyDown(e) {
    // Enter submits when the mention menu ISN'T open (Shift+Enter still makes a
    // newline). Checked before the menu guard below, because that guard returns
    // early and would otherwise swallow the key entirely.
    if (!menu && onSubmit && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit(e.target.value);
      return;
    }
    if (!menu) return;
    if (e.key === 'Escape') { setMenu(null); return; }
    if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault();
      insertMention(filtered[0]);
      return;
    }
    // Any navigation key moves the caret without firing onChange, which
    // would otherwise leave `menu.start` pointing at a stale position —
    // a later Enter/click would then insert the mention in the wrong spot.
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') setMenu(null);
  }

  return (
    <div style={{ position: 'relative' }}>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onClick={() => setMenu(null)}
        onBlur={e => { setTimeout(() => setMenu(null), 150); onBlur?.(e); }}
        placeholder={placeholder}
        rows={rows}
        style={style}
      />
      {menu && (
        <div style={{
          position: 'absolute', top: menu.coords.top, left: Math.min(menu.coords.left, menu.maxLeft), zIndex: 20,
          width: 220, maxHeight: 180, overflowY: 'auto',
          background: 'var(--n-raised)', border: '1px solid #232323', borderRadius: 8,
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)', padding: 4,
        }}>
          {mentions.length === 0 ? (
            <div style={{ fontSize: 10, color: 'var(--n-ink-6)', padding: '8px 9px' }}>
              No knowledge files yet — upload one in the Knowledge tab.
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ fontSize: 10, color: 'var(--n-ink-6)', padding: '8px 9px' }}>No matches.</div>
          ) : (
            filtered.map((m, i) => (
              <div
                key={m.id}
                onMouseDown={e => { e.preventDefault(); insertMention(m); }}
                style={{
                  fontSize: 11, color: i === 0 ? 'var(--n-on-surface)' : 'var(--n-ink-3)', padding: '7px 9px', borderRadius: 6,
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
