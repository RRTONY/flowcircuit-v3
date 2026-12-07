// Runs the API + front end locally on PGlite for the robots:  npm run robot:local  (then in another shell)
//   BASE_URL=http://127.0.0.1:4031 ADMIN_KEY=cohort python3 test/robot/cohort.py --live
import { startServer } from './server';
const s = await startServer({ port: Number(process.env.PORT || 4031), adminKey: process.env.ADMIN_KEY || 'cohort' });
console.log(`FlowCircuit (PGlite) on ${s.base}`);
