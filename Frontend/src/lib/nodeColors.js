// Shared with MentionTextarea.jsx (which needs it to color-code /output node
// references) — pulled out of NodeEditor.jsx to avoid a circular import
// between the two.
export const NODE_COLORS = {
  trigger:   { bg: '#0d1828', border: '#2d6ab8', text: '#6aaae8', label: 'Trigger'   },
  ai:        { bg: '#130e22', border: '#6038c0', text: '#a070e0', label: 'AI'        },
  loop:      { bg: '#0a1a14', border: '#1e8870', text: '#30d0b0', label: 'Loop'      },
  condition: { bg: '#1a1200', border: '#8a6c10', text: '#d0a030', label: 'Condition' },
  action:    { bg: '#0a1812', border: '#248848', text: '#48c870', label: 'Action'    },
};
