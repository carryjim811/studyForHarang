import { CHAPTERS, TYPES, VERSION, initialState, createRun, submitAnswer, runStats, finishRun, questionPrompt, validateWorkbook, parseImport, reviewCandidate, validateQuestionCount, PARTITIONS, validateDenominator, decimalValue, chapterDenominator, tutorialLength, partitionWeights } from './core.js';

const KEY = 'robot-math-v1';
let state = initialState(), storageWarning = '', screen = 'home', feedback = '', notice = '', demoTimer, idleTimer, editId = null, preview = null;
try { const raw = localStorage.getItem(KEY); if (raw) state = parseImport(JSON.stringify({ kind: 'backup', version: VERSION, state: JSON.parse(raw) }), 'backup'); }
catch { storageWarning = '저장된 기록을 읽지 못했어요. 보호자 화면에서 백업을 확인해 주세요. 기존 저장값은 덮어쓰지 않습니다.'; }
let storageBlocked = !!storageWarning;
const app = document.querySelector('#app');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const denominatorFor = () => state.active?.chapter.denominator ?? 10;
const fraction = (n, d = denominatorFor()) => `<span class="fraction" aria-label="${d}분의 ${n}"><span>${n}</span><span>${d}</span></span>`;
const partitionOptions = selected => PARTITIONS.map(d => `<option value="${d}" ${d === selected ? 'selected' : ''}>${d}칸</option>`).join('');
const robot = (classes = '') => `<img class="robot ${classes}" src="./public/robot.svg" alt="함께 배우는 로봇 모모">`;
const button = (action, text, classes = '', attrs = '') => `<button type="button" data-action="${action}" class="${classes}" ${attrs}>${text}</button>`;
function save() {
  if (storageBlocked) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageWarning = ''; }
  catch { storageWarning = '기록을 저장하지 못했어요. 보호자 화면에서 백업 파일을 내려받아 주세요.'; }
}
function speak(text) {
  if (!state.settings.sound || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.replace(/(\d+)\/(\d+)/g, (_, n, d) => `${d} 분의 ${n}`).replace(/0\.(\d+)/g, (_, digits) => `영 점 ${digits.split('').join(' ')}`));
  utterance.lang = 'ko-KR'; utterance.rate = 0.82;
  const voice = speechSynthesis.getVoices().find(v => v.lang.startsWith('ko'));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}
function stopDemo() { clearInterval(demoTimer); clearTimeout(idleTimer); }
function go(next) { stopDemo(); if ('speechSynthesis' in window) speechSynthesis.cancel(); screen = next; feedback = ''; render(); window.scrollTo(0, 0); }
function header() {
  return `<header class="topbar"><a class="brand" href="#" data-action="home"><span class="brand-icon">▦</span><span>로봇 수학 공방<small>만들면서 배우는 작은 발견</small></span></a><nav aria-label="주 메뉴">${button('sound', state.settings.sound ? '♪ 소리 켜짐' : '♪ 소리 꺼짐', 'quiet', `aria-pressed="${state.settings.sound}"`)}${button('parent', '보호자', 'quiet')}</nav></header>`;
}
function render() {
  clearTimeout(idleTimer);
  document.body.dataset.color = state.color;
  document.body.classList.toggle('reduced-motion', state.settings.reducedMotion);
  app.innerHTML = `${header()}${storageWarning ? `<div class="storage-warning" role="alert">${esc(storageWarning)}</div>` : ''}<main id="main">${({ home, learn, result, parent, collection })[screen]()}</main><footer>조금씩, 내 속도로. <span>모모와 함께 만들어요.</span></footer>`;
  if (screen === 'learn' && state.active && !state.active.tutorial && !state.active.answers[state.active.index].solved) idleTimer = setTimeout(() => { document.querySelector('[data-action="hint"]')?.classList.add('attention'); }, 20000);
}
function home() {
  const current = CHAPTERS[state.unlocked], active = state.active && !state.active.completedAt, review = reviewCandidate(state);
  return `<section class="hero"><div><span class="eyebrow">MOMO'S MATH WORKSHOP</span><h1>작은 한 칸에서<br><em>시작하는 발견.</em></h1><p>색칠하고, 이름을 붙이고, 로봇을 완성해요.</p><div class="hero-actions">${button(active ? 'resume' : 'start', active ? '이어서 만들기' : '함께 시작하기', 'primary large')}${button('collection', '내 로봇 꾸미기', 'secondary large')}</div><div class="session-note"><span class="tiny-block"></span> 챕터마다 ${state.settings.questionCount}문제 · 언제든 쉬어도 좋아요</div></div><div class="hero-art"><span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><div class="speech-bubble">안녕! 나는 모모야.</div>${robot()}<span class="art-label">오늘도 한 칸 자라나요</span></div></section>
    <section class="chapters"><div class="section-title"><div><span class="eyebrow">오늘의 만들기</span><h2>차근차근, 아홉 번의 발견</h2></div><span class="soft-tag">분수와 소수 · 첫 번째 공방</span></div><div class="chapter-grid">${CHAPTERS.map((c, i) => `<button class="chapter-card ${i === state.unlocked ? 'current' : ''}" data-action="chapter" data-id="${c.id}" ${i > state.unlocked ? 'disabled' : ''}><span class="chapter-number">${String(i + 1).padStart(2, '0')}</span><span class="chapter-status">${i < state.unlocked ? '다시 만들기' : i === state.unlocked ? '만들 차례' : '잠겨 있어요'}</span><strong>${c.title}</strong><span>${c.subtitle}</span><span class="chapter-meta">${c.phase} · ${state.settings.questionCount}문제 · ${chapterDenominator(c, state.settings)}칸</span></button>`).join('')}</div></section>
    ${review ? `<section class="review-banner"><div><strong>전에 만든 에너지, 기억나?</strong><p>${esc(review.title)}를 새 숫자로 다시 만나 봐요.</p></div>${button('review', '다시 만나기', 'secondary')}</section>` : ''}
    ${state.workbooks.length ? `<section><div class="section-title"><h2>내 교재</h2><span class="soft-tag">새 숫자로 연습해요</span></div><div class="workbook-list">${state.workbooks.map(w => `<button class="workbook-card" data-action="custom" data-id="${esc(w.id)}"><strong>${esc(w.title)}</strong><span>${TYPES[w.type]} · ${state.settings.questionCount}문제 · ${w.denominator ?? 10}칸</span></button>`).join('')}</div></section>` : ''}`;
}
function bar(n, interactive = false, selected = [], animate = false) {
  const d = denominatorFor();
  return `<div class="bar-area"><div class="whole-label"><span>전체가 <b>1</b></span></div><div class="energy-bar ${animate ? 'demo-bar' : ''}" role="group" style="--columns:${Math.min(d, 10)}" aria-label="같은 크기의 ${d}칸 막대">${Array.from({ length: d }, (_, i) => interactive ? `<button class="cell ${selected.includes(i) ? 'filled' : ''}" data-action="cell" data-index="${i}" aria-label="${i + 1}번째 칸" aria-pressed="${selected.includes(i)}">${selected.includes(i) ? '<span>✓</span>' : ''}</button>` : `<div class="cell ${i < n ? 'filled' : ''}">${animate ? `<span>${i < n ? i + 1 : ''}</span>` : ''}</div>`).join('')}</div><div class="bar-caption">같은 크기로 나눈 ${d}칸</div></div>`;
}
function diagram(n, d, layout = 0, order = []) {
  const columns = layout === 1 ? 1 : layout === 2 && d % 2 === 0 ? d / 2 : d;
  const filled = order.length ? order.slice(0, n) : Array.from({ length: n }, (_, i) => i);
  return `<div class="quantity-picture" role="img" aria-label="전체 ${d}칸 중 ${n}칸 색칠" style="--picture-columns:${columns}">${Array.from({ length: d }, (_, i) => `<i class="${filled.includes(i) ? 'filled' : ''}"></i>`).join('')}</div>`;
}
function splitPicture(q, option) {
  return `<div class="split-picture" role="img" aria-label="나눈 그림">${partitionWeights(q, option).map(weight => `<i style="flex:${weight}"></i>`).join('')}</div>`;
}
function successText(q, d) {
  if (q.type === 'equalPick') return '맞아! 모든 조각의 크기가 같아.';
  if (q.type === 'matchPick') return `맞아! 모양이 달라도 ${d}칸 중 ${q.n}칸이야.`;
  return `맞아! ${d}칸 중 ${q.n}칸이야.`;
}
function hintText(q, level, d) {
  if (!level) return '';
  if (q.type === 'equalPick') return level === 1 ? '조각들의 크기를 서로 비교해 봐.' : '큰 조각이 섞인 그림을 빼고 찾아보자.';
  if (q.type === 'matchPick') return level === 1 ? '전체를 나눈 칸 수는 같아. 칠한 칸을 세어 봐.' : `위 그림은 ${d}칸 중 ${q.n}칸을 칠했어. 아래 그림도 세어 보자.`;
  return level === 1 ? `막대 전체는 1이야. 같은 크기의 칸이 ${d}개 있어.` : `${d}칸 중 ${q.n}칸이야. 한 칸씩 세어 보자.`;
}
function learn() {
  const run = state.active;
  if (!run) { screen = 'home'; return home(); }
  const q = run.questions[run.index], a = run.answers[run.index], c = run.chapter, d = run.chapter.denominator ?? 10;
  const picking = q.type.endsWith('Pick');
  if (run.tutorial) return tutorial(run);
  const prompt = questionPrompt(q, c);
  const hint = hintText(q, a.hint, d);
  return `<section class="learning"><div class="lesson-top"><div><span class="eyebrow">${run.practice ? '복습 공방' : '에너지 공방'}</span><h2>${esc(c.title)}</h2></div>${button('pause', '잠깐 쉬기', 'quiet')}</div><div class="progress-row"><div class="progress-track"><div style="width:${runStats(run).completed / run.questions.length * 100}%"></div></div><span>${run.index + 1} / ${run.questions.length}</span></div>
    <div class="activity"><div class="instruction"><span class="momo-avatar">${robot()}</span><h1 id="instruction">${esc(prompt)}</h1>${button('listen', '♪', 'audio-button', 'aria-label="문제 다시 듣기"')}</div>
    ${q.type === 'fractionPaint' ? `<div class="target-number">${fraction(q.n)}</div>` : q.type === 'decimalPaint' ? `<div class="target-number">${decimalValue(q.n, d)}</div>` : ''}
    ${q.type === 'equalPick' ? '' : q.type === 'matchPick' ? `<div class="picture-target"><p>이 그림과 같은 만큼 찾아 줘.</p>${diagram(q.n, d, 0, q.order)}</div>` : picking && run.practice ? `<div class="picture-target">${diagram(q.n, d, q.layout ?? 1, q.order)}</div>` : bar(picking || a.solved ? q.n : 0, !picking && !a.solved, a.selected)}
    ${picking ? `<div class="choices ${['equalPick', 'matchPick'].includes(q.type) ? 'picture-choices' : ''}" role="group" aria-label="답 고르기">${q.choices.map(n => `<button data-action="choice" data-value="${n}" aria-label="${q.type === 'equalPick' ? `그림 ${q.choices.indexOf(n) + 1}` : q.type === 'matchPick' ? `${d}칸 중 ${n}칸 칠한 그림` : q.type === 'fractionPick' ? `${d}분의 ${n}` : decimalValue(n, d)}" class="choice ${a.choice === n ? 'chosen' : ''}" aria-pressed="${a.choice === n}" ${a.solved ? 'disabled' : ''}>${q.type === 'equalPick' ? splitPicture(q, n) : q.type === 'matchPick' ? diagram(n, d, q.layout === 1 ? 2 : 1, q.order) : q.type === 'fractionPick' ? fraction(n) : decimalValue(n, d)}</button>`).join('')}</div>` : `<p class="selection-count">${a.solved ? q.n : a.selected.length}칸을 칠했어</p>`}
    <div class="feedback ${a.solved ? 'success' : ''}" aria-live="polite">${a.solved ? `✓ ${successText(q, d)} ${q.type.startsWith('decimal') ? `<span class="equivalence">${fraction(q.n)} <b>=</b> ${decimalValue(q.n, d)}</span>` : q.type.startsWith('fraction') ? fraction(q.n) : ''}` : esc(feedback || hint || '천천히 해도 괜찮아. 직접 눌러 봐!')}</div>
    <div class="activity-actions">${a.solved ? button('next', run.index === run.questions.length - 1 ? '완성했어!' : '다음 만들기', 'primary large') : `${button('hint', '✦ 도와줘', 'secondary')}${button('check', '확인할래', 'primary large', picking && a.choice === null ? 'disabled' : '')}`}</div>
    ${a.hint >= 2 && !a.solved ? `<div class="extra-help">${button('demo', '모모가 하는 걸 볼래', 'quiet')}${button('pause', '잠깐 쉴래', 'quiet')}</div>` : ''}</div></section>`;
}
function tutorial(run) {
  const d = run.chapter.denominator ?? 10, n = Math.min(3, d - 1), step = Math.min(run.tutorialStep || 0, tutorialLength(run.chapter) - 1), type = run.chapter.type;
  const equal = type === 'equalPick', match = type === 'matchPick';
  const text = equal ? ['하나를 똑같은 크기로 나눠 보자.', '모든 조각의 크기가 같아야 해.'][step] : match ? ['전체를 똑같이 나누었어.', `${d}칸 중 ${n}칸을 칠했어.`, '방향이 달라도 칠한 양은 같아.'][step] : ['이 막대 전체가 1이야.', `${d}칸 중 ${n}칸을 칠했어.`, `${d}칸 중 ${n}칸은 ${d}분의 ${n}이야.`, `${d}분의 ${n}은 소수로 ${decimalValue(n, d)}이라고도 써.`][step];
  const visual = equal ? `<div class="split-examples"><div>${splitPicture({ n: 1, denominator: d }, 1)}<p>같게 나눴어 ✓</p></div>${step ? `<div>${splitPicture({ n: 1, denominator: d }, 2)}<p>크기가 달라</p></div>` : ''}</div>` : match ? `<div class="split-examples"><div>${diagram(step ? n : 0, d)}</div>${step === 2 ? `<div>${diagram(n, d, 1)}</div>` : ''}</div>` : bar(step ? n : 0, false, [], true);
  return `<section class="tutorial"><div class="lesson-top"><span class="eyebrow">모모와 먼저 해 봐요 · 연습 시범</span>${button('pause', '잠깐 쉬기', 'quiet')}</div><div class="instruction">${robot('tutorial-robot')}<h1>${text}</h1></div>${visual}${!equal && !match && step >= 2 ? `<div class="tutorial-equation">${fraction(n)}${step >= 3 ? `<b>=</b><strong>${decimalValue(n, d)}</strong>` : ''}</div>` : ''}<div class="activity-actions">${button('tutorialListen', '♪ 다시 듣기', 'secondary')}${button('tutorialNext', step === tutorialLength(run.chapter) - 1 ? '내가 해 볼래!' : '다음', 'primary large')}</div><p class="muted">시범은 ${run.questions.length}문제에 포함되지 않아요.</p></section>`;
}
function result() {
  const run = state.active; if (!run) return home();
  const stats = runStats(run), index = CHAPTERS.findIndex(c => c.id === run.chapter.id);
  const next = stats.passed && !run.practice && index >= 0 && index < CHAPTERS.length - 1;
  return `<section class="result-screen"><span class="eyebrow">오늘의 작은 완성</span>${robot()}<h1>에너지를 완성했어!</h1><p>${stats.passed ? '잘했어! 다음 만들기도 준비됐어.' : '끝까지 해냈구나! 새 숫자로 한 번 더 만나 보자.'}</p><div class="result-stats"><div><b>${run.questions.length}</b><span>완료한 문제</span></div><div><b>${run.questions.length - stats.errors}</b><span>첫 답이 맞은 문제</span></div><div><b>${stats.independent}</b><span>혼자 처음 맞힌 문제</span></div><div><b>${stats.assistedCorrect}</b><span>도움 후 처음 맞힌 문제</span></div><div><b>${stats.retryCorrect}</b><span>다시 풀어 맞힌 문제</span></div></div><p class="result-rule">${run.practice ? '다음 날 복습도 혼자 풀어 보며 확인해요. ' : ''}이 챕터 기준: 오답 ${run.errorLimit}개 미만 · 이번 오답 ${stats.errors}개${run.practice ? ' · 복습 기록' : ''}</p><div class="result-actions">${next ? button('nextChapter', '다음 챕터 만들기', 'primary large') : ''}${button('repeat', '새 숫자로 한 번 더', next ? 'secondary' : 'primary large')}${button('collection', '로봇 꾸미기', 'secondary')}${button('home', '오늘은 여기까지', 'quiet')}</div></section>`;
}
function collection() {
  return `<section class="collection"><span class="eyebrow">나만의 로봇</span><h1>모모에게 색을 입혀 줘.</h1><p>완성한 공방 ${state.history.length}개 · 좋아하는 색으로 꾸며 봐.</p>${robot()}<div class="paint-colors">${[['mint', '민트'], ['blue', '파랑'], ['pink', '분홍'], ['gold', '노랑']].map(([v, l]) => `<button data-action="color" data-value="${v}" class="paint ${v} ${state.color === v ? 'chosen' : ''}" aria-label="${l}" aria-pressed="${state.color === v}">${state.color === v ? '✓' : ''}</button>`).join('')}</div>${button('home', '공방으로 돌아가기', 'primary large')}</section>`;
}
function parent() {
  const draft = editId ? state.workbooks.find(w => w.id === editId) : null;
  const histories = [...state.history].reverse();
  const voiceReady = 'speechSynthesis' in window && speechSynthesis.getVoices().some(v => v.lang.startsWith('ko'));
  return `<section class="parent"><div class="section-title"><div><span class="eyebrow">보호자 공방</span><h1>학습을 준비하고 살펴봐요</h1></div>${button('home', '학습 화면', 'secondary')}</div><p class="muted">이 기기의 브라우저에 저장됩니다. 다른 기기로 옮길 때는 파일로 내보내 주세요.</p>${notice ? `<div class="notice" role="status">${esc(notice)}</div>` : ''}
    <div class="parent-grid"><section class="panel"><h2>학습 설정</h2><form id="settings-form"><label>챕터당 문제 수<input name="questionCount" type="number" min="1" max="20" step="1" required value="${state.settings.questionCount}"></label><p class="muted">1~20문제 중 선택할 수 있어요. 기본은 5문제입니다.</p><label>분수 기초의 칸 수<select name="denominator">${[2, 4, 5].map(d => `<option value="${d}" ${d === state.settings.denominator ? 'selected' : ''}>${d}칸</option>`).join('')}</select></label><p class="muted">기본 4칸입니다. 준비는 4칸, 분수 기초는 선택한 칸 수, 소수 한 자리는 10칸, 마지막 확장은 20칸으로 진행합니다. 문제 수와는 별개입니다.</p><label>다음 단계 기준<select name="errorLimit">${Array.from({ length: 5 }, (_, i) => i + 1).map(n => `<option value="${n}" ${state.settings.errorLimit === n ? 'selected' : ''}>오답 ${n}개 미만 (최대 ${n - 1}개)</option>`).join('')}</select></label><p class="muted">바꾼 기준은 새로 시작하는 챕터부터 적용됩니다.</p><label class="checkbox"><input type="checkbox" name="reducedMotion" ${state.settings.reducedMotion ? 'checked' : ''}> 움직임 줄이기</label><button class="primary" type="submit">설정 저장</button></form><div class="voice-status"><strong>음성 안내</strong><p>${voiceReady ? '한국어 음성을 사용할 수 있습니다.' : '한국어 음성을 아직 확인하지 못했습니다. 기기의 한국어 음성 설정을 확인해 주세요.'}</p>${button('voiceTest', '한국어 음성 들어보기', 'secondary')}<small>첫 버전은 기기 음성 합성을 사용합니다. 실제 태블릿에서 음성과 시각 시범을 확인해 주세요.</small></div></section>
    <section class="panel"><h2>${draft ? '교재 수정' : '내 교재 등록'}</h2><p class="muted">지원 유형을 고르면 숫자와 정답을 함께 바꿔 줍니다.</p><form id="workbook-form"><label>교재명 · 단원<input name="title" required maxlength="60" value="${esc(draft?.title || '')}" placeholder="예: 소수 첫째 자리 연습"></label><label>교재의 막대 칸 수<select name="denominator">${partitionOptions(draft?.denominator ?? state.settings.denominator)}</select></label><label>문제 유형<select name="type">${Object.entries(TYPES).filter(([id]) => id !== 'equalPick').map(([id, label]) => `<option value="${id}" ${draft?.type === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label><div class="form-row"><label>가장 작은 숫자<input name="min" type="number" min="1" max="19" value="${draft?.min || 1}" required></label><label>가장 큰 숫자<input name="max" type="number" min="1" max="19" value="${draft?.max || ((draft?.denominator ?? state.settings.denominator) - 1)}" required></label></div><label>지시 문구 (비워 두면 기본 안내)<textarea name="prompt" maxlength="160" placeholder="예: {decimal}만큼 칠해 줘.">${esc(draft?.prompt || '')}</textarea></label><p class="muted">숫자 자리: {n}은 칠할 칸 수, {fraction}은 분수, {decimal}은 소수입니다. 선택한 칸 수에 맞춰 자동 계산합니다. 고정된 정답 숫자 대신 이 표시를 넣어 주세요.</p><div class="form-actions"><button type="button" class="secondary" data-action="previewWorkbook">미리 보기</button><button type="submit" class="primary">${draft ? '새 버전 저장' : '교재 저장'}</button>${draft ? button('cancelEdit', '취소', 'quiet') : ''}</div><div id="workbook-preview" aria-live="polite">${preview || ''}</div></form><p class="muted">사진·PDF 자동 인식은 아직 지원하지 않습니다.</p></section></div>
    <section class="panel"><h2>등록한 교재</h2>${state.workbooks.length ? `<div class="saved-workbooks">${state.workbooks.map(w => `<div><span><strong>${esc(w.title)}</strong><small>${TYPES[w.type]} · ${w.denominator ?? 10}칸 · ${w.min}~${w.max} · 버전 ${w.version}</small></span><div>${button('custom', '학습 시작', 'secondary', `data-id="${esc(w.id)}"`)}${button('editWorkbook', '수정', 'quiet', `data-id="${esc(w.id)}"`)}${button('deleteWorkbook', '삭제', 'quiet', `data-id="${esc(w.id)}"`)}</div></div>`).join('')}</div>` : '<p class="muted">아직 등록한 교재가 없습니다.</p>'}</section>
    <section class="panel"><div class="section-title"><h2>학습 기록</h2><span class="soft-tag">완료 ${histories.length}회</span></div><p class="muted">독립 정답은 도움 없이 첫 답이 맞은 문제입니다. 도움 후 첫 정답과 재시도 정답은 구분합니다. 진급 기준 충족은 이해도 확정을 뜻하지 않습니다. 하루 뒤 복습 기록도 함께 살펴봐 주세요.</p>${state.active && !state.active.completedAt ? `<p>진행 중: ${esc(state.active.chapter.title)} · ${runStats(state.active).completed}/${state.active.questions.length}문제 완료 ${button('resume', '이어 하기', 'quiet')}</p>` : ''}${histories.length ? `<div class="table-scroll"><table><thead><tr><th>날짜 · 챕터</th><th>첫 오답</th><th>독립 정답</th><th>도움 후 첫 정답</th><th>재시도 정답</th><th>도움 사용</th><th>결과</th></tr></thead><tbody>${histories.map(h => { const s = runStats(h); return `<tr><td>${new Date(h.completedAt).toLocaleString('ko-KR')}<strong>${esc(h.chapter.title)} · ${h.chapter.denominator ?? 10}칸${h.practice ? ' (복습)' : ''}</strong></td><td>${s.errors}/${h.questions.length}</td><td>${s.independent}/${h.questions.length}</td><td>${s.assistedCorrect}/${h.questions.length}</td><td>${s.retryCorrect}/${h.questions.length}</td><td>${s.hints}/${h.questions.length}</td><td>${s.passed ? '기준 충족' : '반복 연습'}<small>오답 ${h.errorLimit}개 미만</small></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">챕터를 마치면 기록이 여기에 모입니다.</p>'}<label>보호자 메모<textarea id="notes" maxlength="4000" placeholder="학습 후 살펴본 점을 적어 주세요.">${esc(state.notes)}</textarea></label>${button('saveNotes', '메모 저장', 'secondary')}</section>
    <section class="panel"><h2>파일로 보관하기</h2><div class="backup-actions">${button('exportBackup', '전체 기록 백업', 'secondary')}${button('importBackup', '전체 백업 가져오기', 'secondary')}${button('exportWorkbooks', '교재만 내보내기', 'secondary')}${button('importWorkbooks', '교재 가져오기', 'secondary')}</div><input type="file" id="import-file" accept=".json,application/json" hidden><p class="muted">전체 백업을 가져오면 현재 기기의 기록과 교재를 교체합니다. 교재 가져오기는 기존 교재에 추가합니다.</p>${button('reset', '이 기기의 학습 데이터 삭제', 'danger')}</section></section>`;
}
function start(chapter, practice = false) {
  if (state.active && !state.active.completedAt && !confirm('진행 중인 챕터를 새 챕터로 바꿀까요? 아직 마치지 않은 회차는 사라집니다.')) return;
  state.active = createRun(chapter, state.settings, crypto.getRandomValues(new Uint32Array(1))[0], practice); save(); go('learn'); speak(document.querySelector('.tutorial h1').textContent);
}
function currentInstruction() {
  const r = state.active, q = r.questions[r.index], d = r.chapter.denominator ?? 10;
  let text = questionPrompt(q, r.chapter);
  if (q.type === 'fractionPaint') text += ` ${d} 분의 ${q.n}.`;
  if (q.type === 'decimalPaint') text += ` ${decimalValue(q.n, d)}.`;
  return text;
}
function workbookFromForm() {
  const f = new FormData(document.querySelector('#workbook-form'));
  const old = state.workbooks.find(w => w.id === editId);
  return validateWorkbook({ id: old?.id, version: old ? old.version + 1 : 1, title: f.get('title'), type: f.get('type'), denominator: Number(f.get('denominator')), min: Number(f.get('min')), max: Number(f.get('max')), prompt: f.get('prompt') });
}
function download(kind) {
  const data = kind === 'backup' ? { kind, version: VERSION, state } : { kind, version: VERSION, workbooks: state.workbooks };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `momo-${kind}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let importKind = '';
app.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]'); if (!target || target.disabled) return;
  if (target.tagName === 'A') event.preventDefault();
  const action = target.dataset.action, r = state.active, a = r?.answers[r.index];
  switch (action) {
    case 'home': go('home'); break;
    case 'parent': notice = ''; go('parent'); break;
    case 'collection': go('collection'); speak('모모에게 좋아하는 색을 입혀 줘.'); break;
    case 'start': start(CHAPTERS[state.unlocked]); break;
    case 'chapter': { const i = CHAPTERS.findIndex(c => c.id === target.dataset.id); if (i >= 0 && i <= state.unlocked) start(CHAPTERS[i]); break; }
    case 'custom': { const c = state.workbooks.find(w => w.id === target.dataset.id); if (c) start(c); break; }
    case 'review': { const c = reviewCandidate(state); if (c) start(c, true); break; }
    case 'resume': go('learn'); if (r?.completedAt) go('result'); else if (r && !r.tutorial) speak(currentInstruction()); break;
    case 'sound': state.settings.sound = !state.settings.sound; save(); render(); if (state.settings.sound) speak('소리가 켜졌어.'); else if ('speechSynthesis' in window) speechSynthesis.cancel(); break;
    case 'pause': save(); go('home'); break;
    case 'listen': speak(currentInstruction()); break;
    case 'tutorialListen': speak(document.querySelector('.tutorial h1').textContent); break;
    case 'tutorialNext':
      if (r.tutorialStep < tutorialLength(r.chapter) - 1) r.tutorialStep++; else { r.tutorial = false; r.tutorialStep = 0; }
      save(); render(); speak(r.tutorial ? document.querySelector('.tutorial h1').textContent : currentInstruction()); break;
    case 'cell': {
      if (!a || a.solved) break;
      const i = Number(target.dataset.index); a.selected = a.selected.includes(i) ? a.selected.filter(v => v !== i) : [...a.selected, i];
      feedback = ''; save(); render(); break;
    }
    case 'choice': if (a && !a.solved) { a.choice = Number(target.dataset.value); feedback = ''; save(); render(); } break;
    case 'check': {
      if (!a || a.solved) break;
      const q = r.questions[r.index], value = q.type.endsWith('Pick') ? a.choice : a.selected.length;
      if (value === null) break;
      const correct = submitAnswer(r, value);
      if (!correct) { if (a.attempts.length >= 2) a.hint = Math.max(2, a.hint); feedback = `한 번 더 살펴보자. ${hintText(q, 1, r.chapter.denominator ?? 10)}`; }
      else feedback = '';
      save(); render(); speak(correct ? successText(q, r.chapter.denominator ?? 10) : feedback); break;
    }
    case 'hint': if (a && !a.solved) { a.hint = Math.min(3, a.hint + 1); feedback = ''; save(); render(); speak(document.querySelector('.feedback').textContent); } break;
    case 'demo': {
      if (!a || a.solved) break;
      a.demoShown = true; a.hint = 3; save(); stopDemo();
      const q = r.questions[r.index];
      if (q.type === 'equalPick' || q.type === 'matchPick') {
        const correctChoice = document.querySelector(`[data-action="choice"][data-value="${q.n}"]`);
        correctChoice?.classList.add('demo-answer');
        document.querySelector('.feedback').textContent = q.type === 'equalPick' ? '이 그림은 모든 조각의 크기가 같아. 이제 직접 골라 봐.' : `두 그림 모두 ${r.chapter.denominator}칸 중 ${q.n}칸을 칠했어. 이제 직접 골라 봐.`;
        speak(document.querySelector('.feedback').textContent); break;
      }
      let count = 0;
      const area = document.querySelector('.bar-area');
      area.innerHTML = bar(0, false, [], true);
      speak(`${r.chapter.denominator ?? 10}칸 중 ${q.n}칸을 함께 세어 보자.`);
      demoTimer = setInterval(() => { count++; area.innerHTML = bar(count, false, [], true); if (count >= q.n) { clearInterval(demoTimer); feedback = '이제 네가 해 볼 차례야. 아래 버튼을 눌러 돌아와 줘.'; const f = document.querySelector('.feedback'); if (f) f.textContent = feedback; } }, state.settings.reducedMotion ? 80 : 500);
      const controls = document.querySelector('.activity-actions'); controls.innerHTML = button('backFromDemo', '내가 다시 해 볼래', 'primary large');
      document.querySelector('.extra-help')?.remove(); break;
    }
    case 'backFromDemo': stopDemo(); feedback = ''; render(); break;
    case 'next':
      if (!a?.solved) break;
      if (r.index === r.questions.length - 1) { finishRun(state); save(); go('result'); speak('에너지를 완성했어! 끝까지 해냈구나.'); }
      else { r.index++; feedback = ''; save(); render(); speak(currentInstruction()); }
      break;
    case 'repeat': { const c = structuredClone(r.chapter), practice = r.practice; start(c, practice); break; }
    case 'nextChapter': { const i = CHAPTERS.findIndex(c => c.id === r.chapter.id); if (runStats(r).passed && i >= 0 && i < CHAPTERS.length - 1) start(CHAPTERS[i + 1]); break; }
    case 'color': state.color = target.dataset.value; save(); render(); break;
    case 'voiceTest': { const sound = state.settings.sound; state.settings.sound = true; speak('안녕! 나는 모모야. 열 칸 중 세 칸을 칠해 보자.'); state.settings.sound = sound; break; }
    case 'previewWorkbook':
      try { const w = workbookFromForm(); preview = `<div class="preview-box"><strong>숫자가 이렇게 바뀝니다</strong>${[...new Set([w.min, Math.round((w.min + w.max) / 2), w.max])].map(n => `<p>${esc(questionPrompt({ n, type: w.type }, w))} ${w.type === 'fractionPaint' ? `(${n}/${w.denominator})` : w.type === 'decimalPaint' ? `(${decimalValue(n, w.denominator)})` : ''} <span>정답: ${w.type.endsWith('Pick') ? (w.type === 'fractionPick' ? `${n}/${w.denominator}` : decimalValue(n, w.denominator)) : `${n}칸`}</span></p>`).join('')}</div>`; document.querySelector('#workbook-preview').innerHTML = preview; }
      catch (e) { document.querySelector('#workbook-preview').textContent = e.message; } break;
    case 'editWorkbook': editId = target.dataset.id; preview = null; render(); document.querySelector('#workbook-form').scrollIntoView({ block: 'center' }); break;
    case 'cancelEdit': editId = null; preview = null; render(); break;
    case 'deleteWorkbook': if (confirm('이 교재를 삭제할까요? 완료한 학습 기록은 남습니다.')) { state.workbooks = state.workbooks.filter(w => w.id !== target.dataset.id); if (editId === target.dataset.id) editId = null; save(); render(); } break;
    case 'saveNotes': state.notes = document.querySelector('#notes').value; save(); notice = '메모를 저장했습니다.'; render(); break;
    case 'exportBackup': download('backup'); break;
    case 'exportWorkbooks': download('workbooks'); break;
    case 'importBackup': case 'importWorkbooks': importKind = action === 'importBackup' ? 'backup' : 'workbooks'; document.querySelector('#import-file').click(); break;
    case 'reset': if (confirm('이 기기의 모든 학습 기록·진행·교재·메모를 삭제할까요? 필요한 기록은 먼저 백업해 주세요.')) { state = initialState(); storageBlocked = false; save(); notice = '학습 데이터를 삭제했습니다.'; render(); } break;
  }
});
app.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'settings-form') {
    const f = new FormData(event.target);
    try { const questionCount = validateQuestionCount(Number(f.get('questionCount'))), denominator = validateDenominator(Number(f.get('denominator'))); Object.assign(state.settings, { questionCount, denominator }); }
    catch (e) { notice = e.message; render(); return; }
    state.settings.errorLimit = Number(f.get('errorLimit')); state.settings.reducedMotion = f.has('reducedMotion');
    state.settingsHistory.push({ ...state.settings, at: new Date().toISOString() }); notice = '설정을 저장했습니다. 새 챕터부터 적용됩니다.'; save(); render();
  }
  if (event.target.id === 'workbook-form') {
    try { const w = workbookFromForm(); if (!editId && state.workbooks.length >= 100) throw new Error('교재는 최대 100개까지 등록할 수 있습니다.'); state.workbooks = [...state.workbooks.filter(old => old.id !== w.id), w]; editId = null; preview = null; save(); notice = '교재를 저장했습니다. 학습 화면에서 선택할 수 있습니다.'; render(); }
    catch (e) { document.querySelector('#workbook-preview').textContent = e.message; }
  }
});
app.addEventListener('change', async event => {
  if (event.target.name === 'denominator' && event.target.closest('#workbook-form')) {
    const max = Number(event.target.value) - 1, form = event.target.form;
    form.elements.min.max = max; form.elements.max.max = max;
    form.elements.min.value = Math.min(Number(form.elements.min.value), max); form.elements.max.value = max;
    preview = null; document.querySelector('#workbook-preview').textContent = ''; return;
  }
  if (event.target.id !== 'import-file') return;
  try {
    const file = event.target.files[0]; if (!file) return;
    if (file.size > 5000000) throw new Error('파일은 5MB 이하로 준비해 주세요.');
    const imported = parseImport(await file.text(), importKind);
    if (!confirm(importKind === 'backup' ? '현재 기기의 기록·교재·설정을 이 백업으로 교체할까요?' : `${imported.length}개 교재를 추가할까요?`)) return;
    if (importKind === 'backup') { state = imported; storageBlocked = false; }
    else {
      if (state.workbooks.length + imported.length > 100) throw new Error('교재가 100개를 넘습니다.');
      state.workbooks.push(...imported.map(w => ({ ...w, id: crypto.randomUUID() })));
    }
    save(); notice = '파일을 가져왔습니다.'; editId = null; preview = null; render();
  } catch (e) { notice = e.message; render(); }
});
window.addEventListener('pagehide', save);
render();
