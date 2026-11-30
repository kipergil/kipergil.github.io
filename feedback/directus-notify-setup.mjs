#!/usr/bin/env node
/*
 * Emails you whenever someone sends feedback.
 *
 *   DIRECTUS_URL=https://your-directus.example.com \
 *   DIRECTUS_TOKEN=<admin token> \
 *   NOTIFY_EMAIL=you@example.com \
 *   node directus-notify-setup.mjs
 *
 * It creates one Directus Flow ("Notify admin: new feedback") that runs when an item is created in the
 * `feedback` collection, tidies the text, and sends an email with the app, type, message, reply address,
 * page and a link to the item. Run it again any time to update the flow (it replaces its own flow only).
 *
 *   node directus-notify-setup.mjs --test-mail     sends one test email through a temporary flow and reports
 *                                                  exactly what Directus says. Use it to check email works.
 *   node directus-notify-setup.mjs --remove        deletes the notification flow.
 *
 * Needs Node 18+ and an admin access token. Works on Directus 10 and 11. The token is only sent to your
 * Directus, and never stored or printed.
 */

const BASE = (process.env.DIRECTUS_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.DIRECTUS_TOKEN || '';
const EMAIL = (process.env.NOTIFY_EMAIL || '').trim();
const COLLECTION = process.env.FEEDBACK_COLLECTION || 'feedback';
const FLOW_NAME = 'Notify admin: new feedback';
const TEST_NAME = 'Temporary: feedback email test';
const args = new Set(process.argv.slice(2));

if (!BASE || !TOKEN) {
  console.error('Set DIRECTUS_URL and DIRECTUS_TOKEN first. See the comment at the top of this file.');
  process.exit(1);
}
if (!args.has('--remove') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(EMAIL)) {
  console.error('Set NOTIFY_EMAIL to the address that should receive the notifications.');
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
    const err = new Error(`${method} ${path} -> ${res.status} ${json?.errors?.[0]?.message || text.slice(0, 300)}`);
    err.status = res.status;
    err.body = json || text;
    throw err;
  }
  return json && 'data' in json ? json.data : json;
}

/* ---------- the email ---------- */

// Runs inside Directus. Everything a visitor typed is shortened and HTML-escaped before it goes into the email.
const BUILD_EMAIL = `
module.exports = async function (data) {
  var BASE = ${JSON.stringify(BASE)};
  var t = data.$trigger || {};
  var p = t.payload || {};
  var id = t.key || (t.keys && t.keys[0]) || '';
  var clip = function (v, n) { return String(v == null ? '' : v).replace(/\\s+/g, ' ').trim().slice(0, n); };
  var esc = function (v, n) {
    return clip(v, n).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  var kinds = { idea: 'Idea', problem: 'Problem', praise: 'Thanks' };
  var kind = kinds[p.type] || 'Feedback';
  var app = clip(p.app, 60) || 'unknown app';
  var link = BASE + '/admin/content/${COLLECTION}/' + encodeURIComponent(id);
  var html =
    '<p style="font-size:16px"><strong>' + esc(app, 60) + '</strong> &middot; ' + kind + '</p>' +
    '<blockquote style="margin:12px 0;padding:8px 14px;border-left:4px solid #ccc;font-size:16px">' + esc(p.message, 600) + '</blockquote>' +
    '<p>Reply to: ' + (p.email ? esc(p.email, 200) : '<em>no email given</em>') + '</p>' +
    '<p style="color:#666">Page: ' + esc(p.source_url, 300) + (p.page_title ? ' (' + esc(p.page_title, 120) + ')' : '') + '</p>' +
    '<p><a href="' + link + '">Open in Directus</a></p>';
  return { subject: kind + ' on ' + app, html: html };
};
`;

/* ---------- flow plumbing ---------- */

async function findFlows(name) {
  return (await api(`/flows?filter[name][_eq]=${encodeURIComponent(name)}&fields=id,name&limit=-1`)) || [];
}

async function removeFlows(name) {
  for (const f of await findFlows(name)) {
    await api(`/flows/${f.id}`, { method: 'DELETE' });
    console.log(`- removed flow "${name}"`);
  }
}

async function createMailFlow({ name, description, trigger, options, to, subject, body, scriptCode }) {
  const flow = await api('/flows', {
    method: 'POST',
    body: { name, icon: 'mail', color: '#6644FF', description, status: 'active', trigger, accountability: trigger === 'webhook' ? '$full' : '$trigger', options },
  });
  const mail = await api('/operations', {
    method: 'POST',
    body: { name: 'Send email', key: 'send_email', type: 'mail', position_x: 37, position_y: 1, flow: flow.id, options: { to: [to], subject, body, type: 'wysiwyg' } },
  });
  let first = mail.id;
  if (scriptCode) {
    const script = await api('/operations', {
      method: 'POST',
      body: { name: 'Build email', key: 'build_email', type: 'exec', position_x: 19, position_y: 1, flow: flow.id, resolve: mail.id, options: { code: scriptCode } },
    });
    first = script.id;
  }
  await api(`/flows/${flow.id}`, { method: 'PATCH', body: { operation: first } });
  return flow;
}

async function install() {
  await removeFlows(FLOW_NAME);
  await createMailFlow({
    name: FLOW_NAME,
    description: 'Emails the admin when the feedback widget receives a message. Created by feedback/directus-notify-setup.mjs',
    trigger: 'event',
    options: { type: 'action', scope: ['items.create'], collections: [COLLECTION] },
    to: EMAIL,
    subject: '{{build_email.subject}}',
    body: '{{build_email.html}}',
    scriptCode: BUILD_EMAIL,
  });
  console.log(`+ new feedback will be emailed to ${EMAIL}`);
  console.log('  Check that Directus can send email: node directus-notify-setup.mjs --test-mail');
}

async function testMail() {
  await removeFlows(TEST_NAME);
  const flow = await createMailFlow({
    name: TEST_NAME,
    description: 'Temporary. Deleted right after the test.',
    trigger: 'webhook',
    options: { method: 'POST', async: false, return: '$last' },
    to: EMAIL,
    subject: 'Test: feedback notifications work',
    body: '<p>This is a test email from your Directus feedback notifications.</p><p>If you can read this, email sending works.</p>',
  });
  try {
    const res = await fetch(`${BASE}/flows/trigger/${flow.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const text = await res.text();
    if (res.ok) {
      console.log(`+ Directus accepted the test email for ${EMAIL}. Check that inbox (and spam) in a minute.`);
      return 0;
    }
    let msg = text.slice(0, 400);
    try { msg = JSON.parse(text).errors?.[0]?.message || msg; } catch { /* plain text */ }
    console.log(`! The test email FAILED: HTTP ${res.status}: ${msg}`);
    console.log('  Directus cannot send email yet. See feedback/README.md, "Email notifications".');
    return 2;
  } finally {
    await api(`/flows/${flow.id}`, { method: 'DELETE' }).catch(() => {});
  }
}

try {
  if (args.has('--remove')) { await removeFlows(FLOW_NAME); process.exit(0); }
  if (args.has('--test-mail')) process.exit(await testMail());
  await install();
} catch (e) {
  console.error('\nStopped: ' + e.message);
  if (e.status === 401 || e.status === 403) console.error('Check that DIRECTUS_TOKEN belongs to an admin user.');
  process.exit(1);
}
