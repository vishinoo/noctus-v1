/**
 * Shared integration icon component.
 * Renders a colored rounded-square badge with the brand's white SVG icon inside,
 * matching the iOS app-icon style shown in the design.
 *
 * Icons are served from /public/*.svg (SimpleIcons format — filled paths, viewBox 0 0 24 24).
 */

export const INTEGRATION_DEFS = {
  // key: { label, color (brand bg), icon (public svg path), bindingKey }
  email:                { label: 'Gmail',           color: '#EA4335', icon: '/gmail.svg',         bindingKey: 'email'              },
  calendar:             { label: 'Google Calendar', color: '#1A73E8', icon: '/googlecalendar.svg', bindingKey: 'calendar'           },
  crm:                  { label: 'HubSpot',         color: '#FF7A59', icon: '/hubspot.svg',        bindingKey: 'crm'                },
  phone:                { label: 'Twilio',          color: '#F22F46', icon: '/twilio.svg',         bindingKey: 'phone'              },
  slack:                { label: 'Slack',           color: '#4A154B', icon: '/slack.svg',          bindingKey: 'slack'              },
  sheets:               { label: 'Google Sheets',   color: '#34A853', icon: '/google.svg',         bindingKey: 'sheets'             },
  ecommerce_platform:   { label: 'Shopify',         color: '#96BF48', icon: '/shopify.svg',        bindingKey: 'ecommerce_platform' },
  stripe:               { label: 'Stripe',          color: '#635BFF', icon: '/stripe.svg',         bindingKey: 'stripe'             },
  whatsapp:             { label: 'WhatsApp',        color: '#25D366', icon: '/whatsapp.svg',       bindingKey: 'whatsapp'           },
  quickbooks:           { label: 'QuickBooks',      color: '#2CA01C', icon: '/quickbooks.svg',     bindingKey: 'quickbooks'         },
  jira:                 { label: 'Jira',            color: '#0052CC', icon: '/jira.svg',           bindingKey: 'jira'               },
  xero:                 { label: 'Xero',            color: '#13B5EA', icon: '/xero.svg',           bindingKey: 'xero'               },
  zapier:               { label: 'Zapier',          color: '#FF4A00', icon: '/zapier.svg',         bindingKey: 'zapier'             },
  // Bring-your-own-key: generations bill to the user's own Higgsfield credits.
  // fullBleed: unlike the other marks (transparent glyphs we whiten onto a
  // brand tile), this asset ships its own lime tile + dark glyph. Whitening it
  // would flatten the whole thing into a solid white square.
  higgsfield:           { label: 'Higgsfield',      color: '#d1fe17', icon: '/higgsfield.svg',     bindingKey: 'higgsfield', fullBleed: true },
  // Legacy / alias keys used in older code
  sms:                  { label: 'Twilio SMS',      color: '#F22F46', icon: '/twilio.svg',         bindingKey: 'phone'              },
  competitor_urls:      { label: 'Web Monitor',     color: '#6366F1', icon: null,                  bindingKey: 'competitor_urls'    },
  rss_url:              { label: 'RSS Feed',        color: '#F26522', icon: null,                  bindingKey: 'rss_url'            },
  social_accounts:      { label: 'Social Media',    color: '#1DA1F2', icon: null,                  bindingKey: 'social_accounts'    },
  review_platform:      { label: 'Reviews',         color: '#FBBC04', icon: null,                  bindingKey: 'review_platform'    },
  google_ads:           { label: 'Google Ads',      color: '#4285F4', icon: '/google.svg',         bindingKey: 'google_ads'         },
  // ConnectionsPage integration keys
  google_workspace:     { label: 'Google Workspace', color: '#4285F4', icon: '/google.svg',        bindingKey: 'email'              },
  knowledge_base:       { label: 'Knowledge Base',  color: '#404040', icon: null,                  bindingKey: 'knowledge_base'     },
  content_source:       { label: 'RSS / News Feed', color: '#F26522', icon: null,                  bindingKey: 'rss_url'            },
  review_platforms:     { label: 'Reviews',         color: '#FBBC04', icon: null,                  bindingKey: 'review_platform'    },
  inventory_system:     { label: 'Inventory',       color: '#96BF48', icon: '/shopify.svg',        bindingKey: 'ecommerce_platform' },
  accounting:           { label: 'Accounting',      color: '#2CA01C', icon: '/quickbooks.svg',     bindingKey: 'quickbooks'         },
  hr_system:            { label: 'HR System',       color: '#2563EB', icon: null,                  bindingKey: 'hr_system'          },
};

/**
 * Renders a colored rounded-square icon badge.
 * size = outer dimension in px (default 40)
 */
export function IntegrationIcon({ type, size = 40, radius }) {
  const def = INTEGRATION_DEFS[type];
  if (!def) return null;
  const r = radius ?? Math.round(size * 0.26);
  const iconSize = Math.round(size * 0.54);

  // A self-contained logo renders as-is at full size: no tile behind it and no
  // whitening filter, since it already supplies both.
  if (def.fullBleed && def.icon) {
    return (
      <img
        src={def.icon}
        alt={def.label}
        style={{
          width: size, height: size, borderRadius: r, flexShrink: 0,
          objectFit: 'cover', display: 'block',
          boxShadow: `0 2px 8px ${def.color}44`,
        }}
      />
    );
  }

  return (
    <div style={{
      width: size, height: size, borderRadius: r, flexShrink: 0,
      background: def.color,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden',
      boxShadow: `0 2px 8px ${def.color}44`,
    }}>
      {def.icon ? (
        <img
          src={def.icon}
          alt={def.label}
          style={{ width: iconSize, height: iconSize, objectFit: 'contain', filter: 'brightness(0) invert(1)' }}
        />
      ) : (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 3"/>
        </svg>
      )}
    </div>
  );
}

/** Tiny version for inline chips (e.g. in node editor, agent header chips) */
export function IntegrationChip({ type, connected, size = 28 }) {
  const def = INTEGRATION_DEFS[type];
  if (!def) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 8px 3px 4px', borderRadius: 20, background: connected ? def.color + '14' : 'var(--n-card)', border: `1px solid ${connected ? def.color + '40' : 'var(--n-border)'}`, cursor: 'pointer' }}>
      <IntegrationIcon type={type} size={size} radius={size * 0.28} />
      <span style={{ fontSize: 10, fontWeight: 600, color: connected ? def.color : 'var(--n-ink-7)', whiteSpace: 'nowrap' }}>{def.label}</span>
      {connected && (
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke={def.color} strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
      )}
    </div>
  );
}
