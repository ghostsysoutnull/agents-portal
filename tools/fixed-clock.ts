// Preloaded with `node --import` by tools/time-answers.ts: the portal's clock then
// stands at the moment in FIXED_NOW, so that two portals work out the same answer
// from the same record.
const fixedNow = Temporal.Instant.from(process.env.FIXED_NOW ?? "");
Temporal.Now.instant = () => fixedNow;
