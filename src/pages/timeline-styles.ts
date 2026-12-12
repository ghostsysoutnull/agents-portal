// The speedometer of the panel: how fast the project spends. The human agreed
// its look on a sample, docs/design/samples/activity-speedometer-look.html. It
// adds no motion of its own: its trace flows left with the lanes.
const SPEEDOMETER_STYLES = `
.sp-now { margin-left:auto; white-space:nowrap; }
.sp-now strong { font-size:1.3rem; font-weight:650; letter-spacing:.01em; }
.sp-now .sp-out { font-size:1rem; font-weight:600; color:var(--fg); }
.sp-now .sp-sep { margin:0 .7em; color:var(--line); }
.tl-row.sp-row { margin:.15rem 0 .35rem; }
.tl-row.sp-row .tl-plot { height:30px; }
.sp-trace { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.sp-trace .sp-area { fill:var(--fg); opacity:.13; }
.sp-trace .sp-line { fill:none; stroke:var(--fg); stroke-width:2; stroke-linejoin:round;
  vector-effect:non-scaling-stroke; opacity:.9; }
.sp-trace .sp-hit { fill:transparent; }
.sp-trace .sp-hit:hover { fill:var(--fg); opacity:.12; }
.sp-row .tl-label { line-height:1.2; }
.sp-peak { display:block; font-size:.7rem; font-variant-numeric:tabular-nums; }
.sp-base { position:absolute; left:0; right:0; bottom:0; height:1px; background:var(--line); opacity:.5; }
.sp-figure { font-size:.85rem; font-weight:600; white-space:nowrap; font-variant-numeric:tabular-nums; }
.tl-who .sp-rate { margin-left:auto; padding-left:1.2em; font-size:.8rem; white-space:nowrap;
  font-variant-numeric:tabular-nums; min-width:6.6rem; text-align:right; }
.tl-who .tl-held + .sp-rate, .tl-who .tl-waits + .sp-rate { margin-left:0; }
.tl-who .sp-rate strong { color:var(--fg); font-weight:600; }
.tl-who .sp-rate.sp-none strong { color:var(--muted); font-weight:400; }
.sp-swatch { display:inline-block; width:1.6em; height:.75em; margin-right:.35em; vertical-align:baseline;
  border-bottom:2px solid var(--fg); background:linear-gradient(to top, #f2f5f822, #f2f5f822); }
`;

// The page of all projects: each project's colour, the project's block in the
// panel "Timeline", a project's band at the left of a row of "Waiting for
// you" and of "Work", and its tint behind a line of "Feed". The human agreed its look on a sample,
// docs/design/samples/all-projects-activity-look.html. A project's colour is
// --proj: the first project created has --proj-1, and the seventh --proj-1
// again.
const ALL_PROJECTS_STYLES = `
:root { --proj-1:#ff8fc7; --proj-2:#56d4e8; --proj-3:#ffa45c; --proj-4:#b8e05a; --proj-5:#8fa8ff; --proj-6:#e6c9a0; }
.pkey { background:var(--proj); color:#0b0d10; font-weight:700; font-size:.78rem; letter-spacing:.03em;
  border-radius:.35em; padding:.08em .5em; }
a.pname { color:var(--proj); font-weight:650; white-space:nowrap; }
.tl-group { margin:1.1rem -.7rem 0; padding:0 .7rem .2rem calc(.7rem - 6px); border-left:6px solid var(--proj);
  border-radius:.5em; background:color-mix(in srgb, var(--proj) 8%, transparent); }
.tl-project { display:flex; gap:.6em; align-items:baseline; padding:.5rem 0 .45rem; }
.tl-project a.pname { font-size:1.15rem; }
.tl-project .pkey { font-size:.85rem; }
.tl-project .live { font-size:.85rem; }
.tl-project .sp-rate { margin-left:auto; font-size:.85rem; white-space:nowrap; }
.tl-project .sp-rate strong { color:var(--fg); font-weight:600; font-size:1rem; }
.tl-project .sp-rate.sp-none strong { color:var(--muted); font-weight:400; }
.tl-group .tl-lane { border-top-color:color-mix(in srgb, var(--proj) 35%, transparent); }
td.proj { white-space:nowrap; }
table:not(.feed) td.proj { box-shadow:inset 5px 0 0 var(--proj); padding-left:.9em; }
table.feed tbody tr[style] { background:color-mix(in srgb, var(--proj) 7%, transparent); }
.waits td { vertical-align:baseline; }
.waits .tl-waits { white-space:nowrap; }
.waits .q-open { color:var(--link); text-decoration:underline; padding-left:0; margin-left:0; }
.panel.waiting { border-color:#ffc85788; }
.panel.waiting h2 { color:#ffc857; }
`;

// The panel "Timeline" of the Activity page: its look and its motion, as the
// human agreed them on a sample, docs/design/samples/activity-timeline-look.html.
export const TIMELINE_STYLES = `
.tl-top { display:flex; justify-content:space-between; align-items:baseline; gap:1rem; flex-wrap:wrap;
  font-size:.85rem; margin:.2em 0 .5em; }
.tl-windows a, .tl-windows strong { display:inline-block; padding:.05em .6em; border:1px solid var(--line);
  margin-left:-1px; }
.tl-windows strong { background:#1b3f63; color:var(--fg); }
.tl-switch { margin-left:1.6em; }
.tl-windows :first-child { border-radius:.6em 0 0 .6em; margin-left:.4em; }
.tl-windows :last-child { border-radius:0 .6em .6em 0; }
.tl-row { display:grid; grid-template-columns:8.5rem minmax(0,1fr) 6.5rem; column-gap:.7rem; align-items:center; }
.tl-label { text-align:right; white-space:nowrap; font-size:.8rem; }
.tl-last { font-size:.8rem; white-space:nowrap; font-variant-numeric:tabular-nums; }
.tl-plot { position:relative; height:18px; overflow:hidden; }
.tl-plot::after { content:""; position:absolute; top:0; bottom:0; right:0; width:2px; background:var(--fg);
  animation:tl-now 5s ease-out forwards; }
@keyframes tl-now { from { box-shadow:0 0 10px 2px #fff; opacity:1; } to { box-shadow:0 0 0 0 #fff; opacity:.55; } }
.tl-row.tl-axis .tl-plot::after { display:none; }
.tl-row.tl-events .tl-plot { height:20px; }
.tl-row.tl-axis .tl-plot { height:18px; }
.tl-drift { position:absolute; inset:0; animation:tl-drift 5s linear forwards; }
@keyframes tl-drift { to { transform:translateX(calc(-1 * var(--tl-step))); } }
.tl-flow { position:absolute; top:4px; bottom:4px; opacity:.55;
  background-image:linear-gradient(90deg, transparent 0 35%, currentColor 100%); background-size:25px 100%;
  -webkit-mask-image:linear-gradient(90deg, transparent, #000 85%); mask-image:linear-gradient(90deg, transparent, #000 85%);
  animation:tl-flow 1s linear infinite; }
@keyframes tl-flow { to { background-position-x:25px; } }
.tl-head { position:absolute; right:5px; top:50%; width:8px; height:8px; margin-top:-4px; border-radius:50%;
  border:1px solid currentColor; opacity:.45; }
.tl-head.tl-reporting { background:currentColor; opacity:1; animation:tl-beat 1.25s ease-out infinite; }
@keyframes tl-beat { from { box-shadow:0 0 0 0 currentColor; } to { box-shadow:0 0 0 9px transparent; } }
.tl-pulse { display:inline-block; width:.6em; height:.6em; border-radius:50%; border:1px solid var(--muted);
  align-self:center; flex:none; margin:0 .3em 0 .3em; }
.tl-pulse.tl-reporting { border-color:#7ee787; background:#7ee787; color:#7ee787; animation:tl-beat 1.25s ease-out infinite; }
.tl-cell.tl-new { animation:tl-flash 2.5s ease-out; transform-origin:center; }
@keyframes tl-flash { from { transform:scaleY(1.5); filter:brightness(2.2); box-shadow:0 0 12px 3px currentColor; }
  to { transform:scaleY(1); filter:none; box-shadow:none; } }
.tl-ev.tl-new { animation:tl-pop 2.5s ease-out; }
@keyframes tl-pop { from { transform:translateX(-50%) scale(3); filter:brightness(2); } 35% { transform:translateX(-50%) scale(1); }
  to { transform:translateX(-50%) scale(1); filter:none; } }
.tl-tick { position:absolute; top:0; bottom:0; width:1px; background:var(--line); opacity:.35; }
.tl-time { position:absolute; top:0; transform:translateX(-50%); white-space:nowrap; font:.72rem/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  color:var(--muted); }
.tl-bar { position:absolute; top:4px; bottom:4px; border-radius:3px; background:currentColor; opacity:.2; }
.tl-cell { position:absolute; top:1px; bottom:1px; background:currentColor; border-radius:1px; }
.tl-model { position:absolute; top:0; left:0; z-index:1; white-space:nowrap; cursor:default; color:var(--fg);
  font:.72rem/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; letter-spacing:.02em;
  text-shadow:0 0 2px #0f1216, 0 0 3px #0f1216, 0 0 5px #0f1216, 0 0 7px #0f1216;
  animation:tl-sway var(--tl-sway) ease-in-out infinite alternate; }
.tl-model .tl-also { opacity:.7; }
.tl-model.tl-over { animation:none; opacity:.7; left:4px; }
@keyframes tl-sway { from { left:4px; transform:translateX(0); } to { left:calc(100% - 20px); transform:translateX(-100%); } }
.tl-ev { position:absolute; top:1px; transform:translateX(-50%); font-size:.85rem; line-height:18px; cursor:default;
  text-shadow:0 0 3px #0f1216, 0 0 3px #0f1216; }
.tl-wait { position:absolute; top:2px; bottom:2px; border-radius:3px; background:#ffc857; opacity:.22; }
.tl-wait.tl-open { opacity:.4; background:repeating-linear-gradient(90deg, #ffc857 0 6px, #ffc85799 6px 12px);
  background-size:24px 100%; animation:tl-flow 1.2s linear infinite reverse; }
.tl-ev.tl-q { font-weight:700; color:#ffc857; }
.tl-waits { color:#ffc857; font-weight:600; }
.tl-ev.tl-up { top:-4px; }
.tl-ev.tl-down { top:6px; }
.teal, .tl-ev.teal { color:#5fd4c4; }
.tl-ho-text { color:#5fd4c4; }
.tl-ev.tl-hoev { font-weight:700; font-size:1rem; }
.tl-lane { border-top:1px solid #2a323d; padding:.45rem 0 .5rem; }
.tl-lane.tl-quiet .tl-who strong { color:var(--muted); }
.tl-who { display:flex; gap:.5em; align-items:baseline; margin-bottom:.15rem; white-space:nowrap; overflow:hidden; }
.tl-who .tl-title { overflow:hidden; text-overflow:ellipsis; }
.tl-who .tl-held { margin-left:auto; padding-left:1em; font-size:.8rem; }
.tl-who .tl-waits { padding-left:1em; font-size:.8rem; }
.tl-who .tl-you { margin-left:auto; padding-left:1em; min-width:9.5em; text-align:right; font-size:.8rem; flex:none; }
.tl-who .tl-ctx { min-width:4.8em; text-align:center; font-size:.75rem; flex:none; }
.tl-who .tl-you ~ .tl-held { margin-left:0; padding-left:0; min-width:9em; text-align:right; flex:none; }
.tl-who .tl-you ~ .sp-rate { margin-left:0; }
.you { color:var(--muted); background:rgba(242,245,248,.09); border-radius:.35em; padding:.05em .5em; }
.you b { font-weight:600; font-variant-numeric:tabular-nums; }
.ctx { font-variant-numeric:tabular-nums; }
.session-figures .you b { font-size:1rem; }
.tl-legend { border-top:1px solid #2a323d; padding-top:.55rem; font-size:.8rem; display:flex; gap:.3em 1.3em; flex-wrap:wrap; }
.tl-legend .tl-swatch { display:inline-block; width:1.6em; height:.75em; vertical-align:baseline; position:relative;
  margin-right:.35em; }
.tl-legend .tl-swatch i { position:absolute; inset:0; }
.tl-lane.tl-quiet .tl-who strong a { color:inherit; }
@media (prefers-reduced-motion: reduce) {
  .tl-drift, .tl-plot::after, .tl-flow, .tl-head.tl-reporting, .tl-pulse.tl-reporting, .tl-cell.tl-new, .tl-ev.tl-new,
  .tl-model, .tl-wait.tl-open { animation:none; }
}
${SPEEDOMETER_STYLES}${ALL_PROJECTS_STYLES}`;
