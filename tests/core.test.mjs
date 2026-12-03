import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, initialState, createRun, generateQuestions, submitAnswer, runStats, finishRun, parseImport, validateWorkbook, questionPrompt, reviewCandidate, PARTITIONS, decimalValue, chapterDenominator, tutorialLength, partitionWeights } from '../src/core.js';

function completed(errors = 0, chapter = CHAPTERS[0], count = 5) {
  const state = initialState(); state.settings.questionCount = count; state.active = createRun(chapter, state.settings, 123);
  for (let i = 0; i < state.active.questions.length; i++) {
    state.active.index = i;
    const n = state.active.questions[i].n;
    if (i < errors) { submitAnswer(state.active, n === 1 ? 2 : 1); submitAnswer(state.active, 0); }
    submitAnswer(state.active, n);
  }
  return state;
}
test('all templates: deterministic, 10 problems, balanced numbers, distinct choices', () => {
  for (const chapter of CHAPTERS) for (let seed = 0; seed < 100; seed++) {
    const qs = generateQuestions(chapter, seed, 10);
    assert.deepEqual(qs, generateQuestions(chapter, seed, 10)); assert.equal(qs.length, 10);
    const range = chapter.max - chapter.min + 1;
    assert.equal(new Set(qs.slice(0, Math.min(range, 10)).map(q => q.n)).size, Math.min(range, 10));
    qs.forEach((q, i) => {
      assert.ok(q.n >= chapter.min && q.n <= chapter.max); assert.equal(new Set(q.choices).size, 3); assert.ok(q.choices.includes(q.n));
      if (i) assert.notEqual(q.n, qs[i - 1].n);
    });
  }
});
test('promotion boundaries: zero or one error passes; two errors do not', () => {
  for (const errors of [0, 1, 2, 5]) {
    const s = completed(errors), result = runStats(s.active);
    assert.equal(result.errors, errors); assert.equal(result.passed, errors < 2);
    finishRun(s); assert.equal(s.unlocked, errors < 2 ? 1 : 0);
    finishRun(s); assert.equal(s.history.length, 1);
  }
});
test('unfinished chapters never pass and retries do not erase first errors', () => {
  const s = initialState(); s.active = createRun(CHAPTERS[0], s.settings, 10);
  const n = s.active.questions[0].n;
  submitAnswer(s.active, 0); submitAnswer(s.active, 0); submitAnswer(s.active, n); submitAnswer(s.active, n);
  assert.equal(runStats(s.active).errors, 1); assert.equal(s.active.answers[0].attempts.length, 3);
  assert.equal(runStats(s.active).passed, false); assert.equal(finishRun(s), false); assert.equal(s.unlocked, 0);
});
test('hints separate from wrong answers; first attempt independence is preserved', () => {
  const s = completed(); s.active.answers[0].hint = 2; s.active.answers[0].attempts[0].hint = 2;
  assert.equal(runStats(s.active).errors, 0); assert.equal(runStats(s.active).hints, 1); assert.equal(runStats(s.active).independent, 4);
});
test('settings snapshot, practice and custom workbooks do not unlock unrelated chapters', () => {
  const s = completed(); s.settings.errorLimit = 1; assert.equal(s.active.errorLimit, 2);
  s.active.practice = true; finishRun(s); assert.equal(s.unlocked, 0);
  const w = validateWorkbook({ title: '내 교재', type: 'decimalPaint', min: 3, max: 3, prompt: '{decimal}만큼 칠해 줘.' });
  const custom = completed(0, w); finishRun(custom); assert.equal(custom.unlocked, 0);
  assert.ok(custom.active.questions.every(q => q.n === 3));
  assert.equal(questionPrompt(custom.active.questions[0], w), '0.3만큼 칠해 줘.');
});
test('backup round trip restores partially answered chapter and rejects malformed files', () => {
  const s = initialState(); s.active = createRun(CHAPTERS[0], s.settings, 20); s.active.answers[0].selected = [1, 3]; submitAnswer(s.active, 2);
  const text = JSON.stringify({ kind: 'backup', version: 1, state: s });
  assert.deepEqual(parseImport(text, 'backup'), s);
  const damaged = JSON.parse(text); damaged.state.active.questions[0].choices = [1, 1, 1];
  assert.throws(() => parseImport(JSON.stringify(damaged), 'backup'));
  assert.throws(() => parseImport(text, 'workbooks')); assert.throws(() => parseImport('{', 'backup'));
});
test('workbook import validates ranges and placeholder syntax', () => {
  const valid = { title: '분수', type: 'fractionPaint', min: 1, max: 9, prompt: '{fraction}만큼 칠해 줘.' };
  for (const patch of [{ min: 0 }, { min: 8, max: 2 }, { type: 'arbitrary' }, { prompt: '{eval}' }, { prompt: '3칸을 칠해 줘' }]) assert.throws(() => validateWorkbook({ ...valid, ...patch }));
  const w = validateWorkbook(valid);
  assert.deepEqual(parseImport(JSON.stringify({ kind: 'workbooks', version: 1, workbooks: [w] }), 'workbooks'), [w]);
});
test('review becomes available next day and practice updates last review', () => {
  const s = completed(); finishRun(s); const t = Date.parse(s.active.completedAt);
  assert.equal(reviewCandidate(s, t + 1000), null); assert.equal(reviewCandidate(s, t + 86400001).id, 'equalPick');
  s.reviews.equalPick = new Date(t + 86400000).toISOString(); assert.equal(reviewCandidate(s, t + 86400001), null);
});
test('a new completion prevents an old run of the same chapter from requesting review', () => {
  const s = completed(); finishRun(s); const now = Date.now();
  const old = structuredClone(s.history[0]); old.id = 'old'; old.completedAt = new Date(now - 3 * 86400000).toISOString();
  s.history.unshift(old); assert.equal(reviewCandidate(s, now), null);
});
test('configurable chapter length controls generation, completion and result boundaries', () => {
  assert.equal(initialState().settings.questionCount, 5);
  for (const count of [1, 5, 10, 20]) {
    const s = completed(0, CHAPTERS[0], count);
    assert.equal(s.active.questions.length, count);
    assert.equal(s.active.answers.length, count);
    assert.equal(runStats(s.active).completed, count);
    assert.equal(finishRun(s), true);
    const restored = parseImport(JSON.stringify({ kind: 'backup', version: 1, state: s }), 'backup');
    assert.equal(restored.history[0].questions.length, count);
  }
  for (const questionCount of [0, 21, 2.5, '5']) assert.throws(() => createRun(CHAPTERS[0], { ...initialState().settings, questionCount }, 1));
});
test('changing settings does not resize an existing run and old ten-question backups migrate', () => {
  const s = completed(1, CHAPTERS[0], 10);
  finishRun(s); delete s.settings.questionCount;
  const restored = parseImport(JSON.stringify({ kind: 'backup', version: 1, state: s }), 'backup');
  assert.equal(restored.settings.questionCount, 5);
  assert.equal(restored.active.questions.length, 10);
  assert.equal(restored.history[0].questions.length, 10);
  restored.settings.questionCount = 3;
  assert.equal(restored.active.questions.length, 10);
  assert.equal(createRun(CHAPTERS[0], restored.settings, 1).questions.length, 3);
  const bad = structuredClone(restored); bad.active.answers.pop();
  assert.throws(() => parseImport(JSON.stringify({ kind: 'backup', version: 1, state: bad }), 'backup'));
});
test('partitions generate valid fractions, exact decimal values and three distinct choices', () => {
  for (const denominator of PARTITIONS) for (const chapter of CHAPTERS) {
    const settings = { ...initialState().settings, denominator };
    const run = createRun(chapter, settings, 50);
    const actual = chapterDenominator(chapter, settings);
    assert.equal(run.chapter.denominator, actual);
    for (const q of run.questions) {
      assert.ok(q.n > 0 && q.n < actual);
      assert.equal(q.denominator, actual);
      assert.equal(new Set(q.choices).size, 3);
      assert.ok(q.choices.includes(q.n));
      assert.equal(Number(decimalValue(q.n, actual)), q.n / actual);
      assert.ok(q.choices.every(n => n >= 0 && n <= actual));
    }
  }
  assert.equal(decimalValue(3, 5), '0.6'); assert.equal(decimalValue(1, 4), '0.25');
  assert.equal(decimalValue(19, 20), '0.95'); assert.equal(decimalValue(2, 2), '1');
  assert.throws(() => createRun(CHAPTERS[0], { ...initialState().settings, denominator: 3 }));
});
test('workbooks bind their partition count, placeholders and imports to the correct denominator', () => {
  const w = validateWorkbook({ title: '다섯 칸', type: 'decimalPaint', denominator: 5, min: 3, max: 3, prompt: '{fraction} = {decimal}' });
  const s = initialState(); s.active = createRun(w, { ...s.settings, denominator: 20 }, 1);
  assert.equal(s.active.chapter.denominator, 5);
  assert.equal(questionPrompt(s.active.questions[0], w), '3/5 = 0.6');
  assert.deepEqual(parseImport(JSON.stringify({ version: 1, kind: 'backup', state: s }), 'backup'), s);
  assert.throws(() => validateWorkbook({ ...w, max: 5 }));
  const bad = structuredClone(s); bad.active.questions[0].denominator = 10;
  assert.throws(() => parseImport(JSON.stringify({ version: 1, kind: 'backup', state: bad }), 'backup'));
});
test('old fixed-ten partitions and saved progress survive a new partition preference', () => {
  const legacy = { id: 'count', title: '예전 열 칸', type: 'count', min: 1, max: 9, denominator: 10 };
  const s = completed(0, legacy); s.active = createRun(legacy, s.settings, 1, true);
  delete s.curriculumVersion; delete s.settings.denominator; delete s.active.chapter.denominator;
  s.active.questions.forEach(q => { delete q.denominator; delete q.layout; delete q.order; delete q.variant; });
  const restored = parseImport(JSON.stringify({ version: 1, kind: 'backup', state: s }), 'backup');
  assert.equal(restored.settings.denominator, 4);
  restored.settings.denominator = 4;
  assert.equal(restored.active.chapter.denominator ?? 10, 10);
  assert.equal(createRun(CHAPTERS[0], restored.settings, 1).chapter.denominator, 4);
});

test('curriculum isolates fractions, tenths and hundredths even after partition changes', () => {
  const settings = { ...initialState().settings, denominator: 5 };
  for (const c of CHAPTERS) {
    const r = createRun(c, settings, 33);
    if (c.phase === '분수 기초') assert.equal(r.chapter.denominator, 5);
    if (c.type.startsWith('decimal') && c.id !== 'hundredths') {
      assert.equal(r.chapter.denominator, 10);
      assert.ok(r.questions.every(q => /^0\.[1-9]$/.test(decimalValue(q.n, 10))));
    }
    if (!c.type.startsWith('decimal')) assert.ok(tutorialLength(c) < 4);
  }
  assert.equal(createRun(CHAPTERS.at(-1), settings, 1).chapter.denominator, 20);
});

test('equal partition choices have exactly one equal split across seeds', () => {
  for (let seed = 0; seed < 100; seed++) {
    const r = createRun(CHAPTERS[0], initialState().settings, seed, false);
    for (const q of r.questions) {
      const correct = q.choices.filter(n => new Set(partitionWeights(q, n)).size === 1);
      assert.deepEqual(correct, [q.n]);
      assert.equal(new Set(q.order).size, q.denominator);
    }
  }
});

test('legacy unlock indices map by chapter ID and active runs remain intact', () => {
  const ids = ['count', 'fractionPick', 'fractionPaint', 'decimalPick', 'decimalPaint'];
  for (let i = 0; i < ids.length; i++) {
    const s = initialState(); delete s.curriculumVersion; s.unlocked = i; s.settings.denominator = 20;
    const w = validateWorkbook({ title: '이전 교재', type: 'fractionPaint', denominator: 20, min: 1, max: 19, prompt: '' });
    s.active = createRun(w, s.settings, 2);
    const before = structuredClone(s.active);
    const imported = parseImport(JSON.stringify({ kind: 'backup', version: 1, state: s }), 'backup');
    assert.equal(CHAPTERS[imported.unlocked].id, ids[i]);
    assert.equal(imported.settings.denominator, 4);
    assert.deepEqual(imported.active, before);
    assert.equal(parseImport(JSON.stringify({ kind: 'backup', version: 1, state: imported }), 'backup').unlocked, imported.unlocked);
  }
});

test('independent, assisted first correct and retry correct are distinct outcomes', () => {
  const s = initialState(); s.settings.questionCount = 3; const r = createRun(CHAPTERS[0], s.settings, 4);
  submitAnswer(r, r.questions[0].n);
  r.index = 1; r.answers[1].hint = 1; submitAnswer(r, r.questions[1].n);
  r.index = 2; submitAnswer(r, 0); r.answers[2].demoShown = true; submitAnswer(r, r.questions[2].n);
  const stats = runStats(r);
  assert.equal(stats.independent, 1); assert.equal(stats.assistedCorrect, 1); assert.equal(stats.retryCorrect, 1);
  assert.equal(stats.independent + stats.assistedCorrect + stats.retryCorrect, stats.completed);
  assert.equal(stats.passed, true);
});

test('malformed diagram permutations in backups are rejected', () => {
  const s = completed(); s.active.questions[0].order = [0, 0, 1, 2];
  assert.throws(() => parseImport(JSON.stringify({ kind: 'backup', version: 1, state: s }), 'backup'));
});
