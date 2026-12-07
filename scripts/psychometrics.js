// Usage: DB_PATH=./flowcircuit.db npm run psychometrics   (add --json for the raw numbers)
import { openDb } from '../server/db.js';
import { compute, summarize } from '../server/psychometrics.js';
const db = openDb(process.env.DB_PATH ?? './flowcircuit.db');
const p = compute(db);
if (process.argv.includes('--json')) { for (const r of Object.keys(p.norms)) delete p.norms[r].sorted; console.log(JSON.stringify(p, null, 1)); }
else console.log(summarize(p));
