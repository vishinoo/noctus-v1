/**
 * Parses n8n and Zapier workflow JSON exports into Noctus's internal format.
 *
 * Supported formats:
 *   n8n    — detected by the presence of `nodes` + `connections` keys
 *   Zapier — detected by the presence of `steps` or `trigger` keys
 *   Generic — detected by the presence of a nested `workflow` or `flow` key
 *
 * Output:
 *   {
 *     format, name, description,
 *     nodes: [{ id, type, label, config, x, y }],
 *     edges: [{ from, to, label }],
 *     requiredBindings: ['email', 'sms', ...],
 *     tags: ['email', 'crm', ...],
 *     nodeCount, edgeCount,
 *   }
 */

export function parseWorkflowFile(json) {
  if (json.nodes && json.connections) return parseN8n(json);
  if (json.steps || json.trigger)     return parseZapier(json);
  if (json.workflow || json.flow)     return parseGeneric(json);
  return { format: 'unknown', name: 'Imported Workflow', nodes: [], edges: [], requiredBindings: [], tags: [], nodeCount: 0, edgeCount: 0 };
}

// ── n8n ───────────────────────────────────────────────────────────────────────

function parseN8n(json) {
  const nodes = json.nodes.map(n => ({
    id:     n.id || n.name,
    type:   mapN8nType(n.type),
    label:  n.name,
    config: n.parameters || {},
    x:      n.position?.[0] || 0,
    y:      n.position?.[1] || 0,
  }));

  const edges = [];
  for (const [fromNode, outputs] of Object.entries(json.connections)) {
    for (const [outputType, outputGroups] of Object.entries(outputs)) {
      outputGroups.forEach(group => {
        group.forEach(conn => {
          edges.push({ from: fromNode, to: conn.node, label: outputType === 'main' ? '' : outputType });
        });
      });
    }
  }

  return build('n8n', json.name || 'Imported n8n Workflow', nodes, edges);
}

function mapN8nType(n8nType = '') {
  const t = n8nType.toLowerCase();
  if (t.includes('trigger') || t.includes('webhook') || t.includes('cron')) return 'trigger';
  if (t.includes('if') || t.includes('switch') || t.includes('condition'))   return 'condition';
  if (t.includes('openai') || t.includes('langchain') || t.includes('ai') || t.includes('anthropic')) return 'ai';
  return 'action';
}

// ── Zapier ────────────────────────────────────────────────────────────────────

function parseZapier(json) {
  const steps = [json.trigger, ...(json.steps || json.actions || [])].filter(Boolean);
  const nodes = steps.map((s, i) => ({
    id:     `step-${i}`,
    type:   i === 0 ? 'trigger' : 'action',
    label:  s.title || s.app?.name || `Step ${i + 1}`,
    config: s.params || {},
    x:      i * 180,
    y:      120,
  }));
  const edges = nodes.slice(0, -1).map((n, i) => ({ from: n.id, to: nodes[i + 1].id }));
  return build('zapier', json.title || json.name || 'Imported Zapier Workflow', nodes, edges);
}

// ── Generic ───────────────────────────────────────────────────────────────────

function parseGeneric(json) {
  const wf = json.workflow || json.flow;
  const nodes = (wf.nodes || []).map((n, i) => ({
    id:     n.id || `n${i}`,
    type:   n.type || 'action',
    label:  n.label || n.name || `Node ${i}`,
    config: n.config || {},
    x:      i * 180,
    y:      120,
  }));
  const edges = wf.edges || wf.connections || [];
  return build('generic', json.name || wf.name || 'Imported Workflow', nodes, edges);
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function build(format, name, nodes, edges) {
  return {
    format,
    name,
    description: '',
    nodes,
    edges,
    requiredBindings: detectBindings(nodes),
    tags:             detectTags(nodes, name),
    nodeCount:        nodes.length,
    edgeCount:        edges.length,
  };
}

function detectBindings(nodes) {
  const labels = nodes.map(n => (n.label || '').toLowerCase());
  const bindings = new Set();
  if (labels.some(l => l.includes('email') || l.includes('smtp') || l.includes('gmail'))) bindings.add('email');
  if (labels.some(l => l.includes('sms') || l.includes('twilio') || l.includes('phone')))  bindings.add('phone');
  if (labels.some(l => l.includes('slack')))                                                bindings.add('slack');
  if (labels.some(l => l.includes('sheet') || l.includes('airtable') || l.includes('crm'))) bindings.add('crm');
  if (labels.some(l => l.includes('calendar') || l.includes('calendly')))                  bindings.add('calendar');
  if (labels.some(l => l.includes('shopify') || l.includes('woocommerce')))                bindings.add('ecommerce_platform');
  return [...bindings];
}

function detectTags(nodes, name) {
  const text = [name, ...nodes.map(n => n.label || '')].join(' ').toLowerCase();
  const keywords = ['email', 'sms', 'slack', 'crm', 'ai', 'schedule', 'shopify', 'invoice', 'lead', 'report', 'social', 'webhook'];
  return keywords.filter(k => text.includes(k));
}
