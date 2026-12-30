import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { act, allowed, createLab, gate } from '../engine.mjs';

const firstReview = ['dispatch', 'code', 'spec'];
const actions = [...firstReview, 'test', 'approve', 'merge', 'refactor', 'regress', 'fix'];

test('partial delivery exposes only the isolated patch and preserves the base', async () => {
  const dispatched = await act(await createLab(), 'dispatch');
  const code = await act(dispatched, 'code');
  const spec = await act(dispatched, 'spec');
  const candidate = await act(code, 'spec');
  assert.equal(spec.patch, null);
  assert.equal(code.patch, candidate.source);
  assert.notEqual(code.patch, code.source);
  assert.equal(candidate.parent, code.hash);
  assert.equal(candidate.hash, digest(candidate, candidate.parent));
  assert.equal(candidate.patch, null);
});

async function run(state, ...steps) {
  for (const step of steps) state = await act(state, step);
  return state;
}

function digest({ revision, source, cases }, parent) {
  const bytes = JSON.stringify({ version: 1, revision, parent, source, cases });
  return createHash('sha256').update(bytes, 'utf8').digest('hex');
}

function available(state) {
  return actions.filter(action => allowed(state, action));
}

test('the coordinator must dispatch both roles before accepting work', async () => {
  const base = await createLab();
  assert.equal(gate(base), 'idle');
  assert.deepEqual(available(base), ['dispatch']);
  assert.equal(base.source, base.baseSource);
  assert.equal(base.hash, digest(base, null));
  const dispatched = await act(base, 'dispatch');
  assert.equal(gate(dispatched), 'working');
  assert.deepEqual(available(dispatched), ['code', 'spec']);
  for (const action of ['dispatch', 'merge', 'test', '__proto__', 'constructor', null, {}]) {
    assert.equal(allowed(dispatched, action), false);
    await assert.rejects(act(dispatched, action), /not allowed/);
  }
  assert.deepEqual(base.history, []);
});

test('either worker can finish first, but neither can land a partial patch', async () => {
  const started = await act(await createLab(), 'dispatch');
  const code = await act(started, 'code');
  const spec = await act(started, 'spec');
  assert.deepEqual(available(code), ['spec']);
  assert.deepEqual(available(spec), ['code']);
  for (const partial of [code, spec]) {
    assert.equal(gate(partial), 'working');
    assert.equal(partial.revision, 0);
    assert.equal(partial.hash, started.hash);
  }
  const a = await act(code, 'spec');
  const b = await act(spec, 'code');
  assert.equal(gate(a), 'untested');
  assert.equal(a.code && a.spec, true);
  assert.equal(a.revision, 1);
  assert.equal(a.hash, b.hash);
  assert.equal(a.hash, digest(a, started.hash));
  assert.deepEqual(available(a), ['test', 'refactor', 'regress']);
  assert.deepEqual(b.history.map(entry => entry.action), ['dispatch', 'spec', 'code']);
});

test('the complete test and review receipts match the merged revision', async () => {
  const candidate = await run(await createLab(), ...firstReview);
  await assert.rejects(act(candidate, 'approve'));
  const verified = await act(candidate, 'test');
  assert.deepEqual(verified.cases.map(c => c.input), [0, 4999, 5000, 5001, 10000]);
  assert.deepEqual(verified.test.results.map(c => c.actual), [500, 500, 0, 0, 0]);
  assert.equal(verified.test.passed, true);
  assert.equal(gate(verified), 'unreviewed');
  await assert.rejects(act(verified, 'merge'));
  const approved = await act(verified, 'approve');
  assert.equal(gate(approved), 'ready');
  assert.equal(approved.test.hash, approved.hash);
  assert.deepEqual(approved.approval, { revision: 1, hash: approved.hash });
  const merged = await act(approved, 'merge');
  assert.equal(gate(merged), 'merged');
  assert.equal(merged.hash, approved.hash);
  assert.deepEqual(available(merged), []);
  assert.deepEqual(merged.history.at(-1), { action: 'merge', revision: 1, hash: merged.hash });
  assert.equal(gate(approved), 'ready');
});

test('a passing refactor expires approval, even on return to the original source', async () => {
  const approved = await run(await createLab(), ...firstReview, 'test', 'approve');
  const changed = await act(approved, 'refactor');
  assert.equal(changed.hash, digest(changed, approved.hash));
  assert.equal(gate(changed), 'stale');
  assert.equal(changed.test.hash, approved.hash);
  assert.equal(changed.approval.hash, approved.hash);
  assert.notEqual(changed.source, approved.source);
  await assert.rejects(act(changed, 'approve'));
  await assert.rejects(act(changed, 'merge'));
  await assert.rejects(act(changed, 'refactor'));
  const rerun = await act(changed, 'test');
  assert.equal(gate(rerun), 'unreviewed');
  assert.equal(rerun.test.passed, true);
  assert.equal(rerun.approval.hash, approved.hash);
  await assert.rejects(act(rerun, 'merge'));
  assert.equal(gate(await act(rerun, 'approve')), 'ready');
  const restored = await act(changed, 'fix');
  assert.equal(restored.source, approved.source);
  assert.equal(restored.revision, 3);
  assert.notEqual(restored.hash, approved.hash);
  assert.equal(gate(restored), 'stale');
});

test('the off-by-one defect fails only at the exact threshold and blocks approval', async () => {
  const regression = await run(await createLab(), ...firstReview, 'regress');
  assert.equal(gate(regression), 'untested');
  assert.equal(allowed(regression, 'regress'), false);
  const red = await act(regression, 'test');
  assert.equal(red.test.passed, false);
  assert.equal(gate(red), 'failed');
  assert.deepEqual(red.test.results.filter(result => !result.pass), [
    { input: 5000, expected: 0, actual: 500, pass: false }
  ]);
  await assert.rejects(act(red, 'approve'));
  await assert.rejects(act(red, 'merge'));
  assert.equal(gate(await run(red, 'fix', 'test', 'approve', 'merge')), 'merged');
});

test('a failing run supersedes stale evidence, including a previous approval', async () => {
  const approved = await run(await createLab(), ...firstReview, 'test', 'approve');
  const red = await run(approved, 'regress', 'test');
  assert.equal(red.approval.hash, approved.hash);
  assert.equal(gate(red), 'failed');
  assert.equal(allowed(red, 'merge'), false);
  assert.equal(gate(await run(red, 'refactor', 'test')), 'unreviewed');
});

test('snapshots and nested evidence are immutable and cannot be replaced by a caller', async () => {
  const reviewed = await run(await createLab(), ...firstReview, 'test', 'approve');
  for (const record of [
    reviewed, reviewed.cases, reviewed.cases[0], reviewed.test, reviewed.test.results,
    reviewed.test.results[0], reviewed.approval, reviewed.history, reviewed.history[0]
  ]) assert.equal(Object.isFrozen(record), true);
  const fabricated = { ...reviewed, source: reviewed.baseSource };
  assert.equal(allowed(fabricated, 'merge'), false);
  assert.throws(() => gate(fabricated), TypeError);
  await assert.rejects(act(fabricated, 'merge'));
  const next = await act(reviewed, 'regress');
  assert.equal(reviewed.variant, 'correct');
  assert.equal(next.variant, 'regression');
  assert.deepEqual(next.history.slice(0, -1), reviewed.history);
});

test('independent patch histories cannot exchange evidence at the same revision number', async () => {
  const start = await run(await createLab(), ...firstReview, 'test', 'approve');
  const a = await run(start, 'refactor', 'fix', 'test', 'approve');
  const b = await run(start, 'regress', 'fix');
  assert.equal(a.source, b.source);
  assert.equal(a.revision, b.revision);
  assert.notEqual(a.hash, b.hash);
  assert.equal(gate(a), 'ready');
  assert.equal(gate(b), 'stale');
  await assert.rejects(act(b, 'merge'));
});
