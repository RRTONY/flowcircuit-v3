import { createApp } from './app.js';
const port = Number(process.env.PORT ?? 3000);
const app = createApp({ dbPath: process.env.DB_PATH ?? './flowcircuit.db' });
app.listen(port, () => console.log(`FlowCircuit listening on ${port}, base ${process.env.BASE_PATH ?? '/flow-circuit'}`));
