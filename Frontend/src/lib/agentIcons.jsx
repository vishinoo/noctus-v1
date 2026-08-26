// Shared agent icon + category theme data used across DiscoverPage and MyAgentsPage

export const CAT_THEME = {
  Sales:         { g: '135deg,#1b3a86,#3568d6', p: 'M3 3h18v14H3zM3 8h18M8 3v14' },
  Communication: { g: '135deg,#0f4d63,#186d87', p: 'M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013 4.18 2 2 0 015.18 2h3a2 2 0 012 1.72c.1.97.35 1.9.7 2.81a2 2 0 01-.45 2.11L9.32 9.74a16 16 0 006.94 6.94l1.1-1.1a2 2 0 012.11-.45c.9.35 1.84.59 2.81.7A2 2 0 0122 16.92z' },
  Finance:       { g: '135deg,#0f5236,#177a4c', p: 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
  Marketing:     { g: '135deg,#3f1d85,#7444e0', p: 'M22 12h-4l-3 9L9 3l-3 9H2' },
  Support:       { g: '135deg,#7d3a15,#a9581c', p: 'M3 18v-6a9 9 0 0118 0v6M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3v5zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3v5z' },
  'E-Commerce':  { g: '135deg,#301680,#6238d6', p: 'M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0' },
  Reputation:    { g: '135deg,#6f5410,#8f6a0f', p: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z' },
  HR:            { g: '135deg,#6f1450,#c03389', p: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
  Analytics:     { g: '135deg,#0f4059,#1f78a1', p: 'M18 20V10M12 20V4M6 20v-6' },
  Strategy:      { g: '135deg,#2d3358,#525c9c', p: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z' },
  Scheduling:    { g: '135deg,#6f4a1a,#9c6a22', p: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z' },
  Content:       { g: '135deg,#7d2f1c,#ab472a', p: 'M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z' },
  Operations:    { g: '135deg,#1d2f59,#3a5a9c', p: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
  CX:            { g: '135deg,#631858,#ad3597', p: 'M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 000-7.78z' },
  Healthcare:    { g: '135deg,#0f475e,#1f7fa1', p: 'M22 12h-4l-3 9L9 3l-3 9H2' },
  Legal:         { g: '135deg,#4e4917,#736919', p: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
  'Real Estate': { g: '135deg,#175024,#1f7d39', p: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2zM9 22V12h6v10' },
  Trades:        { g: '135deg,#6f4212,#a1621a', p: 'M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z' },
  Fitness:       { g: '135deg,#4e155c,#9633aa', p: 'M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4zM6 1v3M10 1v3M14 1v3' },
  Insurance:     { g: '135deg,#1d2859,#3a4a9c', p: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
  Research:      { g: '135deg,#193556,#316199', p: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35' },
  Productivity:  { g: '135deg,#2f3546,#555f79', p: 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6' },
  Engineering:   { g: '135deg,#17471f,#1f7239', p: 'M16 18l6-6-6-6M8 6l-6 6 6 6' },
  Imported:      { g: '135deg,#33333a,#5f5f6a', p: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z' },
  Accounting:    { g: '135deg,#124636,#228566', p: 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
};

export const DEFAULT_THEME = { g: '135deg,#181828,#303050', p: 'M12 2a10 10 0 100 20 10 10 0 000-20z' };

// SVG path data keyed by icon name (Feather-style, 24x24 viewBox)
const ICON_DATA = {
  target:      ['M12 22a10 10 0 100-20 10 10 0 000 20z', 'M12 18a6 6 0 100-12 6 6 0 000 12z', 'M12 14a2 2 0 100-4 2 2 0 000 4z'],
  phone:       ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013 4.18 2 2 0 015.18 2h3a2 2 0 012 1.72c.1.97.35 1.9.7 2.81a2 2 0 01-.45 2.11L9.32 9.74a16 16 0 006.94 6.94l1.1-1.1a2 2 0 012.11-.45c.9.35 1.84.59 2.81.7A2 2 0 0122 16.92z'],
  phoneCall:   ['M15.05 5A5 5 0 0119 8.95', 'M15.05 1A9 9 0 0123 8.94', 'M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013 4.18 2 2 0 015.18 2h3a2 2 0 012 1.72c.1.97.35 1.9.7 2.81a2 2 0 01-.45 2.11L9.32 9.74a16 16 0 006.94 6.94l1.1-1.1a2 2 0 012.11-.45c.9.35 1.84.59 2.81.7A2 2 0 0122 16.92z'],
  fileText:    ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z', 'M14 2l6 6', 'M16 13H8', 'M16 17H8', 'M10 9H8'],
  share2:      ['M8.59 13.51l6.83 3.98', 'M15.41 6.51l-6.82 3.98', 'M21 5a3 3 0 11-6 0 3 3 0 016 0z', 'M9 12a3 3 0 11-6 0 3 3 0 016 0z', 'M21 19a3 3 0 11-6 0 3 3 0 016 0z'],
  headphones:  ['M3 18v-6a9 9 0 0118 0v6', 'M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3v5z', 'M3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3v5z'],
  shoppingCart:['M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 01-8 0'],
  star:        ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  users:       ['M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2', 'M9 11a4 4 0 100-8 4 4 0 000 8z', 'M23 21v-2a4 4 0 00-3-3.87', 'M16 3.13a4 4 0 010 7.75'],
  barChart:    ['M18 20V10', 'M12 20V4', 'M6 20v-6'],
  eye:         ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 15a3 3 0 100-6 3 3 0 000 6z'],
  calendar:    ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z'],
  calendarCheck:['M9 11l3 3L22 4', 'M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11'],
  edit:        ['M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7', 'M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z'],
  package:     ['M16.5 9.4l-9-5.19', 'M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z', 'M3.27 6.96L12 12.01l8.73-5.05', 'M12 22.08V12'],
  messageSquare:['M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z'],
  zap:         ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
  dollarSign:  ['M12 1v22', 'M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6'],
  thumbsUp:    ['M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3H14z', 'M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3'],
  mail:        ['M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z', 'M22 6l-10 7L2 6'],
  search:      ['M11 19a8 8 0 100-16 8 8 0 000 16z', 'M21 21l-4.35-4.35'],
  rss:         ['M4 11a9 9 0 019 9', 'M4 4a16 16 0 0116 16', 'M5 19a1 1 0 100-2 1 1 0 000 2z'],
  penTool:     ['M12 19l7-7 3 3-7 7-3-3z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z'],
  code:        ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  linkedin:    ['M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6z', 'M2 9h4v12H2z', 'M4 6a2 2 0 100-4 2 2 0 000 4z'],
  trendingUp:  ['M22 7l-9.17 9.17-4.24-4.24L2 18', 'M22 7h-7', 'M22 7v7'],
  grid:        ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
  tag:         ['M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z', 'M7 7a1 1 0 100-2 1 1 0 000 2z'],
  send:        ['M22 2L11 13', 'M22 2L15 22 11 13 2 9l20-7z'],
  clipboard:   ['M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2', 'M9 2h6a1 1 0 011 1v2a1 1 0 01-1 1H9a1 1 0 01-1-1V3a1 1 0 011-1z'],
  activity:    ['M22 12h-4l-3 9L9 3l-3 9H2'],
  hash:        ['M4 9h16', 'M4 15h16', 'M10 3L8 21', 'M16 3l-2 18'],
  table:       ['M3 3h18v18H3z', 'M3 9h18', 'M3 15h18', 'M9 3v18', 'M15 3v18'],
  userCheck:   ['M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2', 'M8.5 11a4 4 0 100-8 4 4 0 000 8z', 'M17 11l2 2 4-4'],
  compass:     ['M12 22a10 10 0 100-20 10 10 0 000 20z', 'M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z'],
  pieChart:    ['M21.21 15.89A10 10 0 118 2.83', 'M22 12A10 10 0 0012 2v10z'],
  shield:      ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  home:        ['M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z', 'M9 22V12h6v10'],
  tool:        ['M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z'],
  dumbbell:    ['M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4zM6 1v3M10 1v3M14 1v3'],
  briefcase:   ['M20 7H4a2 2 0 00-2 2v11a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z', 'M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2'],
};

// Maps agent IDs to icon names in ICON_DATA
const AGENT_ICON_MAP = {
  'agent-lead-capture':           'target',
  'agent-call-capture':           'phone',
  'agent-invoice-automator':      'fileText',
  'agent-social-scheduler':       'share2',
  'agent-customer-support':       'headphones',
  'agent-ecommerce-recovery':     'shoppingCart',
  'agent-review-responder':       'star',
  'agent-hr-onboarding':          'users',
  'agent-data-reporter':          'barChart',
  'agent-competitor-monitor':     'eye',
  'agent-appointment-reminder':   'calendar',
  'agent-content-repurposer':     'edit',
  'agent-inventory-alert':        'package',
  'agent-feedback-collector':     'messageSquare',
  'agent-ai-receptionist':        'phoneCall',
  'agent-lead-followup':          'zap',
  'agent-appointment-booking':    'calendarCheck',
  'agent-invoice-collection':     'dollarSign',
  'agent-review-generator':       'thumbsUp',
  'agent-email-inbox':            'mail',
  'agent-proposal-writer':        'fileText',
  'agent-web-researcher':         'search',
  'agent-news-digest':            'rss',
  'agent-blog-writer':            'penTool',
  'agent-code-reviewer':          'code',
  'agent-linkedin-ghostwriter':   'linkedin',
  'agent-seo-optimizer':          'trendingUp',
  'agent-content-calendar':       'grid',
  'agent-product-description':    'tag',
  'agent-cold-outreach':          'send',
  'agent-meeting-summarizer':     'clipboard',
  'agent-financial-news':         'activity',
  'agent-slack-digest':           'hash',
  'agent-sheets-analyst':         'table',
  'agent-crm-enricher':           'userCheck',
  'agent-brand-monitor':          'compass',
  'agent-price-intelligence':     'pieChart',
  'agent-legal-assistant':        'shield',
  'agent-property-manager':       'home',
  'agent-trades-scheduler':       'tool',
  'agent-fitness-coach':          'dumbbell',
  'agent-insurance-agent':        'shield',
  'agent-hr-recruiter':           'users',
  'agent-healthcare-intake':      'activity',
  'agent-contract-reviewer':      'fileText',
  'agent-realestate-leads':       'home',
  // Extended agent set
  'agent-case-intake':            'clipboard',
  'agent-claim-followup':         'shield',
  'agent-class-reminder':         'calendar',
  'agent-competitor-teardown':    'eye',
  'agent-content-team':           'edit',
  'agent-contract-renewal':       'fileText',
  'agent-deep-research':          'search',
  'agent-document-request':       'fileText',
  'agent-email-drip':             'mail',
  'agent-financial-coach':        'dollarSign',
  'agent-hn-brief':               'rss',
  'agent-invoice-late':           'dollarSign',
  'agent-job-completion':         'userCheck',
  'agent-job-description':        'briefcase',
  'agent-knowledge-base':         'clipboard',
  'agent-maintenance-outreach':   'tool',
  'agent-market-intelligence':    'pieChart',
  'agent-mcp-researcher':         'search',
  'agent-meeting-prep':           'clipboard',
  'agent-membership-renewal':     'thumbsUp',
  'agent-monthly-report':         'barChart',
  'agent-nps-survey':             'messageSquare',
  'agent-patient-followup':       'activity',
  'agent-patient-recall':         'activity',
  'agent-podcast-notes':          'edit',
  'agent-policy-renewal':         'shield',
  'agent-press-release':          'penTool',
  'agent-property-alert':         'home',
  'agent-quote-followup':         'send',
  'agent-reactivation':           'zap',
  'agent-referral-campaign':      'share2',
  'agent-research-team':          'search',
  'agent-showing-nurture':        'home',
  'agent-social-proof':           'thumbsUp',
  'agent-staff-digest':           'hash',
  'agent-tax-deadline':           'dollarSign',
  'agent-upsell-campaign':        'zap',
  'agent-welcome-sequence':       'mail',
  'agent-yt-script':              'penTool',
};

export function AgentSvgIcon({ agentId, category, size = 20, style }) {
  const iconKey = AGENT_ICON_MAP[agentId];
  const paths = iconKey ? ICON_DATA[iconKey] : null;

  if (!paths) {
    const th = (category && CAT_THEME[category]) || DEFAULT_THEME;
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style}>
        <path d={th.p} />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style}>
      {paths.map((p, i) => <path key={i} d={p} />)}
    </svg>
  );
}
