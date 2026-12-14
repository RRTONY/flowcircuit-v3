// FlowCircuit v3 item bank. DRAFT CONTENT: wording is mine, written to the v3 spec.
// The Quick Read scenarios below must be replaced with the live app's own 12 questions
// before launch so existing results stay comparable.

export const ROLES = ['spark', 'amplifier', 'filter', 'ground', 'conductor'];

export const ROLE_INFO = {
  spark:     { label: 'Spark',     does: 'Generates raw ideas and novel connections.' },
  amplifier: { label: 'Amplifier', does: 'Translates a rough idea into something a group wants to try.' },
  filter:    { label: 'Filter',    does: 'Stress tests ideas and separates signal from noise.' },
  ground:    { label: 'Ground',    does: 'Turns refined plans into shipped work.' },
  conductor: { label: 'Conductor', does: 'Orchestrates handoffs and manages the flow between people.' },
};

export const SCALE = [
  { v: 0, label: 'Never' }, { v: 1, label: 'Rarely' }, { v: 2, label: 'Occasionally' },
  { v: 3, label: 'Sometimes' }, { v: 4, label: 'Often' }, { v: 5, label: 'Very often' },
  { v: 6, label: 'Almost always' },
];

// Each scenario has five options, one per role. The person picks the closest, then the next closest.
export const QUICK = [
  { q: 'A new problem lands on the table. What do you do first?', o: {
    spark: 'Throw out a few wild ideas before anyone narrows it down.',
    amplifier: 'Work out how to explain it so everyone cares.',
    filter: 'Ask what could go wrong with the obvious approach.',
    ground: 'Break it into steps and decide who does what by when.',
    conductor: 'Figure out who needs to be in the room.' } },
  { q: 'A meeting keeps going in circles. You:', o: {
    spark: 'Offer a completely different way to frame the question.',
    amplifier: 'Restate what people said so they can hear each other.',
    filter: 'Point at the assumption nobody has checked.',
    ground: 'Ask what we will have decided by the end of the hour.',
    conductor: 'Notice who has not spoken and bring them in.' } },
  { q: 'A friend shares a half formed idea. You:', o: {
    spark: 'Add three more ideas on top of it.',
    amplifier: 'Tell it back so it sounds clear and exciting.',
    filter: 'Ask the one question that tests whether it holds.',
    ground: 'Ask what the first small step would be.',
    conductor: 'Think of who they should talk to next.' } },
  { q: 'A deadline is getting close. You:', o: {
    spark: 'Look for a shortcut nobody has tried.',
    amplifier: 'Rally people so they feel it is worth it.',
    filter: 'Cut anything that will not hold up under review.',
    ground: 'Lock the plan and keep everyone moving through it.',
    conductor: 'Re-sequence the work so nothing waits on anything.' } },
  { q: 'Someone hands you a plan they made. You:', o: {
    spark: 'Wonder what it would look like if we started over.',
    amplifier: 'Think about how to tell the story of the plan to others.',
    filter: 'Look for the weakest joint first.',
    ground: 'Start on the first item and finish it.',
    conductor: 'Map who depends on whom.' } },
  { q: 'When things go wrong, you are the one who:', o: {
    spark: 'Finds a new angle when the old one dies.',
    amplifier: 'Keeps the team\'s words and spirits steady.',
    filter: 'Finds the cause quickly and says it plainly.',
    ground: 'Keeps working through the plan anyway.',
    conductor: 'Sees which handoff dropped the ball.' } },
  { q: 'You feel most energized when:', o: {
    spark: 'A link between two unrelated things clicks.',
    amplifier: 'A room goes from doubtful to leaning in.',
    filter: 'A shaky plan becomes solid.',
    ground: 'Something real ships.',
    conductor: 'Two people who needed each other finally meet.' } },
  { q: 'People tend to come to you for:', o: {
    spark: 'Fresh ideas.',
    amplifier: 'Help putting an idea into words.',
    filter: 'An honest read on what will not work.',
    ground: 'Getting it done.',
    conductor: 'Knowing who to ask.' } },
  { q: 'You get bored when:', o: {
    spark: 'Everyone agrees there is only one answer.',
    amplifier: 'Nobody is listening to the story yet.',
    filter: 'Nobody is testing anything.',
    ground: 'Plans stay plans and nothing starts.',
    conductor: 'The work sits waiting in a pile.' } },
  { q: 'A new project kicks off. Your first move:', o: {
    spark: 'Sketch what could be possible.',
    amplifier: 'Write the one paragraph that gets people on board.',
    filter: 'List the risks and the unknowns.',
    ground: 'Set owners and dates.',
    conductor: 'Set the order of the work and who hands to whom.' } },
  { q: 'After a big win, you most want to:', o: {
    spark: 'Start the next idea.',
    amplifier: 'Tell the story so others can learn from it.',
    filter: 'Review what nearly went wrong.',
    ground: 'Make it repeatable.',
    conductor: 'Thank the people whose handoffs made it work.' } },
  { q: 'A teammate is stuck. You:', o: {
    spark: 'Suggest an angle they have not considered.',
    amplifier: 'Help them say what they need out loud.',
    filter: 'Help them find what is actually blocking them.',
    ground: 'Help them break it into the next small step.',
    conductor: 'Connect them with someone who has been here.' } },
];

// Graded items. Items 1 to 3 per role come from the v3 spec and are the matched set
// that reviewers also see ("other" is the third person wording). Items 4 to 6 are
// self only and are new draft wording.
export const GRADED = [
  { id: 'spark1', role: 'spark', self: 'I come up with ideas other people say they had not thought of.', other: '{n} comes up with ideas other people say they had not thought of.' },
  { id: 'spark2', role: 'spark', self: 'I connect things from different fields without being asked.', other: '{n} connects things from different fields without being asked.' },
  { id: 'spark3', role: 'spark', self: 'I get restless when a problem has only one accepted answer.', other: '{n} gets restless when a problem has only one accepted answer.' },
  { id: 'spark4', role: 'spark', self: 'I offer a rough idea even when I am not sure it will work.' },
  { id: 'spark5', role: 'spark', self: 'I ask what would happen if we did it the other way around.' },
  { id: 'spark6', role: 'spark', self: 'I notice patterns across things that seem unrelated.' },
  { id: 'amplifier1', role: 'amplifier', self: 'I can explain someone else\'s rough idea so a group wants to try it.', other: '{n} can explain someone else\'s rough idea so a group wants to try it.' },
  { id: 'amplifier2', role: 'amplifier', self: 'I notice which words make a group lean in or pull back.', other: '{n} notices which words make a group lean in or pull back.' },
  { id: 'amplifier3', role: 'amplifier', self: 'I turn a new idea into a story people can repeat.', other: '{n} turns a new idea into a story people can repeat.' },
  { id: 'amplifier4', role: 'amplifier', self: 'I give credit out loud when someone\'s idea is working.' },
  { id: 'amplifier5', role: 'amplifier', self: 'I change how I explain something depending on who is listening.' },
  { id: 'amplifier6', role: 'amplifier', self: 'I make people feel their idea is worth the group\'s time.' },
  { id: 'filter1', role: 'filter', self: 'I spot what could go wrong before others do.', other: '{n} spots what could go wrong before others do.' },
  { id: 'filter2', role: 'filter', self: 'I ask what would have to be true for a plan to work.', other: '{n} asks what would have to be true for a plan to work.' },
  { id: 'filter3', role: 'filter', self: 'I can say a plan has a hole without making the person feel small.', other: '{n} can say a plan has a hole without making the person feel small.' },
  { id: 'filter4', role: 'filter', self: 'I ask for evidence before I agree.' },
  { id: 'filter5', role: 'filter', self: 'I say when something is not ready, even when it is awkward.' },
  { id: 'filter6', role: 'filter', self: 'I separate what we know from what we hope.' },
  { id: 'ground1', role: 'ground', self: 'I finish what I start, even when it gets dull.', other: '{n} finishes what they start, even when it gets dull.' },
  { id: 'ground2', role: 'ground', self: 'I turn a plan into owners, dates and next steps.', other: '{n} turns a plan into owners, dates and next steps.' },
  { id: 'ground3', role: 'ground', self: 'I stay calm when the plan meets reality and breaks.', other: '{n} stays calm when the plan meets reality and breaks.' },
  { id: 'ground4', role: 'ground', self: 'I follow up until the thing is actually done.' },
  { id: 'ground5', role: 'ground', self: 'I keep a list and I keep it current.' },
  { id: 'ground6', role: 'ground', self: 'I do what I said I would do, when I said I would do it.' },
  { id: 'conductor1', role: 'conductor', self: 'I see who needs to talk to whom before they do.', other: '{n} sees who needs to talk to whom before they do.' },
  { id: 'conductor2', role: 'conductor', self: 'I notice when work is stuck between two people.', other: '{n} notices when work is stuck between two people.' },
  { id: 'conductor3', role: 'conductor', self: 'I decide what happens first, second and third when many things compete.', other: '{n} decides what happens first, second and third when many things compete.' },
  { id: 'conductor4', role: 'conductor', self: 'I introduce people when I see they could help each other.' },
  { id: 'conductor5', role: 'conductor', self: 'I make sure a handoff includes the reason, not just the task.' },
  { id: 'conductor6', role: 'conductor', self: 'I check that the person receiving the work has what they need.' },
];

export const MATCHED_IDS = GRADED.filter((g) => g.other).map((g) => g.id);

// Value is the reviewer's relationship to the subject, as the subject would label the group.
export const RELATIONSHIPS = [
  { v: 'manager', label: 'They report to me' },
  { v: 'peer', label: 'We are peers' },
  { v: 'direct_report', label: 'I report to them' },
  { v: 'other_team', label: 'We work on different teams' },
  { v: 'outside', label: 'Outside work (friend, family, partner, community)' },
];
export const GROUP_LABEL = {
  manager: 'Managers', peer: 'Peers', direct_report: 'Direct reports',
  other_team: 'Other teams', outside: 'Outside work', others: 'Others',
};

export const CONTEXTS = [
  { id: 'calm', prefix: 'In calm times,' },
  { id: 'pressure', prefix: 'Under pressure,' },
  { id: 'early', prefix: 'At the start of a project,' },
  { id: 'late', prefix: 'Near the end of a project,' },
];
// Full Standard wording for each lens (not shortened copies), so the Deep settings read as complete sentences.
const CTX_BEHAVIOR = {
  spark: 'I come up with ideas other people say they had not thought of.',
  amplifier: 'I can explain someone else\'s rough idea so a group wants to try it.',
  filter: 'I spot what could go wrong before others do.',
  ground: 'I finish what I start, even when it gets dull.',
  conductor: 'I see who needs to talk to whom before they do.',
};
export const CONTEXT_ITEMS = CONTEXTS.flatMap((c) =>
  ROLES.map((r) => ({ id: `ctx_${c.id}_${r}`, role: r, context: c.id, self: `${c.prefix} ${CTX_BEHAVIOR[r]}` })));

// Collective 360: every member rates the whole circle.
export const COLLECTIVE_ITEMS = [
  { id: 'col_spark1', role: 'spark', text: 'Our circle comes up with ideas people say they had not thought of.' },
  { id: 'col_spark2', role: 'spark', text: 'Our circle connects things from different fields.' },
  { id: 'col_spark3', role: 'spark', text: 'Our circle questions the answer everyone assumes.' },
  { id: 'col_amplifier1', role: 'amplifier', text: 'Our circle explains a rough idea so people want to try it.' },
  { id: 'col_amplifier2', role: 'amplifier', text: 'Our circle chooses words that bring people in.' },
  { id: 'col_amplifier3', role: 'amplifier', text: 'Our circle turns new ideas into stories people repeat.' },
  { id: 'col_filter1', role: 'filter', text: 'Our circle spots what could go wrong early.' },
  { id: 'col_filter2', role: 'filter', text: 'Our circle asks what would have to be true for a plan to work.' },
  { id: 'col_filter3', role: 'filter', text: 'Our circle names a hole in a plan without shaming anyone.' },
  { id: 'col_ground1', role: 'ground', text: 'Our circle finishes what it starts.' },
  { id: 'col_ground2', role: 'ground', text: 'Our circle turns plans into owners, dates and next steps.' },
  { id: 'col_ground3', role: 'ground', text: 'Our circle stays steady when a plan meets reality.' },
  { id: 'col_conductor1', role: 'conductor', text: 'Our circle sees who needs to talk to whom.' },
  { id: 'col_conductor2', role: 'conductor', text: 'Our circle notices when work is stuck between two people.' },
  { id: 'col_conductor3', role: 'conductor', text: 'Our circle sets the order when many things compete.' },
];

export const HANDOFFS = [
  { id: 'spark_amplifier', label: 'Idea to story', from: 'Spark', to: 'Amplifier' },
  { id: 'amplifier_filter', label: 'Story to test', from: 'Amplifier', to: 'Filter' },
  { id: 'filter_ground', label: 'Tested plan to finished work', from: 'Filter', to: 'Ground' },
  { id: 'conductor', label: 'Handoffs the Conductor manages', from: 'Conductor', to: 'everyone' },
];
export const HANDOFF_ITEMS = [
  { no: 1, text: 'The work arrives as a complete piece.' },
  { no: 2, text: 'It arrives with the reason behind it.' },
  { no: 3, text: 'It arrives with the energy behind it.' },
  { no: 4, text: 'It arrives with a clear ask.' },
];

export const PULSE_ITEMS = [
  { id: 'pulse_spark', role: 'spark', text: 'This month I came up with ideas that were new to the people around me.' },
  { id: 'pulse_amplifier', role: 'amplifier', text: 'This month I helped a group get behind an idea.' },
  { id: 'pulse_filter', role: 'filter', text: 'This month I spotted a problem before it got expensive.' },
  { id: 'pulse_ground', role: 'ground', text: 'This month I finished what I said I would finish.' },
  { id: 'pulse_conductor', role: 'conductor', text: 'This month I connected people who needed each other.' },
  { id: 'pulse_h1', handoff: 'in', text: 'This month, work reached me complete and with its reason.' },
  { id: 'pulse_h2', handoff: 'out', text: 'This month, work I passed on was received with its reason.' },
  { id: 'pulse_h3', handoff: 'stuck', text: 'This month, nothing sat stuck between people for long.' },
];

// One question to ask and one experiment for two weeks, per flagged gap.
export const GAP_ACTIONS = {
  hidden: {
    spark: { ask: 'Which of my ideas did you remember a week later?', try: 'Share one rough idea out loud in each meeting for two weeks.' },
    amplifier: { ask: 'When did my explanation help you understand or care?', try: 'Retell one colleague\'s idea to the group, with credit, twice this fortnight.' },
    filter: { ask: 'When did a question of mine save you time?', try: 'Write down each risk you spot and who it helped.' },
    ground: { ask: 'What did I finish that you did not have to chase?', try: 'Tell people when you close something, in one line.' },
    conductor: { ask: 'Which introduction or reorder of mine made work easier?', try: 'Log each introduction or reorder you make and share one outcome.' },
  },
  unlanded: {
    spark: { ask: 'Do my ideas land, or do they arrive too fast to follow?', try: 'Pair each idea with one sentence on why it matters.' },
    amplifier: { ask: 'When I explain an idea, does the group get it?', try: 'Test one explanation on a single person before the room.' },
    filter: { ask: 'When I raise a risk, does it help or does it feel like a block?', try: 'Pair each risk with one thing that would fix it.' },
    ground: { ask: 'Do you see my follow through, or only the gaps?', try: 'Send a short Friday note of what closed.' },
    conductor: { ask: 'Do my handoffs feel clear to you?', try: 'Add the reason and the ask to every handoff for two weeks.' },
  },
  mixed: {
    spark: { ask: 'In which settings do I bring new ideas, and in which not?', try: 'Note where you spark most for two weeks and tell one reviewer.' },
    amplifier: { ask: 'With whom do I explain well, and with whom badly?', try: 'Ask two people from different groups for one tip each.' },
    filter: { ask: 'With whom is my testing welcome, and with whom is it not?', try: 'Ask before testing: "Do you want my hardest question now?"' },
    ground: { ask: 'On which kinds of work do I finish and on which do I drift?', try: 'Track finishes by type of work for two weeks.' },
    conductor: { ask: 'Who feels well connected by me, and who does not?', try: 'Check in with the person who sees you least as a Conductor.' },
  },
};
