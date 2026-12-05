import { Html, html } from "./html.ts";

// The look of the project's HTML docs, so that the pages and the docs read as
// one thing. Tables may be wider than the docs' column of text.
const STYLES = new Html(`
:root { color-scheme: light dark; --bg:#fff; --fg:#1f2328; --muted:#59636e;
  --line:#d1d9e0; --tint:#f3f5f7; --link:#0969da; }
@media (prefers-color-scheme: dark) {
  :root { --bg:#14181d; --fg:#e3e8ee; --muted:#9aa5b1; --line:#3a424c;
    --tint:#1f252c; --link:#58a6ff; } }
body { background:var(--bg); color:var(--fg); margin:0; padding:1.5rem 1rem;
  font:.95rem/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
main, .notice { max-width:72rem; margin:0 auto; }
p { max-width:46rem; margin:.4em 0; }
h1,h2,h3 { line-height:1.25; margin:1.6em 0 .5em; }
h1 { margin-top:0; border-bottom:1px solid var(--line); padding-bottom:.3em; font-size:1.5rem; }
h2 { font-size:1.2rem; }
h3 { font-size:1rem; margin-top:1.2em; }
a { color:var(--link); }
table { border-collapse:collapse; margin:.5em 0 1em; width:100%; font-size:.9rem; }
th,td { border:1px solid var(--line); padding:.25em .6em; text-align:left; vertical-align:top; }
th { background:var(--tint); font-weight:600; }
code { background:var(--tint); padding:.1em .3em; border-radius:4px;
  font:.9em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
.muted { color:var(--muted); }
.text { white-space:pre-wrap; }
.number { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.time { font-variant-numeric:tabular-nums; white-space:nowrap; }
.notice { background:var(--tint); border:1px solid var(--line); border-radius:6px;
  padding:.5em 1em; margin-bottom:1rem; }
`);

export type PageParts = {
	readonly title: string;
	readonly main: Html;
	// What the page carries outside its content, such as its self-update.
	readonly beforeMain?: Html;
};

// The frame every page is put in: one document, with its styles inline and
// nothing loaded from another host.
export function framedPage({
	title,
	main,
	beforeMain = html``,
}: PageParts): Html {
	return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLES}</style>
</head>
<body>
${beforeMain}
<main>
${main}
</main>
</body>
</html>
`;
}
