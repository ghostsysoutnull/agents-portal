import { Html, html } from "./html.ts";

// One dark theme of high contrast, whatever the system's setting: every text
// has at least 7 to 1 against what it stands on. A mark's word and its box's
// line take the colour of the mark.
const STYLES = new Html(`
:root { color-scheme: dark; --bg:#0b0d10; --fg:#f2f5f8; --muted:#b4bfcc;
  --line:#3d4654; --tint:#161a20; --link:#6cb6ff; }
.grey { color:#b4bfcc; } .blue { color:#6cb6ff; } .red { color:#ff8a80; }
.violet { color:#c9a5ff; } .amber { color:#ffc857; } .green { color:#7ee787; }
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
tbody tr:hover { background:var(--tint); }
.group-heading td { background:var(--tint); font-weight:600; }
.mark { display:inline-block; border:1px solid currentColor; border-radius:.6em;
  padding:0 .45em; font-size:.8rem; line-height:1.4; white-space:nowrap; }
.figures { display:flex; gap:2.5rem; margin:.8em 0; }
.figure { text-align:center; }
.figure-number { display:block; font-size:2rem; font-weight:600; line-height:1.1;
  font-variant-numeric:tabular-nums; }
.bar { display:inline-block; vertical-align:middle; width:5rem; height:.5rem;
  margin-left:.5em; border:1px solid var(--line); border-radius:.25rem; }
.bar-filled { display:block; height:100%; background:#7ee787; }
summary { cursor:pointer; font-weight:600; margin:1.2em 0 .5em; }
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
