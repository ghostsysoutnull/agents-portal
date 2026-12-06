import { Html, html } from "./html.ts";

// One dark theme of high contrast, whatever the system's setting: every text
// has at least 7 to 1 against what it stands on. A mark's word and its box's
// line take the colour of the mark.
// The green of done, of a claim held, and of the closing note's line.
const GREEN = "#7ee787";

const STYLES = new Html(`
:root { color-scheme: dark; --bg:#0b0d10; --fg:#f2f5f8; --muted:#b4bfcc;
  --line:#3d4654; --tint:#161a20; --link:#6cb6ff; }
.grey { color:#b4bfcc; } .blue { color:#6cb6ff; } .red { color:#ff8a80; }
.violet { color:#c9a5ff; } .amber { color:#ffc857; } .green { color:${GREEN}; }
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
.mark { display:inline-block; border:1px solid currentColor; border-radius:.6em;
  padding:0 .45em; font-size:.8rem; line-height:1.4; white-space:nowrap; }
.figures { display:flex; gap:2.5rem; margin:.8em 0; }
.figure { text-align:center; }
.figure-number { display:block; font-size:2rem; font-weight:600; line-height:1.1;
  font-variant-numeric:tabular-nums; }
.bar { display:inline-block; vertical-align:middle; width:5rem; height:.5rem;
  margin-left:.5em; border:1px solid var(--line); border-radius:.25rem; }
.bar-filled { display:block; height:100%; background:${GREEN}; }
summary { cursor:pointer; font-weight:600; margin:1.2em 0 .5em; }
code { background:var(--tint); padding:.1em .3em; border-radius:4px;
  font:.9em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
form.search { display:flex; gap:.5rem; margin:.5em 0; }
form.search input, form.search button { background:var(--tint); color:var(--fg);
  border:1px solid var(--line); border-radius:4px; padding:.3em .6em; font:inherit; }
form.search input { width:24rem; max-width:100%; }
table.matches th:first-child { width:40%; }
.muted { color:var(--muted); }
.text { white-space:pre-wrap; }
.said { font-size:.85rem; margin-top:.15em; }
.number { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.time { font-variant-numeric:tabular-nums; white-space:nowrap; }
.who { white-space:nowrap; }
.notice { background:var(--tint); border:1px solid var(--line); border-radius:6px;
  padding:.5em 1em; margin-bottom:1rem; }
.crumbs { color:var(--muted); font-size:.85rem; max-width:none; margin:0 0 .6em; }
.crumbs .sep { margin:0 .3em; }
h1.item-title { border-bottom:0; padding-bottom:0; margin-bottom:.3em; }
.item-title .id { color:var(--muted); font-weight:400; }
.under-title { max-width:none; margin-bottom:1em; }
.under-title .muted { margin-left:.6em; font-size:.85rem; }
.item-figures { display:flex; flex-wrap:wrap; gap:3rem; margin:.8em 0; padding:.9em 0;
  border-top:1px solid var(--line); border-bottom:1px solid var(--line); }
.item-figure { font-size:.85rem; }
.item-figure .figure-number { font-size:1.7rem; }
.count { color:var(--muted); font-weight:400; font-size:.9rem; margin-left:.3em; }
.cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(24rem,1fr)); gap:1rem;
  margin:1.2rem 0; align-items:start; }
.cards.alone { grid-template-columns:minmax(0,46rem); }
.card { background:var(--tint); border:1px solid var(--line); border-radius:8px; padding:.9em 1.1em; }
.card.closing { border-left:3px solid ${GREEN}; }
.card.note { max-width:46rem; margin:.6em 0; }
.card h2 { margin:0 0 .5em; font-size:.8rem; text-transform:uppercase; letter-spacing:.06em;
  color:var(--muted); }
.card p { max-width:none; }
.card code { background:var(--bg); }
.first-block { font-size:1.05rem; font-weight:600; margin-bottom:.8em; }
.byline { font-size:.85rem; margin-top:-.2em; }
.part { margin:.8em 0 0; }
.part-label { font-size:.75rem; font-weight:600; text-transform:uppercase; letter-spacing:.06em;
  color:var(--link); }
.part p { margin:.15em 0 0; }
.part ul { margin:.2em 0 0; padding-left:1.2em; }
.part li { margin:.2em 0; }
.part.quiet { border-top:1px solid var(--line); padding-top:.6em; font-size:.85rem; color:var(--muted); }
.part.quiet .part-label { color:var(--muted); }
.tally { max-width:none; }
table.narrow { width:auto; }
.timeline { position:relative; height:.7rem; max-width:46rem; background:var(--tint);
  border:1px solid var(--line); border-radius:.35rem; margin:.6em 0 .1em; }
.timeline .held { position:absolute; top:0; bottom:0; background:${GREEN}; border-radius:.3rem; }
.scale { display:flex; justify-content:space-between; font-size:.8rem; }
.quality a { white-space:nowrap; }
.quality-figures { display:grid; grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));
  gap:.8rem 1rem; }
.quality-figures .figure-number { font-size:1.3rem; white-space:nowrap; }
.model { white-space:nowrap; }
td.wide { min-width:9rem; }
.table-scroll { overflow-x:auto; margin:.5em 0 1em; }
.table-scroll table { margin:0; }
.lines { max-width:none; padding-left:1.2em; }
.lines li { margin:.2em 0; }
.periods .current { font-weight:600; }
.periods > * { margin-right:1rem; }
.chart { margin:1em 0 1.5em; }
.chart h3 { margin:0; }
.chart p { margin:.2em 0; }
.legend-entry { margin-right:1rem; }
.swatch { display:inline-block; width:.7rem; height:.7rem; border-radius:2px; }
.chart-first { background:#338ced; } .chart-second { background:#e76624; }
.chart-scroll { overflow-x:auto; margin-top:.5em; }
.chart-weeks { display:flex; width:max-content; min-width:100%; }
.chart-week { flex:none; min-width:5.5rem; }
.chart-bars { display:flex; align-items:flex-end; justify-content:center; gap:3px;
  height:9rem; border-bottom:1px solid var(--line); }
.chart-bar { width:.8rem; border-radius:3px 3px 0 0; }
.chart-date { text-align:center; font-size:.75rem; }
.share { white-space:nowrap; font-variant-numeric:tabular-nums; }
.share .bar { width:7rem; margin:0 .4em 0 0; }
.share .bar-filled { background:currentColor; }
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
