# Feedback widget

One script for all your apps. It adds a small round **Feedback** icon, sends messages to a collection in your Directus,
and records which site and page each message came from. No dependencies, no cookies, English and Turkish built in.

```html
<script defer src="https://kipergil.github.io/feedback/feedback.js?v=1"
        data-endpoint="https://YOUR-DIRECTUS-URL"
        data-app="RallySheet"></script>
```

That is the whole integration. Only `data-app` changes between apps (and it's optional; without it the site's hostname is used).

## Setup (once)

### 1. Create the collection in Directus

You need an admin user's static token: Data Studio → User Directory → your user → **Token** → generate and save.
Then, from this folder, with Node 18 or newer:

```bash
DIRECTUS_URL=https://YOUR-DIRECTUS-URL DIRECTUS_TOKEN=your-admin-token node directus-setup.mjs
```

The script creates a `feedback` collection with all the fields, lets the **public** role create items in it
(and nothing else), and adds a table view sorted newest first. It is safe to run again; it only adds what is missing.
When it finishes, **remove the token from your user**.

It worked on Directus 11 and 12 in testing. What the public may send depends on your version:

| Directus | What the server enforces |
|---|---|
| 10 and 11 | Only the widget's fields are accepted, `app` and `message` are required, `message` is 3 to 2000 characters, `type` must be idea / problem / praise, `email` must look like an email. Anything else is rejected. |
| 12 (without the paid custom-permissions entitlement) | Directus refuses field limits and validation rules. The script falls back to a plain "public can create" permission and tells you so. Field sizes are still capped in the database and the widget validates, but someone posting straight to the API could send odd values (including `status` and `notes`). Treat new items as untrusted. |

In both cases the public **cannot read, change or delete** anything.

### 2. Let your apps call Directus (CORS)

In your Elestio Directus service, open its environment settings and add the lines below, then restart it:

```
CORS_ENABLED=true
CORS_ORIGIN=https://kipergil.github.io,https://www.pingather.com,regex:^https://[a-z0-9-]+\.vercel\.app$
```

The first two are exact sites; the `regex:` entry allows every `*.vercel.app` app. Add any custom domain you use as
another comma-separated entry. Tested: your listed sites and Vercel apps get through; other sites, and look-alikes such as
`snapsteal.vercel.app.evil.com`, are blocked. If your Directus already sets `CORS_ORIGIN`, add to it instead of replacing it.

### 3. Add the script to each app

Paste the snippet at the top of this file into the app's `<head>` (or before `</body>`). In a Next.js or React app,
add it to the root layout or `index.html`.

## Options

All are optional attributes on the script tag, except `data-endpoint`.

| Attribute | What it does | Default |
|---|---|---|
| `data-endpoint` | Your Directus URL | required |
| `data-app` | Friendly app name stored with each message | the site's hostname |
| `data-lang` | `en` or `tr` | the page's language, then the browser's |
| `data-position` | `right` or `left` | `right` |
| `data-color` | Accent colour, e.g. `#C8102E` | follows light and dark mode |
| `data-offset` | Distance of the icon from the bottom edge, in pixels. The default clears a typical bottom menu. | 88 on phones and tablets, 20 on desktop |
| `data-variant` | `pill` shows the word "Feedback" next to the icon | small round icon |
| `data-label` | Tooltip and screen-reader name of the icon | Feedback / Geri bildirim |
| `data-title`, `data-intro` | Replace the heading and the line under it | built-in text |
| `data-privacy` | Address of your privacy page, shown as a small link under the Send button. `none` hides it. | `https://kipergil.github.io/privacy.html` |
| `data-trigger` | `none` hides the floating button | button shown |
| `data-collection` | Directus collection name | `feedback` |

To open it from your own menu or link, either add `data-feedback-open` to any element, or call `AppFeedback.open()`.
Set `data-trigger="none"` if you don't want the floating button as well.

## What is saved with each message

| Field | Where it comes from |
|---|---|
| `app`, `source_host`, `source_url`, `page_title` | collected automatically. The address has the query string and `#` part removed. |
| `type` (idea, problem, thanks), `message`, `email` | what the visitor typed. Type and email are optional. |
| `language`, `viewport`, `user_agent`, `widget_version` | the browser, to help you reproduce problems |
| `date_created`, `status` | set by Directus (`status` starts as `new`) |

You read messages in Data Studio under **Content → Feedback**. Filter on `app` to see one app, and change `status` as you
work through them. `notes` is for your own comments.

## Email notifications

`directus-notify-setup.mjs` creates one Directus Flow, **Notify admin: new feedback**. Whenever a message arrives it emails you
the app, type, message, reply address, page and a link that opens the item in Data Studio.

```bash
DIRECTUS_URL=https://YOUR-DIRECTUS-URL DIRECTUS_TOKEN=your-admin-token NOTIFY_EMAIL=you@example.com \
  node directus-notify-setup.mjs              # create or update the flow
# add --test-mail to send one test email and see exactly what Directus says
# add --remove to delete the flow
```

- Run it again with a different `NOTIFY_EMAIL` to change who gets the emails. It replaces only its own flow.
- Everything a visitor typed is shortened (the message to 600 characters) and HTML-escaped before it goes into the email, so a
  hostile message shows up as plain text and cannot add links or scripts. The email is only ever sent to the address you set.
- **It needs Directus to be able to send email.** If `--test-mail` fails, Directus has no working mail settings. Its default
  method (`sendmail`) usually does not exist on hosted servers. Set `EMAIL_TRANSPORT=smtp` plus `EMAIL_SMTP_HOST`,
  `EMAIL_SMTP_PORT`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASSWORD` and `EMAIL_FROM` in the server's environment and restart.
  On Elestio, its built-in relay only sends from an address ending `@vm.elestio.app`.
- You get one email per message. The widget allows at most 5 messages per browser per hour. If spam ever floods your inbox,
  run with `--remove` and ask for a daily digest instead.

## Privacy

- The widget sets no cookies. It remembers only how many messages this browser sent in the last hour (local storage), for rate limiting.
- Directus's own activity log records the **IP address and browser** of every public message, and keeps a copy of each item in
  its revisions. Only admins can see this. If you collect emails, say so in your privacy note.
- If an app already has Umami, the widget also sends a `feedback-sent` event (just the type, never the message).

## Spam

- **In the widget:** a hidden trap field, an instant-submit check, and at most 5 messages per browser per hour.
- **In Directus:** a public form can always be posted to directly. On Directus 11 the validation rules limit what gets in.
  If junk appears, set its `status` to `spam` and filter it out. Directus's own rate limiter is global, not per-form, and on
  Elestio it needs `IP_TRUST_PROXY` set correctly to see real visitor addresses, so I left it off.

## Try it locally

```bash
python3 -m http.server 8099      # from this folder
# then open: http://localhost:8099/demo.html?endpoint=https://YOUR-DIRECTUS-URL
```

Add `CORS_ORIGIN` for `http://localhost:8099` while testing. The demo accepts `&lang=tr`, `&color=%23C8102E`, `&position=left`, `&trigger=none`, `&offset=120` and `&variant=pill`.
Add `&nav=1` to pretend the site has a bottom menu.

## Files

| File | Purpose |
|---|---|
| `feedback.js` | The widget (about 17 KB, no build step). Apps load it from this address, so an update reaches them all within minutes with no app changes. |
| `directus-setup.mjs` | Creates the collection and permissions in Directus |
| `demo.html` | Test page |

When you change `feedback.js`, bump the `?v=` number in the snippet so apps fetch the new version. To host it in its own
repository later, move this folder and update the script address in the apps.
