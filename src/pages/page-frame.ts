import { Html, html } from "./html.ts";
import { CLOSE_DELAY_MS, CLOSE_FADE_MS } from "./question-dialog.ts";
import { TIMELINE_STYLES } from "./timeline-styles.ts";

// One dark theme of high contrast, whatever the system's setting: every text
// has at least 7 to 1 against what it stands on. A mark's word and its box's
// line take the colour of the mark.
// The green of done, of a claim held, and of the closing note's line.
const GREEN = "#7ee787";

// Pages and API, the row's last link but two, stands at its right end with
// Help and About after it, whether it is a link or the marked page. Then the
// page of pages and API itself, with the folds of what an address takes and
// the buttons that copy.
const PAGES_AND_API_STYLES = `nav.pages > :nth-last-child(3) { margin-left:auto; }
table.addresses td:first-child { white-space:nowrap; width:1%; }
table.addresses td:nth-child(2) { white-space:nowrap; width:1%; }
table.addresses tr.group th { text-align:left; padding-top:.5em; padding-bottom:.5em; }
table.addresses tr.group th .count { font-weight:400; margin-left:.4em; }
.address code, code.address { background:none; padding:0; font-size:.88rem; }
a.address { text-decoration:none; } a.address:hover code { text-decoration:underline; }
a.address code { color:var(--link); }
.address .part { color:#ffc857; }
.method { font:600 .72rem/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; min-width:3.1em; text-align:center; }
td.method-cell { text-align:center; }
.for-project { font-size:.9rem; margin:.2em 0 0; }
.for-project strong a { color:var(--fg); text-decoration:none; }
.for-project strong a:hover { text-decoration:underline; }
details.takes { margin:0; }
details.takes[open] { padding-bottom:.5em; }
details.takes > summary { display:flex; align-items:flex-start; gap:.8em; list-style:none; margin:0;
  font-size:inherit; font-weight:400; color:inherit; cursor:pointer; }
details.takes > summary::-webkit-details-marker { display:none; }
details.takes[open] > summary { margin-bottom:.5em; }
details.takes > summary .what { flex:1; }
details.takes > summary .more { flex:none; display:inline-flex; align-items:center; justify-content:center;
  width:1.5em; height:1.5em; color:var(--muted); border:1px solid var(--line); border-radius:.5em; }
details.takes > summary:hover .more, details.takes > summary:focus-visible .more { color:var(--fg); border-color:var(--fg); }
details.takes > summary .more svg { transition:transform .12s; }
details.takes[open] > summary .more svg { transform:rotate(90deg); }
details.takes[open] > summary .more { color:var(--link); border-color:var(--link); }
@media (prefers-reduced-motion: reduce) { details.takes > summary .more svg { transition:none; } }
table.addresses table.fields { width:auto; margin:.4em 0 .5em; font-size:.85rem; background:var(--bg); }
table.addresses table.fields td, table.addresses table.fields th { white-space:normal; width:auto; }
table.fields td:last-child { text-align:center; }
table.fields .rule { font-size:.8rem; }
table.fields code { background:var(--tint); }
.takes-label { display:flex; align-items:center; font-size:.72rem; font-weight:600; text-transform:uppercase;
  letter-spacing:.06em; color:var(--muted); margin-top:.5em; }
ul.also { margin:.15em 0 0; padding-left:1.2em; font-size:.85rem; }
pre.request { background:var(--tint); border:1px solid var(--line); border-radius:4px; padding:.4em .7em; margin:.25em 0 0;
  font:.82rem/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; overflow-x:auto; max-width:38rem; }
pre.answer { max-height:19em; overflow-y:auto; }
button.copy { font:inherit; font-size:.72rem; font-weight:400; text-transform:none; letter-spacing:0; line-height:1.5;
  color:var(--muted); background:var(--bg); border:1px solid var(--line); border-radius:.6em; padding:0 .55em;
  margin-left:.5em; cursor:pointer; vertical-align:baseline; }
button.copy:hover, button.copy:focus-visible { color:var(--fg); border-color:var(--fg); }
button.copy.copied { color:${GREEN}; border-color:${GREEN}; }
button.copy.failed { color:#ff8a80; border-color:#ff8a80; }
button.copy.icon { border-color:transparent; background:none; padding:0 .25em; margin-left:.35em; opacity:.55;
  vertical-align:middle; line-height:1; min-width:1.6em; }
tr:hover > td > button.copy.icon, button.copy.icon:focus-visible, button.copy.icon.copied { opacity:1; }
button.copy.icon:hover { border-color:var(--line); }
button.copy.icon svg { vertical-align:middle; }`;

// The help page: the list of the pages at the left, the text at the right.
const HELP_STYLES = `.help { display:grid; grid-template-columns:15rem minmax(0,1fr); gap:0 2.5rem; align-items:start; }
.help-list { position:sticky; top:6.5rem; margin-top:1.4rem; font-size:.9rem; }
.help-list h2 { font-size:.75rem; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin:0 0 .6em; }
.help-list ol { list-style:none; margin:0; padding:0; }
.help-list li { margin:0; }
.help-list a, .help-list .here { display:block; padding:.35em .7em; border-left:2px solid var(--line); text-decoration:none; }
.help-list a { color:var(--link); }
.help-list a:hover { text-decoration:underline; }
.help-list .here { color:var(--fg); font-weight:600; border-left-color:#ffc857; background:var(--tint); }
.help-text { max-width:54rem; }
.help-text .lead { font-size:1.05rem; margin:1.4rem 0 0; }
.help-text .panel > h2 { text-align:left; }
.help-text td:first-child { width:34%; }
.help-text table.three td:first-child { width:30%; }
.help-text table.three td:nth-child(2) { width:9rem; white-space:nowrap; }
.help-text p { margin:.5em 0; }
.help-text pre { background:var(--tint); padding:.5em .8em; border-radius:4px; overflow-x:auto; }
.mark.asked { color:#b4bfcc; }
.mark.refused { color:#ffc857; }
@media (max-width:60rem) { .help { grid-template-columns:1fr; } .help-list { position:static; } }`;

const STYLES = new Html(`
:root { color-scheme: dark; --bg:#0b0d10; --fg:#f2f5f8; --muted:#b4bfcc;
  --line:#5a6678; --tint:#161a20; --link:#6cb6ff; }
.grey { color:#b4bfcc; } .blue { color:#6cb6ff; } .red { color:#ff8a80; }
.violet { color:#c9a5ff; } .amber { color:#ffc857; } .green { color:${GREEN}; }
body { background:var(--bg); color:var(--fg); margin:0; padding:1.5rem 1rem;
  font:.95rem/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
main, .notice { max-width:72rem; margin:0 auto; }
main.wide { max-width:86rem; }
html { scrollbar-gutter:stable; }
body { container-type:inline-size; }
main:not(.wide) { --frame-out:clamp(0px, (100cqw - 72rem) / 2, 7rem); }
main:not(.wide) .page-head nav.pages { flex-basis:calc(100% + 2 * var(--frame-out)); margin:0 calc(-1 * var(--frame-out)); }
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
.off-branch summary { font-weight:400; margin:.8em 0 .4em; }
code { background:var(--tint); padding:.1em .3em; border-radius:4px;
  font:.9em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
form.search { display:flex; gap:.5rem; margin:.5em 0; }
form.search input, form.search button { background:var(--tint); color:var(--fg);
  border:1px solid var(--line); border-radius:4px; padding:.3em .6em; font:inherit; }
form.search input { width:24rem; max-width:100%; }
table.matches th:first-child { width:40%; }
.muted { color:var(--muted); }
.text { white-space:pre-wrap; }
.refusal { overflow-wrap:anywhere; }
.said { font-size:.85rem; margin-top:.15em; }
.number { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.time { font-variant-numeric:tabular-nums; white-space:nowrap; }
.who { white-space:nowrap; }
.s-name { display:inline-block; font-weight:400; font-size:.82em; color:var(--fg);
  background:#14241a; border-radius:.6em; padding:.05em .6em; text-decoration:none;
  white-space:nowrap; border:1px solid #1f7a37;
  box-shadow:0 0 .6em rgba(0,255,65,.32);
  background-image:linear-gradient(100deg, transparent 34%, rgba(0,143,17,.5) 42%, rgba(0,255,65,.55) 50%,
    rgba(182,255,200,.5) 58%, transparent 66%);
  background-size:250% 100%; background-position:0% 0; background-repeat:no-repeat;
  animation:name-gleam 1.6s ease-out 1; transition:box-shadow .2s, border-color .2s; }
@keyframes name-gleam { from { background-position:100% 0; } to { background-position:0% 0; } }
a.s-link:hover .s-name { border-color:#00ff41; box-shadow:0 0 .9em rgba(0,255,65,.75); }
@media (prefers-reduced-motion: reduce) { .s-name { animation:none; transition:none; } }
table.live .s-name { display:block; width:fit-content; margin-top:.25em; white-space:normal; }
a.s-link { text-decoration:none; }
a.s-link .s-num { text-decoration:underline; }
.notice { background:var(--tint); border:1px solid var(--line); border-radius:6px;
  padding:.5em 1em; margin-bottom:1rem; }
.crumbs { color:var(--muted); font-size:.85rem; max-width:none; margin:0 0 .6em; }
.crumbs .sep { margin:0 .3em; }
.count { color:var(--muted); font-weight:400; font-size:.9rem; margin-left:.3em; }
.card { background:var(--tint); border:1px solid var(--line); border-radius:8px; padding:.9em 1.1em; }
.panel.closing { border-left:4px solid ${GREEN}; }
.card.note { max-width:46rem; margin:.6em 0; }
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
.model { white-space:nowrap; }
td.wide { min-width:9rem; }
.table-scroll { overflow-x:auto; margin:.5em 0 1em; }
.table-scroll table { margin:0; }
.lines { max-width:none; padding-left:1.2em; }
.lines li { margin:.2em 0; }
.chart { margin:1em 0 1.5em; }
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
.quality .tiles { margin-top:.9rem; }
.segs { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.segs .seg { padding:.3rem .8rem; color:var(--muted); text-decoration:none; border-right:1px solid var(--line);
  font-size:.9rem; }
.segs .seg:last-child { border-right:0; }
.segs .seg.on { background:#1d2a3a; color:var(--fg); font-weight:600; }
.segs a.seg:hover { background:var(--tint); color:var(--link); }
.quality-sub { display:flex; justify-content:space-between; align-items:center; gap:1rem; margin:.9rem 0 .4rem; }
.quality-sub h2 { margin:0; font-size:1.35rem; }
.period-side { display:flex; align-items:center; gap:1rem; }
.summary { background:var(--tint); border:1px solid var(--line); border-radius:8px; padding:.5rem 1rem; margin:1rem 0; }
.summary ul { margin:0; }
.sub-head { font-weight:700; text-transform:uppercase; letter-spacing:.06em; font-size:.78rem; color:var(--muted);
  margin:1rem 0 .3rem; }
.chart-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:1rem; }
.chart-card { display:flex; flex-direction:column; margin:0; border:1px solid var(--line); border-radius:8px;
  padding:.2rem .8rem .6rem; background:#0e1116; min-width:0; }
.chart-card .chart-scroll { margin-top:auto; padding-top:.6rem; }
.chart-card .sub-head { margin-top:.5rem; }
.quality .panel { margin:1rem 0; }
table.fit { width:auto; }
td.found-by { white-space:nowrap; }
.fb-bar { display:inline-flex; width:180px; height:10px; border-radius:5px; overflow:hidden; gap:2px;
  vertical-align:middle; background:#0e1116; margin-right:.8rem; }
.fb-seg { display:block; height:100%; background:currentColor; }
.fb-chips { display:inline-flex; gap:.9rem; vertical-align:middle; }
.share { white-space:nowrap; font-variant-numeric:tabular-nums; }
.share .bar { width:7rem; margin:0 .4em 0 0; }
.share .bar-filled { background:currentColor; }

.panel { border:1px solid var(--line); border-radius:8px; margin:1.4rem 0; background:#0f1216; }
.panel > h2 { margin:0; padding:.55em 1em; background:var(--tint); border-bottom:1px solid var(--line);
  border-radius:8px 8px 0 0; font-size:.85rem; text-transform:uppercase; letter-spacing:.06em;
  text-align:right; }
.panel > h2 .count { text-transform:none; letter-spacing:0; }
.panel-body { padding:.6em 1em 1em; }
.panel-body > table:first-child, .panel-body > .session:first-child { margin-top:.4em; }
.session { background:var(--tint); border:1px solid var(--line); border-left:4px solid ${GREEN};
  border-radius:6px; margin:.9em 0; overflow-x:auto; }
.session-head { display:flex; align-items:baseline; gap:.7em; flex-wrap:wrap; padding:.55em .9em;
  border-bottom:1px solid var(--line); background:#14281b; border-radius:6px 6px 0 0; }
.session-head .name { font-weight:700; font-size:1.05rem; }
.session-holds { padding:.5em .9em 0; }
.session-figures { display:flex; gap:2rem; flex-wrap:wrap; padding:.35em .9em .6em; font-size:.85rem; }
.session-figures b { font-size:1rem; font-variant-numeric:tabular-nums; }
.session table { margin:0; border-top:1px solid var(--line); }
.session th, .session td { border-left:0; border-right:0; padding:.25em .45em; }
.session td { white-space:nowrap; }
.session th { background:#1d222a; white-space:normal; }
.session tr:last-child td { border-bottom:0; }
.session details { padding:0 .9em; }
table.feed { border-collapse:separate; border-spacing:0 3px; }
table.feed td, table.feed th { border:0; border-bottom:1px solid #2a313b; }
table.feed tbody td:first-child { border-left:4px solid var(--strip); padding-left:.6em; }
table.feed tbody tr { --strip:#b4bfcc; }
table.feed tbody tr:nth-child(odd) { background:#11151a; }
table.feed tbody tr.strip-green { --strip:${GREEN}; } table.feed tbody tr.strip-red { --strip:#ff8a80; }
table.feed tbody tr.strip-violet { --strip:#c9a5ff; } table.feed tbody tr.strip-amber { --strip:#ffc857; }
table.feed tbody tr.strip-blue { --strip:#6cb6ff; }
.where { font-size:.78rem; }
.where a { color:#8fb8e0; }
.page-head { position:sticky; top:0; z-index:10; background:var(--bg); display:flex;
  justify-content:space-between; align-items:center; gap:1rem 2rem; flex-wrap:wrap;
  padding:.6em 0 .7em; margin-top:-.6em; border-bottom:1px solid var(--line); }
.page-head nav.pages { flex:0 0 100%; display:flex; align-items:center; gap:1.3rem; font-size:.8rem;
  font-weight:600; letter-spacing:.02em; }
nav.pages a { color:var(--link); text-decoration:none; }
nav.pages a:hover { text-decoration:underline; }
nav.pages .here { color:var(--fg); border-bottom:2px solid #ffc857; padding-bottom:.1em; }
nav.pages .bar { width:1px; height:1em; background:var(--line); }
.page-head h1 { margin:0; border:0; padding:0; font-size:1.5rem; }
.page-head h1 a { color:var(--fg); text-decoration:none; }
.page-head h1 a:hover { text-decoration:underline; }
.page-head .key { font-size:.8rem; font-weight:600; color:var(--muted); border:1px solid var(--line);
  border-radius:.4em; padding:0 .4em; vertical-align:middle; }
.page-head .sep { color:var(--muted); font-weight:400; margin:0 .2em; }
.page-head .status { text-align:right; font-size:.85rem; line-height:1.7; }
.page-head + .panel { margin-top:1rem; }
.freshness { white-space:nowrap; }
.freshness .dot { display:inline-block; width:.6rem; height:.6rem; border-radius:50%; background:currentColor; }
.freshness.live { color:${GREEN}; }
.freshness.live .word { font-weight:600; }
.freshness.down { color:#ff8a80; font-weight:600; }
.freshness .clock { display:inline-block; font:700 1rem/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  letter-spacing:.08em; font-variant-numeric:tabular-nums; padding:.25em .5em; margin-left:.3em;
  background:#050607; border:1px solid var(--line); border-radius:4px;
  box-shadow:inset 0 1px 3px rgba(0,0,0,.8); vertical-align:middle; }
.freshness.live .clock { color:#ffc857; text-shadow:0 0 6px rgba(255,200,87,.55); }
.freshness.down .clock, .clock.unreached { color:#ff8a80; text-shadow:0 0 6px rgba(255,138,128,.55); }
.clock .colon { opacity:.6; }
@keyframes pulse { from { box-shadow:0 0 0 0 rgba(126,231,135,.8); } to { box-shadow:0 0 0 .55rem rgba(126,231,135,0); } }
.freshness.live .dot.pulse { animation:pulse 1s ease-out; }
@keyframes fill-word { from { background-position:100% 0; } to { background-position:0 0; } }
.freshness.live .word { color:transparent; -webkit-background-clip:text; background-clip:text;
  background-image:linear-gradient(90deg, ${GREEN} 50%, #3f7a45 50%); background-size:200% 100%;
  background-position:100% 0; }
.freshness.live .word.filling { animation:fill-word 5s linear forwards; }
@media (prefers-reduced-motion: reduce) { .freshness.live .word { color:${GREEN}; background:none; } }
.project-head { align-items:flex-start; }
.project-head .title { display:flex; align-items:center; gap:1.4rem; flex-wrap:wrap; }
.project-head p { margin:0; max-width:none; }
.figures.mini { margin:0; gap:1.2rem; }
.figures.mini .figure { display:flex; align-items:baseline; gap:.3em; font-size:.85rem; }
.figures.mini .figure-number { font-size:1.4rem; display:inline; }
.small { font-size:.8rem; }
.all-link { margin-top:.8em; }
.page-head .status form.search { margin:.4em 0 0; justify-content:flex-end; }
.page-head .status form.search input { width:20rem; }
.freshness.asof .clock { color:#ffc857; text-shadow:0 0 6px rgba(255,200,87,.55); }
.page-head + .two .panel { margin-top:1rem; }
.two { display:grid; grid-template-columns:repeat(auto-fit,minmax(36rem,1fr)); gap:0 1.2rem; align-items:start; }
.two .panel { min-width:0; overflow-x:auto; }
.two td:first-child { white-space:nowrap; }
.slice-columns td:last-child, .slice-columns th,
.epic-columns td:last-child, .epic-columns th { white-space:nowrap; }
.page-head .title.controlled { display:flex; align-items:center; gap:.7rem; }
.pager { display:inline-flex; align-items:center; height:2.1rem; border:1px solid var(--line);
  border-radius:8px; background:var(--tint); }
.pager > * { height:100%; }
.step { display:inline-flex; align-items:center; justify-content:center; width:2.1rem; height:100%;
  color:var(--muted); text-decoration:none; font-size:1.1rem; line-height:1; }
.step.prev { border-right:1px solid var(--line); border-radius:8px 0 0 8px; }
.step.next { border-left:1px solid var(--line); border-radius:0 8px 8px 0; }
a.step:hover { background:#1d222a; color:var(--fg); }
.step.off { opacity:.35; cursor:default; }
.picker { position:relative; }
.picker summary { list-style:none; cursor:pointer; display:inline-flex; align-items:center; gap:.5em;
  margin:0; height:100%; box-sizing:border-box; font-size:1.05rem; font-weight:700; padding:0 .8em; }
.picker summary::-webkit-details-marker { display:none; }
.picker summary:hover, .picker[open] summary { background:#1d222a; }
.picker .caret { font-size:.7rem; color:var(--muted); }
.picker[open] .caret { transform:rotate(180deg); }
.pick-list { position:absolute; top:calc(100% + .4rem); left:50%; transform:translateX(-50%); z-index:20;
  width:46rem; max-width:90vw; max-height:70vh; overflow:auto; background:#11151a;
  border:1px solid var(--line); border-radius:8px; box-shadow:0 12px 32px rgba(0,0,0,.6); padding:.3rem; }
.pick { display:grid; grid-template-columns:4.5rem 1fr auto 6.5rem; align-items:center; gap:.8rem;
  padding:.4em .7em; border-radius:6px; color:var(--fg); text-decoration:none; font-size:.9rem; }
.pick:hover { background:#1d222a; }
.pick.current { background:#173554; box-shadow:inset 3px 0 0 #6cb6ff; }
.pick-num { font-weight:700; color:var(--link); white-space:nowrap; }
.pick .mark { justify-self:start; }
.meter.mini { width:6.5rem; height:1rem; margin-right:0; }
.meter.mini .pct { font-size:.7rem; }
td.kind-cell, td.status-cell { text-align:center; vertical-align:middle; }
.kind-pill, .status-pill { display:inline-flex; align-items:center; justify-content:center; gap:.35em;
  width:5.6rem; padding:.12em 0; border-radius:999px; font-size:.8rem; font-weight:600; border:1px solid; }
.table-scroll .kind-pill, .table-scroll .status-pill { width:auto; padding:.1em .45em; gap:.25em; }
.table-scroll td.kind-cell, .table-scroll td.status-cell { padding-left:.3em; padding-right:.3em; }
.kind-pill .sym { font-size:.7rem; }
.status-pill .sym { font-size:.85rem; }
.k-feature { color:#6cb6ff; background:rgba(108,182,255,.12); border-color:rgba(108,182,255,.45); }
.k-defect { color:#ff8a80; background:rgba(255,138,128,.12); border-color:rgba(255,138,128,.45); }
.k-task { color:#c9a5ff; background:rgba(201,165,255,.12); border-color:rgba(201,165,255,.45); }
.s-done { color:${GREEN}; background:rgba(126,231,135,.12); border-color:rgba(126,231,135,.45); }
.s-started { color:#ffc857; background:rgba(255,200,87,.12); border-color:rgba(255,200,87,.5); }
.s-open { color:#b4bfcc; background:rgba(180,191,204,.08); border-color:rgba(180,191,204,.35); }
tr[class^="row-"] td:first-child { border-left:4px solid var(--rowc); }
.table-scroll tr[class^="row-"] td:first-child { border-left:1px solid #5a6678; box-shadow:inset 4px 0 0 var(--rowc); }
tr.row-done { --rowc:${GREEN}; } tr.row-started { --rowc:#ffc857; }
tr.row-open { --rowc:#5a6678; }
.subject { display:flex; align-items:center; justify-content:space-between; gap:1rem 2rem; flex-wrap:wrap;
  margin:.9rem 0 .2rem; }
.subject-title { margin:0; font-size:1.35rem; }
.subject-title .id { color:var(--muted); font-weight:400; }
.page-head .where { color:var(--muted); font-size:.95rem; }
.page-head .where a { color:var(--link); }
.tiles { display:flex; gap:.8rem; flex-wrap:wrap; margin:.6rem 0 0; }
.tile { background:var(--tint); border:1px solid var(--line); border-radius:8px;
  padding:.45rem .9rem; min-width:8.5rem; }
.tile .figure-number { font-size:1.5rem; font-weight:700; }
.tile .muted { display:block; font-size:.8rem; }
.subject-state { display:flex; align-items:center; gap:.7rem; }
.subject-state .meter { width:10rem; height:1.35rem; margin-right:0; }
.subject-state .pct { font-size:.85rem; }
.subject-state .count-of { font-size:.85rem; margin-left:0; }
.two table.live td:nth-child(2) { white-space:nowrap; }
.session.handoff { border-left-color:#b4bfcc; margin:.4em 0; }
.session.handoff .session-head { background:#1f2530; }
.session-head .clock { display:inline-block; font:700 .95rem/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  letter-spacing:.08em; padding:.2em .45em; background:#050607; border:1px solid var(--line); border-radius:4px;
  color:#ffc857; text-shadow:0 0 6px rgba(255,200,87,.55); }
.session-head .clock .colon { opacity:.6; }
.handoff-body { padding:.2em .9em .6em; }
.handoff-body h3, .handoff-body summary { margin:.6em 0 .2em; font-size:.75rem; text-transform:uppercase;
  letter-spacing:.06em; color:var(--link); }
.handoff-body ul { margin:.2em 0; padding-left:1.2em; }
table.open tr.group td { background:#1d222a; font-weight:600; border-top:2px solid var(--line); padding-top:.45em; }
td.progress { white-space:nowrap; text-align:left; }
.meter { position:relative; display:inline-block; vertical-align:middle; overflow:hidden; width:7rem; height:1.15rem;
  border-radius:999px; margin-right:.5em; background:rgba(255,255,255,.06); border:1px solid rgba(126,231,135,.35);
  box-shadow:inset 0 1px 2px rgba(0,0,0,.6); }
.meter-fill { position:absolute; inset:0 auto 0 0; border-radius:999px; box-shadow:inset 0 1px 0 rgba(255,255,255,.25); }
.meter .pct { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  font-size:.75rem; font-weight:700; color:#f2f5f8; text-shadow:0 1px 2px rgba(0,0,0,.9); letter-spacing:.02em;
  font-variant-numeric:tabular-nums; }
.meter.l1 { border-color:rgba(126,231,135,.18); } .meter.l1 .meter-fill { background:linear-gradient(180deg,#26352b,#1d2a21); }
.meter.l2 { border-color:rgba(126,231,135,.3); } .meter.l2 .meter-fill { background:linear-gradient(180deg,#244a2e,#1b3a24); }
.meter.l3 { border-color:rgba(126,231,135,.5); } .meter.l3 .meter-fill { background:linear-gradient(180deg,#1f6031,#174d26); }
.meter.l4 { border-color:#7ee787; } .meter.l4 .meter-fill { background:linear-gradient(180deg,#176230,#124f25);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.25), 0 0 10px rgba(126,231,135,.55); }
.count-of { font-size:.78rem; color:var(--muted); margin-left:.35em; vertical-align:middle; font-variant-numeric:tabular-nums; }
.tg { display:flex; align-items:center; justify-content:flex-end; gap:.5em; margin-top:.35em; white-space:nowrap; }
.tg code { font-size:.85em; }
.tg-mark { display:inline-flex; align-items:center; gap:.3em; position:relative; overflow:hidden; }
.plane { width:1.05em; height:1.05em; fill:currentColor; }
.switch { position:relative; width:2.3rem; height:1.25rem; border-radius:1rem; padding:0; cursor:pointer;
  background:#1d222a; border:1px solid var(--line); transition:background .2s, border-color .2s; }
.switch .knob { position:absolute; top:.12rem; left:.15rem; width:.9rem; height:.9rem; border-radius:50%;
  background:var(--muted); transition:left .2s, background .2s; }
.switch.on { background:#173554; border-color:var(--link); }
.switch.on .knob { left:1.2rem; background:var(--link); }
.switch:hover { filter:brightness(1.25); }
@keyframes drift { from { background-position:0% 0; } to { background-position:-200% 0; } }
th.sortable { cursor:pointer; user-select:none; }
th.sortable:hover { color:var(--link); }
th.sortable .arrow { margin-left:.25em; color:#5a6678; font-size:.8em; }
th.sortable:hover .arrow { color:var(--link); }
th.sorted { color:var(--link); background:#1d2a3a; }
th.sorted .arrow { color:var(--link); }
.tg-mark.blue { background:linear-gradient(90deg, #0f2236 0%, #1b3f63 25%, #0f2236 50%, #1b3f63 75%, #0f2236 100%);
  background-size:200% 100%; animation:drift 8s linear infinite; }
@media (prefers-reduced-motion: reduce) { .tg-mark.blue { animation:none; background:#13293f; } }
.q-open { font:inherit; color:#ffc857; font-weight:600; background:none; border:1px solid transparent;
  border-radius:6px; padding:.05em .45em; cursor:pointer; }
.q-open:hover, .q-open:focus-visible { background:#3a2f12; border-color:#ffc857; outline:none; }
dialog.q-dialog { background:#0f1216; color:var(--fg); border:1px solid #ffc857; border-radius:10px; padding:0;
  width:min(44rem, 92vw); transition:border-color .4s, background-color .4s; }
dialog.q-dialog::backdrop { background:rgba(0,0,0,.6); }
.q-dialog header { display:flex; justify-content:space-between; align-items:baseline; gap:1em; padding:.7em 1em;
  border-bottom:1px solid var(--line); }
.q-dialog .q-body { padding:.8em 1em; }
.q-dialog .q-text { margin:0 0 1em; max-width:52rem; }
.q-dialog .q-text > div { white-space:pre-wrap; min-height:1.5em; }
.q-dialog .q-foot { font-size:.85rem; margin-top:.6em; }
.q-dialog .q-close { background:none; border:0; color:var(--muted); font-size:1.3rem; cursor:pointer; }
.q-dialog .q-outcome { color:${GREEN}; font-weight:600; }
.q-choice { display:block; width:100%; text-align:left; font:inherit; color:var(--fg); background:#11151a;
  border:1px solid var(--line); border-radius:8px; padding:.45em .7em; margin:.55em 0; cursor:pointer; white-space:pre-wrap;
  transition:opacity .4s, color .4s, border-color .4s; }
.q-choice:hover:not(:disabled) { background:#1b2129; border-color:#8a96a8; }
.q-choice:disabled { cursor:default; }
.q-choice.chosen { background:#3a2f12; border-color:#ffc857; color:#ffc857; box-shadow:0 0 0 1px #ffc857 inset; }
.q-choice.q-all { margin-top:1em; border:1px dashed #ffc857; background:#211b0c; color:#ffe2a0; font-weight:600; }
.q-choice.q-all::before { content:"★ "; color:#ffc857; }
.q-choice.q-all:hover { background:#2e2611; }
.q-countdown { height:3px; border-radius:0 0 9px 9px; background:${GREEN}; transform-origin:left; transform:scaleX(1); opacity:.7; }
.q-countdown.run { transition:transform ${CLOSE_DELAY_MS}ms linear; transform:scaleX(0); }
dialog.q-dialog.closing { animation:q-close ${CLOSE_FADE_MS}ms ease-in forwards; }
dialog.q-dialog.closing::backdrop { animation:q-fade ${CLOSE_FADE_MS}ms ease-in forwards; }
@keyframes q-close { to { opacity:0; transform:scale(.97) translateY(6px); } }
@keyframes q-fade { to { opacity:0; } }
dialog.q-dialog.stale { border-color:#5a6678; background:#0d0f12; }
.q-dialog.stale header strong { color:var(--muted); }
.q-dialog.stale .q-choice { opacity:.4; border-style:solid; }
.q-dialog.stale .q-choice.q-all { border-color:#5a6678; color:var(--muted); background:#11151a; }
.q-dialog.stale .q-choice.q-all::before { color:var(--muted); }
.q-dialog.stale .q-choice.clicked { opacity:.7; text-decoration:line-through; text-decoration-color:#8a96a8; }
.q-stale { display:none; gap:.7em; align-items:flex-start; background:#1a1e24; border:1px solid #5a6678;
  border-radius:8px; padding:.6em .8em; margin:0 0 1em; }
.q-dialog.stale .q-stale { display:flex; }
.q-stale-icon { font-size:1.1rem; line-height:1.3; color:var(--muted); }
.q-stale strong { display:block; }
@media (prefers-reduced-motion: reduce) {
  dialog.q-dialog, .q-choice { transition:none; }
  .q-countdown { display:none; }
  dialog.q-dialog.closing, dialog.q-dialog.closing::backdrop { animation:none; }
}
${TIMELINE_STYLES}
.projects td { vertical-align:middle; }
.projects .figures.mini { margin:0; }
table.wt .folder { font-weight:600; }
table.wt .acts { white-space:nowrap; text-align:right; }
table.wt .why, table.wt .start { display:block; margin-top:.35em; white-space:normal; text-align:left; }
table.wt .acts > button { margin-left:.4em; }
table.wt button[disabled], .new-wt [disabled] { opacity:.45; }
table.wt button.remove, dialog.ask button.remove { background:transparent; border-color:#ff7b72; color:#ff7b72; }
.new-wt { display:flex; gap:.6em; align-items:center; flex-wrap:wrap; margin:.4em 0 .6em; }
.new-wt input { background:var(--bg); color:var(--fg); border:1px solid var(--line); border-radius:4px; padding:.3em .6em; font:inherit; width:14rem; }
[data-wt-place="make"] .why { display:block; margin-top:.35em; }
dialog.ask { background:#0f1216; color:var(--fg); border:1px solid #ffc857; border-radius:10px; padding:0;
  max-width:44rem; white-space:normal; text-align:left; }
dialog.ask::backdrop { background:rgba(0,0,0,.6); }
.ask > header { padding:.7em 1em; border-bottom:1px solid var(--line); font-weight:600; }
.ask > div { padding:.8em 1em; }
.ask ul { margin:.4em 0 1em 1.2em; padding:0; }
#wt-said pre.steps { white-space:pre-wrap; background:var(--tint); padding:.5em .8em; border-radius:4px; max-width:72rem; }
${PAGES_AND_API_STYLES}
${HELP_STYLES}
`);

export type PageParts = {
	readonly title: string;
	readonly main: Html;
	// What the page carries outside its content, such as its self-update.
	readonly beforeMain?: Html;
	// The class of the main element, such as "wide".
	readonly mainClass?: string;
};

// The frame every page is put in: one document, with its styles inline and
// nothing loaded from another host.
export function framedPage({
	title,
	main,
	beforeMain = html``,
	mainClass,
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
${mainClass === undefined ? html`<main>` : html`<main class="${mainClass}">`}
${main}
</main>
</body>
</html>
`;
}
