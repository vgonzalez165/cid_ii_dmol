(() => {
  'use strict';

const STORAGE_KEY = 'cid2_dam_quiz_v1';
const QUESTIONS_PER_ATTEMPT = 20;

const UNITS = [
  {
    id: 'ut01',
    code: 'UT01',
    title: 'Alfabetización digital y niveles de competencia',
    file: './ut01.json'
  },
  {
    id: 'ut02',
    code: 'UT02',
    title: 'Ciberseguridad. Amenazas y virus informáticos',
    file: './ut02.json'
  },
  {
    id: 'ut03',
    code: 'UT03',
    title: 'Ciudadanía digital en las redes sociales',
    file: './ut03.json'
  }
];

const unitBanks = new Map();

let store = loadStore();
let currentView = 'dashboard';
let pendingUnitId = null;
let quizState = null;
let lastResult = null;
let reviewFilter = 'all';
let confirmCallback = null;

// Referencias DOM
const dom = {
  fileAlert: document.getElementById('file-protocol-alert'),
  localJsonBtn: document.getElementById('local-json-btn'),
  localJsonInput: document.getElementById('local-json-input'),
  localLoadFeedback: document.getElementById('local-load-feedback'),
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  openProfileBtn: document.getElementById('open-profile-btn'),
  headerStudentName: document.getElementById('header-student-name'),

  views: {
    dashboard: document.getElementById('view-dashboard'),
    quiz: document.getElementById('view-quiz'),
    results: document.getElementById('view-results'),
    history: document.getElementById('view-history')
  },

  inlineWelcomeForm: document.getElementById('inline-welcome-form'),
  inlineStudentInput: document.getElementById('inline-student-input'),
  unitsAvailabilityNote: document.getElementById('units-availability-note'),
  unitLedger: document.getElementById('unit-ledger'),
  statAttempts: document.getElementById('stat-attempts'),
  statAvgGrade: document.getElementById('stat-avg-grade'),
  statBestGrade: document.getElementById('stat-best-grade'),
  statAccuracy: document.getElementById('stat-accuracy'),
  dashboardUnitSummary: document.getElementById('dashboard-unit-summary'),
  dashboardToHistoryBtn: document.getElementById('dashboard-to-history-btn'),

  quizUnitCode: document.getElementById('quiz-unit-code'),
  quizUnitTitle: document.getElementById('quiz-unit-title'),
  quizProgressText: document.getElementById('quiz-progress-text'),
  quizCorrectCount: document.getElementById('quiz-correct-count'),
  quizWrongCount: document.getElementById('quiz-wrong-count'),
  quizTimer: document.getElementById('quiz-timer'),
  quizExitBtn: document.getElementById('quiz-exit-btn'),
  quizProgressBar: document.querySelector('.progress-track'),
  quizProgressFill: document.getElementById('quiz-progress-fill'),
  quizQuestionText: document.getElementById('quiz-question-text'),
  quizOptions: document.getElementById('quiz-options'),
  quizFeedback: document.getElementById('quiz-feedback'),
  quizFeedbackStatus: document.getElementById('quiz-feedback-status'),
  quizFeedbackExplanation: document.getElementById('quiz-feedback-explanation'),
  quizNextBtn: document.getElementById('quiz-next-btn'),

  resultsUnitCode: document.getElementById('results-unit-code'),
  resultsUnitName: document.getElementById('results-unit-name'),
  resultsPbBadge: document.getElementById('results-pb-badge'),
  resultsScore: document.getElementById('results-score'),
  resultsGrade: document.getElementById('results-grade'),
  resultsPercent: document.getElementById('results-percent'),
  resultsDuration: document.getElementById('results-duration'),
  resultsRepeatBtn: document.getElementById('results-repeat-btn'),
  resultsHomeBtn: document.getElementById('results-home-btn'),
  reviewFilterAll: document.getElementById('review-filter-all'),
  reviewFilterWrong: document.getElementById('review-filter-wrong'),
  reviewList: document.getElementById('review-list'),

  historyStudentSubtitle: document.getElementById('history-student-subtitle'),
  clearHistoryBtn: document.getElementById('clear-history-btn'),
  histStatAttempts: document.getElementById('hist-stat-attempts'),
  histStatAvg: document.getElementById('hist-stat-avg'),
  histStatBest: document.getElementById('hist-stat-best'),
  histStatAccuracy: document.getElementById('hist-stat-accuracy'),
  masteryTbody: document.getElementById('mastery-tbody'),
  historyUnitFilter: document.getElementById('history-unit-filter'),
  attemptsEmpty: document.getElementById('attempts-empty'),
  attemptsTableWrap: document.getElementById('attempts-table-wrap'),
  attemptsTbody: document.getElementById('attempts-tbody'),
  emptyToUnitsBtn: document.getElementById('empty-to-units-btn'),

  profileDialog: document.getElementById('profile-dialog'),
  closeProfileBtn: document.getElementById('close-profile-btn'),
  profileForm: document.getElementById('profile-form'),
  profileNameInput: document.getElementById('profile-name-input'),
  profileFormError: document.getElementById('profile-form-error'),
  savedProfilesBlock: document.getElementById('saved-profiles-block'),
  savedProfilesList: document.getElementById('saved-profiles-list'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmDialogTitle: document.getElementById('confirm-dialog-title'),
  confirmDialogMessage: document.getElementById('confirm-dialog-message'),
  confirmCloseBtn: document.getElementById('confirm-close-btn'),
  confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
  confirmAcceptBtn: document.getElementById('confirm-accept-btn')
};

// --- Utilidades de almacenamiento y perfil ---

function createDefaultStore() {
  return {
    version: 1,
    activeStudentKey: null,
    students: {}
  };
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultStore();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.students !== 'object') {
      return createDefaultStore();
    }
    return {
      version: 1,
      activeStudentKey: typeof parsed.activeStudentKey === 'string' ? parsed.activeStudentKey : null,
      students: parsed.students
    };
  } catch {
    return createDefaultStore();
  }
}

function saveStore() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Silencioso si localStorage no está disponible o alcanza cuota
  }
}

function normalizeStudentKey(rawName) {
  return rawName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getActiveStudent() {
  if (!store.activeStudentKey) return null;
  const student = store.students[store.activeStudentKey];
  if (!student) {
    store.activeStudentKey = null;
    return null;
  }
  if (!Array.isArray(student.attempts)) {
    student.attempts = [];
  }
  return student;
}

function setActiveStudentByName(rawName) {
  const cleanName = rawName.trim().replace(/\s+/g, ' ');
  const key = normalizeStudentKey(cleanName);
  if (!cleanName || !key) return null;

  if (!store.students[key]) {
    store.students[key] = {
      name: cleanName,
      createdAt: new Date().toISOString(),
      attempts: []
    };
  } else {
    store.students[key].name = cleanName;
  }

  store.activeStudentKey = key;
  saveStore();
  return store.students[key];
}

function switchStudentProfile(key) {
  if (!store.students[key]) return;
  store.activeStudentKey = key;
  saveStore();
}

function deleteStudentProfile(key) {
  if (!store.students[key]) return;
  delete store.students[key];
  if (store.activeStudentKey === key) {
    const remainingKeys = Object.keys(store.students);
    store.activeStudentKey = remainingKeys.length > 0 ? remainingKeys[0] : null;
  }
  saveStore();
}

// --- Utilidades de formato y aleatoriedad ---

function shuffleArray(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formatea de forma segura código inline (`...`), negrita (**...**) y cursiva (*...*) escapando antes cualquier etiqueta HTML/XML.
 */
function formatRichText(text) {
  const str = String(text ?? '');
  const parts = str.split(/(`[^`]+`)/g);
  return parts
    .map((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        const inner = part.slice(1, -1);
        return `<code>${escapeHtml(inner)}</code>`;
      }
      const escaped = escapeHtml(part);
      return escaped
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    })
    .join('');
}

function formatGrade(grade) {
  return grade.toFixed(1).replace('.', ',');
}

function formatDuration(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatDateTime(iso) {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return iso;
  }
}

function computeStats(attempts) {
  if (!attempts || attempts.length === 0) {
    return {
      count: 0,
      avgGrade: null,
      bestGrade: null,
      accuracy: null
    };
  }

  let gradeSum = 0;
  let bestGrade = -1;
  let correctSum = 0;
  let totalSum = 0;

  for (const att of attempts) {
    const g = Number(att.grade) || 0;
    gradeSum += g;
    if (g > bestGrade) bestGrade = g;
    correctSum += Number(att.correct) || 0;
    totalSum += Number(att.total) || 0;
  }

  return {
    count: attempts.length,
    avgGrade: gradeSum / attempts.length,
    bestGrade,
    accuracy: totalSum > 0 ? Math.round((correctSum / totalSum) * 100) : 0
  };
}

// --- Carga de bancos JSON ---

function isValidQuestion(item) {
  return (
    item &&
    typeof item.pregunta === 'string' &&
    Array.isArray(item.opciones) &&
    item.opciones.length >= 2 &&
    typeof item.respuesta_correcta === 'string' &&
    item.opciones.includes(item.respuesta_correcta)
  );
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      cache: 'no-cache',
      signal: controller ? controller.signal : undefined
    });
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

async function loadAllUnits() {
  let loadedCount = 0;

  try {
    const results = await Promise.allSettled(
      UNITS.map(async (unit) => {
        const response = await fetchWithTimeout(unit.file, 8000);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error('Banco vacío');
        }
        const valid = data.filter(isValidQuestion);
        if (valid.length === 0) {
          throw new Error('Sin preguntas válidas');
        }
        return { unit, questions: valid };
      })
    );

    results.forEach((res, idx) => {
      const unit = UNITS[idx];
      if (res.status === 'fulfilled') {
        loadedCount += 1;
        unitBanks.set(unit.id, {
          ...unit,
          status: 'available',
          questions: res.value.questions
        });
      } else {
        unitBanks.set(unit.id, {
          ...unit,
          status: 'unavailable',
          questions: []
        });
      }
    });
  } catch {
    UNITS.forEach((unit) => {
      if (!unitBanks.has(unit.id)) {
        unitBanks.set(unit.id, {
          ...unit,
          status: 'unavailable',
          questions: []
        });
      }
    });
  } finally {
    if (loadedCount === 0 && window.location.protocol === 'file:') {
      dom.fileAlert.hidden = false;
    } else {
      dom.fileAlert.hidden = true;
    }

    renderHeaderStudent();
    renderDashboard();
    renderHistory();
  }
}

async function handleLocalJsonFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  let loadedFromPicker = 0;
  const ignored = [];

  for (const file of files) {
    const cleanName = file.name.trim().toLowerCase();
    const matchedUnit = UNITS.find(
      (u) => u.file.replace('./', '').toLowerCase() === cleanName
    );
    if (!matchedUnit) {
      ignored.push(file.name);
      continue;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = Array.isArray(parsed) ? parsed.filter(isValidQuestion) : [];
      if (valid.length === 0) {
        ignored.push(file.name);
        continue;
      }
      unitBanks.set(matchedUnit.id, {
        ...matchedUnit,
        status: 'available',
        questions: valid
      });
      loadedFromPicker += 1;
    } catch {
      ignored.push(file.name);
    }
  }

  if (loadedFromPicker > 0) {
    dom.fileAlert.hidden = true;
    dom.localLoadFeedback.hidden = true;
    renderDashboard();
    renderHistory();
  } else {
    dom.localLoadFeedback.hidden = false;
    dom.localLoadFeedback.textContent =
      ignored.length > 0
        ? `No se encontraron preguntas válidas en: ${ignored.join(', ')}. Selecciona ut01.json, ut02.json o ut03.json.`
        : 'No se pudo cargar ningún archivo válido.';
  }
}

// --- Navegación entre vistas ---

function switchView(viewName) {
  currentView = viewName;
  Object.entries(dom.views).forEach(([key, el]) => {
    el.hidden = key !== viewName;
  });

  const activeNav = viewName === 'history' ? 'history' : 'dashboard';
  dom.navTabs.forEach((tab) => {
    const match = tab.dataset.nav === activeNav && viewName !== 'quiz';
    tab.classList.toggle('is-active', match);
    if (match) {
      tab.setAttribute('aria-current', 'page');
    } else {
      tab.removeAttribute('aria-current');
    }
  });

  if (viewName === 'dashboard') {
    renderDashboard();
  } else if (viewName === 'history') {
    renderHistory();
  }
}

function requestExitQuiz(targetAction) {
  if (!quizState) {
    targetAction();
    return;
  }

  const answeredCount = quizState.answers.filter((a) => a !== null).length;
  if (answeredCount === 0) {
    stopQuizTimer();
    quizState = null;
    targetAction();
    return;
  }

  openConfirmDialog(
    'Abandonar cuestionario',
    `Llevas ${answeredCount} de ${quizState.questions.length} preguntas respondidas. Si sales ahora, este intento no se guardará en tu historial.`,
    'Salir sin guardar',
    () => {
      stopQuizTimer();
      quizState = null;
      targetAction();
    }
  );
}

// --- Renderizado del encabezado y panel principal ---

function renderHeaderStudent() {
  const student = getActiveStudent();
  if (student) {
    dom.headerStudentName.textContent = student.name;
    dom.openProfileBtn.classList.remove('is-anonymous');
  } else {
    dom.headerStudentName.textContent = 'Sin identificar';
    dom.openProfileBtn.classList.add('is-anonymous');
  }
}

function renderDashboard() {
  const student = getActiveStudent();
  dom.inlineWelcomeForm.hidden = Boolean(student);

  const availableUnits = UNITS.filter((u) => unitBanks.get(u.id)?.status === 'available');
  dom.unitsAvailabilityNote.textContent = `${availableUnits.length} de ${UNITS.length} unidades activas`;

  // Renderizar filas del ledger
  dom.unitLedger.innerHTML = '';
  for (const unitMeta of UNITS) {
    const bank = unitBanks.get(unitMeta.id) || { ...unitMeta, status: 'unavailable', questions: [] };
    const isAvailable = bank.status === 'available';

    const row = document.createElement('div');
    row.className = `unit-row${isAvailable ? '' : ' is-unavailable'}`;
    row.setAttribute('role', 'listitem');

    const badge = document.createElement('span');
    badge.className = 'unit-badge';
    badge.textContent = bank.code;

    const info = document.createElement('div');
    info.className = 'unit-info';

    const titleEl = document.createElement('h3');
    titleEl.className = 'unit-name';
    titleEl.textContent = bank.title;

    const meta = document.createElement('div');
    meta.className = 'unit-meta';

    if (isAvailable) {
      const bankCount = document.createElement('span');
      bankCount.className = 'unit-meta-pill';
      bankCount.textContent = `${bank.questions.length} preguntas disponibles`;
      meta.appendChild(bankCount);

      const unitAttempts = student ? student.attempts.filter((a) => a.unitId === bank.id) : [];
      const unitStats = computeStats(unitAttempts);

      const progressEl = document.createElement('span');
      progressEl.className = 'unit-meta-pill';
      if (unitStats.count > 0) {
        const intentoLabel = unitStats.count === 1 ? '1 intento' : `${unitStats.count} intentos`;
        progressEl.textContent = `Mejor nota: ${formatGrade(unitStats.bestGrade)} (${intentoLabel})`;
      } else {
        progressEl.textContent = 'Sin intentos aún';
      }
      meta.appendChild(progressEl);
    } else {
      const pendingText = document.createElement('span');
      pendingText.className = 'unit-meta-pill';
      pendingText.textContent = 'Cuestionario aún no publicado en esta carpeta';
      meta.appendChild(pendingText);
    }

    info.appendChild(titleEl);
    info.appendChild(meta);

    const actionWrap = document.createElement('div');
    actionWrap.className = 'unit-row-action';

    if (isAvailable) {
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'btn btn-primary btn-sm';
      startBtn.textContent = 'Empezar práctica';
      startBtn.addEventListener('click', () => handleStartUnit(bank.id));
      actionWrap.appendChild(startBtn);
    } else {
      const statusSpan = document.createElement('span');
      statusSpan.className = 'unit-status-pending';
      statusSpan.textContent = 'Pendiente de publicar';
      actionWrap.appendChild(statusSpan);
    }

    row.appendChild(badge);
    row.appendChild(info);
    row.appendChild(actionWrap);
    dom.unitLedger.appendChild(row);
  }

  // Estadísticas globales del alumno
  const attempts = student ? student.attempts : [];
  const stats = computeStats(attempts);
  dom.statAttempts.textContent = String(stats.count);
  dom.statAvgGrade.textContent = stats.avgGrade !== null ? formatGrade(stats.avgGrade) : '—';
  dom.statBestGrade.textContent = stats.bestGrade !== null ? formatGrade(stats.bestGrade) : '—';
  dom.statAccuracy.textContent = stats.accuracy !== null ? `${stats.accuracy} %` : '—';

  // Resumen compacto por unidad
  if (stats.count > 0) {
    dom.dashboardUnitSummary.hidden = false;
    dom.dashboardUnitSummary.innerHTML = '';
    for (const unitMeta of UNITS) {
      const bank = unitBanks.get(unitMeta.id);
      if (!bank || bank.status !== 'available') continue;
      const unitAttempts = attempts.filter((a) => a.unitId === unitMeta.id);
      const uStats = computeStats(unitAttempts);

      const chip = document.createElement('div');
      chip.className = 'unit-summary-chip';

      const codeStrong = document.createElement('strong');
      codeStrong.textContent = unitMeta.code;

      const summaryText = document.createElement('span');
      summaryText.textContent =
        uStats.count > 0
          ? `Media ${formatGrade(uStats.avgGrade)} (${uStats.count})`
          : 'Sin intentos';

      chip.appendChild(codeStrong);
      chip.appendChild(summaryText);
      dom.dashboardUnitSummary.appendChild(chip);
    }
  } else {
    dom.dashboardUnitSummary.hidden = true;
    dom.dashboardUnitSummary.innerHTML = '';
  }
}

// --- Lógica del cuestionario activo ---

function handleStartUnit(unitId) {
  const student = getActiveStudent();
  if (!student) {
    pendingUnitId = unitId;
    openProfileDialog(true);
    return;
  }
  startQuiz(unitId);
}

function startQuiz(unitId) {
  const bank = unitBanks.get(unitId);
  if (!bank || bank.status !== 'available') return;

  const drawCount = Math.min(QUESTIONS_PER_ATTEMPT, bank.questions.length);
  const selectedQuestions = shuffleArray(bank.questions)
    .slice(0, drawCount)
    .map((q) => ({
      id: q.id,
      pregunta: q.pregunta,
      opciones: shuffleArray(q.opciones),
      respuesta_correcta: q.respuesta_correcta,
      explicacion: q.explicacion || ''
    }));

  stopQuizTimer();
  quizState = {
    unitId: bank.id,
    unitCode: bank.code,
    unitTitle: bank.title,
    questions: selectedQuestions,
    currentIndex: 0,
    answers: new Array(selectedQuestions.length).fill(null),
    startedAt: Date.now(),
    elapsedSec: 0,
    timerId: null
  };

  quizState.timerId = window.setInterval(() => {
    if (!quizState) return;
    quizState.elapsedSec = Math.floor((Date.now() - quizState.startedAt) / 1000);
    dom.quizTimer.textContent = formatDuration(quizState.elapsedSec);
  }, 1000);

  dom.quizUnitCode.textContent = bank.code;
  dom.quizUnitTitle.textContent = bank.title;
  dom.quizTimer.textContent = '00:00';

  switchView('quiz');
  renderCurrentQuestion();
}

function stopQuizTimer() {
  if (quizState && quizState.timerId !== null) {
    window.clearInterval(quizState.timerId);
    quizState.timerId = null;
  }
}

function renderCurrentQuestion() {
  if (!quizState) return;
  const total = quizState.questions.length;
  const idx = quizState.currentIndex;
  const q = quizState.questions[idx];
  const answer = quizState.answers[idx];

  const correctCount = quizState.answers.filter((a) => a && a.isCorrect).length;
  const wrongCount = quizState.answers.filter((a) => a && !a.isCorrect).length;

  dom.quizProgressText.textContent = `Pregunta ${idx + 1} de ${total}`;
  dom.quizCorrectCount.textContent = `${correctCount} ${correctCount === 1 ? 'acierto' : 'aciertos'}`;
  dom.quizWrongCount.textContent = `${wrongCount} ${wrongCount === 1 ? 'fallo' : 'fallos'}`;
  dom.quizProgressBar.setAttribute('aria-valuemax', String(total));
  dom.quizProgressBar.setAttribute('aria-valuenow', String(idx + 1));
  dom.quizProgressFill.style.width = `${((idx + 1) / total) * 100}%`;

  dom.quizQuestionText.innerHTML = formatRichText(q.pregunta);
  dom.quizOptions.innerHTML = '';

  q.opciones.forEach((optText, optIdx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-btn';
    btn.dataset.optionIndex = String(optIdx);

    const keyBadge = document.createElement('span');
    keyBadge.className = 'option-key';
    keyBadge.textContent = String(optIdx + 1);

    const textSpan = document.createElement('span');
    textSpan.className = 'option-text';
    textSpan.innerHTML = formatRichText(optText);

    btn.appendChild(keyBadge);
    btn.appendChild(textSpan);

    if (answer !== null) {
      btn.disabled = true;
      if (optText === q.respuesta_correcta) {
        btn.classList.add('is-correct');
      } else if (optText === answer.selected && !answer.isCorrect) {
        btn.classList.add('is-wrong');
      } else {
        btn.classList.add('is-dimmed');
      }
    } else {
      btn.addEventListener('click', () => selectOption(optText));
    }

    dom.quizOptions.appendChild(btn);
  });

  if (answer !== null) {
    dom.quizFeedback.hidden = false;
    dom.quizFeedback.classList.toggle('is-correct', answer.isCorrect);
    dom.quizFeedback.classList.toggle('is-wrong', !answer.isCorrect);
    dom.quizFeedbackStatus.textContent = answer.isCorrect
      ? 'Respuesta correcta'
      : 'Respuesta incorrecta';
    dom.quizFeedbackExplanation.innerHTML = formatRichText(q.explicacion);
    dom.quizNextBtn.hidden = false;
    dom.quizNextBtn.textContent = idx === total - 1 ? 'Ver resultados' : 'Siguiente pregunta';
  } else {
    dom.quizFeedback.hidden = true;
    dom.quizFeedback.classList.remove('is-correct', 'is-wrong');
    dom.quizFeedbackStatus.textContent = '';
    dom.quizFeedbackExplanation.textContent = '';
    dom.quizNextBtn.hidden = true;
  }
}

function selectOption(selectedText) {
  if (!quizState) return;
  const idx = quizState.currentIndex;
  if (quizState.answers[idx] !== null) return;

  const q = quizState.questions[idx];
  const isCorrect = selectedText === q.respuesta_correcta;
  quizState.answers[idx] = {
    selected: selectedText,
    isCorrect
  };

  renderCurrentQuestion();
  dom.quizNextBtn.focus({ preventScroll: true });
}

function advanceQuiz() {
  if (!quizState) return;
  const idx = quizState.currentIndex;
  if (quizState.answers[idx] === null) return;

  if (idx < quizState.questions.length - 1) {
    quizState.currentIndex += 1;
    renderCurrentQuestion();
  } else {
    finishQuiz();
  }
}

function finishQuiz() {
  if (!quizState) return;
  const durationSec = Math.max(1, Math.floor((Date.now() - quizState.startedAt) / 1000));
  stopQuizTimer();

  const total = quizState.questions.length;
  const correct = quizState.answers.filter((a) => a && a.isCorrect).length;
  const grade = Math.round(((correct / total) * 10) * 10) / 10;

  const student = getActiveStudent();
  let isNewBest = false;

  if (student) {
    const prevAttempts = student.attempts.filter((a) => a.unitId === quizState.unitId);
    const prevBest = prevAttempts.reduce((max, a) => Math.max(max, Number(a.grade) || 0), -1);
    isNewBest = prevAttempts.length === 0 || grade > prevBest;

    student.attempts.push({
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      unitId: quizState.unitId,
      unitCode: quizState.unitCode,
      date: new Date().toISOString(),
      correct,
      total,
      grade,
      durationSec
    });
    saveStore();
  }

  lastResult = {
    unitId: quizState.unitId,
    unitCode: quizState.unitCode,
    unitTitle: quizState.unitTitle,
    correct,
    total,
    grade,
    percent: Math.round((correct / total) * 100),
    durationSec,
    isNewBest,
    items: quizState.questions.map((q, i) => ({
      index: i + 1,
      pregunta: q.pregunta,
      selected: quizState.answers[i].selected,
      correctAnswer: q.respuesta_correcta,
      isCorrect: quizState.answers[i].isCorrect,
      explicacion: q.explicacion
    }))
  };

  quizState = null;
  reviewFilter = 'all';
  renderResults();
  switchView('results');
}

// --- Renderizado de resultados y revisión ---

function renderResults() {
  if (!lastResult) return;

  dom.resultsUnitCode.textContent = lastResult.unitCode;
  dom.resultsUnitName.textContent = lastResult.unitTitle;
  dom.resultsPbBadge.hidden = !lastResult.isNewBest;

  dom.resultsScore.textContent = `${lastResult.correct} / ${lastResult.total}`;
  dom.resultsGrade.textContent = formatGrade(lastResult.grade);
  dom.resultsPercent.textContent = `${lastResult.percent} %`;
  dom.resultsDuration.textContent = formatDuration(lastResult.durationSec);

  const wrongCount = lastResult.items.filter((i) => !i.isCorrect).length;
  dom.reviewFilterAll.textContent = `Todas (${lastResult.total})`;
  dom.reviewFilterWrong.textContent = `Solo falladas (${wrongCount})`;
  dom.reviewFilterWrong.disabled = wrongCount === 0;

  if (wrongCount === 0 && reviewFilter === 'wrong') {
    reviewFilter = 'all';
  }

  dom.reviewFilterAll.classList.toggle('is-active', reviewFilter === 'all');
  dom.reviewFilterWrong.classList.toggle('is-active', reviewFilter === 'wrong');

  const itemsToShow =
    reviewFilter === 'wrong'
      ? lastResult.items.filter((i) => !i.isCorrect)
      : lastResult.items;

  dom.reviewList.innerHTML = '';
  for (const item of itemsToShow) {
    const card = document.createElement('article');
    card.className = `review-item${item.isCorrect ? '' : ' is-wrong'}`;

    const head = document.createElement('div');
    head.className = 'review-item-head';

    const numSpan = document.createElement('span');
    numSpan.className = 'review-num';
    numSpan.textContent = `Pregunta ${item.index}`;

    const badge = document.createElement('span');
    badge.className = `review-badge ${item.isCorrect ? 'is-correct' : 'is-wrong'}`;
    badge.textContent = item.isCorrect ? 'Correcta' : 'Incorrecta';

    head.appendChild(numSpan);
    head.appendChild(badge);

    const qEl = document.createElement('p');
    qEl.className = 'review-question';
    qEl.innerHTML = formatRichText(item.pregunta);

    const answersDiv = document.createElement('div');
    answersDiv.className = 'review-answers';

    const userLine = document.createElement('div');
    userLine.className = 'review-answer-line';
    userLine.innerHTML = `<strong>Tu respuesta:</strong> ${formatRichText(item.selected)}`;
    answersDiv.appendChild(userLine);

    if (!item.isCorrect) {
      const correctLine = document.createElement('div');
      correctLine.className = 'review-answer-line';
      correctLine.innerHTML = `<strong>Respuesta correcta:</strong> ${formatRichText(item.correctAnswer)}`;
      answersDiv.appendChild(correctLine);
    }

    card.appendChild(head);
    card.appendChild(qEl);
    card.appendChild(answersDiv);

    if (item.explicacion) {
      const expEl = document.createElement('p');
      expEl.className = 'review-explanation';
      expEl.innerHTML = formatRichText(item.explicacion);
      card.appendChild(expEl);
    }

    dom.reviewList.appendChild(card);
  }
}

// --- Renderizado de historial y estadísticas ---

function renderHistory() {
  const student = getActiveStudent();
  const attempts = student ? student.attempts : [];

  if (student) {
    dom.historyStudentSubtitle.textContent = `Resultados guardados en este equipo para ${student.name}.`;
  } else {
    dom.historyStudentSubtitle.textContent = 'Identifícate con tu nombre para comenzar a registrar tus intentos.';
  }

  dom.clearHistoryBtn.hidden = !(student && attempts.length > 0);

  const stats = computeStats(attempts);
  dom.histStatAttempts.textContent = String(stats.count);
  dom.histStatAvg.textContent = stats.avgGrade !== null ? formatGrade(stats.avgGrade) : '—';
  dom.histStatBest.textContent = stats.bestGrade !== null ? formatGrade(stats.bestGrade) : '—';
  dom.histStatAccuracy.textContent = stats.accuracy !== null ? `${stats.accuracy} %` : '—';

  // Tabla de progreso por unidad
  dom.masteryTbody.innerHTML = '';
  for (const unitMeta of UNITS) {
    const unitAttempts = attempts
      .filter((a) => a.unitId === unitMeta.id)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const uStats = computeStats(unitAttempts);

    const tr = document.createElement('tr');

    const tdUnit = document.createElement('td');
    const codeBadge = document.createElement('span');
    codeBadge.className = 'unit-badge';
    codeBadge.textContent = unitMeta.code;
    const titleSpan = document.createElement('span');
    titleSpan.textContent = ` ${unitMeta.title}`;
    tdUnit.appendChild(codeBadge);
    tdUnit.appendChild(titleSpan);

    const tdCount = document.createElement('td');
    tdCount.className = 'num';
    tdCount.textContent = String(uStats.count);

    const tdAvg = document.createElement('td');
    tdAvg.className = 'num';
    tdAvg.textContent = uStats.avgGrade !== null ? formatGrade(uStats.avgGrade) : '—';

    const tdBest = document.createElement('td');
    tdBest.className = 'num';
    tdBest.textContent = uStats.bestGrade !== null ? formatGrade(uStats.bestGrade) : '—';

    const tdLast = document.createElement('td');
    tdLast.className = 'num';
    tdLast.textContent = unitAttempts.length > 0 ? formatDateTime(unitAttempts[0].date) : '—';

    tr.appendChild(tdUnit);
    tr.appendChild(tdCount);
    tr.appendChild(tdAvg);
    tr.appendChild(tdBest);
    tr.appendChild(tdLast);
    dom.masteryTbody.appendChild(tr);
  }

  // Tabla filtrada de intentos (más recientes primero)
  const filterUnit = dom.historyUnitFilter.value;
  const filteredAttempts = attempts
    .filter((a) => filterUnit === 'all' || a.unitId === filterUnit)
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  if (filteredAttempts.length === 0) {
    dom.attemptsEmpty.hidden = false;
    dom.attemptsTableWrap.hidden = true;
    dom.attemptsTbody.innerHTML = '';
    return;
  }

  dom.attemptsEmpty.hidden = true;
  dom.attemptsTableWrap.hidden = false;
  dom.attemptsTbody.innerHTML = '';

  for (const att of filteredAttempts) {
    const tr = document.createElement('tr');

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDateTime(att.date);

    const tdUnit = document.createElement('td');
    const unitBadge = document.createElement('span');
    unitBadge.className = 'unit-badge';
    unitBadge.textContent = att.unitCode || att.unitId.toUpperCase();
    tdUnit.appendChild(unitBadge);

    const tdScore = document.createElement('td');
    tdScore.className = 'num';
    tdScore.textContent = `${att.correct}/${att.total}`;

    const tdGrade = document.createElement('td');
    tdGrade.className = 'num';
    const gradeChip = document.createElement('span');
    const gradeNum = Number(att.grade) || 0;
    gradeChip.className = `grade-chip ${gradeNum >= 5 ? 'grade-pass' : 'grade-fail'}`;
    gradeChip.textContent = formatGrade(gradeNum);
    tdGrade.appendChild(gradeChip);

    const tdDur = document.createElement('td');
    tdDur.className = 'num';
    tdDur.textContent = formatDuration(att.durationSec || 0);

    tr.appendChild(tdDate);
    tr.appendChild(tdUnit);
    tr.appendChild(tdScore);
    tr.appendChild(tdGrade);
    tr.appendChild(tdDur);
    dom.attemptsTbody.appendChild(tr);
  }
}

// --- Gestión de modales (Perfil de alumno y Confirmación) ---

function openProfileDialog(fromQuizStart = false) {
  if (!fromQuizStart) {
    pendingUnitId = null;
  }
  const active = getActiveStudent();
  dom.profileNameInput.value = active && !fromQuizStart ? active.name : '';
  dom.profileFormError.hidden = true;
  renderSavedProfilesList();

  if (typeof dom.profileDialog.showModal === 'function') {
    dom.profileDialog.showModal();
  } else {
    dom.profileDialog.setAttribute('open', '');
  }
  dom.profileNameInput.focus();
}

function closeProfileDialog() {
  if (typeof dom.profileDialog.close === 'function') {
    dom.profileDialog.close();
  } else {
    dom.profileDialog.removeAttribute('open');
  }
}

function renderSavedProfilesList() {
  const keys = Object.keys(store.students).sort((a, b) =>
    store.students[a].name.localeCompare(store.students[b].name, 'es')
  );

  if (keys.length === 0) {
    dom.savedProfilesBlock.hidden = true;
    dom.savedProfilesList.innerHTML = '';
    return;
  }

  dom.savedProfilesBlock.hidden = false;
  dom.savedProfilesList.innerHTML = '';

  for (const key of keys) {
    const prof = store.students[key];
    const attempts = Array.isArray(prof.attempts) ? prof.attempts : [];
    const stats = computeStats(attempts);
    const isCurrent = key === store.activeStudentKey;

    const li = document.createElement('li');
    li.className = `saved-profile-item${isCurrent ? ' is-current' : ''}`;

    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'saved-profile-switch';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'saved-profile-name';
    nameSpan.textContent = prof.name;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'saved-profile-meta';
    metaSpan.textContent =
      stats.count > 0
        ? `${stats.count} ${stats.count === 1 ? 'intento' : 'intentos'}, mejor nota ${formatGrade(stats.bestGrade)}`
        : 'Sin intentos registrados';

    switchBtn.appendChild(nameSpan);
    switchBtn.appendChild(metaSpan);
    switchBtn.addEventListener('click', () => {
      switchStudentProfile(key);
      closeProfileDialog();
      renderHeaderStudent();
      renderDashboard();
      renderHistory();
      if (pendingUnitId) {
        const unitToLaunch = pendingUnitId;
        pendingUnitId = null;
        startQuiz(unitToLaunch);
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'saved-profile-delete';
    delBtn.textContent = 'Eliminar';
    delBtn.setAttribute('aria-label', `Eliminar perfil de ${prof.name}`);
    delBtn.addEventListener('click', () => {
      closeProfileDialog();
      openConfirmDialog(
        'Eliminar perfil guardado',
        `Se eliminará el perfil de ${prof.name} y todos sus intentos almacenados en este navegador.`,
        'Eliminar perfil',
        () => {
          deleteStudentProfile(key);
          renderHeaderStudent();
          renderDashboard();
          renderHistory();
        }
      );
    });

    li.appendChild(switchBtn);
    li.appendChild(delBtn);
    dom.savedProfilesList.appendChild(li);
  }
}

function openConfirmDialog(title, message, acceptLabel, onAccept) {
  dom.confirmDialogTitle.textContent = title;
  dom.confirmDialogMessage.textContent = message;
  dom.confirmAcceptBtn.textContent = acceptLabel;
  confirmCallback = onAccept;

  if (typeof dom.confirmDialog.showModal === 'function') {
    dom.confirmDialog.showModal();
  } else {
    dom.confirmDialog.setAttribute('open', '');
  }
}

function closeConfirmDialog() {
  confirmCallback = null;
  if (typeof dom.confirmDialog.close === 'function') {
    dom.confirmDialog.close();
  } else {
    dom.confirmDialog.removeAttribute('open');
  }
}

// --- Manejadores de eventos ---

dom.navTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.nav;
    if (currentView === 'quiz') {
      requestExitQuiz(() => switchView(target));
    } else {
      switchView(target);
    }
  });
});

dom.openProfileBtn.addEventListener('click', () => {
  openProfileDialog(false);
});

dom.closeProfileBtn.addEventListener('click', () => {
  pendingUnitId = null;
  closeProfileDialog();
});

dom.profileDialog.addEventListener('click', (e) => {
  if (e.target === dom.profileDialog) {
    pendingUnitId = null;
    closeProfileDialog();
  }
});

dom.inlineWelcomeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const created = setActiveStudentByName(dom.inlineStudentInput.value);
  if (!created) return;
  dom.inlineStudentInput.value = '';
  renderHeaderStudent();
  renderDashboard();
  renderHistory();
});

dom.profileForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = dom.profileNameInput.value;
  const student = setActiveStudentByName(raw);
  if (!student) {
    dom.profileFormError.textContent = 'Introduce un nombre válido para continuar.';
    dom.profileFormError.hidden = false;
    return;
  }

  dom.profileFormError.hidden = true;
  closeProfileDialog();
  renderHeaderStudent();
  renderDashboard();
  renderHistory();

  if (pendingUnitId) {
    const unitToLaunch = pendingUnitId;
    pendingUnitId = null;
    startQuiz(unitToLaunch);
  }
});

dom.dashboardToHistoryBtn.addEventListener('click', () => {
  switchView('history');
});

dom.emptyToUnitsBtn.addEventListener('click', () => {
  switchView('dashboard');
});

dom.quizExitBtn.addEventListener('click', () => {
  requestExitQuiz(() => switchView('dashboard'));
});

dom.quizNextBtn.addEventListener('click', advanceQuiz);

dom.resultsRepeatBtn.addEventListener('click', () => {
  if (!lastResult) return;
  startQuiz(lastResult.unitId);
});

dom.resultsHomeBtn.addEventListener('click', () => {
  switchView('dashboard');
});

dom.reviewFilterAll.addEventListener('click', () => {
  reviewFilter = 'all';
  renderResults();
});

dom.reviewFilterWrong.addEventListener('click', () => {
  reviewFilter = 'wrong';
  renderResults();
});

dom.historyUnitFilter.addEventListener('change', renderHistory);

dom.clearHistoryBtn.addEventListener('click', () => {
  const student = getActiveStudent();
  if (!student) return;
  openConfirmDialog(
    'Borrar historial del alumno',
    `Se borrarán todos los intentos y estadísticas de ${student.name} guardados en este equipo.`,
    'Borrar historial',
    () => {
      student.attempts = [];
      saveStore();
      renderDashboard();
      renderHistory();
    }
  );
});

dom.confirmCloseBtn.addEventListener('click', closeConfirmDialog);
dom.confirmCancelBtn.addEventListener('click', closeConfirmDialog);
dom.confirmDialog.addEventListener('click', (e) => {
  if (e.target === dom.confirmDialog) closeConfirmDialog();
});

dom.confirmAcceptBtn.addEventListener('click', () => {
  const cb = confirmCallback;
  closeConfirmDialog();
  if (typeof cb === 'function') cb();
});

// Atajos de teclado en el cuestionario activo
document.addEventListener('keydown', (e) => {
  if (currentView !== 'quiz' || !quizState) return;
  if (dom.profileDialog.open || dom.confirmDialog.open) return;

  const idx = quizState.currentIndex;
  const q = quizState.questions[idx];
  const answered = quizState.answers[idx] !== null;

  if (!answered && ['1', '2', '3', '4'].includes(e.key)) {
    const optIndex = Number(e.key) - 1;
    if (optIndex >= 0 && optIndex < q.opciones.length) {
      e.preventDefault();
      selectOption(q.opciones[optIndex]);
    }
  } else if (answered && e.key === 'Enter') {
    if (document.activeElement && document.activeElement.id === 'quiz-exit-btn') {
      return;
    }
    e.preventDefault();
    advanceQuiz();
  }
});

if (dom.localJsonBtn && dom.localJsonInput) {
  dom.localJsonBtn.addEventListener('click', () => {
    dom.localJsonInput.value = '';
    dom.localJsonInput.click();
  });

  dom.localJsonInput.addEventListener('change', (e) => {
    handleLocalJsonFiles(e.target.files);
  });
}

// Arranque inicial
loadAllUnits();
})();
