// Sample data for the "see a sample first" path. Same shape as the API. Clearly labelled as a sample on screen.
export const SAMPLE_ME = {
  sample: true,
  person: { name: 'Sam Rivera', humor: false, plan: 'trial', access: { ok: true, plan: 'trial', daysLeft: 21 } },
  assessment: { depth: 'deep', created: '2026-11-20', imported: false, retake_due: '2026-12-20' },
  instinct: {
    spark: { share: 30.6, range: [19.4, 41.7] }, amplifier: { share: 25.0, range: [15.3, 34.7] },
    filter: { share: 11.1, range: [3.2, 19.0] }, ground: { share: 8.3, range: [1.0, 15.6] },
    conductor: { share: 25.0, range: [14.6, 35.4] },
  },
  practice: {
    spark: { level: 5.2, range: [4.6, 5.8], band: 'Signature', share: 28.1 },
    amplifier: { level: 4.3, range: [3.6, 5.0], band: 'Strong', share: 23.2 },
    filter: { level: 2.5, range: [1.7, 3.3], band: 'Available', share: 13.5 },
    ground: { level: 3.0, range: [2.2, 3.8], band: 'Reliable', share: 16.2 },
    conductor: { level: 3.5, range: [2.8, 4.2], band: 'Reliable', share: 18.9 },
  },
  matched: { spark: 5.0, amplifier: 4.3, filter: 2.3, ground: 3.0, conductor: 3.3 },
  context: {
    grid: {
      spark: { calm: 5, pressure: 3, early: 6, late: 3 }, amplifier: { calm: 4, pressure: 5, early: 5, late: 4 },
      filter: { calm: 2, pressure: 3, early: 2, late: 3 }, ground: { calm: 3, pressure: 4, early: 2, late: 4 },
      conductor: { calm: 3, pressure: 5, early: 3, late: 4 },
    },
    rises: [{ role: 'conductor', shift: 2 }], falls: [{ role: 'spark', shift: -2 }],
  },
  counter: { answered: 5, needed: 3 },
  link: { token: 'sample' },
  seen: {
    total: 5, ready: true,
    overall: {
      spark: { k: 5, level: 3.7, band: 'Reliable', range: [2.9, 4.5], spread: 0.6, mixed: false },
      amplifier: { k: 5, level: 4.6, band: 'Strong', range: [4.0, 5.2], spread: 0.5, mixed: false },
      filter: { k: 4, level: 2.6, band: 'Available', range: [0.8, 4.4], spread: 1.6, mixed: true },
      ground: { k: 5, level: 4.4, band: 'Strong', range: [3.8, 5.0], spread: 0.5, mixed: false },
      conductor: { k: 5, level: 3.6, band: 'Reliable', range: [2.9, 4.3], spread: 0.6, mixed: false },
    },
    groups: { peer: { n: 3, roles: { spark: { level: 3.9 }, amplifier: { level: 4.8 }, filter: { level: 2.1 }, ground: { level: 4.6 }, conductor: { level: 3.4 } } } },
  },
  notes: [{ note: 'Makes a messy idea sound like something we can actually do.', signed: null }, { note: 'Calls the next step before anyone else does.', signed: 'Priya' }],
  gaps: {
    instinctVsPractice: [{ role: 'conductor', instinctRank: 2, practiceRank: 4, direction: 'less_in_practice' }],
    practiceVsSeen: [
      { role: 'spark', label: 'unlanded', size: 'noticeable', practice: 5.0, seen: 3.7, diff: -1.3, mixedToo: false, confident: true },
      { role: 'ground', label: 'hidden', size: 'noticeable', practice: 3.0, seen: 4.4, diff: 1.4, mixedToo: false, confident: true },
      { role: 'filter', label: 'mixed', size: null, practice: 2.3, seen: 2.6, diff: 0.3, mixedToo: false },
    ],
  },
  history: [{ depth: 'standard', created: '2026-10-21', instinct: { spark: 33, amplifier: 22, filter: 11, ground: 8, conductor: 26 }, practice: { spark: 5.0, amplifier: 3.8, filter: 2.7, ground: 2.6, conductor: 3.4 } }],
  pulses: [
    { month: '2026-09', values: { pulse_spark: 5, pulse_amplifier: 3, pulse_filter: 2, pulse_ground: 2, pulse_conductor: 3, pulse_h1: 3, pulse_h2: 3, pulse_h3: 2 } },
    { month: '2026-10', values: { pulse_spark: 5, pulse_amplifier: 4, pulse_filter: 2, pulse_ground: 3, pulse_conductor: 3, pulse_h1: 4, pulse_h2: 3, pulse_h3: 3 } },
    { month: '2026-11', values: { pulse_spark: 4, pulse_amplifier: 5, pulse_filter: 3, pulse_ground: 4, pulse_conductor: 4, pulse_h1: 4, pulse_h2: 4, pulse_h3: 4 } },
  ],
  circles: [{ name: 'Launch team (sample)', slug: 'sample', type: 'Work team', visibility: 'named', members: 7, ready: true }],
};

export const SAMPLE_CIRCLE = {
  sample: true, name: 'Launch team (sample)', slug: 'sample', type: 'Work team', isOwner: false, members: 7, you: { visibility: 'named' },
  access: { plan: 'trial', daysLeft: 21 }, completed: 7, mapMode: 'named', counted: 5,
  map: {
    spark: { reading: 'Covered', strong: 3, signature: 1, crowded: false },
    amplifier: { reading: 'Thin', strong: 1, signature: 0, crowded: false },
    filter: { reading: 'Missing', strong: 0, signature: 0, crowded: false },
    ground: { reading: 'Covered', strong: 2, signature: 1, crowded: false },
    conductor: { reading: 'Borrowed', strong: 0, signature: 0, crowded: false },
  },
  people: [
    { name: 'Sam Rivera', bands: { spark: 'Signature', amplifier: 'Strong', filter: 'Available', ground: 'Reliable', conductor: 'Reliable' } },
    { name: 'Ada Chen', bands: { spark: 'Strong', amplifier: 'Reliable', filter: 'Available', ground: 'Signature', conductor: 'Reliable' } },
    { name: 'Jo Okafor', bands: { spark: 'Strong', amplifier: 'Available', filter: 'Available', ground: 'Strong', conductor: 'Reliable' } },
    { name: 'Lee Park', bands: { spark: 'Reliable', amplifier: 'Reliable', filter: 'Available', ground: 'Reliable', conductor: 'Reliable' } },
    { name: 'Mo Haddad', bands: { spark: 'Available', amplifier: 'Available', filter: 'Available', ground: 'Reliable', conductor: 'Reliable' } },
  ],
  capacity: { spark: 5.1, amplifier: 3.9, filter: 2.6, ground: 4.7, conductor: 3.6 },
  performed: { raters: 5, byRole: { spark: 4.6, amplifier: 4.4, filter: 2.2, ground: 3.1, conductor: 4.2 } },
  capacityVsPerformed: { spark: 'Healthy', amplifier: 'Borrowed', filter: 'Missing', ground: 'Suppressed', conductor: 'Borrowed' },
  pressure: { n: 4, shift: { spark: -1.2, amplifier: 0.8, filter: 0.3, ground: 1.5, conductor: 1.0 } },
  divergent: 2,
  flicker: { n: 4, swing: 1.8 },
  handoffs: { spark_amplifier: { raters: 5, mean: 4.6, weakest: 4 }, amplifier_filter: { raters: 4, mean: 2.4, weakest: 2 }, filter_ground: { raters: 5, mean: 3.3, weakest: 1 }, conductor: { raters: 2, hidden: true } },
};
