// All variants are bundled. The source shown in the lab comes from the same
// function reference that runs the checks. No user code is evaluated.
const implementations = Object.freeze({
  base: function shipping(cents) {
    return 500;
  },
  correct: function shipping(cents) {
    return cents >= 5000 ? 0 : 500;
  },
  refactor: function shipping(cents) {
    if (cents < 5000) return 500;
    return 0;
  },
  regression: function shipping(cents) {
    return cents > 5000 ? 0 : 500;
  }
});

const cases = Object.freeze([
  { input: 0, expected: 500 },
  { input: 4999, expected: 500 },
  { input: 5000, expected: 0 },
  { input: 5001, expected: 0 },
  { input: 10000, expected: 0 }
].map(Object.freeze));

const edits = Object.freeze({ refactor: 'refactor', regress: 'regression', fix: 'correct' });
const issued = new WeakSet();

function sourceOf(variant) {
  return Function.prototype.toString.call(implementations[variant]).replaceAll('\r\n', '\n');
}

async function candidate(variant, revision, parent) {
  const source = sourceOf(variant);
  // Including ancestry means reverting a patch still requires fresh evidence.
  const manifest = JSON.stringify({ version: 1, revision, parent, source, cases });
  const bytes = new TextEncoder().encode(manifest);
  const buffer = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
  return { variant, revision, parent, source, hash };
}

// Accept only snapshots returned by this instance. This prevents accidental
// mixing of view data and engine state. It is not a server-side trust boundary.
function snapshot(state) {
  issued.add(state);
  return Object.freeze(state);
}

export async function createLab() {
  const base = await candidate('base', 0, null);
  return snapshot({
    ...base,
    stage: 'idle',
    code: false,
    spec: false,
    patch: null,
    baseSource: base.source,
    cases,
    test: null,
    approval: null,
    history: Object.freeze([])
  });
}

function current(state, receipt) {
  return receipt?.revision === state.revision && receipt.hash === state.hash;
}

export function gate(state) {
  if (!issued.has(state)) throw new TypeError('Expected a lab snapshot.');
  if (state.stage !== 'review') return state.stage;
  if (!state.test) return 'untested';
  if (!current(state, state.test)) return 'stale';
  if (!state.test.passed) return 'failed';
  if (!current(state, state.approval)) return 'unreviewed';
  return 'ready';
}

export function allowed(state, action) {
  if (!issued.has(state) || typeof action !== 'string') return false;
  if (state.stage === 'idle') return action === 'dispatch';
  if (state.stage === 'working') {
    return (action === 'code' && !state.code) || (action === 'spec' && !state.spec);
  }
  if (state.stage !== 'review') return false;
  if (Object.hasOwn(edits, action)) return edits[action] !== state.variant;
  if (action === 'test') return true;
  if (action === 'approve') return gate(state) === 'unreviewed';
  return action === 'merge' && gate(state) === 'ready';
}

function receipt({ revision, hash }) {
  return { revision, hash };
}

function runChecks(state) {
  const shipping = implementations[state.variant];
  const results = state.cases.map(({ input, expected }) => {
    const actual = shipping(input);
    return Object.freeze({ input, expected, actual, pass: actual === expected });
  });
  return Object.freeze({
    ...receipt(state),
    results: Object.freeze(results),
    passed: results.every(result => result.pass)
  });
}

async function transition(state, action) {
  if (action === 'dispatch') return { stage: 'working' };
  if (action === 'code' || action === 'spec') {
    const code = state.code || action === 'code';
    const spec = state.spec || action === 'spec';
    if (!code || !spec) return { code, spec, patch: code ? sourceOf('correct') : null };
    return { code, spec, patch: null, stage: 'review', ...await candidate('correct', 1, state.hash) };
  }
  if (action === 'test') return { test: runChecks(state) };
  if (action === 'approve') return { approval: Object.freeze(receipt(state)) };
  if (action === 'merge') return { stage: 'merged' };
  return candidate(edits[action], state.revision + 1, state.hash);
}

export async function act(state, action) {
  if (!allowed(state, action)) throw new Error('Action not allowed on this revision.');
  const next = { ...state, ...await transition(state, action) };
  const event = Object.freeze({ action, ...receipt(next) });
  return snapshot({ ...next, history: Object.freeze([...state.history, event]) });
}
