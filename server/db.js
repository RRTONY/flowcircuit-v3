import Database from 'better-sqlite3';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS people(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, owner_token TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL DEFAULT 'explorer', trial_started TEXT, humor INTEGER NOT NULL DEFAULT 0,
  terms_accepted TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assessments(
  id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  depth TEXT NOT NULL, imported INTEGER NOT NULL DEFAULT 0, window_days INTEGER NOT NULL DEFAULT 90,
  instinct_json TEXT, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS quick_picks(
  assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  q INTEGER NOT NULL, first_role TEXT NOT NULL, second_role TEXT NOT NULL, PRIMARY KEY(assessment_id,q));
CREATE TABLE IF NOT EXISTS responses(
  assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL, value INTEGER, PRIMARY KEY(assessment_id,item_id));
-- Reviewer side. Nothing here carries reviewer identity. review_links.subject_id is the subject only.
CREATE TABLE IF NOT EXISTS review_links(
  id INTEGER PRIMARY KEY, subject_id INTEGER UNIQUE NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY, link_id INTEGER NOT NULL REFERENCES review_links(id) ON DELETE CASCADE,
  relationship_tag TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS review_responses(
  review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL, value INTEGER, PRIMARY KEY(review_id,item_id));
CREATE TABLE IF NOT EXISTS review_notes(
  review_id INTEGER PRIMARY KEY REFERENCES reviews(id) ON DELETE CASCADE, note TEXT NOT NULL, signed_name TEXT);
-- Duplicate guard: hash of a browser nonce per link. No review_id, so it cannot be joined to answers.
CREATE TABLE IF NOT EXISTS submission_guard(
  link_id INTEGER NOT NULL REFERENCES review_links(id) ON DELETE CASCADE, nonce_hash TEXT NOT NULL,
  PRIMARY KEY(link_id,nonce_hash));
-- Reciprocity credit: the event only. No subject, no link, no review reference.
CREATE TABLE IF NOT EXISTS reviewer_followups(email TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS circles(
  id INTEGER PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  join_code TEXT UNIQUE NOT NULL, parent_id INTEGER REFERENCES circles(id) ON DELETE SET NULL,
  owner_id INTEGER NOT NULL REFERENCES people(id), created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS circle_members(
  circle_id INTEGER NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL DEFAULT 'hidden', joined TEXT NOT NULL, PRIMARY KEY(circle_id,person_id));
CREATE TABLE IF NOT EXISTS collective_ratings(
  circle_id INTEGER NOT NULL REFERENCES circles(id) ON DELETE CASCADE, rater_id INTEGER NOT NULL,
  item_id TEXT NOT NULL, value INTEGER, PRIMARY KEY(circle_id,rater_id,item_id));
CREATE TABLE IF NOT EXISTS handoff_ratings(
  circle_id INTEGER NOT NULL REFERENCES circles(id) ON DELETE CASCADE, rater_id INTEGER NOT NULL,
  interface TEXT NOT NULL, item_no INTEGER NOT NULL, value INTEGER, PRIMARY KEY(circle_id,rater_id,interface,item_no));
CREATE TABLE IF NOT EXISTS pulses(
  id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  month TEXT NOT NULL, values_json TEXT NOT NULL, UNIQUE(person_id,month));
`;

export function openDb(path = ':memory:') {
  const db = new Database(path);
  if (path !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Additive migrations for databases created by earlier builds.
  const cols = db.prepare('PRAGMA table_info(people)').all().map((c) => c.name);
  if (!cols.includes('edition')) db.exec("ALTER TABLE people ADD COLUMN edition TEXT NOT NULL DEFAULT 'corporate'");
  return db;
}
