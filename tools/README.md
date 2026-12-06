# Kipergil Tools

A standalone launcher page for all of Mustafa Kipergil's tools, drawn as a transit-style line map:
each group is a coloured line and each tool is a stop.

Plain HTML, CSS and JavaScript. No build step and no dependencies apart from the Archivo web font.

## Files

| File | What it is |
|---|---|
| `index.html` | Page structure, top bar, hero, filters, support box |
| `style.css` | All styles, including the dark theme |
| `app.js` | Draws the line map, renders the tool list, filters, search and copy-link |
| `tools-data.js` | The tool list: name, line, URL, screenshot and description |
| `img/` | Screenshots, 640×430 JPEGs |

## Adding or changing a tool

Edit `tools-data.js`. Each entry looks like:

```js
{
  "line": "tabletennis",          // everyday | turkish | tabletennis | maps | extras
  "name": "TT Bench",
  "url": "https://table-tennis-bench.vercel.app",
  "img": "img/table-tennis-bench.jpg",
  "desc": "One or two sentences about what it does."
}
```

Order in the file is the order on the page. Entries with `"line": "extras"` don't appear on the map; they
show as a small text list ("Curated directories") near the bottom and need no screenshot. Line names, blurbs and order live at the top of `app.js`,
and line colours are the `--line-*` variables at the top of `style.css`.

## Moving to its own repository

Copy this folder's contents to the root of the new repository and enable GitHub Pages (or import it into
Vercel as a static site). Every path is relative, so nothing needs changing. After a change to CSS or JS,
bump the `?v=` number in `index.html` so browsers fetch the new file.

After moving, update the full web addresses in `index.html`: `canonical`, `og:url` and `og:image`, and the privacy link in the footer if you move that too. Link previews need absolute addresses.
