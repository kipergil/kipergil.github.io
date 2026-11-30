#!/usr/bin/env node
/*
 * Sets up the "feedback" collection in Directus for the feedback widget.
 *
 *   DIRECTUS_URL=https://your-directus.example.com \
 *   DIRECTUS_TOKEN=<admin static token> \
 *   node directus-setup.mjs
 *
 * What it does (safe to run again; it only adds what's missing):
 *   1. Creates the `feedback` collection and its fields.
 *   2. Lets the public role CREATE items in it, with only the widget's fields, validated.
 *      The public cannot read, edit or delete anything.
 *   3. Adds a default table view for the Data Studio (newest first, with app, type and message).
 *
 * Needs Node 18+ and an admin user's static token (Data Studio > User Directory > your user > Token).
 * The token is only sent to your Directus. It is not stored or printed. Clear it from your user afterwards.
 * Works with Directus 10 and 11.
 */

const BASE = (process.env.DIRECTUS_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.DIRECTUS_TOKEN || '';
const COLLECTION = process.env.FEEDBACK_COLLECTION || 'feedback';
const PUBLIC_POLICY_V11 = 'abf8a154-5b1c-4a46-ac9c-7300570f4f17';

if (!BASE || !TOKEN) {
  console.error('Set DIRECTUS_URL and DIRECTUS_TOKEN first. See the comment at the top of this file.');
  process.exit(1);
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const why = json?.errors?.[0]?.message || text.slice(0, 200);
    const err = new Error(`${method} ${path} -> ${res.status} ${why}`);
    err.status = res.status;
    throw err;
  }
  return json && 'data' in json ? json.data : json;
}

/* ---------- what the widget sends, and what the admin adds ---------- */

const PUBLIC_FIELDS = [
  'app', 'source_host', 'source_url', 'page_title', 'type', 'message',
  'email', 'language', 'viewport', 'user_agent', 'widget_version',
];

const labelChoices = [
  { text: 'New', value: 'new', foreground: '#FFFFFF', background: '#6644FF' },
  { text: 'Read', value: 'read', foreground: '#FFFFFF', background: '#3399FF' },
  { text: 'Done', value: 'done', foreground: '#FFFFFF', background: '#2ECDA7' },
  { text: 'Spam', value: 'spam', foreground: '#FFFFFF', background: '#E35169' },
];

const FIELDS = [
  { field: 'id', type: 'uuid', meta: { hidden: true, readonly: true, interface: 'input', special: ['uuid'] }, schema: { is_primary_key: true, length: 36, has_auto_increment: false } },
  { field: 'status', type: 'string', meta: { interface: 'select-dropdown', width: 'half', display: 'labels', display_options: { showAsDot: true, choices: labelChoices }, options: { choices: labelChoices.map(({ text, value }) => ({ text, value })) } }, schema: { default_value: 'new', is_nullable: false } },
  { field: 'date_created', type: 'timestamp', meta: { special: ['date-created'], interface: 'datetime', readonly: true, width: 'half', display: 'datetime', display_options: { relative: true } }, schema: {} },
  { field: 'app', type: 'string', meta: { interface: 'input', width: 'half', note: 'Which app the message came from' }, schema: {} },
  { field: 'type', type: 'string', meta: { interface: 'select-dropdown', width: 'half', options: { choices: [{ text: 'Idea', value: 'idea' }, { text: 'Problem', value: 'problem' }, { text: 'Thanks', value: 'praise' }] } }, schema: {} },
  { field: 'message', type: 'string', meta: { interface: 'input-multiline', width: 'full' }, schema: { max_length: 2000 } },
  { field: 'email', type: 'string', meta: { interface: 'input', width: 'half', note: 'Optional. Only if they want a reply' }, schema: { max_length: 200 } },
  { field: 'source_host', type: 'string', meta: { interface: 'input', width: 'half', note: 'Hostname, collected automatically' }, schema: {} },
  { field: 'source_url', type: 'string', meta: { interface: 'input', width: 'full', note: 'Page address without query or hash' }, schema: { max_length: 500 } },
  { field: 'page_title', type: 'string', meta: { interface: 'input', width: 'half' }, schema: {} },
  { field: 'language', type: 'string', meta: { interface: 'input', width: 'half' }, schema: {} },
  { field: 'viewport', type: 'string', meta: { interface: 'input', width: 'half', note: 'Screen size in pixels' }, schema: {} },
  { field: 'user_agent', type: 'string', meta: { interface: 'input', width: 'full' }, schema: { max_length: 300 } },
  { field: 'widget_version', type: 'string', meta: { interface: 'input', width: 'half' }, schema: {} },
  { field: 'notes', type: 'text', meta: { interface: 'input-multiline', width: 'full', note: 'Your private notes' }, schema: {} },
];

const VALIDATION = {
  _and: [
    { app: { _submitted: true } },
    { app: { _nnull: true } },
    { message: { _submitted: true } },
    { message: { _regex: '^[\\s\\S]{3,2000}$' } },
    { _or: [{ type: { _null: true } }, { type: { _in: ['idea', 'problem', 'praise'] } }] },
    { _or: [{ email: { _null: true } }, { email: { _regex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' } }] },
  ],
};

/* ---------- steps ---------- */

async function ensureCollection() {
  let exists = true;
  try { await api(`/collections/${COLLECTION}`); } catch (e) { if (e.status === 403 || e.status === 404) exists = false; else throw e; }

  if (!exists) {
    await api('/collections', {
      method: 'POST',
      body: {
        collection: COLLECTION,
        meta: { icon: 'forum', note: 'Messages from the feedback widget, sent by every app', display_template: '{{app}}: {{message}}', singleton: false },
        schema: {},
        fields: FIELDS,
      },
    });
    console.log(`+ created collection "${COLLECTION}" with ${FIELDS.length} fields`);
    return;
  }

  const have = new Set((await api(`/fields/${COLLECTION}`)).map((f) => f.field));
  const missing = FIELDS.filter((f) => !have.has(f.field));
  for (const f of missing) await api(`/fields/${COLLECTION}`, { method: 'POST', body: f });
  console.log(missing.length ? `+ added missing fields: ${missing.map((f) => f.field).join(', ')}` : `= collection "${COLLECTION}" already complete`);
}

async function publicTarget() {
  // Directus 11 grants permissions through policies. Directus 10 attaches them straight to a role (null = public).
  let policies = false;
  try { await api('/policies?limit=1'); policies = true; } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
  if (!policies) return { kind: 'role', filter: 'filter[role][_null]=true', key: 'role', value: null };

  let id = PUBLIC_POLICY_V11;
  try {
    const rows = await api('/access?filter[role][_null]=true&filter[user][_null]=true&fields=policy&limit=1');
    const found = rows?.[0]?.policy;
    if (found) id = typeof found === 'object' ? found.id : found;
  } catch { /* fall back to the well-known public policy id */ }
  return { kind: 'policy', filter: `filter[policy][_eq]=${id}`, key: 'policy', value: id };
}

async function ensurePermission() {
  const target = await publicTarget();
  const find = `/permissions?${target.filter}&filter[collection][_eq]=${COLLECTION}&filter[action][_eq]=create&limit=1`;

  const strict = {
    collection: COLLECTION, action: 'create', fields: PUBLIC_FIELDS,
    permissions: {}, validation: VALIDATION, presets: { status: 'new' },
    [target.key]: target.value,
  };
  const plain = { collection: COLLECTION, action: 'create', fields: ['*'], [target.key]: target.value };

  const write = async (body) => {
    const existing = await api(find);
    if (existing?.length) return api(`/permissions/${existing[0].id}`, { method: 'PATCH', body });
    return api('/permissions', { method: 'POST', body });
  };

  try {
    await write(strict);
    console.log(`+ public can create feedback with only the widget's fields, validated (${target.kind})`);
  } catch (e) {
    if (e.status !== 403 || !/restricted resource/i.test(e.message)) throw e;
    await write(plain);
    console.log(`+ public can create feedback (${target.kind})`);
    console.log('  ! This Directus does not allow custom permission rules, so the server cannot limit which fields');
    console.log('    or values the public may send. Field sizes are capped in the database, the widget validates,');
    console.log('    and anyone could still post odd values straight to the API. Treat new items as untrusted.');
  }

  // Nothing else for the public: remove read/update/delete if an earlier attempt granted them.
  const extra = await api(`/permissions?${target.filter}&filter[collection][_eq]=${COLLECTION}&filter[action][_in]=read,update,delete&limit=-1`);
  for (const p of extra || []) {
    await api(`/permissions/${p.id}`, { method: 'DELETE' });
    console.log(`- removed public ${p.action} permission on "${COLLECTION}"`);
  }
}

async function ensurePreset() {
  try {
    const rows = await api(`/presets?filter[collection][_eq]=${COLLECTION}&filter[user][_null]=true&filter[role][_null]=true&limit=1`);
    if (rows?.length) { console.log('= default table view already set'); return; }
    await api('/presets', {
      method: 'POST',
      body: {
        collection: COLLECTION,
        layout: 'tabular',
        layout_query: { tabular: { fields: ['date_created', 'status', 'app', 'type', 'message', 'email'], sort: ['-date_created'] } },
      },
    });
    console.log('+ added a default table view (newest first)');
  } catch (e) {
    console.log('  (skipped the table view: ' + e.message + ')');
  }
}

try {
  await ensureCollection();
  await ensurePermission();
  await ensurePreset();
  console.log('\nDone. Next:');
  console.log('  1. Allow your apps to call Directus from the browser (CORS). See feedback/README.md, step 2.');
  console.log('  2. Add the one-line script to each app.');
  console.log('  3. Remove the static token from your Directus user.');
} catch (e) {
  console.error('\nSetup stopped: ' + e.message);
  if (e.status === 401 || e.status === 403) console.error('Check that DIRECTUS_TOKEN belongs to an admin user.');
  process.exit(1);
}
