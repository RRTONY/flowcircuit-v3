// One API instance per server process (per Netlify function instance), connected to Postgres.
import { Db, postgresBackend } from './db';
import { createApi } from './api';

let instance: Promise<ReturnType<typeof createApi>> | null = null;

export function getApi() {
  instance ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const db = new Db(await postgresBackend(url), process.env.FC_SCHEMA || 'fc3');
    return createApi({ db, adminKey: process.env.ADMIN_KEY || undefined });
  })().catch((e) => { instance = null; throw e; });
  return instance;
}
