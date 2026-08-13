import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { IntegrationIcon as BrandIcon } from '../lib/integrationIcons.jsx';

// ── Layout constants ───────────────────────────────────────────────────────────
const NODE_W = 190;
const NODE_H = 100;
const PAD    = 40;
const PORT_R = 5;

// ── Cost per node execution ───────────────────────────────────────────────────
const NODE_COSTS = {
  missed_call: 0.005, inbound_voice: 0.02, inbound_message: 0.0075,
  email_received: 0, shopify_cart_abandoned: 0, shopify_order_delivered: 0,
  cron_daily: 0, cron_weekly: 0, webhook: 0, form_submit: 0,
  ai: 0.002, loop: 0.008, condition: 0,
  email: 0, sms: 0.0075, slack: 0, crm: 0, calendar: 0, sheets: 0,
  shopify: 0, web_search: 0.001, web_fetch: 0, scrape: 0.005,
  escalate: 0, wait: 0, memory_write: 0, memory_read: 0, rss_fetch: 0, generic: 0,
  cron_hourly: 0, sheets_row_added: 0, stripe_payment: 0, hubspot_deal_changed: 0, new_contact_added: 0,
  voice_call: 0.02, hubspot_deal: 0, create_invoice: 0, tag_contact: 0, send_report: 0,
};
function nodeRunCost(n) {
  if (n.type === 'trigger') return NODE_COSTS[n.triggerType] || 0;
  if (n.type === 'action')  return NODE_COSTS[n.actionType]  || 0;
  return NODE_COSTS[n.type] || 0;
}

// ── Node type colours ─────────────────────────────────────────────────────────
const NODE_COLORS = {
  trigger:   { bg: '#0d1828', border: '#2d6ab8', text: '#6aaae8', label: 'Trigger'   },
  ai:        { bg: '#130e22', border: '#6038c0', text: '#a070e0', label: 'AI'        },
  loop:      { bg: '#0a1a14', border: '#1e8870', text: '#30d0b0', label: 'Loop'      },
  condition: { bg: '#1a1200', border: '#8a6c10', text: '#d0a030', label: 'Condition' },
  action:    { bg: '#0a1812', border: '#248848', text: '#48c870', label: 'Action'    },
};

// ── Integration config ─────────────────────────────────────────────────────────
// icon: path to public SVG (served by Vite) or null for inline SVG
const INTEGRATIONS = {
  email:        { label: 'Gmail',           color: '#4285F4', icon: '/gmail.svg',          bindingKey: 'email',   svgPaths: null },
  calendar:     { label: 'Google Calendar', color: '#1A73E8', icon: '/googlecalendar.svg', bindingKey: 'calendar',svgPaths: null },
  crm:          { label: 'HubSpot',         color: '#FF7A59', icon: '/hubspot.svg',         bindingKey: 'crm',     svgPaths: null },
  save_contact: { label: 'HubSpot / Sheets',color: '#34A853', icon: null,                  bindingKey: null,      svgPaths: ['M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2','M9 11a4 4 0 100-8 4 4 0 000 8z'] },
  shopify:      { label: 'Shopify',         color: '#96BF48', icon: '/shopify.svg',         bindingKey: 'ecommerce_platform', svgPaths: null },
  sms:          { label: 'Twilio SMS',      color: '#F22F46', icon: null,                  bindingKey: 'phone',   svgPaths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.1 1.1A2 2 0 012.18 1h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z'] },
  slack:        { label: 'Slack',           color: '#9B59B6', icon: null,                  bindingKey: 'slack',   svgPaths: ['M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z'] },
  sheets:       { label: 'Google Sheets',   color: '#34A853', icon: null,                  bindingKey: 'sheets',  svgPaths: ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z','M14 2v6h6','M16 13H8','M16 17H8'] },
  scrape:       { label: 'Web Scraper',     color: '#6366F1', icon: null,                  bindingKey: null,      svgPaths: ['M11 20A7 7 0 1111 6a7 7 0 000 14z','M21 21l-4.35-4.35'] },
  escalate:     { label: 'Human Agent',     color: '#EC4899', icon: null,                  bindingKey: null,      svgPaths: ['M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2','M9 11a4 4 0 100-8 4 4 0 000 8z'] },
  wait:         { label: 'Delay',           color: '#888',    icon: null,                  bindingKey: null,      svgPaths: ['M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z','M12 6v6l4 2'] },
  generic:      { label: 'Internal',        color: '#555',    icon: null,                  bindingKey: null,      svgPaths: ['M12 20h9','M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z'] },
  voice_call:   { label: 'Voice (Telnyx)', color: '#00B4D8', icon: null,                  bindingKey: 'phone',   svgPaths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.1 1.1A2 2 0 012.18 1h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z'] },
  hubspot_deal: { label: 'HubSpot Deal',   color: '#FF7A59', icon: '/hubspot.svg',         bindingKey: 'crm',     svgPaths: null },
  create_invoice:{ label: 'QuickBooks',    color: '#2CA01C', icon: null,                  bindingKey: 'accounting', svgPaths: ['M12 1v22M17 5H9.5a3.5 3.5 0 100 7h5a3.5 3.5 0 110 7H6'] },
  tag_contact:  { label: 'Tag Contact',    color: '#6366F1', icon: null,                  bindingKey: null,      svgPaths: ['M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z','M7 7h.01'] },
  send_report:  { label: 'Report',         color: '#3B82F6', icon: null,                  bindingKey: null,      svgPaths: ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z','M14 2v6h6','M16 13H8'] },
};

// What integration does each trigger type need?
const TRIGGER_INTEGRATION = {
  missed_call:              { label: 'Twilio',   color: '#F22F46', bindingKey: 'phone',   svgPaths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.1 1.1A2 2 0 012.18 1h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z'] },
  inbound_voice:            { label: 'Twilio',   color: '#F22F46', bindingKey: 'phone',   svgPaths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.1 1.1A2 2 0 012.18 1h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z'] },
  inbound_message:          { label: 'Twilio',   color: '#F22F46', bindingKey: 'phone',   svgPaths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.1 1.1A2 2 0 012.18 1h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z'] },
  email_received:           { label: 'Gmail',    color: '#4285F4', bindingKey: 'email',   icon: '/gmail.svg' },
  shopify_cart_abandoned:   { label: 'Shopify',        color: '#96BF48', bindingKey: 'ecommerce_platform', icon: '/shopify.svg' },
  shopify_order_delivered:  { label: 'Shopify',        color: '#96BF48', bindingKey: 'ecommerce_platform', icon: '/shopify.svg' },
  sheets_row_added:         { label: 'Google Sheets',  color: '#34A853', bindingKey: 'sheets',   svgPaths: ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z','M14 2v6h6','M16 13H8','M16 17H8'] },
  stripe_payment:           { label: 'Stripe',         color: '#635BFF', bindingKey: 'payments', svgPaths: ['M21 4H3a2 2 0 00-2 2v12a2 2 0 002 2h18a2 2 0 002-2V6a2 2 0 00-2-2z','M1 10h22'] },
  hubspot_deal_changed:     { label: 'HubSpot',        color: '#FF7A59', bindingKey: 'crm',      icon: '/hubspot.svg' },
  new_contact_added:        { label: 'HubSpot',        color: '#FF7A59', bindingKey: 'crm',      icon: '/hubspot.svg' },
};

// ── Node palette — groups of draggable node types for the left sidebar ────────
const PALETTE_GROUPS = [
  {
    group: 'Triggers', color: '#2d6ab8', open: true,
    items: [
      { triggerType: 'cron_hourly',            label: 'Hourly Schedule',    emoji: '⏱' },
      { triggerType: 'cron_daily',             label: 'Daily Schedule',     emoji: '⏰' },
      { triggerType: 'cron_weekly',            label: 'Weekly Schedule',    emoji: '📅' },
      { triggerType: 'email_received',         label: 'Email Received',     emoji: '📧' },
      { triggerType: 'missed_call',            label: 'Missed Call',        emoji: '📞' },
      { triggerType: 'inbound_message',        label: 'SMS / Chat',         emoji: '💬' },
      { triggerType: 'sheets_row_added',       label: 'Sheets Row Added',   emoji: '📊' },
      { triggerType: 'stripe_payment',         label: 'Stripe Payment',     emoji: '💳' },
      { triggerType: 'hubspot_deal_changed',   label: 'HubSpot Deal',       emoji: '🤝' },
      { triggerType: 'new_contact_added',      label: 'New Contact',        emoji: '👤' },
      { triggerType: 'shopify_cart_abandoned', label: 'Cart Abandoned',     emoji: '🛒' },
      { triggerType: 'shopify_order_delivered',label: 'Order Delivered',    emoji: '📦' },
      { triggerType: 'webhook',                label: 'Webhook / API',      emoji: '🔗' },
      { triggerType: 'form_submit',            label: 'Form Submit',        emoji: '📋' },
    ],
  },
  {
    group: 'AI Steps', color: '#6038c0', open: true,
    items: [
      { promptType: 'qualify_lead',     label: 'Qualify Lead',     emoji: '🎯' },
      { promptType: 'auto_reply',       label: 'Write Reply',      emoji: '✍️' },
      { promptType: 'classify_intent',  label: 'Classify Intent',  emoji: '🏷️' },
      { promptType: 'summarize',        label: 'Summarize Text',   emoji: '📋' },
      { promptType: 'generate_content', label: 'Generate Content', emoji: '✨' },
      { promptType: 'extract_invoice',  label: 'Extract Data',     emoji: '🔍' },
      { promptType: 'data_report',      label: 'Write Report',     emoji: '📊' },
      { promptType: 'chat_response',    label: 'Chat Reply',       emoji: '💬' },
    ],
  },
  {
    group: 'Conditions', color: '#8a6c10', open: true,
    items: [
      { conditionType: 'qualified', label: 'If / Else Branch', emoji: '🔀' },
      { conditionType: 'score_check', label: 'Score Check',    emoji: '📈' },
      { conditionType: 'generic',   label: 'Custom Filter',    emoji: '⚡' },
    ],
  },
  {
    group: 'Actions', color: '#248848', open: false,
    items: [
      { actionType: 'email',         label: 'Send Email',      emoji: '📧' },
      { actionType: 'sms',           label: 'Send SMS',        emoji: '💬' },
      { actionType: 'voice_call',    label: 'Voice Call',      emoji: '📞' },
      { actionType: 'slack',         label: 'Slack Message',   emoji: '💼' },
      { actionType: 'crm',           label: 'Update CRM',      emoji: '👥' },
      { actionType: 'hubspot_deal',  label: 'Create Deal',     emoji: '🤝' },
      { actionType: 'tag_contact',   label: 'Tag Contact',     emoji: '🏷' },
      { actionType: 'calendar',      label: 'Book Calendar',   emoji: '📅' },
      { actionType: 'sheets',        label: 'Google Sheets',   emoji: '📊' },
      { actionType: 'create_invoice',label: 'Create Invoice',  emoji: '💰' },
      { actionType: 'send_report',   label: 'Send Report',     emoji: '📋' },
      { actionType: 'shopify',       label: 'Shopify Action',  emoji: '🛒' },
      { actionType: 'web_search',    label: 'Web Search',      emoji: '🔍' },
      { actionType: 'web_fetch',     label: 'HTTP Request',    emoji: '🌐' },
      { actionType: 'scrape',        label: 'Web Scrape',      emoji: '🕷' },
      { actionType: 'escalate',      label: 'Escalate',        emoji: '🚨' },
      { actionType: 'wait',          label: 'Delay / Wait',    emoji: '⏱' },
      { actionType: 'memory_write',  label: 'Save Memory',     emoji: '💾' },
      { actionType: 'memory_read',   label: 'Read Memory',     emoji: '📚' },
      { actionType: 'rss_fetch',     label: 'RSS Feed',        emoji: '📰' },
    ],
  },
];

// ── Timezone list ─────────────────────────────────────────────────────────────
const TIMEZONES = [
  { value: 'America/New_York',    label: 'Eastern (ET)'       },
  { value: 'America/Chicago',     label: 'Central (CT)'       },
  { value: 'America/Denver',      label: 'Mountain (MT)'      },
  { value: 'America/Los_Angeles', label: 'Pacific (PT)'       },
  { value: 'America/Phoenix',     label: 'Arizona (no DST)'   },
  { value: 'America/Anchorage',   label: 'Alaska (AKT)'       },
  { value: 'Pacific/Honolulu',    label: 'Hawaii (HST)'       },
  { value: 'Europe/London',       label: 'London (GMT/BST)'   },
  { value: 'Europe/Paris',        label: 'Paris (CET/CEST)'   },
  { value: 'Europe/Berlin',       label: 'Berlin (CET/CEST)'  },
  { value: 'Asia/Tokyo',          label: 'Tokyo (JST)'        },
  { value: 'Asia/Shanghai',       label: 'Beijing (CST)'      },
  { value: 'Asia/Kolkata',        label: 'India (IST)'        },
  { value: 'Asia/Dubai',          label: 'Dubai (GST)'        },
  { value: 'Australia/Sydney',    label: 'Sydney (AEST/AEDT)' },
  { value: 'UTC',                 label: 'UTC'                },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
const inputPort  = n => ({ x: (n.x||0) + PAD,          y: (n.y||0) + PAD + NODE_H/2 });
const outputPort = n => ({ x: (n.x||0) + PAD + NODE_W, y: (n.y||0) + PAD + NODE_H/2 });

// Colour a condition label pill based on its text
function pillColor(text) {
  const t = (text || '').toLowerCase().trim();
  if (!t) return { bg: '#111', stroke: '#222', fg: '#555' };
  if (['yes','true','success','done','continue'].includes(t))
    return { bg: '#061408', stroke: '#1a4828', fg: '#4cd97a' };
  if (['no','false','error','fail','failed','ended'].includes(t))
    return { bg: '#150505', stroke: '#3a1010', fg: '#f06060' };
  if (['retry','skip','maybe','loop'].includes(t))
    return { bg: '#140e00', stroke: '#3a2800', fg: '#d0900a' };
  return { bg: '#0c0c0c', stroke: '#1e1e1e', fg: '#888' };
}


// ── NodeBox ───────────────────────────────────────────────────────────────────
// Memoized so dragging one node doesn't re-render every other node on the canvas.
const NodeBox = React.memo(function NodeBox({ node, selected, connecting, editingLabel, onMouseDown, onStartConnect, onCompleteConnect, onLabelChange, onLabelBlur }) {
  const c     = NODE_COLORS[node.type] || NODE_COLORS.action;
  const out   = outputPort(node);
  const inp2  = inputPort(node);

  // Integration badge
  const integ = node.type === 'action' ? INTEGRATIONS[node.actionType || 'generic']
               : node.type === 'trigger' ? TRIGGER_INTEGRATION[node.triggerType]
               : null;

  const preview = (node.config?.script || node.config?.style || '').split('\n').find(l => l.trim()) || '';

  return (
    <g>
      {/* Input port */}
      <circle cx={inp2.x} cy={inp2.y} r={PORT_R + 7} fill="transparent"
        style={{ cursor: connecting ? 'crosshair' : 'default' }}
        onMouseUp={e => { e.stopPropagation(); if (connecting) onCompleteConnect(node); }}
        onClick={e => e.stopPropagation()} />
      <circle cx={inp2.x} cy={inp2.y} r={PORT_R}
        fill={connecting ? c.border : '#0a0a0a'} stroke={c.border} strokeWidth={1.5}
        style={{ pointerEvents: 'none' }} />

      {/* Node body */}
      <foreignObject x={(node.x||0)+PAD} y={(node.y||0)+PAD} width={NODE_W} height={NODE_H} style={{ overflow: 'visible' }}>
        <div
          xmlns="http://www.w3.org/1999/xhtml"
          onMouseDown={e => { e.stopPropagation(); onMouseDown(e, node); }}
          onMouseUp={e => { if (connecting) { e.stopPropagation(); onCompleteConnect(node); } }}
          onClick={e => { e.stopPropagation(); if (connecting) onCompleteConnect(node); }}
          style={{
            width: NODE_W, height: NODE_H, boxSizing: 'border-box', overflow: 'hidden',
            background: c.bg, borderRadius: 11,
            border: `1.5px solid ${selected ? '#e8e8e8' : c.border}`,
            boxShadow: selected ? `0 0 0 2px ${c.border}50, 0 8px 28px rgba(0,0,0,0.7)` : '0 2px 10px rgba(0,0,0,0.55)',
            cursor: connecting ? 'crosshair' : 'grab',
            userSelect: 'none', display: 'flex', flexDirection: 'column',
          }}>
          <div style={{ flex: 1, padding: '9px 11px 5px' }}>
            {/* Header row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
              <span style={{ fontSize: 8, fontWeight: 700, color: c.text, letterSpacing: '0.06em', opacity: 0.7 }}>
                {node.type === 'loop' ? '↻' : ''}{(NODE_COLORS[node.type]?.label || 'Node').toUpperCase()}
              </span>
              {/* Integration icon */}
              {integ?.bindingKey && (
                <div style={{ marginLeft: 'auto' }}>
                  <BrandIcon type={integ.bindingKey} size={18} />
                </div>
              )}
            </div>

            {/* Label — inline editable when selected */}
            {editingLabel ? (
              <input
                autoFocus
                defaultValue={node.label}
                onChange={e => onLabelChange(node.id, e.target.value)}
                onBlur={onLabelBlur}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); }}
                onClick={e => e.stopPropagation()}
                onMouseDown={e => e.stopPropagation()}
                style={{ width: '100%', fontSize: 12, fontWeight: 700, color: '#fff', background: 'transparent', border: 'none', outline: 'none', padding: 0, fontFamily: 'inherit', boxSizing: 'border-box', marginBottom: 2 }}
              />
            ) : (
              <div style={{ fontSize: 12, fontWeight: 700, color: '#e8e8e8', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 2 }}>
                {node.label}
              </div>
            )}

            {preview && (
              <div style={{ fontSize: 9, color: '#484848', lineHeight: 1.35, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                {preview.slice(0, 90)}
              </div>
            )}
          </div>

          {/* Bottom status bar */}
          <div style={{ borderTop: `1px solid ${c.border}18`, padding: '3px 10px 4px', display: 'flex', alignItems: 'center', gap: 5 }}>
            {integ && (
              <span style={{ fontSize: 8, color: integ.color + '80' }}>{integ.label}</span>
            )}
            <span style={{ fontSize: 8, color: '#3a3a3a', marginLeft: 'auto' }}>
              {selected ? '● editing' : 'click to edit'}
            </span>
          </div>
        </div>
      </foreignObject>

      {/* Output port */}
      <circle cx={out.x} cy={out.y} r={PORT_R + 7} fill="transparent" style={{ cursor: 'crosshair' }}
        onMouseDown={e => { e.stopPropagation(); e.preventDefault(); onStartConnect(node); }} />
      <circle cx={out.x} cy={out.y} r={PORT_R}
        fill={selected ? '#fff' : c.border} stroke="transparent" strokeWidth={0}
        style={{ pointerEvents: 'none' }} />
    </g>
  );
});

// ── Panel shared styles ────────────────────────────────────────────────────────
const S = {
  lbl:  { display: 'block', fontSize: 9, color: '#666', fontWeight: 700, letterSpacing: '0.07em', marginBottom: 4, textTransform: 'uppercase' },
  inp:  { width: '100%', fontSize: 11, padding: '7px 9px', borderRadius: 7, background: '#1a1a1a', border: '1px solid #2e2e2e', color: '#ddd', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' },
  sel:  { width: '100%', fontSize: 11, padding: '7px 9px', borderRadius: 7, background: '#1a1a1a', border: '1px solid #2e2e2e', color: '#ddd', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', cursor: 'pointer' },
  div:  { height: 1, background: '#1e1e1e', margin: '0' },
  hint: { fontSize: 9, color: '#505050', marginTop: 4, lineHeight: 1.5 },
};

function F({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 10 }}>
      {label && <label style={S.lbl}>{label}</label>}
      {children}
      {hint && <div style={S.hint}>{hint}</div>}
    </div>
  );
}

function ConnectBanner({ integ, navigate }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 11px', background: '#141414', border: '1px solid #2a2a2a', borderRadius: 8, marginBottom: 10 }}>
      <BrandIcon type={integ.bindingKey} size={28} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 10, color: '#ccc', fontWeight: 600 }}>{integ.label}</div>
        <div style={{ fontSize: 9, color: '#444' }}>Not connected</div>
      </div>
      <button onClick={() => navigate('/connections')}
        style={{ fontSize: 10, padding: '5px 11px', borderRadius: 6, border: '1px solid #2a2a2a', background: '#111', color: '#fff', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap' }}>
        Connect →
      </button>
    </div>
  );
}

function ConnectedBadge({ integ }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: '#4cd97a', marginBottom: 10 }}>
      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
      {integ.label} connected
    </div>
  );
}

// ── Auto-layout: topological sort → column-based placement ────────────────────
function applyAutoLayout(nodes, edges) {
  if (!nodes.length) return nodes;
  const inDeg = new Map(nodes.map(n => [n.id, 0]));
  const adj   = new Map(nodes.map(n => [n.id, []]));
  edges.forEach(e => {
    if (adj.has(e.from)) adj.get(e.from).push(e.to);
    if (inDeg.has(e.to)) inDeg.set(e.to, inDeg.get(e.to) + 1);
  });
  const levels = new Map();
  const queue  = [];
  nodes.forEach(n => { if (!inDeg.get(n.id)) { queue.push(n.id); levels.set(n.id, 0); } });
  while (queue.length) {
    const id = queue.shift();
    const l  = levels.get(id);
    (adj.get(id) || []).forEach(nid => {
      const nl = l + 1;
      if (!levels.has(nid) || levels.get(nid) < nl) levels.set(nid, nl);
      inDeg.set(nid, inDeg.get(nid) - 1);
      if (inDeg.get(nid) <= 0) queue.push(nid);
    });
  }
  nodes.forEach(n => { if (!levels.has(n.id)) levels.set(n.id, 0); });
  const byLevel = {};
  nodes.forEach(n => { const l = levels.get(n.id); (byLevel[l] = byLevel[l] || []).push(n); });
  Object.values(byLevel).forEach(g => g.sort((a, b) => (a.y || 0) - (b.y || 0)));
  return nodes.map(n => {
    const l     = levels.get(n.id);
    const group = byLevel[l];
    const idx   = group.indexOf(n);
    const count = group.length;
    const totalH = (count - 1) * 160;
    return { ...n, x: 50 + l * 300, y: Math.max(10, 160 - totalH / 2 + idx * 160) };
  });
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function NodeEditor({ workflow, onWorkflowChange, instanceId, knowledgeFiles = [], bindings = {}, agentTitle = '' }) {
  const navigate = useNavigate();

  const [selectedId,     setSelectedId]     = useState(null);
  const [editingLabelId, setEditingLabelId] = useState(null);
  const [showAddMenu,    setShowAddMenu]    = useState(false);
  const [saving,         setSaving]         = useState(false);
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [connectingFrom, setConnectingFrom] = useState(null);
  const [mousePos,       setMousePos]       = useState({ x: 0, y: 0 });
  const [editingEdge,    setEditingEdge]    = useState(null);
  const svgRef    = useRef(null);
  const dragRef   = useRef(null);
  const panStart  = useRef(null);
  const [viewTx,    setViewTx]    = useState({ x: 0, y: 0, s: 1 });
  const [panning,   setPanning]   = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);

  function clientToCanvas(clientX, clientY) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 300, y: 200 };
    return {
      x: (clientX - rect.left - viewTx.x) / viewTx.s,
      y: (clientY - rect.top  - viewTx.y) / viewTx.s,
    };
  }

  function clientToSvg(clientX, clientY) {
    const { x, y } = clientToCanvas(clientX, clientY);
    return { x: x - NODE_W / 2, y: y - NODE_H / 2 };
  }

  function addNodeFromPalette(template, clientX, clientY) {
    const { x, y } = clientToSvg(clientX, clientY);
    const type = template.triggerType ? 'trigger'
               : template.promptType  ? 'ai'
               : template.conditionType ? 'condition'
               : 'action';
    const n = {
      id: `node-${Date.now()}`, type,
      x: Math.max(10, x), y: Math.max(10, y),
      config: {},
      label: template.label,
      ...(template.triggerType    ? { triggerType:    template.triggerType    } : {}),
      ...(template.promptType     ? { promptType:     template.promptType     } : {}),
      ...(template.conditionType  ? { conditionType:  template.conditionType  } : {}),
      ...(template.actionType     ? { actionType:     template.actionType     } : {}),
    };
    commitNow({ ...workflow, nodes: [...nodes, n] });
    setSelectedId(n.id);
  }

  function handleCanvasDrop(e) {
    e.preventDefault();
    try {
      const raw = e.dataTransfer.getData('application/noctus-node');
      if (raw) addNodeFromPalette(JSON.parse(raw), e.clientX, e.clientY);
    } catch {}
  }

  const nodes = workflow?.nodes || [];
  const edges = workflow?.edges || [];
  const selectedNode = nodes.find(n => n.id === selectedId) || null;
  const canvasW = Math.max(1000, ...(nodes.map(n => (n.x||0) + NODE_W + PAD * 4)));
  const canvasH = Math.max(600,  ...(nodes.map(n => (n.y||0) + NODE_H + PAD * 4)));

  // ── Undo/redo history ───────────────────────────────────────────────────────
  // Kept as refs (not state) so pushing history never triggers an extra render,
  // and so stable (useCallback) handlers below always see the latest values.
  const ctxRef            = useRef(null);
  const pastRef           = useRef([]);
  const futureRef         = useRef([]);
  const pendingBaseRef    = useRef(null);
  const debounceTimerRef  = useRef(null);
  ctxRef.current = { workflow, nodes, edges, connectingFrom, selectedId, onWorkflowChange };

  function pushHistory(snapshot) {
    pastRef.current.push(snapshot);
    if (pastRef.current.length > 50) pastRef.current.shift();
    futureRef.current = [];
  }
  function flushPending() {
    if (debounceTimerRef.current) { clearTimeout(debounceTimerRef.current); debounceTimerRef.current = null; }
    if (pendingBaseRef.current !== null) {
      pushHistory(pendingBaseRef.current);
      pendingBaseRef.current = null;
    }
  }
  // Structural edits (add/delete node or edge, type change, re-layout) — one undo step each.
  function commitNow(next) {
    flushPending();
    pushHistory(workflow);
    onWorkflowChange?.(next);
  }
  // Continuous edits (dragging, typing) — coalesced into a single undo step per burst.
  function commitDebounced(next) {
    if (pendingBaseRef.current === null) pendingBaseRef.current = workflow;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(flushPending, 500);
    onWorkflowChange?.(next);
  }
  function undo() {
    flushPending();
    if (!pastRef.current.length) return;
    const prev = pastRef.current.pop();
    futureRef.current.push(workflow);
    onWorkflowChange?.(prev);
  }
  function redo() {
    if (!futureRef.current.length) return;
    const next = futureRef.current.pop();
    pastRef.current.push(workflow);
    onWorkflowChange?.(next);
  }
  useEffect(() => () => { if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current); }, []);

  // ── Drag ──────────────────────────────────────────────────────────────────
  // Stable identities (empty deps) so memoized NodeBoxes don't all re-render
  // on every mousemove — only the dragged node's props actually change.
  const handleNodeMouseDown = useCallback((e, node) => {
    if (ctxRef.current.connectingFrom) return;
    setSelectedId(node.id);
    setEditingLabelId(null);
    dragRef.current = { nodeId: node.id, startX: e.clientX, startY: e.clientY, origX: node.x||0, origY: node.y||0 };
  }, []);

  const startConnect = useCallback((fromNode) => {
    setConnectingFrom(fromNode.id);
  }, []);

  const completeConnect = useCallback((toNode) => {
    const { connectingFrom: cf, edges: eds, workflow: wf, onWorkflowChange: owc } = ctxRef.current;
    if (!cf || toNode.id === cf) { setConnectingFrom(null); return; }
    if (eds.some(e => e.from === cf && e.to === toNode.id)) {
      toast('Already connected'); setConnectingFrom(null); return;
    }
    flushPending();
    pushHistory(wf);
    owc?.({ ...wf, edges: [...eds, { from: cf, to: toNode.id, label: '' }] });
    setConnectingFrom(null);
  }, []);

  const handleLabelChange = useCallback((id, label) => {
    const { workflow: wf, nodes: nds, onWorkflowChange: owc } = ctxRef.current;
    if (pendingBaseRef.current === null) pendingBaseRef.current = wf;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(flushPending, 500);
    owc?.({ ...wf, nodes: nds.map(n => n.id === id ? { ...n, label } : n) });
  }, []);

  const handleLabelBlur = useCallback(() => {
    flushPending();
    setEditingLabelId(null);
  }, []);

  const handleSvgMouseMove = useCallback((e) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect) {
      setMousePos({
        x: (e.clientX - rect.left - viewTx.x) / viewTx.s,
        y: (e.clientY - rect.top  - viewTx.y) / viewTx.s,
      });
    }
    if (panning && panStart.current) {
      setViewTx(v => ({ ...v, x: panStart.current.ox + e.clientX - panStart.current.mx, y: panStart.current.oy + e.clientY - panStart.current.my }));
      return;
    }
    if (!dragRef.current) return;
    const dx = (e.clientX - dragRef.current.startX) / viewTx.s;
    const dy = (e.clientY - dragRef.current.startY) / viewTx.s;
    commitDebounced({ ...workflow, nodes: nodes.map(n =>
      n.id === dragRef.current.nodeId ? { ...n, x: Math.max(0, dragRef.current.origX + dx), y: Math.max(0, dragRef.current.origY + dy) } : n
    )});
  }, [workflow, nodes, onWorkflowChange, panning, viewTx]);

  function handleMouseUp() {
    dragRef.current = null;
    if (panning) { setPanning(false); panStart.current = null; }
    if (connectingFrom) setConnectingFrom(null);
  }

  function handleWheel(e) {
    e.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const newS = Math.max(0.15, Math.min(4, viewTx.s * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - viewTx.x) / viewTx.s;
    const wy = (my - viewTx.y) / viewTx.s;
    setViewTx({ s: newS, x: mx - wx * newS, y: my - wy * newS });
  }

  function handleCanvasMouseDown(e) {
    if (connectingFrom) return;
    if (e.button === 1 || e.button === 0) {
      e.preventDefault();
      panStart.current = { ox: viewTx.x, oy: viewTx.y, mx: e.clientX, my: e.clientY };
      setPanning(true);
    }
  }

  function fitView() {
    if (!nodes.length) return;
    const svg = svgRef.current;
    if (!svg) return;
    const { clientWidth: cw, clientHeight: ch } = svg;
    const xs = nodes.map(n => n.x || 0);
    const ys = nodes.map(n => n.y || 0);
    const minX = Math.min(...xs) - PAD;
    const minY = Math.min(...ys) - PAD;
    const maxX = Math.max(...xs) + NODE_W + PAD * 3;
    const maxY = Math.max(...ys) + NODE_H + PAD * 3;
    const scale = Math.min(cw / (maxX - minX), ch / (maxY - minY), 1.5) * 0.88;
    setViewTx({ s: scale, x: (cw - (maxX - minX) * scale) / 2 - minX * scale, y: (ch - (maxY - minY) * scale) / 2 - minY * scale });
  }

  // ── Edge condition click ───────────────────────────────────────────────────
  function handleEdgeClick(e, i, mx, my) {
    e.stopPropagation();
    if (connectingFrom) return;
    setEditingEdge({ idx: i, x: mx, y: my, label: edges[i]?.label || '' });
  }

  function confirmEdgeLabel() {
    if (!editingEdge) return;
    const newEdges = edges.map((e, i) => i === editingEdge.idx ? { ...e, label: editingEdge.label.trim() } : e);
    commitNow({ ...workflow, edges: newEdges });
    setEditingEdge(null);
  }

  function deleteEdge(idx) {
    commitNow({ ...workflow, edges: edges.filter((_, i) => i !== idx) });
  }

  // ── Node mutations ─────────────────────────────────────────────────────────
  function updateSelected(patch) {
    if (!selectedNode) return;
    commitDebounced({ ...workflow, nodes: nodes.map(n => n.id === selectedNode.id ? { ...n, ...patch } : n) });
  }
  function updateConfig(key, val) {
    updateSelected({ config: { ...(selectedNode?.config || {}), [key]: val } });
  }

  function addNode(type) {
    // Place new nodes in a cascading column layout with proper horizontal spacing.
    // Output port sits at x+230 (x+PAD+NODE_W); input port at x+40.
    // A 300px step gives a 110px edge-line gap between consecutive nodes.
    const existingXs = nodes.map(n => n.x || 0);
    const lastX = existingXs.length ? Math.max(...existingXs) : -250;
    const nextX = lastX + 300;
    const occupiedYsAtX = nodes.filter(n => Math.abs((n.x || 0) - nextX) < 50).map(n => n.y || 0);
    let nextY = 160;
    while (occupiedYsAtX.some(y => Math.abs(y - nextY) < 160)) nextY += 180;
    const n = {
      id: `node-${Date.now()}`, type,
      x: nextX, y: nextY,
      config: {},
      label: type === 'trigger' ? 'Trigger' : type === 'ai' ? 'AI Step' : type === 'loop' ? 'Q&A Loop' : type === 'condition' ? 'Decision' : 'Action',
      ...(type === 'trigger'   ? { triggerType: 'missed_call' } : {}),
      ...(type === 'ai'        ? {} : {}),
      ...(type === 'loop'      ? { config: { maxTurns: 5 } } : {}),
      ...(type === 'condition' ? { conditionType: 'generic' } : {}),
      ...(type === 'action'    ? { actionType: 'email' } : {}),
    };
    commitNow({ ...workflow, nodes: [...nodes, n] });
    setShowAddMenu(false);
    setSelectedId(n.id);
  }

  function deleteSelected() {
    if (!selectedNode) return;
    commitNow({ ...workflow, nodes: nodes.filter(n => n.id !== selectedId), edges: edges.filter(e => e.from !== selectedId && e.to !== selectedId) });
    setSelectedId(null);
  }

  // ── Generate AI prompt from simple description ─────────────────────────────
  async function handleGeneratePrompt() {
    const simple = selectedNode?.config?.simpleDesc?.trim();
    if (!simple) { toast.error('Type a simple description first'); return; }
    setGeneratingPrompt(true);
    try {
      const { data } = await api.post('/workflow/generate-prompt', { simpleDescription: simple, nodeLabel: selectedNode.label, agentTitle });
      if (data.prompt) updateConfig('script', data.prompt);
      toast.success('Instructions generated');
    } catch { toast.error('Generate failed'); }
    finally { setGeneratingPrompt(false); }
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!instanceId) return toast.error('Open from My Agents to save');
    setSaving(true);
    try {
      await api.patch(`/agents/my/${instanceId}/workflow`, { workflow });
      toast.success('Workflow saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  }

  // Kept fresh via a ref (same pattern as wheelFnRef below) so the listener is
  // only ever attached once but never sees stale selectedNode/workflow state.
  function onKey(e) {
    const inField = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
    if (e.code === 'Space' && !inField) { e.preventDefault(); setSpaceHeld(true); }
    if (e.key === 'Escape') { setConnectingFrom(null); setEditingEdge(null); setShowAddMenu(false); setEditingLabelId(null); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNode && !inField) { e.preventDefault(); deleteSelected(); }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && !inField && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && !inField && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  }
  const onKeyFnRef = useRef(null);
  onKeyFnRef.current = onKey;
  useEffect(() => {
    function onKeyUp(e) { if (e.code === 'Space') setSpaceHeld(false); }
    const handler = (e) => onKeyFnRef.current(e);
    window.addEventListener('keydown', handler);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', handler); window.removeEventListener('keyup', onKeyUp); };
  }, []);

  // Non-passive wheel listener so e.preventDefault() actually prevents page scroll
  const wheelFnRef = useRef(null);
  wheelFnRef.current = handleWheel;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e) => wheelFnRef.current(e);
    svg.addEventListener('wheel', handler, { passive: false });
    return () => svg.removeEventListener('wheel', handler);
  }, []);

  // Auto-layout on mount when stored coordinates are too compact to read (old workflows).
  // Detects compactness by checking if any edge spans less than 200px horizontally.
  useEffect(() => {
    if (!nodes.length || !onWorkflowChange) return;
    const nm = new Map(nodes.map(n => [n.id, n]));
    const compact = edges.some(e => {
      const f = nm.get(e.from), t = nm.get(e.to);
      return f && t && Math.abs((t.x || 0) - (f.x || 0)) < 200;
    }) || (nodes.length > 1 && edges.length === 0 && nodes.some(n => Math.abs((n.x || 0) - (nodes[0].x || 0)) < 200));
    if (compact) onWorkflowChange({ ...workflow, nodes: applyAutoLayout(nodes, edges) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Derived ────────────────────────────────────────────────────────────────
  const fromNode = connectingFrom ? nodes.find(n => n.id === connectingFrom) : null;
  const fromPort = fromNode ? outputPort(fromNode) : null;
  const outEdges = selectedNode ? edges.map((e, i) => ({ ...e, idx: i })).filter(e => e.from === selectedId) : [];

  // Integration for the selected action node
  const selInteg = selectedNode?.type === 'action' ? INTEGRATIONS[selectedNode.actionType || 'generic']
                 : selectedNode?.type === 'trigger' ? TRIGGER_INTEGRATION[selectedNode.triggerType]
                 : null;
  const selConnected = selInteg?.bindingKey ? !!bindings[selInteg.bindingKey] : true;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', height: '100%', background: '#080808', overflow: 'hidden', position: 'relative', fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* ── Canvas ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>

        {/* Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderBottom: '1px solid #1c1c1c', background: '#111', flexShrink: 0 }}>
          {connectingFrom ? (
            <span style={{ fontSize: 11, color: '#888', fontWeight: 500 }}>
              Drag to a target node to connect &nbsp;·&nbsp;
              <span style={{ cursor: 'pointer', textDecoration: 'underline', color: '#666' }} onClick={() => setConnectingFrom(null)}>Cancel</span>
            </span>
          ) : (
            <div style={{ position: 'relative' }}>
              <button onClick={() => setShowAddMenu(v => !v)}
                style={{ fontSize: 11, padding: '5px 12px', borderRadius: 7, background: '#1a1a1a', border: '1px solid #2e2e2e', color: '#ccc', cursor: 'pointer', fontFamily: 'inherit' }}>
                + Add node
              </button>
              {showAddMenu && (
                <div style={{ position: 'absolute', top: 34, left: 0, width: 148, borderRadius: 9, overflow: 'hidden', zIndex: 50, background: '#141414', border: '1px solid #2a2a2a', boxShadow: '0 12px 36px rgba(0,0,0,0.8)' }}>
                  {Object.entries(NODE_COLORS).map(([type, c]) => (
                    <button key={type} onClick={() => addNode(type)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', fontSize: 12, textAlign: 'left', color: c.text, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                      onMouseOver={e => e.currentTarget.style.background = '#1e1e1e'} onMouseOut={e => e.currentTarget.style.background = 'none'}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', background: c.border, flexShrink: 0 }} />
                      {type === 'loop' ? '↻ Loop' : c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedNode && !connectingFrom && (
            <button onClick={deleteSelected}
              style={{ fontSize: 11, padding: '5px 11px', borderRadius: 7, background: 'none', border: '1px solid #1e1e1e', color: '#555', cursor: 'pointer', fontFamily: 'inherit' }}
              onMouseOver={e => { e.currentTarget.style.color = '#f06060'; e.currentTarget.style.borderColor = '#3a1010'; }}
              onMouseOut={e => { e.currentTarget.style.color = '#555'; e.currentTarget.style.borderColor = '#1e1e1e'; }}>
              Delete node
            </button>
          )}

          {!connectingFrom && nodes.length > 1 && (
            <button onClick={() => commitNow({ ...workflow, nodes: applyAutoLayout(nodes, edges) })}
              style={{ fontSize: 11, padding: '5px 11px', borderRadius: 7, background: 'none', border: '1px solid #1e1e1e', color: '#555', cursor: 'pointer', fontFamily: 'inherit' }}
              onMouseOver={e => { e.currentTarget.style.color = '#aaa'; e.currentTarget.style.borderColor = '#333'; }}
              onMouseOut={e => { e.currentTarget.style.color = '#555'; e.currentTarget.style.borderColor = '#1e1e1e'; }}>
              Re-layout
            </button>
          )}

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            {nodes.length > 0 && (() => {
              const base = nodes.reduce((s, n) => s + nodeRunCost(n), 0);
              const total = base * 1.25;
              return total > 0 ? (
                <span style={{ fontSize: 10, color: '#4cd97a' }}>${total.toFixed(4)}/run</span>
              ) : null;
            })()}
            <span style={{ fontSize: 10, color: '#444' }}>{nodes.length} nodes · {edges.length} connections</span>
            {/* Zoom controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 3, border: '1px solid #1e1e1e', borderRadius: 7, overflow: 'hidden' }}>
              <button onClick={() => setViewTx(v => ({ ...v, s: Math.max(0.15, v.s / 1.2) }))}
                style={{ fontSize: 14, width: 24, height: 26, background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}
                onMouseOver={e => e.currentTarget.style.color='#fff'} onMouseOut={e => e.currentTarget.style.color='#555'}>−</button>
              <span style={{ fontSize: 10, color: '#555', minWidth: 34, textAlign: 'center', userSelect: 'none' }}>{Math.round(viewTx.s * 100)}%</span>
              <button onClick={() => setViewTx(v => ({ ...v, s: Math.min(4, v.s * 1.2) }))}
                style={{ fontSize: 14, width: 24, height: 26, background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}
                onMouseOver={e => e.currentTarget.style.color='#fff'} onMouseOut={e => e.currentTarget.style.color='#555'}>+</button>
            </div>
            <button onClick={fitView}
              style={{ fontSize: 11, padding: '5px 10px', borderRadius: 7, background: 'none', border: '1px solid #1e1e1e', color: '#555', cursor: 'pointer', fontFamily: 'inherit' }}
              onMouseOver={e => { e.currentTarget.style.color='#aaa'; e.currentTarget.style.borderColor='#333'; }}
              onMouseOut={e => { e.currentTarget.style.color='#555'; e.currentTarget.style.borderColor='#1e1e1e'; }}>Fit</button>
            <button onClick={handleSave} disabled={saving}
              style={{ fontSize: 11, padding: '5px 18px', borderRadius: 7, background: saving ? '#111' : '#fff', color: saving ? '#333' : '#000', border: 'none', fontWeight: 700, cursor: saving ? 'default' : 'pointer', fontFamily: 'inherit', opacity: saving ? 0.5 : 1 }}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        {/* SVG Canvas */}
        <svg
          ref={svgRef}
          style={{ flex: 1, display: 'block', overflow: 'hidden', cursor: panning ? 'grabbing' : connectingFrom ? 'crosshair' : 'grab' }}
          width="100%" height="100%"
          onMouseMove={handleSvgMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}
          onMouseDown={handleCanvasMouseDown}
          onClick={() => { setShowAddMenu(false); setEditingEdge(null); }}
          onDragOver={e => e.preventDefault()}
          onDrop={handleCanvasDrop}
        >
          <defs>
            <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="0"  cy="0"  r="1.2" fill="rgba(110,110,110,0.3)" />
              <circle cx="28" cy="0"  r="1.2" fill="rgba(110,110,110,0.3)" />
              <circle cx="0"  cy="28" r="1.2" fill="rgba(110,110,110,0.3)" />
              <circle cx="28" cy="28" r="1.2" fill="rgba(110,110,110,0.3)" />
            </pattern>
            <marker id="arr"    markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L0,7 L7,3.5 z" fill="#2e2e2e"/></marker>
            <marker id="arr-hi" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L0,7 L7,3.5 z" fill="#444"/></marker>
            <marker id="arr-co" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L0,7 L7,3.5 z" fill="#666"/></marker>
          </defs>

          {/* Background */}
          <rect width="100%" height="100%" fill="#080808" />
          <g transform={`translate(${viewTx.x},${viewTx.y}) scale(${viewTx.s})`}>
          {/* Infinite dot grid inside transform so it pans/zooms with content */}
          <rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#dots)" />

          {/* Edges */}
          {edges.map((edge, i) => {
            const from = nodes.find(n => n.id === edge.from);
            const to   = nodes.find(n => n.id === edge.to);
            if (!from || !to) return null;
            const op = outputPort(from);
            const ip = inputPort(to);
            const mx = (op.x + ip.x) / 2;
            const my = (op.y + ip.y) / 2;
            const hi = from.id === selectedId || to.id === selectedId;
            const lc = pillColor(edge.label);
            const lw = Math.max(36, (edge.label?.length || 0) * 7.5 + 18);
            const isEditingThis = editingEdge?.idx === i;

            return (
              <g key={i}>
                {/* Invisible wide click area */}
                <path d={`M${op.x},${op.y} C${mx},${op.y} ${mx},${ip.y} ${ip.x},${ip.y}`}
                  fill="none" stroke="transparent" strokeWidth={22} style={{ cursor: 'pointer' }}
                  onClick={e => handleEdgeClick(e, i, mx, my)} />
                {/* Visible edge */}
                <path d={`M${op.x},${op.y} C${mx},${op.y} ${mx},${ip.y} ${ip.x},${ip.y}`}
                  fill="none" stroke={hi ? '#4a4a4a' : '#282828'} strokeWidth={hi ? 2 : 1.5}
                  markerEnd={hi ? 'url(#arr-hi)' : 'url(#arr)'} style={{ pointerEvents: 'none' }} />
                {/* Condition label pill (only if has label and not currently editing) */}
                {edge.label && !isEditingThis && (
                  <g style={{ cursor: 'pointer' }} onClick={e => handleEdgeClick(e, i, mx, my)}>
                    <rect x={mx - lw/2} y={my - 10} width={lw} height={20} rx={10}
                      fill={lc.bg} stroke={lc.stroke} strokeWidth={1} />
                    <text x={mx} y={my + 4} fill={lc.fg} fontSize="9.5" fontWeight="700"
                      textAnchor="middle" fontFamily="system-ui, sans-serif">{edge.label}</text>
                  </g>
                )}
                {/* Inline condition editor on the edge */}
                {isEditingThis && (
                  <foreignObject x={mx - 80} y={my - 16} width={160} height={32} style={{ overflow: 'visible' }}>
                    <input
                      xmlns="http://www.w3.org/1999/xhtml"
                      autoFocus
                      value={editingEdge.label}
                      onChange={e => setEditingEdge(v => ({ ...v, label: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') confirmEdgeLabel(); if (e.key === 'Escape') setEditingEdge(null); }}
                      onBlur={confirmEdgeLabel}
                      onClick={e => e.stopPropagation()}
                      placeholder="label this path (optional)"
                      style={{ width: '100%', fontSize: 10, padding: '5px 9px', borderRadius: 8, background: '#141414', border: '1px solid #2a2a2a', color: '#fff', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', textAlign: 'center' }}
                    />
                  </foreignObject>
                )}
              </g>
            );
          })}

          {/* Rubber-band preview */}
          {connectingFrom && fromPort && (
            <path
              d={`M${fromPort.x},${fromPort.y} C${(fromPort.x+mousePos.x)/2},${fromPort.y} ${(fromPort.x+mousePos.x)/2},${mousePos.y} ${mousePos.x},${mousePos.y}`}
              fill="none" stroke="#444" strokeWidth={1.5} strokeDasharray="6 4"
              markerEnd="url(#arr-co)" />
          )}

          {/* Nodes */}
          {nodes.map(node => (
            <NodeBox key={node.id} node={node}
              selected={node.id === selectedId}
              connecting={!!connectingFrom}
              editingLabel={editingLabelId === node.id}
              onMouseDown={handleNodeMouseDown}
              onStartConnect={startConnect}
              onCompleteConnect={completeConnect}
              onLabelChange={handleLabelChange}
              onLabelBlur={handleLabelBlur}
            />
          ))}

          {nodes.length === 0 && (
            <g>
              <text x="300" y="180" textAnchor="middle" fill="#2a2a2a" fontSize="13" fontWeight="600">Click "+ Add node" to start building</text>
              <text x="300" y="200" textAnchor="middle" fill="#222" fontSize="10">Hold Space + drag to pan · Scroll to zoom</text>
            </g>
          )}
          </g>
        </svg>
      </div>

      {/* ── Properties panel ── */}
      {selectedNode && (
        <div style={{ width: 300, flexShrink: 0, borderLeft: '1px solid #1c1c1c', background: '#111', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>

          {/* Panel header */}
          <div style={{ padding: '12px 14px 10px', borderBottom: '1px solid #1c1c1c', flexShrink: 0 }}>
            {/* Type buttons */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
              {Object.entries(NODE_COLORS).map(([t, c]) => (
                <button key={t} onClick={() => updateSelected({ type: t })}
                  style={{ fontSize: 9, padding: '3px 7px', borderRadius: 4, border: `1px solid ${selectedNode.type === t ? c.border : '#2a2a2a'}`, background: selectedNode.type === t ? c.border + '18' : 'transparent', color: selectedNode.type === t ? c.text : '#555', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }}>
                  {t === 'loop' ? '↻ Loop' : c.label}
                </button>
              ))}
              <button onClick={() => setSelectedId(null)}
                style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '0 2px', flexShrink: 0 }}
                onMouseOver={e => e.currentTarget.style.color = '#fff'} onMouseOut={e => e.currentTarget.style.color = '#555'}>
                ×
              </button>
            </div>
            {/* Editable node title — click to activate inline edit on canvas */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                value={selectedNode.label}
                onChange={e => updateSelected({ label: e.target.value })}
                style={{ flex: 1, fontSize: 14, fontWeight: 700, color: '#e8e8e8', background: 'none', border: 'none', outline: 'none', padding: 0, fontFamily: 'inherit' }}
                placeholder="Node name…"
              />
              <button title="Edit label on canvas"
                onClick={() => setEditingLabelId(editingLabelId === selectedNode.id ? null : selectedNode.id)}
                style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 11, padding: 0 }}>
                ✎
              </button>
            </div>
          </div>

          {/* ─ TRIGGER ─ */}
          {selectedNode.type === 'trigger' && (() => {
            const tt = selectedNode.triggerType || 'missed_call';
            const codeStyle = { color: '#666', fontFamily: 'monospace', fontSize: 9 };
            const VarBox = ({ vars }) => (
              <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.8, padding: '8px 10px', background: '#141414', borderRadius: 7, border: '1px solid #1e1e1e', marginTop: 6 }}>
                Variables: {vars.map(v => <code key={v} style={codeStyle}>{`{{${v}}}`} </code>)}
              </div>
            );
            return (
              <div style={{ padding: 14 }}>
                <F label="What starts this workflow">
                  <select value={tt} onChange={e => updateSelected({ triggerType: e.target.value, config: {} })} style={S.sel}>
                    <optgroup label="Calls & Messages (Twilio)">
                      <option value="missed_call">Inbound / missed call</option>
                      <option value="inbound_voice">Live voice call</option>
                      <option value="inbound_message">SMS / chat message</option>
                    </optgroup>
                    <optgroup label="Email">
                      <option value="email_received">Email received (Gmail)</option>
                    </optgroup>
                    <optgroup label="Web">
                      <option value="form_submit">Form submission</option>
                      <option value="webhook">Webhook / API call</option>
                    </optgroup>
                    <optgroup label="Scheduled">
                      <option value="cron_hourly">Every hour</option>
                      <option value="cron_daily">Daily at a set time</option>
                      <option value="cron_weekly">Weekly on set days</option>
                    </optgroup>
                    <optgroup label="E-Commerce (Shopify)">
                      <option value="shopify_cart_abandoned">Cart abandoned</option>
                      <option value="shopify_order_delivered">Order delivered</option>
                    </optgroup>
                    <optgroup label="Google Sheets">
                      <option value="sheets_row_added">New row added</option>
                    </optgroup>
                    <optgroup label="Payments (Stripe)">
                      <option value="stripe_payment">Payment received</option>
                    </optgroup>
                    <optgroup label="CRM (HubSpot)">
                      <option value="hubspot_deal_changed">Deal stage changed</option>
                      <option value="new_contact_added">New contact created</option>
                    </optgroup>
                  </select>
                </F>

                {/* Integration banner */}
                {selInteg && (selConnected ? <ConnectedBadge integ={selInteg} /> : <ConnectBanner integ={selInteg} navigate={navigate} />)}

                {/* ── Twilio call/message triggers ── */}
                {(tt === 'missed_call' || tt === 'inbound_voice' || tt === 'inbound_message') && (
                  <>
                    <F label="Twilio phone number" hint="The number to listen on. Leave blank to use your default number.">
                      <input value={selectedNode.config?.phoneNumber || ''} onChange={e => updateConfig('phoneNumber', e.target.value)} placeholder="+15551234567" style={S.inp} />
                    </F>
                    {tt === 'inbound_message' && (
                      <F label="Keyword filter" hint="Only trigger if the message contains this keyword (case-insensitive). Leave blank for all messages.">
                        <input value={selectedNode.config?.keyword || ''} onChange={e => updateConfig('keyword', e.target.value)} placeholder="e.g. HELP, BOOK, INFO (leave blank = all)" style={S.inp} />
                      </F>
                    )}
                    <VarBox vars={['callerNumber', 'callerName', 'text']} />
                  </>
                )}

                {/* ── Email trigger ── */}
                {tt === 'email_received' && (
                  <>
                    <F label="From (filter)" hint="Only trigger for emails from these senders. Add multiple separated by commas.">
                      <input value={selectedNode.config?.fromFilter || ''} onChange={e => updateConfig('fromFilter', e.target.value)} placeholder="boss@company.com, invoices@stripe.com" style={S.inp} />
                    </F>
                    <F label="Subject contains" hint="Only trigger if the subject contains this text (case-insensitive). Leave blank for all.">
                      <input value={selectedNode.config?.subjectFilter || ''} onChange={e => updateConfig('subjectFilter', e.target.value)} placeholder="Invoice, Order #, Urgent" style={S.inp} />
                    </F>
                    <F label="Gmail label" hint="Only process emails in this label. Use INBOX for all incoming mail.">
                      <input value={selectedNode.config?.gmailLabel || ''} onChange={e => updateConfig('gmailLabel', e.target.value)} placeholder="INBOX" style={S.inp} />
                    </F>
                    <F label="Watch up to N emails per run" hint="Max emails to process per check (1–25).">
                      <input type="number" min="1" max="25" value={selectedNode.config?.maxEmails ?? 5} onChange={e => updateConfig('maxEmails', parseInt(e.target.value))} style={{ ...S.inp, width: 70 }} />
                    </F>
                    <VarBox vars={['from', 'fromName', 'subject', 'body', 'receivedAt', 'attachmentCount']} />
                  </>
                )}

                {/* ── Hourly cron ── */}
                {tt === 'cron_hourly' && (
                  <>
                    <F label="Run at minute" hint="Which minute past each hour to trigger.">
                      <select value={selectedNode.config?.minute ?? 0} onChange={e => updateConfig('minute', parseInt(e.target.value))} style={S.sel}>
                        <option value={0}>:00 — top of the hour</option>
                        <option value={15}>:15 — quarter past</option>
                        <option value={30}>:30 — half past</option>
                        <option value={45}>:45 — quarter to</option>
                      </select>
                    </F>
                    <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>This workflow runs every hour at the chosen minute, 24/7.</div>
                  </>
                )}

                {/* ── Daily cron ── */}
                {tt === 'cron_daily' && (
                  <>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <F label="Hour (0–23)">
                        <input type="number" min="0" max="23" value={selectedNode.config?.hour ?? 9} onChange={e => updateConfig('hour', parseInt(e.target.value))} style={{ ...S.inp, width: 64 }} />
                      </F>
                      <F label="Minute">
                        <select value={selectedNode.config?.minute ?? 0} onChange={e => updateConfig('minute', parseInt(e.target.value))} style={{ ...S.sel, width: 72 }}>
                          <option value={0}>:00</option><option value={15}>:15</option><option value={30}>:30</option><option value={45}>:45</option>
                        </select>
                      </F>
                    </div>
                    <F label="Which days">
                      <select value={selectedNode.config?.days || 'every'} onChange={e => updateConfig('days', e.target.value)} style={S.sel}>
                        <option value="every">Every day</option>
                        <option value="weekdays">Weekdays only (Mon–Fri)</option>
                        <option value="weekends">Weekends only (Sat–Sun)</option>
                      </select>
                    </F>
                    <F label="Timezone">
                      <select value={selectedNode.config?.timezone || 'America/New_York'} onChange={e => updateConfig('timezone', e.target.value)} style={S.sel}>
                        {TIMEZONES.map(tz => <option key={tz.value} value={tz.value}>{tz.label}</option>)}
                      </select>
                    </F>
                  </>
                )}

                {/* ── Weekly cron ── */}
                {tt === 'cron_weekly' && (
                  <>
                    <F label="Day(s) of week" hint="Select one or more days.">
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d, i) => {
                          const days = selectedNode.config?.weekDays || [1];
                          const active = days.includes(i + 1);
                          return (
                            <button key={d} onClick={() => {
                              const next = active ? days.filter(x => x !== i + 1) : [...days, i + 1];
                              updateConfig('weekDays', next.length ? next.sort() : [i + 1]);
                            }} style={{ fontSize: 10, padding: '5px 9px', borderRadius: 5, border: `1px solid ${active ? '#4cd97a50' : '#1a1a1a'}`, background: active ? '#061408' : 'transparent', color: active ? '#4cd97a' : '#333', cursor: 'pointer', fontFamily: 'inherit', fontWeight: active ? 700 : 400 }}>{d}</button>
                          );
                        })}
                      </div>
                    </F>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <F label="Hour (0–23)">
                        <input type="number" min="0" max="23" value={selectedNode.config?.hour ?? 9} onChange={e => updateConfig('hour', parseInt(e.target.value))} style={{ ...S.inp, width: 64 }} />
                      </F>
                      <F label="Minute">
                        <select value={selectedNode.config?.minute ?? 0} onChange={e => updateConfig('minute', parseInt(e.target.value))} style={{ ...S.sel, width: 72 }}>
                          <option value={0}>:00</option><option value={15}>:15</option><option value={30}>:30</option><option value={45}>:45</option>
                        </select>
                      </F>
                    </div>
                    <F label="Timezone">
                      <select value={selectedNode.config?.timezone || 'America/New_York'} onChange={e => updateConfig('timezone', e.target.value)} style={S.sel}>
                        {TIMEZONES.map(tz => <option key={tz.value} value={tz.value}>{tz.label}</option>)}
                      </select>
                    </F>
                  </>
                )}

                {/* ── Shopify cart abandoned ── */}
                {tt === 'shopify_cart_abandoned' && (
                  <>
                    <F label="Hours after abandonment" hint="How long to wait before triggering the workflow.">
                      <select value={selectedNode.config?.hoursAfter ?? 1} onChange={e => updateConfig('hoursAfter', parseInt(e.target.value))} style={S.sel}>
                        <option value={1}>1 hour</option><option value={2}>2 hours</option><option value={4}>4 hours</option>
                        <option value={8}>8 hours</option><option value={24}>24 hours</option><option value={48}>48 hours</option>
                      </select>
                    </F>
                    <F label="Min cart value ($)" hint="Only trigger if cart total is at least this amount. Set 0 for any value.">
                      <input type="number" min="0" step="1" value={selectedNode.config?.minCartValue ?? 0} onChange={e => updateConfig('minCartValue', parseFloat(e.target.value))} style={{ ...S.inp, width: 90 }} />
                    </F>
                    <VarBox vars={['customerEmail', 'customerName', 'cartValue', 'cartItems', 'checkoutUrl']} />
                  </>
                )}

                {/* ── Shopify order delivered ── */}
                {tt === 'shopify_order_delivered' && (
                  <>
                    <F label="Min order value ($)" hint="Only trigger for orders at or above this amount. Set 0 for any.">
                      <input type="number" min="0" step="1" value={selectedNode.config?.minOrderValue ?? 0} onChange={e => updateConfig('minOrderValue', parseFloat(e.target.value))} style={{ ...S.inp, width: 90 }} />
                    </F>
                    <F label="Product tag filter" hint="Only trigger if the order contains a product with this tag. Leave blank for all orders.">
                      <input value={selectedNode.config?.productTag || ''} onChange={e => updateConfig('productTag', e.target.value)} placeholder="premium, subscription, vip" style={S.inp} />
                    </F>
                    <VarBox vars={['customerEmail', 'customerName', 'orderTotal', 'orderItems', 'trackingNumber', 'deliveredAt']} />
                  </>
                )}

                {/* ── Webhook ── */}
                {tt === 'webhook' && (
                  <>
                    <F label="Your webhook URL" hint="POST to this URL to trigger the workflow. Accepts JSON or form data.">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input readOnly value={instanceId ? `[your-api-url]/webhooks/${instanceId}` : 'Save agent first to get URL'} style={{ ...S.inp, flex: 1, color: '#555', fontSize: 10 }} />
                        {instanceId && <button onClick={() => { navigator.clipboard.writeText(`/webhooks/${instanceId}`); toast.success('Copied!'); }}
                          style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid #1a1a1a', background: '#111', color: '#666', cursor: 'pointer', fontSize: 10, fontFamily: 'inherit', flexShrink: 0 }}>Copy</button>}
                      </div>
                    </F>
                    <F label="Expected fields (for docs)" hint="List what your webhook will send — becomes available as template variables.">
                      <input value={selectedNode.config?.expectedFields || ''} onChange={e => updateConfig('expectedFields', e.target.value)} placeholder="name, email, message, source" style={S.inp} />
                    </F>
                    <F label="Secret key (optional)" hint="If set, Noctus validates the X-Noctus-Signature header.">
                      <input value={selectedNode.config?.webhookSecret || ''} onChange={e => updateConfig('webhookSecret', e.target.value)} placeholder="my-secret-key-123" style={S.inp} />
                    </F>
                    <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>POST body fields are automatically available as variables in downstream nodes.</div>
                  </>
                )}

                {/* ── Form submit ── */}
                {tt === 'form_submit' && (
                  <>
                    <F label="Form endpoint URL" hint="Point your HTML form's action attribute to this URL.">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input readOnly value={instanceId ? `[your-api-url]/forms/${instanceId}` : 'Save agent first to get URL'} style={{ ...S.inp, flex: 1, color: '#555', fontSize: 10 }} />
                        {instanceId && <button onClick={() => { navigator.clipboard.writeText(`/forms/${instanceId}`); toast.success('Copied!'); }}
                          style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid #1a1a1a', background: '#111', color: '#666', cursor: 'pointer', fontSize: 10, fontFamily: 'inherit', flexShrink: 0 }}>Copy</button>}
                      </div>
                    </F>
                    <F label="Form fields" hint="Comma-separated field names that your form submits.">
                      <input value={selectedNode.config?.formFields || ''} onChange={e => updateConfig('formFields', e.target.value)} placeholder="name, email, phone, message" style={S.inp} />
                    </F>
                    <F label="Redirect after submit" hint="Where to send the user after successful form submission.">
                      <input value={selectedNode.config?.redirectUrl || ''} onChange={e => updateConfig('redirectUrl', e.target.value)} placeholder="https://yoursite.com/thank-you" style={S.inp} />
                    </F>
                    <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Form fields become template variables in downstream nodes.</div>
                  </>
                )}

                {/* ── Google Sheets row added ── */}
                {tt === 'sheets_row_added' && (
                  <>
                    <F label="Spreadsheet URL" hint="Paste the full Google Sheets URL.">
                      <input value={selectedNode.config?.sheetUrl || ''} onChange={e => updateConfig('sheetUrl', e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." style={S.inp} />
                    </F>
                    <F label="Sheet tab" hint="The name of the tab to watch for new rows.">
                      <input value={selectedNode.config?.sheetTab || ''} onChange={e => updateConfig('sheetTab', e.target.value)} placeholder="Sheet1" style={S.inp} />
                    </F>
                    <F label="Column filter (optional)" hint="Only trigger if this column has a value. Leave blank to fire on any new row.">
                      <input value={selectedNode.config?.filterColumn || ''} onChange={e => updateConfig('filterColumn', e.target.value)} placeholder="Status, Email, Name…" style={S.inp} />
                    </F>
                    <VarBox vars={['rowData', 'rowIndex', 'sheetName', 'addedAt']} />
                  </>
                )}

                {/* ── Stripe payment ── */}
                {tt === 'stripe_payment' && (
                  <>
                    <F label="Minimum amount ($)" hint="Only trigger for payments at or above this amount. Set 0 for any payment.">
                      <input type="number" min="0" step="0.01" value={selectedNode.config?.minAmount ?? 0} onChange={e => updateConfig('minAmount', parseFloat(e.target.value))} style={{ ...S.inp, width: 100 }} />
                    </F>
                    <F label="Payment type">
                      <select value={selectedNode.config?.paymentType || 'any'} onChange={e => updateConfig('paymentType', e.target.value)} style={S.sel}>
                        <option value="any">Any payment</option>
                        <option value="one_time">One-time charge only</option>
                        <option value="subscription">Subscription renewal only</option>
                        <option value="first">First payment / new customer</option>
                      </select>
                    </F>
                    <F label="Product / price filter (optional)" hint="Only trigger for a specific Stripe Price ID. Leave blank for all products.">
                      <input value={selectedNode.config?.priceId || ''} onChange={e => updateConfig('priceId', e.target.value)} placeholder="price_1A2B3C4D5E…" style={S.inp} />
                    </F>
                    <VarBox vars={['amount', 'currency', 'customerEmail', 'customerName', 'productName', 'invoiceId']} />
                  </>
                )}

                {/* ── HubSpot deal changed ── */}
                {tt === 'hubspot_deal_changed' && (
                  <>
                    <F label="Trigger when deal moves to" hint="Leave blank to trigger on any stage change.">
                      <input value={selectedNode.config?.toDealStage || ''} onChange={e => updateConfig('toDealStage', e.target.value)} placeholder="Closed Won, Proposal Sent…" style={S.inp} />
                    </F>
                    <F label="Pipeline (optional)" hint="Limit to a specific HubSpot pipeline name.">
                      <input value={selectedNode.config?.pipeline || ''} onChange={e => updateConfig('pipeline', e.target.value)} placeholder="Sales Pipeline" style={S.inp} />
                    </F>
                    <F label="Min deal value ($)" hint="Only trigger for deals at or above this amount.">
                      <input type="number" min="0" value={selectedNode.config?.minDealValue ?? 0} onChange={e => updateConfig('minDealValue', parseFloat(e.target.value))} style={{ ...S.inp, width: 100 }} />
                    </F>
                    <VarBox vars={['dealName', 'dealStage', 'dealValue', 'contactEmail', 'contactName', 'ownerId']} />
                  </>
                )}

                {/* ── New contact added ── */}
                {tt === 'new_contact_added' && (
                  <>
                    <F label="Source filter (optional)" hint="Only trigger for contacts from a specific source.">
                      <select value={selectedNode.config?.contactSource || 'any'} onChange={e => updateConfig('contactSource', e.target.value)} style={S.sel}>
                        <option value="any">Any source</option>
                        <option value="form">Web form</option>
                        <option value="email">Email capture</option>
                        <option value="import">CSV import</option>
                        <option value="manual">Manual entry</option>
                        <option value="api">API / webhook</option>
                      </select>
                    </F>
                    <F label="Tag filter (optional)" hint="Only trigger if the new contact has this tag.">
                      <input value={selectedNode.config?.requiredTag || ''} onChange={e => updateConfig('requiredTag', e.target.value)} placeholder="lead, enterprise, vip…" style={S.inp} />
                    </F>
                    <VarBox vars={['contactEmail', 'contactName', 'contactPhone', 'company', 'source', 'createdAt']} />
                  </>
                )}
              </div>
            );
          })()}

          {/* ─ AI ─ */}
          {selectedNode.type === 'ai' && (
            <div style={{ padding: 14 }}>
              {/* Simple description → generate */}
              <F label="What should this AI step do?"
                hint="Write in plain words — the AI will turn this into proper instructions.">
                <textarea
                  value={selectedNode.config?.simpleDesc || ''}
                  onChange={e => updateConfig('simpleDesc', e.target.value)}
                  placeholder="e.g. Greet the caller warmly, ask how you can help, and use the FAQ to answer their questions. Keep it short and friendly."
                  rows={3}
                  style={{ ...S.inp, resize: 'none', lineHeight: 1.6 }}
                />
              </F>
              <button onClick={handleGeneratePrompt} disabled={generatingPrompt}
                style={{ width: '100%', padding: '7px', borderRadius: 7, border: '1px solid #2e2e2e', background: '#181818', color: generatingPrompt ? '#444' : '#bbb', fontSize: 11, fontWeight: 600, cursor: generatingPrompt ? 'default' : 'pointer', fontFamily: 'inherit', marginBottom: 12 }}>
                {generatingPrompt ? '⟳ Generating…' : '⟳ Generate AI instructions'}
              </button>

              <div style={{ height: 1, background: '#1c1c1c', margin: '0 0 12px' }} />

              <F label="AI instructions (editable)"
                hint="This is what the AI actually reads. Edit directly or generate from the description above.">
                <textarea
                  value={selectedNode.config?.script || ''}
                  onChange={e => updateConfig('script', e.target.value)}
                  placeholder={aiPlaceholder}
                  rows={7}
                  style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }}
                />
              </F>

              {/* Knowledge doc */}
              <F label="Reference document"
                hint={knowledgeFiles.length === 0 ? 'Upload files in the Knowledge tab first.' : 'This AI step reads this document when answering.'}>
                {knowledgeFiles.length > 0 ? (
                  <select value={selectedNode.config?.knowledgeDoc || ''} onChange={e => updateConfig('knowledgeDoc', e.target.value)} style={S.sel}>
                    <option value="">All uploaded documents</option>
                    {knowledgeFiles.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                ) : (
                  <div style={{ fontSize: 10, color: '#505050', padding: '7px 9px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: 7 }}>
                    No documents yet — upload in the Knowledge tab.
                  </div>
                )}
              </F>
            </div>
          )}

          {/* ─ LOOP ─ */}
          {selectedNode.type === 'loop' && (
            <div style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: '#555', lineHeight: 1.6, marginBottom: 14 }}>
                A Loop node runs a back-and-forth conversation. Draw two output paths: label one <span style={{ color: '#d0900a' }}>continue</span> (loop again) and one <span style={{ color: '#4cd97a' }}>ended</span> (move on).
              </div>
              <F label="Conversation style"
                hint="How should the AI speak? What topics? It will keep looping until the exit condition is met.">
                <textarea
                  value={selectedNode.config?.style || ''}
                  onChange={e => updateConfig('style', e.target.value)}
                  placeholder={loopPlaceholder}
                  rows={5}
                  style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }}
                />
              </F>
              <F label="Reference document"
                hint={knowledgeFiles.length === 0 ? 'Upload files in the Knowledge tab first.' : 'The AI reads this during the conversation.'}>
                {knowledgeFiles.length > 0 ? (
                  <select value={selectedNode.config?.knowledgeDoc || ''} onChange={e => updateConfig('knowledgeDoc', e.target.value)} style={S.sel}>
                    <option value="">All uploaded documents</option>
                    {knowledgeFiles.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                ) : (
                  <div style={{ fontSize: 10, color: '#505050', padding: '7px 9px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: 7 }}>No documents yet.</div>
                )}
              </F>
              <F label="Exit condition" hint="What ends the loop?">
                <input value={selectedNode.config?.exitCondition || ''} onChange={e => updateConfig('exitCondition', e.target.value)}
                  placeholder="Caller wants to book, or says goodbye, or question answered" style={S.inp} />
              </F>
              <F label="Max exchanges">
                <input type="number" min="1" max="20" value={selectedNode.config?.maxTurns || 5} onChange={e => updateConfig('maxTurns', parseInt(e.target.value))} style={{ ...S.inp, width: 60 }} />
              </F>
            </div>
          )}

          {/* ─ CONDITION ─ */}
          {selectedNode.type === 'condition' && (
            <div style={{ padding: 14 }}>
              <F label="What is this decision checking?"
                hint="Describe in plain language. Draw output paths from this node and label them (e.g. Yes, No).">
                <textarea value={selectedNode.config?.script || ''} onChange={e => updateConfig('script', e.target.value)}
                  placeholder="If the caller asked to book an appointment, take the Yes path. If they just had a question that was answered, take the No path."
                  rows={4} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
              </F>
              <div style={{ fontSize: 9, color: '#555', lineHeight: 1.5 }}>
                Tip: click on any connection from this node to add a label like <span style={{ color: '#d0900a' }}>Yes</span> or <span style={{ color: '#555' }}>No</span>.
              </div>
            </div>
          )}

          {/* ─ ACTION ─ */}
          {selectedNode.type === 'action' && (
            <div style={{ padding: 14 }}>
              <F label="Action type">
                <div style={{ position: 'relative' }}>
                  <select value={selectedNode.actionType || 'email'} onChange={e => updateSelected({ actionType: e.target.value, config: {} })} style={{ ...S.sel, paddingLeft: selInteg?.bindingKey ? 30 : undefined }}>
                    <optgroup label="Messaging">
                      <option value="sms">Send SMS (Twilio)</option>
                      <option value="email">Send email (Gmail)</option>
                      <option value="voice_call">Make voice call (Telnyx)</option>
                      <option value="slack">Post to Slack</option>
                    </optgroup>
                    <optgroup label="Scheduling">
                      <option value="calendar">Book on Google Calendar</option>
                      <option value="wait">Wait / delay</option>
                    </optgroup>
                    <optgroup label="Contacts & CRM">
                      <option value="save_contact">Save contact</option>
                      <option value="crm">Add to HubSpot CRM</option>
                      <option value="hubspot_deal">Create / update deal</option>
                      <option value="tag_contact">Tag a contact</option>
                      <option value="assign">Assign to team member</option>
                    </optgroup>
                    <optgroup label="Data & Reports">
                      <option value="sheets">Append to Google Sheets</option>
                      <option value="send_report">Send email report</option>
                      <option value="memory_write">Save to memory</option>
                      <option value="memory_read">Read from memory</option>
                    </optgroup>
                    <optgroup label="Finance">
                      <option value="create_invoice">Create invoice (QuickBooks)</option>
                    </optgroup>
                    <optgroup label="Web & Research">
                      <option value="web_search">Web search</option>
                      <option value="web_fetch">Fetch a URL</option>
                      <option value="scrape">Scrape webpage</option>
                      <option value="rss_fetch">Fetch RSS feed</option>
                    </optgroup>
                    <optgroup label="E-Commerce">
                      <option value="shopify">Shopify action</option>
                    </optgroup>
                    <optgroup label="Other">
                      <option value="escalate">Escalate to human</option>
                      <option value="social_post">Post to social media</option>
                      <option value="generic">Log / internal note</option>
                    </optgroup>
                  </select>
                  {selInteg?.bindingKey && (
                    <div style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                      <BrandIcon type={selInteg.bindingKey} size={13} />
                    </div>
                  )}
                </div>
              </F>

              {/* Connect / connected banner */}
              {selInteg?.bindingKey && (selConnected ? <ConnectedBadge integ={selInteg} /> : <ConnectBanner integ={selInteg} navigate={navigate} />)}

              {/* ── SMS ── */}
              {selectedNode.actionType === 'sms' && (
                <>
                  <F label="Recipients" hint="One number per line. Use {{callerNumber}} to reply to the caller, or enter fixed numbers like +15551234567.">
                    <textarea value={selectedNode.config?.to || ''} onChange={e => updateConfig('to', e.target.value)}
                      placeholder={"{{callerNumber}}\n+15551234567"} rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.8 }} />
                  </F>
                  <F label="From number" hint="Leave blank to use your default Twilio number.">
                    <input value={selectedNode.config?.from || ''} onChange={e => updateConfig('from', e.target.value)} placeholder="(default Twilio number)" style={S.inp} />
                  </F>
                  <F label="Message" hint="Variables: {{name}} {{callerNumber}} {{text}} {{email}}">
                    <textarea value={selectedNode.config?.body || ''} onChange={e => updateConfig('body', e.target.value)}
                      placeholder="Hi {{name}}, thanks for reaching out! We'll get back to you shortly." rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <div style={{ fontSize: 9, color: '#505050' }}>One SMS is sent per recipient. Standard Twilio rates apply.</div>
                </>
              )}

              {/* ── Email ── */}
              {selectedNode.actionType === 'email' && (
                <>
                  <F label="To" hint="Recipient(s). Separate multiple addresses with commas.">
                    <input value={selectedNode.config?.to || ''} onChange={e => updateConfig('to', e.target.value)} placeholder="{{email}}, manager@company.com" style={S.inp} />
                  </F>
                  <F label="CC" hint="Carbon-copy recipients (optional).">
                    <input value={selectedNode.config?.cc || ''} onChange={e => updateConfig('cc', e.target.value)} placeholder="team@company.com" style={S.inp} />
                  </F>
                  <F label="BCC" hint="Blind-copy recipients (optional).">
                    <input value={selectedNode.config?.bcc || ''} onChange={e => updateConfig('bcc', e.target.value)} placeholder="archive@company.com" style={S.inp} />
                  </F>
                  <F label="Subject">
                    <input value={selectedNode.config?.subject || ''} onChange={e => updateConfig('subject', e.target.value)} placeholder="Your appointment — {{name}}" style={S.inp} />
                  </F>
                  <F label="Body" hint="Supports {{name}} {{email}} {{phone}} {{bookingTime}} and any trigger variable.">
                    <textarea value={selectedNode.config?.body || ''} onChange={e => updateConfig('body', e.target.value)}
                      placeholder={"Hi {{name}},\n\nYour appointment is confirmed for {{bookingTime}}.\n\nBest,\nThe Team"} rows={5} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Reply-to (optional)">
                    <input value={selectedNode.config?.replyTo || ''} onChange={e => updateConfig('replyTo', e.target.value)} placeholder="noreply@yourcompany.com" style={S.inp} />
                  </F>
                </>
              )}

              {/* ── Slack ── */}
              {selectedNode.actionType === 'slack' && (
                <>
                  <F label="Channel" hint="Include the # sign. You can also use a Slack channel ID.">
                    <input value={selectedNode.config?.channel || ''} onChange={e => updateConfig('channel', e.target.value)} placeholder="#general" style={S.inp} />
                  </F>
                  <F label="Message" hint="Slack markdown supported. Use *bold*, _italic_, `code`. Variables: {{name}} {{email}} etc.">
                    <textarea value={selectedNode.config?.body || ''} onChange={e => updateConfig('body', e.target.value)}
                      placeholder={"🚨 New lead: *{{name}}*\nEmail: {{email}}\nPhone: {{phone}}"} rows={4} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Mention users (optional)" hint="Slack user IDs to @-mention. Find in Slack profile → Copy member ID.">
                    <input value={selectedNode.config?.mentions || ''} onChange={e => updateConfig('mentions', e.target.value)} placeholder="U012AB3CD, U045EF6GH" style={S.inp} />
                  </F>
                  <F label="Send as thread reply" hint="If you want this to reply to an existing thread (advanced).">
                    <select value={selectedNode.config?.threadMode || 'new'} onChange={e => updateConfig('threadMode', e.target.value)} style={S.sel}>
                      <option value="new">New message</option>
                      <option value="thread">Reply to thread (requires thread_ts)</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Calendar ── */}
              {selectedNode.actionType === 'calendar' && (
                <>
                  <F label="Calendar ID" hint="'primary' = your main Google Calendar. Find others in Google Calendar → Settings.">
                    <input value={selectedNode.config?.calendarId || ''} onChange={e => updateConfig('calendarId', e.target.value)} placeholder="primary" style={S.inp} />
                  </F>
                  <F label="Event title">
                    <input value={selectedNode.config?.eventTitle || ''} onChange={e => updateConfig('eventTitle', e.target.value)} placeholder="Appointment with {{name}}" style={S.inp} />
                  </F>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <F label="Duration">
                      <select value={selectedNode.config?.duration || '30'} onChange={e => updateConfig('duration', e.target.value)} style={S.sel}>
                        <option value="15">15 min</option><option value="30">30 min</option><option value="45">45 min</option>
                        <option value="60">1 hour</option><option value="90">90 min</option><option value="120">2 hours</option>
                      </select>
                    </F>
                    <F label="Start time">
                      <input value={selectedNode.config?.bookingTime || ''} onChange={e => updateConfig('bookingTime', e.target.value)} placeholder="{{requestedTime}}" style={S.inp} />
                    </F>
                  </div>
                  <F label="Attendee email(s)" hint="Separate multiple with commas.">
                    <input value={selectedNode.config?.attendeeEmail || ''} onChange={e => updateConfig('attendeeEmail', e.target.value)} placeholder="{{email}}, colleague@co.com" style={S.inp} />
                  </F>
                  <F label="Location / meeting link">
                    <input value={selectedNode.config?.location || ''} onChange={e => updateConfig('location', e.target.value)} placeholder="https://meet.google.com/abc-xyz or 123 Main St" style={S.inp} />
                  </F>
                  <F label="Event description">
                    <textarea value={selectedNode.config?.eventDescription || ''} onChange={e => updateConfig('eventDescription', e.target.value)} placeholder={"Booked by AI assistant.\n\nClient: {{name}}\nPhone: {{phone}}"} rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Send confirmation email to attendees">
                    <select value={selectedNode.config?.sendInvite ?? 'yes'} onChange={e => updateConfig('sendInvite', e.target.value)} style={S.sel}>
                      <option value="yes">Yes — send Google Calendar invite</option>
                      <option value="no">No — just create the event</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Save contact ── */}
              {selectedNode.actionType === 'save_contact' && (
                <>
                  <F label="Where to save" hint="Noctus Contacts is built-in and always works.">
                    <select value={selectedNode.config?.destination || 'noctus'} onChange={e => updateConfig('destination', e.target.value)} style={S.sel}>
                      <option value="noctus">Noctus Contacts (built-in)</option>
                      <option value="sheets">Google Sheets (new row)</option>
                      <option value="hubspot">HubSpot CRM (new contact)</option>
                    </select>
                  </F>
                  {selectedNode.config?.destination === 'sheets' && (
                    <>
                      {!bindings['sheets'] ? <ConnectBanner integ={INTEGRATIONS.sheets} navigate={navigate} /> : <ConnectedBadge integ={INTEGRATIONS.sheets} />}
                      <F label="Spreadsheet URL"><input value={selectedNode.config?.sheetId || ''} onChange={e => updateConfig('sheetId', e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." style={S.inp} /></F>
                      <F label="Sheet tab"><input value={selectedNode.config?.sheetTab || ''} onChange={e => updateConfig('sheetTab', e.target.value)} placeholder="Sheet1" style={S.inp} /></F>
                    </>
                  )}
                  {selectedNode.config?.destination === 'hubspot' && (
                    <>
                      {!bindings['crm'] ? <ConnectBanner integ={INTEGRATIONS.crm} navigate={navigate} /> : <ConnectedBadge integ={INTEGRATIONS.crm} />}
                      <F label="Pipeline stage"><input value={selectedNode.config?.hubspotStage || ''} onChange={e => updateConfig('hubspotStage', e.target.value)} placeholder="New Lead" style={S.inp} /></F>
                      <F label="Owner (email)"><input value={selectedNode.config?.hubspotOwner || ''} onChange={e => updateConfig('hubspotOwner', e.target.value)} placeholder="sales@yourcompany.com" style={S.inp} /></F>
                    </>
                  )}
                  <F label="Tags to apply (optional)" hint="Comma-separated tags to label this contact.">
                    <input value={selectedNode.config?.tags || ''} onChange={e => updateConfig('tags', e.target.value)} placeholder="lead, web-form, high-value" style={S.inp} />
                  </F>
                </>
              )}

              {/* ── HubSpot CRM ── */}
              {selectedNode.actionType === 'crm' && (
                <>
                  <F label="Action">
                    <select value={selectedNode.config?.crmAction || 'create_contact'} onChange={e => updateConfig('crmAction', e.target.value)} style={S.sel}>
                      <option value="create_contact">Create / update contact</option>
                      <option value="create_deal">Create deal</option>
                      <option value="add_note">Add note to contact</option>
                      <option value="add_task">Create task</option>
                    </select>
                  </F>
                  <F label="Pipeline stage"><input value={selectedNode.config?.hubspotStage || ''} onChange={e => updateConfig('hubspotStage', e.target.value)} placeholder="New Lead" style={S.inp} /></F>
                  <F label="Owner (email, optional)"><input value={selectedNode.config?.hubspotOwner || ''} onChange={e => updateConfig('hubspotOwner', e.target.value)} placeholder="sales@yourcompany.com" style={S.inp} /></F>
                  {(selectedNode.config?.crmAction === 'create_deal') && (
                    <F label="Deal value ($)"><input type="number" min="0" value={selectedNode.config?.dealValue || ''} onChange={e => updateConfig('dealValue', e.target.value)} placeholder="0" style={{ ...S.inp, width: 100 }} /></F>
                  )}
                  {(selectedNode.config?.crmAction === 'add_note' || selectedNode.config?.crmAction === 'add_task') && (
                    <F label="Note / task body"><textarea value={selectedNode.config?.noteBody || ''} onChange={e => updateConfig('noteBody', e.target.value)} placeholder="{{aiSummary}}" rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} /></F>
                  )}
                </>
              )}

              {/* ── Assign ── */}
              {selectedNode.actionType === 'assign' && (
                <>
                  <F label="Assign to" hint="Email address of the team member to notify.">
                    <input value={selectedNode.config?.assignTo || ''} onChange={e => updateConfig('assignTo', e.target.value)} placeholder="agent@yourcompany.com" style={S.inp} />
                  </F>
                  <F label="Notification method">
                    <select value={selectedNode.config?.notifyVia || 'email'} onChange={e => updateConfig('notifyVia', e.target.value)} style={S.sel}>
                      <option value="email">Email</option>
                      <option value="slack">Slack DM</option>
                      <option value="both">Both email and Slack</option>
                    </select>
                  </F>
                  <F label="Message" hint="What to tell the assignee.">
                    <textarea value={selectedNode.config?.assignMessage || ''} onChange={e => updateConfig('assignMessage', e.target.value)}
                      placeholder={"New task assigned:\n\nContact: {{name}} ({{email}})\nNotes: {{aiSummary}}"} rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Priority">
                    <select value={selectedNode.config?.priority || 'normal'} onChange={e => updateConfig('priority', e.target.value)} style={S.sel}>
                      <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Google Sheets ── */}
              {selectedNode.actionType === 'sheets' && (
                <>
                  {!bindings['sheets'] ? <ConnectBanner integ={INTEGRATIONS.sheets} navigate={navigate} /> : <ConnectedBadge integ={INTEGRATIONS.sheets} />}
                  <F label="Spreadsheet URL"><input value={selectedNode.config?.sheetId || ''} onChange={e => updateConfig('sheetId', e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." style={S.inp} /></F>
                  <F label="Sheet tab"><input value={selectedNode.config?.sheetTab || ''} onChange={e => updateConfig('sheetTab', e.target.value)} placeholder="Sheet1" style={S.inp} /></F>
                  <F label="Row data" hint="Comma-separated column values. Use variables like {{name}}, {{email}}, {{timestamp}}.">
                    <textarea value={selectedNode.config?.rowData || ''} onChange={e => updateConfig('rowData', e.target.value)}
                      placeholder={"{{name}}, {{email}}, {{phone}}, {{timestamp}}"} rows={2} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Action">
                    <select value={selectedNode.config?.sheetsAction || 'append'} onChange={e => updateConfig('sheetsAction', e.target.value)} style={S.sel}>
                      <option value="append">Append new row</option>
                      <option value="update">Update existing row (by email)</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Memory write ── */}
              {selectedNode.actionType === 'memory_write' && (
                <>
                  <F label="Memory key" hint="A name for this piece of memory. Same key overwrites previous value.">
                    <input value={selectedNode.config?.memoryKey || ''} onChange={e => updateConfig('memoryKey', e.target.value)} placeholder="last_contact_{{callerNumber}}" style={S.inp} />
                  </F>
                  <F label="Value to store">
                    <textarea value={selectedNode.config?.memoryValue || ''} onChange={e => updateConfig('memoryValue', e.target.value)}
                      placeholder={"{{name}} called at {{timestamp}} about {{aiSummary}}"} rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Expires after">
                    <select value={selectedNode.config?.memoryTtl || 'never'} onChange={e => updateConfig('memoryTtl', e.target.value)} style={S.sel}>
                      <option value="never">Never (permanent)</option>
                      <option value="1h">1 hour</option><option value="24h">24 hours</option>
                      <option value="7d">7 days</option><option value="30d">30 days</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Memory read ── */}
              {selectedNode.actionType === 'memory_read' && (
                <>
                  <F label="Memory key to read" hint="The key you saved with a Memory Write node.">
                    <input value={selectedNode.config?.memoryKey || ''} onChange={e => updateConfig('memoryKey', e.target.value)} placeholder="last_contact_{{callerNumber}}" style={S.inp} />
                  </F>
                  <F label="Output variable name" hint="The value is stored in this variable for downstream nodes.">
                    <input value={selectedNode.config?.outputVar || ''} onChange={e => updateConfig('outputVar', e.target.value)} placeholder="lastContact" style={S.inp} />
                  </F>
                  <F label="Default if not found">
                    <input value={selectedNode.config?.defaultValue || ''} onChange={e => updateConfig('defaultValue', e.target.value)} placeholder="(no previous contact)" style={S.inp} />
                  </F>
                </>
              )}

              {/* ── Web search ── */}
              {selectedNode.actionType === 'web_search' && (
                <>
                  <F label="Search query" hint="Use variables from earlier nodes like {{name}} or {{topic}}.">
                    <input value={selectedNode.config?.query || ''} onChange={e => updateConfig('query', e.target.value)} placeholder="latest news about {{topic}}" style={S.inp} />
                  </F>
                  <F label="Number of results">
                    <select value={selectedNode.config?.numResults || 5} onChange={e => updateConfig('numResults', parseInt(e.target.value))} style={S.sel}>
                      <option value={3}>Top 3</option><option value={5}>Top 5</option><option value={10}>Top 10</option>
                    </select>
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Results are passed to the next node as <code style={{ color: '#666' }}>{'{{searchResults}}'}</code>.</div>
                </>
              )}

              {/* ── Web fetch ── */}
              {selectedNode.actionType === 'web_fetch' && (
                <>
                  <F label="URL to fetch">
                    <input value={selectedNode.config?.url || ''} onChange={e => updateConfig('url', e.target.value)} placeholder="https://api.example.com/data" style={S.inp} />
                  </F>
                  <F label="HTTP method">
                    <select value={selectedNode.config?.method || 'GET'} onChange={e => updateConfig('method', e.target.value)} style={S.sel}>
                      <option value="GET">GET</option><option value="POST">POST</option><option value="PUT">PUT</option><option value="PATCH">PATCH</option>
                    </select>
                  </F>
                  <F label="Headers (JSON, optional)">
                    <textarea value={selectedNode.config?.headers || ''} onChange={e => updateConfig('headers', e.target.value)}
                      placeholder={'{"Authorization": "Bearer {{apiKey}}", "Content-Type": "application/json"}'} rows={2} style={{ ...S.inp, resize: 'vertical', fontFamily: 'monospace', fontSize: 10, lineHeight: 1.5 }} />
                  </F>
                  {selectedNode.config?.method !== 'GET' && (
                    <F label="Body (JSON, optional)">
                      <textarea value={selectedNode.config?.body || ''} onChange={e => updateConfig('body', e.target.value)}
                        placeholder={'{"name": "{{name}}", "email": "{{email}}"}'} rows={3} style={{ ...S.inp, resize: 'vertical', fontFamily: 'monospace', fontSize: 10, lineHeight: 1.5 }} />
                    </F>
                  )}
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Response body available as <code style={{ color: '#666' }}>{'{{fetchResponse}}'}</code> in downstream nodes.</div>
                </>
              )}

              {/* ── Scrape ── */}
              {selectedNode.actionType === 'scrape' && (
                <>
                  <F label="URL to scrape">
                    <input value={selectedNode.config?.url || ''} onChange={e => updateConfig('url', e.target.value)} placeholder="https://example.com/products" style={S.inp} />
                  </F>
                  <F label="What to extract" hint="Describe in plain language what data you want — no code needed.">
                    <textarea value={selectedNode.config?.extractDesc || ''} onChange={e => updateConfig('extractDesc', e.target.value)}
                      placeholder="Extract all product names, prices, and availability status from the page." rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="CSS selector (optional)" hint="If you know the exact selector, enter it here for faster extraction.">
                    <input value={selectedNode.config?.cssSelector || ''} onChange={e => updateConfig('cssSelector', e.target.value)} placeholder=".product-card .price" style={{ ...S.inp, fontFamily: 'monospace', fontSize: 10 }} />
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Extracted data available as <code style={{ color: '#666' }}>{'{{scrapedData}}'}</code>.</div>
                </>
              )}

              {/* ── RSS fetch ── */}
              {selectedNode.actionType === 'rss_fetch' && (
                <>
                  <F label="Feed URL">
                    <input value={selectedNode.config?.feedUrl || ''} onChange={e => updateConfig('feedUrl', e.target.value)} placeholder="https://feeds.example.com/news.rss" style={S.inp} />
                  </F>
                  <F label="Max items">
                    <select value={selectedNode.config?.maxItems || 5} onChange={e => updateConfig('maxItems', parseInt(e.target.value))} style={S.sel}>
                      <option value={1}>Latest 1</option><option value={3}>Latest 3</option><option value={5}>Latest 5</option><option value={10}>Latest 10</option>
                    </select>
                  </F>
                  <F label="Only items newer than">
                    <select value={selectedNode.config?.newerThan || '24h'} onChange={e => updateConfig('newerThan', e.target.value)} style={S.sel}>
                      <option value="1h">1 hour</option><option value="6h">6 hours</option><option value="24h">24 hours</option><option value="7d">7 days</option><option value="all">All items</option>
                    </select>
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Feed items available as <code style={{ color: '#666' }}>{'{{feedItems}}'}</code> (array with title, link, pubDate, summary).</div>
                </>
              )}

              {/* ── Shopify ── */}
              {selectedNode.actionType === 'shopify' && (
                <>
                  <F label="Shopify action">
                    <select value={selectedNode.config?.shopifyAction || 'add_tag'} onChange={e => updateConfig('shopifyAction', e.target.value)} style={S.sel}>
                      <option value="add_tag">Add tag to customer</option>
                      <option value="remove_tag">Remove tag from customer</option>
                      <option value="create_discount">Create discount code</option>
                      <option value="cancel_order">Cancel order</option>
                      <option value="fulfill_order">Mark order fulfilled</option>
                      <option value="add_note">Add note to order</option>
                    </select>
                  </F>
                  {(selectedNode.config?.shopifyAction === 'add_tag' || selectedNode.config?.shopifyAction === 'remove_tag') && (
                    <F label="Tag name"><input value={selectedNode.config?.tagName || ''} onChange={e => updateConfig('tagName', e.target.value)} placeholder="vip, churned, re-engaged" style={S.inp} /></F>
                  )}
                  {selectedNode.config?.shopifyAction === 'create_discount' && (
                    <>
                      <F label="Discount amount"><input value={selectedNode.config?.discountAmount || ''} onChange={e => updateConfig('discountAmount', e.target.value)} placeholder="10 (for 10% or $10)" style={S.inp} /></F>
                      <F label="Discount type">
                        <select value={selectedNode.config?.discountType || 'percentage'} onChange={e => updateConfig('discountType', e.target.value)} style={S.sel}>
                          <option value="percentage">Percentage (%)</option>
                          <option value="fixed">Fixed amount ($)</option>
                          <option value="free_shipping">Free shipping</option>
                        </select>
                      </F>
                      <F label="Code prefix"><input value={selectedNode.config?.codePrefix || ''} onChange={e => updateConfig('codePrefix', e.target.value)} placeholder="WINBACK" style={S.inp} /></F>
                    </>
                  )}
                  {(selectedNode.config?.shopifyAction === 'add_note' || selectedNode.config?.shopifyAction === 'cancel_order') && (
                    <F label="Note / reason"><textarea value={selectedNode.config?.shopifyNote || ''} onChange={e => updateConfig('shopifyNote', e.target.value)} placeholder="Customer requested cancellation via AI agent." rows={2} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} /></F>
                  )}
                </>
              )}

              {/* ── Escalate ── */}
              {selectedNode.actionType === 'escalate' && (
                <>
                  <F label="Notify via">
                    <select value={selectedNode.config?.escalateVia || 'email'} onChange={e => updateConfig('escalateVia', e.target.value)} style={S.sel}>
                      <option value="email">Email</option>
                      <option value="sms">SMS</option>
                      <option value="slack">Slack</option>
                      <option value="call">Phone call</option>
                    </select>
                  </F>
                  <F label="Notify who" hint="Email, phone, or Slack channel depending on method above.">
                    <input value={selectedNode.config?.escalateTo || ''} onChange={e => updateConfig('escalateTo', e.target.value)} placeholder="manager@company.com or +15551234567" style={S.inp} />
                  </F>
                  <F label="Priority">
                    <select value={selectedNode.config?.escalatePriority || 'high'} onChange={e => updateConfig('escalatePriority', e.target.value)} style={S.sel}>
                      <option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical — immediate</option>
                    </select>
                  </F>
                  <F label="Message template">
                    <textarea value={selectedNode.config?.escalateMessage || ''} onChange={e => updateConfig('escalateMessage', e.target.value)}
                      placeholder={"🚨 Escalation needed:\n\nContact: {{name}} ({{callerNumber}})\nIssue: {{aiSummary}}\n\nPlease follow up ASAP."} rows={4} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                </>
              )}

              {/* ── Social post ── */}
              {selectedNode.actionType === 'social_post' && (
                <>
                  <F label="Platform">
                    <select value={selectedNode.config?.platform || 'twitter'} onChange={e => updateConfig('platform', e.target.value)} style={S.sel}>
                      <option value="twitter">X / Twitter</option>
                      <option value="linkedin">LinkedIn</option>
                      <option value="instagram">Instagram</option>
                      <option value="facebook">Facebook Page</option>
                    </select>
                  </F>
                  <F label="Post content" hint="Use {{aiGenerated}} to let an AI node write the post, or write it directly.">
                    <textarea value={selectedNode.config?.postContent || ''} onChange={e => updateConfig('postContent', e.target.value)}
                      placeholder={"{{aiGenerated}}"} rows={4} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Schedule" hint="When to publish.">
                    <select value={selectedNode.config?.postSchedule || 'immediate'} onChange={e => updateConfig('postSchedule', e.target.value)} style={S.sel}>
                      <option value="immediate">Immediately</option>
                      <option value="best_time">Best time (AI picks)</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Wait ── */}
              {selectedNode.actionType === 'wait' && (
                <>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <F label="Amount">
                      <input type="number" min="1" value={selectedNode.config?.waitAmount || 1} onChange={e => updateConfig('waitAmount', parseInt(e.target.value))} style={{ ...S.inp, width: 70 }} />
                    </F>
                    <F label="Unit">
                      <select value={selectedNode.config?.waitUnit || 'minutes'} onChange={e => updateConfig('waitUnit', e.target.value)} style={S.sel}>
                        <option value="seconds">Seconds</option><option value="minutes">Minutes</option>
                        <option value="hours">Hours</option><option value="days">Days</option>
                      </select>
                    </F>
                  </div>
                  <F label="Continue on">
                    <select value={selectedNode.config?.waitMode || 'after'} onChange={e => updateConfig('waitMode', e.target.value)} style={S.sel}>
                      <option value="after">After the delay</option>
                      <option value="business_hours">Next business hour</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Generic / Log ── */}
              {selectedNode.actionType === 'generic' && (
                <F label="Note (internal)" hint="This is for documentation only — the agent logs this text and moves on.">
                  <textarea value={selectedNode.config?.note || ''} onChange={e => updateConfig('note', e.target.value)}
                    placeholder="Log: {{name}} reached the end of the workflow at {{timestamp}}" rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                </F>
              )}

              {/* ── Voice call ── */}
              {selectedNode.actionType === 'voice_call' && (
                <>
                  <F label="Call to" hint="Phone number to dial. Use {{callerNumber}} to call back the person who triggered this, or enter a fixed number.">
                    <input value={selectedNode.config?.to || ''} onChange={e => updateConfig('to', e.target.value)} placeholder="{{callerNumber}} or +15551234567" style={S.inp} />
                  </F>
                  <F label="From number" hint="Your Telnyx number to call from. Leave blank to use the default.">
                    <input value={selectedNode.config?.from || ''} onChange={e => updateConfig('from', e.target.value)} placeholder="(default Telnyx number)" style={S.inp} />
                  </F>
                  <F label="AI script / message" hint="What the AI will say when the call connects. Use {{name}}, {{aiSummary}}, etc.">
                    <textarea value={selectedNode.config?.script || ''} onChange={e => updateConfig('script', e.target.value)}
                      placeholder={"Hi {{name}}, this is an automated call from {{businessName}}. We wanted to follow up on your recent inquiry. {{aiSummary}}"} rows={4} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Max call duration (seconds)">
                    <select value={selectedNode.config?.maxDuration || 120} onChange={e => updateConfig('maxDuration', parseInt(e.target.value))} style={S.sel}>
                      <option value={30}>30 sec</option><option value={60}>1 min</option>
                      <option value={120}>2 min</option><option value={300}>5 min</option>
                    </select>
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Powered by Telnyx. Requires phone binding. ~$0.02/min.</div>
                </>
              )}

              {/* ── HubSpot deal ── */}
              {selectedNode.actionType === 'hubspot_deal' && (
                <>
                  <F label="Action">
                    <select value={selectedNode.config?.dealAction || 'create'} onChange={e => updateConfig('dealAction', e.target.value)} style={S.sel}>
                      <option value="create">Create new deal</option>
                      <option value="update_stage">Move deal to stage</option>
                      <option value="close_won">Mark as Closed Won</option>
                      <option value="close_lost">Mark as Closed Lost</option>
                    </select>
                  </F>
                  <F label="Deal name">
                    <input value={selectedNode.config?.dealName || ''} onChange={e => updateConfig('dealName', e.target.value)} placeholder="Deal with {{contactName}} — {{timestamp}}" style={S.inp} />
                  </F>
                  {(selectedNode.config?.dealAction === 'create' || selectedNode.config?.dealAction === 'update_stage') && (
                    <F label="Pipeline stage">
                      <input value={selectedNode.config?.dealStage || ''} onChange={e => updateConfig('dealStage', e.target.value)} placeholder="Appointment Scheduled, Proposal Sent…" style={S.inp} />
                    </F>
                  )}
                  <F label="Deal value ($)">
                    <input type="number" min="0" value={selectedNode.config?.dealValue || ''} onChange={e => updateConfig('dealValue', e.target.value)} placeholder="0" style={{ ...S.inp, width: 110 }} />
                  </F>
                  <F label="Associate contact email" hint="Links the deal to this contact in HubSpot.">
                    <input value={selectedNode.config?.contactEmail || ''} onChange={e => updateConfig('contactEmail', e.target.value)} placeholder="{{email}}" style={S.inp} />
                  </F>
                </>
              )}

              {/* ── Create invoice ── */}
              {selectedNode.actionType === 'create_invoice' && (
                <>
                  <F label="Customer name / email">
                    <input value={selectedNode.config?.customer || ''} onChange={e => updateConfig('customer', e.target.value)} placeholder="{{name}} — {{email}}" style={S.inp} />
                  </F>
                  <F label="Line items" hint="One item per line: Description | Amount. Use {{variables}} as needed.">
                    <textarea value={selectedNode.config?.lineItems || ''} onChange={e => updateConfig('lineItems', e.target.value)}
                      placeholder={"Service fee | {{amount}}\nConsultation (1hr) | 150"} rows={3} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6, fontFamily: 'monospace', fontSize: 10 }} />
                  </F>
                  <F label="Due date">
                    <select value={selectedNode.config?.dueDate || 'net30'} onChange={e => updateConfig('dueDate', e.target.value)} style={S.sel}>
                      <option value="on_receipt">Due on receipt</option>
                      <option value="net7">Net 7 days</option>
                      <option value="net15">Net 15 days</option>
                      <option value="net30">Net 30 days</option>
                    </select>
                  </F>
                  <F label="Memo (optional)">
                    <input value={selectedNode.config?.memo || ''} onChange={e => updateConfig('memo', e.target.value)} placeholder="Thanks for your business!" style={S.inp} />
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Requires QuickBooks connection. Invoice ID available as <code style={{ color: '#666' }}>{'{{invoiceId}}'}</code>.</div>
                </>
              )}

              {/* ── Tag contact ── */}
              {selectedNode.actionType === 'tag_contact' && (
                <>
                  <F label="Contact to tag" hint="Email or CRM ID to identify the contact.">
                    <input value={selectedNode.config?.contactId || ''} onChange={e => updateConfig('contactId', e.target.value)} placeholder="{{email}} or {{contactId}}" style={S.inp} />
                  </F>
                  <F label="Tags to add" hint="Comma-separated tags to apply to the contact.">
                    <input value={selectedNode.config?.tagsToAdd || ''} onChange={e => updateConfig('tagsToAdd', e.target.value)} placeholder="hot-lead, follow-up-needed, vip" style={S.inp} />
                  </F>
                  <F label="Tags to remove (optional)" hint="Comma-separated tags to remove at the same time.">
                    <input value={selectedNode.config?.tagsToRemove || ''} onChange={e => updateConfig('tagsToRemove', e.target.value)} placeholder="cold-lead, unresponsive" style={S.inp} />
                  </F>
                  <F label="Apply to">
                    <select value={selectedNode.config?.tagTarget || 'noctus'} onChange={e => updateConfig('tagTarget', e.target.value)} style={S.sel}>
                      <option value="noctus">Noctus Contacts (built-in)</option>
                      <option value="hubspot">HubSpot CRM</option>
                    </select>
                  </F>
                </>
              )}

              {/* ── Send report ── */}
              {selectedNode.actionType === 'send_report' && (
                <>
                  <F label="Recipients" hint="Email addresses to send the report to. Separate with commas.">
                    <input value={selectedNode.config?.reportTo || ''} onChange={e => updateConfig('reportTo', e.target.value)} placeholder="owner@company.com, team@company.com" style={S.inp} />
                  </F>
                  <F label="Report subject">
                    <input value={selectedNode.config?.reportSubject || ''} onChange={e => updateConfig('reportSubject', e.target.value)} placeholder="Weekly summary — {{timestamp}}" style={S.inp} />
                  </F>
                  <F label="Report content" hint="Use {{variables}} from upstream nodes. AI summary available as {{aiSummary}}.">
                    <textarea value={selectedNode.config?.reportBody || ''} onChange={e => updateConfig('reportBody', e.target.value)}
                      placeholder={"Here's your weekly report:\n\n{{aiSummary}}\n\nTotal processed: {{count}}\nPeriod: {{startDate}} – {{endDate}}"} rows={5} style={{ ...S.inp, resize: 'vertical', lineHeight: 1.6 }} />
                  </F>
                  <F label="Format">
                    <select value={selectedNode.config?.reportFormat || 'email'} onChange={e => updateConfig('reportFormat', e.target.value)} style={S.sel}>
                      <option value="email">Plain email</option>
                      <option value="html">HTML formatted email</option>
                    </select>
                  </F>
                  <div style={{ fontSize: 9, color: '#505050', lineHeight: 1.5 }}>Requires Gmail connection to send from your address.</div>
                </>
              )}
            </div>
          )}

          {/* ─ Connections out ─ */}
          <div style={{ height: 1, background: '#1c1c1c' }} />
          <div style={{ padding: 14 }}>
            <div style={{ fontSize: 9, color: '#666', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 8 }}>Connections out</div>
            {outEdges.length === 0
              ? <div style={{ fontSize: 10, color: '#444' }}>None — click the white dot on the node's right edge to draw one.</div>
              : outEdges.map(e => {
                  const toN = nodes.find(n => n.id === e.to);
                  const lc = pillColor(e.label);
                  return (
                    <div key={e.idx} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 7px', borderRadius: 6, background: '#141414', marginBottom: 3 }}>
                      {e.label && <span style={{ fontSize: 9, fontWeight: 700, color: lc.fg, padding: '1px 6px', background: lc.bg, border: `1px solid ${lc.stroke}`, borderRadius: 8, flexShrink: 0 }}>{e.label}</span>}
                      <span style={{ fontSize: 10, color: '#555', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>→ {toN?.label || '?'}</span>
                      <button onClick={() => deleteEdge(e.idx)}
                        style={{ background: 'none', border: 'none', color: '#3a3a3a', cursor: 'pointer', fontSize: 14, padding: 0, lineHeight: 1, flexShrink: 0 }}
                        onMouseOver={e => e.currentTarget.style.color = '#f06060'} onMouseOut={e => e.currentTarget.style.color = '#3a3a3a'}>×</button>
                    </div>
                  );
                })}
          </div>
        </div>
      )}

      <style>{`
        select option, select optgroup { background: #1a1a1a; color: #ccc; }
        textarea, input { scrollbar-width: thin; scrollbar-color: #1a1a1a transparent; }
      `}</style>
    </div>
  );
}

const aiPlaceholder = `You are the AI receptionist for [Business Name]. When a call comes in, greet the caller warmly by name if available, otherwise say "Hi, thanks for calling!". Ask how you can help, then answer their question using the uploaded FAQ. Keep responses short and friendly.

Variables you can use: {{callerNumber}} {{callerName}} {{text}} {{name}} {{email}}`;

const loopPlaceholder = `Answer the caller's questions one at a time. Use the FAQ document for accurate answers. Keep responses under 2 sentences and always end by asking if there's anything else you can help with.

The loop ends when the caller has no more questions or asks to book.`;
