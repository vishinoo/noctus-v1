// Shared display helpers for spark/agent cards — used by DiscoverPage, MyAgentsPage,
// and SparkDetailPage. Keeping one copy avoids the chip maps silently drifting apart
// between pages (DiscoverPage's used to be the only one with calendar/save_contact/
// escalate/wait actions and inbound_voice/inbound_message/shopify triggers).

export function titleFromSparkId(id) {
  // Strip custom spark timestamp suffix (last hex-like segment after spark-custom-)
  const clean = id.replace(/^spark-custom-/, '').replace(/-[0-9a-z]{6,9}$/, '');
  return clean.replace(/^spark-/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export const ACTION_CHIP = {
  email:        'Gmail',
  calendar:     'Calendar',
  crm:          'HubSpot',
  sms:          'SMS',
  slack:        'Slack',
  sheets:       'Sheets',
  shopify:      'Shopify',
  scrape:       'Web',
  save_contact: 'Contacts',
  escalate:     'Human',
  wait:         'Delay',
  generic:      'API',
};

export const TRIGGER_CHIP = {
  missed_call:              'Missed Call',
  inbound_voice:            'Inbound Call',
  inbound_message:          'SMS',
  email_received:           'Email',
  cron:                     'Schedule',
  shopify_cart_abandoned:   'Shopify',
  shopify_order_delivered:  'Shopify',
  webhook:                  'Webhook',
};

export function getChips(agent) {
  const nodes = agent.workflow?.nodes || [];
  const seen  = new Set();
  const chips = [];

  const trigger = nodes.find(n => n.type === 'trigger');
  if (trigger) {
    const lbl = TRIGGER_CHIP[trigger.triggerType] || 'Trigger';
    if (!seen.has(lbl)) { seen.add(lbl); chips.push(lbl); }
  }
  for (const n of nodes.filter(n => n.type === 'action')) {
    const lbl = ACTION_CHIP[n.actionType] || null;
    if (lbl && !seen.has(lbl)) { seen.add(lbl); chips.push(lbl); }
    if (chips.length >= 3) break;
  }
  if (nodes.some(n => n.type === 'ai') && !seen.has('AI') && chips.length < 3) chips.push('AI');
  return chips.slice(0, 3);
}
