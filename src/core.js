export const VERSION = 1;
export const DEFAULT_QUESTION_COUNT = 5;
export const PARTITIONS = [2, 4, 5, 10, 20];
export function validateDenominator(value) {
  if (!PARTITIONS.includes(value)) throw new Error('칸 수는 2·4·5·10·20 중 골라 주세요.');
  return value;
}
export function decimalValue(n, denominator = 10) {
  validateDenominator(denominator);
  // All supported denominators divide 100; avoid floating point artifacts.
  const hundredths = n * (100 / denominator);
  return `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, '0')}`.replace(/0+$/, '').replace(/\.$/, '');
}
export function validateQuestionCount(count) {
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error('챕터당 문제 수는 1~20 사이의 정수로 정해 주세요.');
  return count;
}
export const TYPES = {
  equalPick: '같게 나눈 그림 선택', matchPick: '다른 그림에서 같은 양 선택',
  count: '칸 수를 보고 색칠', fractionPick: '그림을 보고 분수 선택',
  fractionPaint: '분수를 보고 색칠', decimalPick: '그림을 보고 소수 선택', decimalPaint: '소수를 보고 색칠',
};
export const CHAPTERS = [
  { id: 'equalPick', title: '똑같이 나눠요', subtitle: '같은 크기로 나눈 그림 찾기', type: 'equalPick', denominator: 4, min: 1, max: 3, phase: '준비' },
  { id: 'count', title: '에너지를 채워요', subtitle: '한 칸씩 직접 칠해요', type: 'count', min: 1, max: 3, phase: '분수 기초' },
  { id: 'fractionPick', title: '분수 이름표', subtitle: '그림과 분수를 연결해요', type: 'fractionPick', min: 1, max: 3, phase: '분수 기초' },
  { id: 'fractionPaint', title: '분수로 만들어요', subtitle: '분수만큼 직접 칠해요', type: 'fractionPaint', min: 1, max: 3, phase: '분수 기초' },
  { id: 'matchPick', title: '모양이 달라도 같아요', subtitle: '같은 만큼 칠한 그림 찾기', type: 'matchPick', min: 1, max: 3, phase: '분수 기초' },
  { id: 'tenths', title: '열 칸의 분수', subtitle: '10칸 그림에 이름 붙이기', type: 'fractionPick', denominator: 10, min: 1, max: 9, phase: '10칸 연결' },
  { id: 'decimalPick', title: '소수 이름표', subtitle: '10분의 3은 0.3', type: 'decimalPick', denominator: 10, min: 1, max: 9, phase: '소수 한 자리' },
  { id: 'decimalPaint', title: '소수로 만들어요', subtitle: '소수만큼 직접 칠해요', type: 'decimalPaint', denominator: 10, min: 1, max: 9, phase: '소수 한 자리' },
  { id: 'hundredths', title: '더 작은 에너지', subtitle: '소수 두 자리로 넓혀요', type: 'decimalPick', denominator: 20, min: 1, max: 19, phase: '확장' },
];
export function chapterDenominator(chapter, settings) {
  return chapter.denominator ?? ([2, 4, 5].includes(settings.denominator) ? settings.denominator : 4);
}
export function tutorialLength(chapter) {
  return chapter.type === 'equalPick' ? 2 : chapter.type.startsWith('decimal') ? 4 : chapter.type === 'count' ? 2 : 3;
}
export function partitionWeights(q, option) {
  const d = q.denominator ?? 4;
  return Array.from({ length: d }, (_, i) => option === q.n ? 1 : i === ((q.variant ?? 0) + option) % d ? 2 : 1);
}
export function initialState() {
  return { version: VERSION, curriculumVersion: 2, settings: { denominator: 4, questionCount: DEFAULT_QUESTION_COUNT, errorLimit: 2, sound: true, reducedMotion: false }, unlocked: 0, active: null, history: [], workbooks: [], notes: '', color: 'mint', reviews: {}, settingsHistory: [] };
}
export function rng(seed) {
  let x = seed >>> 0;
  return () => { x = (Math.imul(1664525, x) + 1013904223) >>> 0; return x / 4294967296; };
}
function shuffle(values, random) {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export function validateWorkbook(w) {
  if (!w || typeof w !== 'object' || !Object.hasOwn(TYPES, w.type)) throw new Error('지원하는 문제 유형을 골라 주세요.');
  if (typeof w.title !== 'string' || !w.title.trim() || w.title.length > 60) throw new Error('교재명은 1~60자로 입력해 주세요.');
  const denominator = validateDenominator(w.denominator ?? 10);
  if (w.type === 'equalPick' && (denominator < 4 || w.min !== 1 || w.max !== 3)) throw new Error('같게 나누기는 4·5·10·20칸, 숫자 범위 1~3으로 설정해 주세요.');
  if (!Number.isInteger(w.min) || !Number.isInteger(w.max) || w.min < 1 || w.max >= denominator || w.min > w.max) throw new Error(`숫자 범위는 1~${denominator - 1} 사이로 정해 주세요.`);
  if (typeof w.prompt !== 'string' || w.prompt.length > 160) throw new Error('지시는 160자 안으로 입력해 주세요.');
  if (w.prompt.replaceAll('{n}', '').replaceAll('{decimal}', '').replaceAll('{fraction}', '').match(/[{}]/)) throw new Error('숫자 자리에는 {n}, {decimal}, {fraction}만 사용할 수 있어요.');
  if (w.prompt.trim() && !/\{(n|decimal|fraction)\}/.test(w.prompt)) throw new Error('숫자가 바뀌도록 {n}, {decimal}, {fraction} 중 하나를 넣어 주세요.');
  return { id: typeof w.id === 'string' ? w.id.slice(0, 80) : crypto.randomUUID(), title: w.title.trim(), subtitle: '내 교재로 연습해요', type: w.type, denominator, min: w.min, max: w.max, prompt: w.prompt.trim(), version: Number.isInteger(w.version) && w.version > 0 ? w.version : 1 };
}
export function generateQuestions(chapter, seed, count = DEFAULT_QUESTION_COUNT) {
  validateQuestionCount(count);
  validateWorkbook({ ...chapter, prompt: chapter.prompt || '' });
  const denominator = chapter.denominator ?? 10;
  const random = rng(seed), values = Array.from({ length: chapter.max - chapter.min + 1 }, (_, i) => i + chapter.min);
  const questions = []; let bag = [];
  for (let i = 0; i < count; i++) {
    if (!bag.length) {
      bag = shuffle(values, random);
      if (values.length > 1 && bag[0] === questions.at(-1)?.n) [bag[0], bag[1]] = [bag[1], bag[0]];
    }
    const n = bag.shift();
    const candidates = chapter.type === 'equalPick' ? [1, 2, 3] : denominator === 2 ? [0, 1, 2] : Array.from({ length: denominator - 1 }, (_, j) => j + 1);
    const others = shuffle(candidates.filter(v => v !== n), random).slice(0, 2);
    questions.push({ n, denominator, type: chapter.type, choices: shuffle([n, ...others], random), variant: Math.floor(random() * denominator), layout: i % 3, order: shuffle(Array.from({ length: denominator }, (_, j) => j), random) });
  }
  return questions;
}
export function createRun(chapter, settings, seed = Date.now() >>> 0, practice = false) {
  validateDenominator(settings.denominator ?? 4);
  const count = validateQuestionCount(settings.questionCount ?? DEFAULT_QUESTION_COUNT);
  const builtIn = CHAPTERS.some(c => c.id === chapter.id) && !practice;
  const canonical = CHAPTERS.find(c => c.id === chapter.id);
  const denominator = validateDenominator(builtIn ? chapterDenominator(canonical, settings) : (chapter.denominator ?? 10));
  chapter = { ...chapter, denominator, ...(builtIn ? { min: 1, max: chapter.type === 'equalPick' ? 3 : denominator - 1 } : {}) };
  return { id: crypto.randomUUID(), chapter: structuredClone(chapter), seed, generatorVersion: 1,
    errorLimit: settings.errorLimit, practice, startedAt: new Date().toISOString(), index: 0,
    tutorial: true, tutorialStep: 0, questions: generateQuestions(chapter, seed, count),
    answers: Array.from({ length: count }, () => ({ attempts: [], hint: 0, demoShown: false, selected: [], choice: null, solved: false })), completedAt: null };
}
export function submitAnswer(run, value) {
  const answer = run.answers[run.index];
  if (answer.solved) return false;
  const correct = value === run.questions[run.index].n;
  answer.attempts.push({ value, correct, at: new Date().toISOString(), hint: answer.hint, demoShown: answer.demoShown });
  if (correct) answer.solved = true;
  return correct;
}
export function runStats(run) {
  const completed = run.answers.filter(a => a.solved).length;
  const errors = run.answers.filter(a => a.attempts.length && !a.attempts[0].correct).length;
  const independent = run.answers.filter(a => a.solved && a.attempts[0]?.correct && a.attempts[0].hint === 0 && !a.attempts[0].demoShown).length;
  return { completed, errors, independent, assistedCorrect: run.answers.filter(a => a.solved && a.attempts[0]?.correct && (a.attempts[0].hint > 0 || a.attempts[0].demoShown)).length, retryCorrect: run.answers.filter(a => a.solved && !a.attempts[0]?.correct).length, hints: run.answers.filter(a => a.hint > 0 || a.demoShown).length,
    passed: completed === run.questions.length && errors < run.errorLimit };
}
export function finishRun(state) {
  const run = state.active;
  if (!run || runStats(run).completed !== run.questions.length) return false;
  run.completedAt = new Date().toISOString();
  if (!state.history.some(h => h.id === run.id)) state.history.push(structuredClone(run));
  const index = CHAPTERS.findIndex(c => c.id === run.chapter.id);
  if (!run.practice && runStats(run).passed && index >= 0) state.unlocked = Math.max(state.unlocked, Math.min(CHAPTERS.length - 1, index + 1));
  if (run.practice) state.reviews[run.chapter.id] = run.completedAt;
  return true;
}
export function questionPrompt(q, chapter) {
  const denominator = q.denominator ?? chapter.denominator ?? 10;
  if (chapter.prompt) return chapter.prompt.replaceAll('{n}', String(q.n)).replaceAll('{decimal}', decimalValue(q.n, denominator)).replaceAll('{fraction}', `${q.n}/${denominator}`);
  return { equalPick: '똑같은 크기로 나눈 그림을 골라 줘.', matchPick: '같은 만큼 칠한 그림을 골라 줘.', count: `${q.n}칸을 칠해 줘.`, fractionPick: '색칠한 만큼의 분수를 골라 줘.', fractionPaint: '이 분수만큼 칠해 줘.', decimalPick: '색칠한 만큼의 소수를 골라 줘.', decimalPaint: '이 소수만큼 칠해 줘.' }[q.type];
}
export function reviewCandidate(state, now = Date.now()) {
  const seen = new Set();
  for (const h of [...state.history].reverse()) {
    if (h.practice || seen.has(h.chapter.id)) continue;
    seen.add(h.chapter.id);
    const last = state.reviews[h.chapter.id] || h.completedAt;
    if (now - Date.parse(last) >= 86400000) return h.chapter;
  }
  return null;
}
function validRun(run) {
  if (!run || typeof run.id !== 'string') throw new Error('학습 회차가 올바르지 않아요.');
  validateWorkbook({ ...run.chapter, prompt: run.chapter?.prompt || '' });
  const denominator = run.chapter.denominator ?? 10;
  if (!Array.isArray(run.questions)) throw new Error('학습 회차의 문제가 올바르지 않아요.');
  const count = validateQuestionCount(run.questions.length);
  if (!Array.isArray(run.answers) || run.answers.length !== count || !Number.isInteger(run.index) || run.index < 0 || run.index >= count || !Number.isInteger(run.errorLimit) || run.errorLimit < 1 || run.errorLimit > 11) throw new Error('학습 회차의 문제 수나 기준이 올바르지 않아요.');
  run.questions.forEach(q => {
    if ((q.layout !== undefined && ![0, 1, 2].includes(q.layout)) || (q.variant !== undefined && (!Number.isInteger(q.variant) || q.variant < 0 || q.variant >= denominator)) || (q.order !== undefined && (!Array.isArray(q.order) || q.order.length !== denominator || new Set(q.order).size !== denominator || q.order.some(v => !Number.isInteger(v) || v < 0 || v >= denominator)))) throw new Error('그림 데이터가 올바르지 않아요.');
    if ((q.denominator ?? 10) !== denominator || !Number.isInteger(q.n) || q.n < run.chapter.min || q.n > run.chapter.max || q.type !== run.chapter.type || !Array.isArray(q.choices) || q.choices.length !== 3 || new Set(q.choices).size !== 3 || !q.choices.includes(q.n) || q.choices.some(n => !Number.isInteger(n) || n < 0 || n > denominator)) throw new Error('문제 데이터가 올바르지 않아요.');
  });
  run.answers.forEach(a => {
    if (!a || !Array.isArray(a.attempts) || !Array.isArray(a.selected) || a.selected.some(n => !Number.isInteger(n) || n < 0 || n >= denominator) || new Set(a.selected).size !== a.selected.length || !Number.isInteger(a.hint) || a.hint < 0 || a.hint > 3 || typeof a.solved !== 'boolean' || a.attempts.some(t => !Number.isInteger(t.value) || t.value < 0 || t.value > denominator || typeof t.correct !== 'boolean' || !Number.isInteger(t.hint) || typeof t.demoShown !== 'boolean')) throw new Error('응답 기록이 올바르지 않아요.');
  });
  return run;
}
export function parseImport(text, kind) {
  if (text.length > 5000000) throw new Error('파일은 5MB 이하로 준비해 주세요.');
  let data; try { data = JSON.parse(text); } catch { throw new Error('JSON 파일을 읽을 수 없어요.'); }
  if (data?.version !== VERSION || data.kind !== kind) throw new Error('파일 종류 또는 버전이 맞지 않아요.');
  if (kind === 'workbooks') {
    if (!Array.isArray(data.workbooks) || data.workbooks.length > 100) throw new Error('교재는 최대 100개까지 가져올 수 있어요.');
    return data.workbooks.map(validateWorkbook);
  }
  const s = data.state;
  if (!s || s.version !== VERSION || !s.settings || !Number.isInteger(s.settings.errorLimit) || s.settings.errorLimit < 1 || s.settings.errorLimit > 11 || typeof s.settings.sound !== 'boolean' || !Number.isInteger(s.unlocked) || s.unlocked < 0 || s.unlocked >= CHAPTERS.length || !Array.isArray(s.history) || !Array.isArray(s.workbooks) || s.workbooks.length > 100 || typeof s.notes !== 'string') throw new Error('백업 내용이 올바르지 않아요.');
  s.workbooks = s.workbooks.map(validateWorkbook);
  // Old backups have ten-question runs but no question-count preference.
  // Preserve those runs and apply the new default only to future runs.
  s.settings.questionCount = validateQuestionCount(s.settings.questionCount ?? DEFAULT_QUESTION_COUNT);
  s.settings.denominator = validateDenominator(s.settings.denominator ?? 10);
  if (!s.curriculumVersion) {
    const legacyIds = ['count', 'fractionPick', 'fractionPaint', 'decimalPick', 'decimalPaint'];
    s.unlocked = CHAPTERS.findIndex(c => c.id === legacyIds[Math.min(4, s.unlocked)]);
    if (![2, 4, 5].includes(s.settings.denominator)) s.settings.denominator = 4;
  }
  s.curriculumVersion = 2;
  s.history.forEach(validRun); if (s.active) validRun(s.active);
  return { ...initialState(), ...s, reviews: s.reviews && typeof s.reviews === 'object' && !Array.isArray(s.reviews) ? s.reviews : {}, settingsHistory: Array.isArray(s.settingsHistory) ? s.settingsHistory : [] };
}
