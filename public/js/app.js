const API = '/api';
const state = {
  token: sessionStorage.getItem('studyflow-token') || '',
  user: null,
  summary: null,
  records: { tasks: [], timetable: [], exams: [], subjects: [], sessions: [] },
  page: 'dashboard',
  taskFilter: 'all',
  timetableView: 'week',
  editing: null,
  modal: null,
  notified: new Set(),
  clockInterval: null,
  reminderInterval: null
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const localDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const dateOnly = (value) => {
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};
const formatDate = (value, options = { month: 'short', day: 'numeric' }) => dateOnly(value).toLocaleDateString(undefined, options);
const duration = (start, end) => {
  if (!start || !end) return '';
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const minutes = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours && remaining ? `${hours}h ${remaining}m` : hours ? `${hours}h` : `${remaining}m`;
};

async function api(path, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  let response;
  try {
    response = await fetch(`${API}${path}`, { ...options, headers });
  } catch (error) {
    throw new Error('Could not reach the server. Check that the app is running and try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.token) logout(false);
    throw new Error(result.message || 'The request could not be completed.');
  }
  return result;
}

function toast(message, type = 'success') {
  const stack = $('#toastStack');
  const item = document.createElement('div');
  item.className = `app-toast${type === 'error' ? ' error' : ''}`;
  item.textContent = message;
  stack.append(item);
  window.setTimeout(() => item.remove(), 3500);
}

function showLogin() {
  $('#loginScreen').classList.remove('d-none');
  $('#appShell').classList.add('d-none');
}

function showApp() {
  $('#loginScreen').classList.add('d-none');
  $('#appShell').classList.remove('d-none');
}

async function login(event) {
  event.preventDefault();
  const button = $('.login-submit');
  const error = $('#loginError');
  error.textContent = '';
  button.disabled = true;
  try {
    const result = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: $('#username').value,
        password: $('#password').value
      })
    });
    state.token = result.token;
    state.user = result.user;
    sessionStorage.setItem('studyflow-token', state.token);
    $('#password').value = '';
    await enterApp();
  } catch (err) {
    error.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

async function enterApp() {
  showApp();
  $('#profileName').textContent = state.user?.displayName || 'Student';
  $('#welcomeName').textContent = (state.user?.displayName || 'student').split(' ')[0];
  await loadData();
  updateClock();
  if (!state.clockInterval) state.clockInterval = window.setInterval(updateClock, 60_000);
  if (!state.reminderInterval) state.reminderInterval = window.setInterval(checkReminders, 60_000);
  checkReminders();
}

function logout(showNotice = true) {
  state.token = '';
  state.user = null;
  sessionStorage.removeItem('studyflow-token');
  window.clearInterval(state.clockInterval);
  window.clearInterval(state.reminderInterval);
  state.clockInterval = null;
  state.reminderInterval = null;
  showLogin();
  if (showNotice) toast('You have been logged out.');
}

async function loadData() {
  try {
    const summary = await api('/summary');
    state.summary = summary;
    state.records.tasks = summary.tasks || [];
    state.records.timetable = summary.timetable || [];
    state.records.exams = summary.upcomingExams || [];
    const [exams, subjects, sessions] = await Promise.all([
      api('/exams'),
      api('/subjects'),
      api('/sessions')
    ]);
    state.records.exams = exams;
    state.records.subjects = subjects;
    state.records.sessions = sessions;
    renderAll();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function updateClock() {
  const now = new Date();
  $('#headerDate').textContent = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  $('#currentDate').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
  const hour = now.getHours();
  $('#greeting').textContent = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

function renderAll() {
  renderStats();
  renderDashboard();
  renderTasks();
  renderTimetable();
  renderExams();
  renderProgress();
  renderSubjects();
  renderSubjectFilters();
  $('#navTaskCount').textContent = String(state.summary?.pendingTasks || 0);
}

function renderStats() {
  const summary = state.summary || {};
  $('#statTotal').textContent = summary.totalTasks || 0;
  $('#statCompleted').textContent = summary.completedTasks || 0;
  $('#statPending').textContent = summary.pendingTasks || 0;
  $('#statHours').textContent = Number(summary.totalStudyHours || 0).toFixed(1);
  $('#progressPercent').textContent = `${summary.progress || 0}%`;
  $('#overallProgressBar').style.width = `${summary.progress || 0}%`;
  $('#progressCompletedLabel').textContent = `${summary.completedTasks || 0} tasks completed`;
  $('#progressPendingLabel').textContent = `${summary.pendingTasks || 0} left to go`;
  $('#filterAllCount').textContent = summary.totalTasks || 0;
  $('#filterPendingCount').textContent = summary.pendingTasks || 0;
  $('#filterCompletedCount').textContent = summary.completedTasks || 0;
}

function renderBars(target, days, tall = false) {
  const values = days || [];
  const max = Math.max(1, ...values.map((entry) => entry.hours || 0));
  target.innerHTML = values.map((entry) => {
    const height = entry.hours ? Math.max(8, (entry.hours / max) * 100) : 4;
    const label = new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
    return `<div class="bar-day">${tall ? `<small class="bar-hours">${Number(entry.hours).toFixed(1)}h</small>` : ''}<div class="bar-track"><span class="bar-fill" style="height:${height}%"></span></div><small>${safe(label)}</small></div>`;
  }).join('') || '<span class="empty-note">Log a study session to see your week.</span>';
}

function renderDashboard() {
  const summary = state.summary || {};
  renderBars($('#weeklyBars'), summary.dailyHours);
  const exams = (summary.upcomingExams || []).slice(0, 3);
  $('#dashboardExams').innerHTML = exams.length ? exams.map(examRow).join('') :
    '<div class="empty-note"><i class="bi bi-calendar2-heart"></i>No upcoming exams. Enjoy the breathing room.</div>';

  const today = localDateString();
  const upcoming = (summary.timetable || []).filter((item) => localDateString(dateOnly(item.date)) >= today).slice(0, 3);
  $('#dashboardTimetable').innerHTML = upcoming.length ? upcoming.map((item) =>
    `<div class="next-row"><span class="next-time">${safe(item.startTime || '')}</span><span class="next-marker"></span><span class="next-copy"><strong>${safe(item.subject)}</strong><small>${safe(formatDate(item.date, { weekday: 'short', month: 'short', day: 'numeric' }))}${item.notes ? ` · ${safe(item.notes)}` : ''}</small></span><span class="next-duration">${safe(duration(item.startTime, item.endTime))}</span></div>`
  ).join('') : '<div class="empty-note">No study sessions planned yet.</div>';
}

function examRow(exam) {
  const date = dateOnly(exam.date);
  const today = dateOnly(new Date());
  const days = Math.ceil((date - today) / 86400000);
  return `<div class="exam-row"><div class="exam-datebox"><b>${date.getDate()}</b><small>${safe(date.toLocaleDateString(undefined, { month: 'short' }))}</small></div><div class="exam-info"><strong>${safe(exam.name)}</strong><small>${safe(exam.subject)}${exam.time ? ` · ${safe(exam.time)}` : ''}</small></div><span class="days-left">${days === 0 ? 'Today' : `${days}d left`}</span></div>`;
}

function renderTasks() {
  const subject = $('#taskSubjectFilter').value;
  let tasks = state.records.tasks.filter((task) => {
    const byStatus = state.taskFilter === 'all' || (state.taskFilter === 'completed' ? task.completed : !task.completed);
    return byStatus && (!subject || task.subject === subject);
  });
  tasks.sort((a, b) => Number(a.completed) - Number(b.completed) || new Date(a.date) - new Date(b.date));
  $('#taskList').innerHTML = tasks.length ? tasks.map((task) => `
    <article class="task-row${task.completed ? ' is-complete' : ''}" data-id="${safe(task._id)}">
      <input class="task-check" type="checkbox" aria-label="Mark ${safe(task.title)} complete" ${task.completed ? 'checked' : ''}>
      <div class="task-copy"><strong>${safe(task.title)}</strong><p>${safe(task.description || task.subject)}</p></div>
      <div class="task-meta"><span class="subject-chip">${safe(task.subject)}</span><span class="priority-chip ${safe(task.priority.toLowerCase())}">${safe(task.priority)}</span></div>
      <span class="task-date">${safe(formatDate(task.date))}</span>
      <div class="row-actions"><button class="row-action edit-record" aria-label="Edit task"><i class="bi bi-pencil"></i></button><button class="row-action delete delete-record" aria-label="Delete task"><i class="bi bi-trash3"></i></button></div>
    </article>`).join('') : '<div class="empty-note"><i class="bi bi-check2-circle"></i>Nothing here just yet. Add a task to get started.</div>';
}

function renderTimetable() {
  const filterDate = $('#timetableDateFilter').value;
  const today = dateOnly(new Date());
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);
  const sessions = state.records.timetable.filter((session) => {
    const date = dateOnly(session.date);
    if (filterDate && localDateString(date) !== filterDate) return false;
    if (state.timetableView === 'week' && (date < weekStart || date >= weekEnd)) return false;
    return true;
  }).sort((a, b) => new Date(a.date) - new Date(b.date) || (a.startTime || '').localeCompare(b.startTime || ''));
  $('#timetableList').innerHTML = sessions.length ? sessions.map((item) => `
    <article class="schedule-row" data-id="${safe(item._id)}"><div class="schedule-date"><strong>${safe(formatDate(item.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</strong><small>${safe(item.startTime)} – ${safe(item.endTime)}</small></div><span class="schedule-marker"></span><div class="schedule-info"><strong>${safe(item.subject)}</strong><small>${safe(item.notes || 'A little focused study time')}</small></div><span class="schedule-duration">${safe(duration(item.startTime, item.endTime))}</span><div class="row-actions"><button class="row-action edit-record" aria-label="Edit session"><i class="bi bi-pencil"></i></button><button class="row-action delete delete-record" aria-label="Delete session"><i class="bi bi-trash3"></i></button></div></article>`).join('') :
      '<div class="empty-note"><i class="bi bi-calendar2-plus"></i>No sessions for this view. Plan a study block to get started.</div>';
}

function renderExams() {
  const exams = state.records.exams.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  $('#examGrid').innerHTML = exams.length ? exams.map((exam) => {
    const date = dateOnly(exam.date);
    const remaining = Math.max(0, Math.ceil((date - dateOnly(new Date())) / 86400000));
    return `<article class="exam-card" data-id="${safe(exam._id)}"><div class="exam-card-top"><div class="exam-datebox"><b>${date.getDate()}</b><small>${safe(date.toLocaleDateString(undefined, { month: 'short' }))}</small></div><div class="exam-card-actions"><button class="row-action edit-record" aria-label="Edit exam"><i class="bi bi-pencil"></i></button><button class="row-action delete delete-record" aria-label="Delete exam"><i class="bi bi-trash3"></i></button></div></div><h3>${safe(exam.name)}</h3><p>${safe(exam.subject)}</p><div class="exam-detail"><i class="bi bi-clock"></i>${safe(exam.time)}</div>${exam.location ? `<div class="exam-detail"><i class="bi bi-geo-alt"></i>${safe(exam.location)}</div>` : ''}<div class="countdown"><span>${safe(formatDate(exam.date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))}</span><strong>${remaining === 0 ? 'Today' : `${remaining} day${remaining === 1 ? '' : 's'} to go`}</strong></div></article>`;
  }).join('') : '<div class="content-card empty-note"><i class="bi bi-bell"></i>No exams on your calendar. Add one when you are ready.</div>';
}

function renderProgress() {
  const summary = state.summary || {};
  $('#progressCompleted').textContent = summary.completedTasks || 0;
  $('#progressPending').textContent = summary.pendingTasks || 0;
  $('#progressRate').textContent = summary.progress || 0;
  $('#progressHours').textContent = Number(summary.totalStudyHours || 0).toFixed(1);
  renderBars($('#progressWeeklyBars'), summary.dailyHours, true);
  const subjects = summary.subjectProgress || [];
  $('#subjectProgressList').innerHTML = subjects.length ? subjects.map((subject) => `
    <div class="subject-progress-item"><strong>${safe(subject.name)}</strong><small>${subject.completed}/${subject.total} tasks · ${subject.percent}%</small><div class="subject-progress"><span style="width:${subject.percent}%;background:${safe(subject.color)}"></span></div></div>`).join('') :
    '<div class="empty-note">Add subjects and tasks to see your progress here.</div>';
}

function renderSubjects() {
  const subjects = state.records.subjects;
  $('#subjectGrid').innerHTML = subjects.length ? subjects.map((subject) => {
    const progress = (state.summary?.subjectProgress || []).find((item) => item.name.toLowerCase() === subject.name.toLowerCase());
    const total = progress?.total || 0;
    const completed = progress?.completed || 0;
    return `<article class="subject-card" data-id="${safe(subject._id)}"><div class="subject-card-top"><span class="subject-color" style="background:${safe(subject.color)}1c;color:${safe(subject.color)}"><i class="bi bi-book-half"></i></span><span class="subject-title"><strong>${safe(subject.name)}</strong><small>${total} task${total === 1 ? '' : 's'} planned</small></span><div class="row-actions"><button class="row-action edit-record" aria-label="Edit subject"><i class="bi bi-pencil"></i></button><button class="row-action delete delete-record" aria-label="Delete subject"><i class="bi bi-trash3"></i></button></div></div><div class="subject-stats"><span>${completed} completed</span><span>${progress?.percent || 0}%</span></div><div class="subject-progress"><span style="width:${progress?.percent || 0}%;background:${safe(subject.color)}"></span></div><button class="text-action subject-tasks" data-subject="${safe(subject.name)}">View tasks <i class="bi bi-arrow-right"></i></button></article>`;
  }).join('') : '<div class="content-card empty-note"><i class="bi bi-journal-plus"></i>No subjects yet. Add the classes you are studying.</div>';
}

function renderSubjectFilters() {
  const select = $('#taskSubjectFilter');
  const previous = select.value;
  select.innerHTML = '<option value="">All subjects</option>' + state.records.subjects.map((subject) =>
    `<option value="${safe(subject.name)}">${safe(subject.name)}</option>`).join('');
  select.value = state.records.subjects.some((subject) => subject.name === previous) ? previous : '';
}

const resourceForPage = {
  task: { path: 'tasks', label: 'task', title: 'Task', fields: [
    { name: 'title', label: 'Task title', required: true, placeholder: 'e.g. Review chapter 4' },
    { name: 'subject', label: 'Subject', required: true, placeholder: 'e.g. Biology', list: 'subjectOptions' },
    { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Add a few helpful details' },
    { name: 'date', label: 'Due date', type: 'date', required: true },
    { name: 'startTime', label: 'Start time', type: 'time' },
    { name: 'endTime', label: 'End time', type: 'time' },
    { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'], default: 'Medium' }
  ] },
  timetable: { path: 'timetable', label: 'study session', title: 'Study session', fields: [
    { name: 'subject', label: 'Subject', required: true, placeholder: 'e.g. Chemistry', list: 'subjectOptions' },
    { name: 'date', label: 'Study date', type: 'date', required: true },
    { name: 'startTime', label: 'Starting time', type: 'time', required: true },
    { name: 'endTime', label: 'Ending time', type: 'time', required: true },
    { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'What would you like to focus on?' }
  ] },
  exam: { path: 'exams', label: 'exam', title: 'Exam', fields: [
    { name: 'name', label: 'Exam name', required: true, placeholder: 'e.g. Midterm assessment' },
    { name: 'subject', label: 'Subject', required: true, placeholder: 'e.g. Mathematics', list: 'subjectOptions' },
    { name: 'date', label: 'Exam date', type: 'date', required: true },
    { name: 'time', label: 'Exam time', type: 'time', required: true },
    { name: 'location', label: 'Location', placeholder: 'e.g. Room 204' }
  ] },
  subject: { path: 'subjects', label: 'subject', title: 'Subject', fields: [
    { name: 'name', label: 'Subject name', required: true, placeholder: 'e.g. Biology' },
    { name: 'color', label: 'Choose a color', type: 'color', default: '#7566e8' }
  ] },
  session: { path: 'sessions', label: 'study session', title: 'Study session', fields: [
    { name: 'subject', label: 'Subject', required: true, placeholder: 'e.g. Physics', list: 'subjectOptions' },
    { name: 'date', label: 'Study date', type: 'date', required: true },
    { name: 'durationMinutes', label: 'Time studied (minutes)', type: 'number', required: true, min: 1, max: 1440, placeholder: 'e.g. 45' }
  ] }
};

function fieldMarkup(field, value = '') {
  const col = field.type === 'textarea' ? 'col-12' : 'col-sm-6';
  const fieldValue = value !== undefined && value !== ''
    ? (field.type === 'date' ? localDateString(dateOnly(value)) : value)
    : (field.default || '');
  const attrs = `${field.required ? 'required' : ''} ${field.min ? `min="${field.min}"` : ''} ${field.max ? `max="${field.max}"` : ''} ${field.placeholder ? `placeholder="${safe(field.placeholder)}"` : ''}`;
  let input;
  if (field.type === 'textarea') input = `<textarea class="form-control" name="${field.name}" ${attrs}>${safe(fieldValue)}</textarea>`;
  else if (field.type === 'select') input = `<select class="form-select" name="${field.name}" ${attrs}>${field.options.map((option) => `<option ${option === fieldValue ? 'selected' : ''}>${safe(option)}</option>`).join('')}</select>`;
  else if (field.type === 'color') input = `<input class="form-control color-input" name="${field.name}" type="color" value="${safe(fieldValue)}" ${attrs}>`;
  else input = `<input class="form-control" name="${field.name}" type="${field.type || 'text'}" value="${safe(fieldValue)}" ${field.list ? `list="${field.list}"` : ''} ${attrs}>`;
  return `<div class="${col}"><label class="form-label">${safe(field.label)}</label>${input}</div>`;
}

function openRecordModal(type, record = null) {
  const config = resourceForPage[type];
  state.editing = record ? { type, id: record._id } : { type, id: null };
  $('#modalEyebrow').textContent = record ? 'MAKE A CHANGE' : 'MAKE A PLAN';
  $('#modalTitle').textContent = `${record ? 'Edit' : 'Add'} ${config.title.toLowerCase()}`;
  $('#formError').textContent = '';
  $('#formFields').innerHTML = config.fields.map((field) => fieldMarkup(field, record?.[field.name])).join('') +
    '<datalist id="subjectOptions">' + state.records.subjects.map((subject) => `<option value="${safe(subject.name)}">`).join('') + '</datalist>';
  const dateField = $('#formFields [name="date"]');
  if (dateField && !record) dateField.value = localDateString();
  state.modal.show();
}

async function saveRecord(event) {
  event.preventDefault();
  const { type, id } = state.editing || {};
  if (!type) return;
  const config = resourceForPage[type];
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  if (type === 'session') values.durationMinutes = Number(values.durationMinutes);
  const saveButton = $('#recordForm button[type="submit"]');
  saveButton.disabled = true;
  $('#formError').textContent = '';
  try {
    await api(`/${config.path}${id ? `/${encodeURIComponent(id)}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(values)
    });
    state.modal.hide();
    toast(`${config.title} ${id ? 'updated' : 'added'} successfully.`);
    await loadData();
  } catch (error) {
    $('#formError').textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
}

async function toggleTask(task) {
  try {
    await api(`/tasks/${encodeURIComponent(task._id)}`, {
      method: 'PUT',
      body: JSON.stringify({ completed: !task.completed })
    });
    toast(task.completed ? 'Task moved back to pending.' : 'Lovely work — task completed!');
    await loadData();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function deleteRecord(type, id) {
  const config = resourceForPage[type];
  if (!window.confirm(`Delete this ${config.label}? This cannot be undone.`)) return;
  try {
    await api(`/${config.path}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast(`${config.title} deleted.`);
    await loadData();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function openPage(page) {
  if (!document.getElementById(`page-${page}`)) return;
  state.page = page;
  $$('.page-section').forEach((section) => section.classList.toggle('active', section.id === `page-${page}`));
  $$('.sidebar-nav .nav-link').forEach((button) => button.classList.toggle('active', button.dataset.page === page));
  const active = $(`.sidebar-nav [data-page="${page}"]`);
  $('#pageCrumb').textContent = active ? active.querySelector('span').textContent : 'Overview';
  $('#sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function sendReminder(message, key) {
  if (state.notified.has(key)) return;
  state.notified.add(key);
  toast(message);
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Studyflow reminder', { body: message, icon: '/favicon.svg' });
  }
}

function checkReminders() {
  const now = new Date();
  const today = localDateString(now);
  state.records.exams.forEach((exam) => {
    const days = Math.ceil((dateOnly(exam.date) - dateOnly(now)) / 86400000);
    if (days >= 0 && days <= 2) sendReminder(`${exam.name} (${exam.subject}) is ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}.`, `exam-${exam._id}-${today}`);
  });
  state.records.tasks.filter((task) => !task.completed && localDateString(dateOnly(task.date)) <= today).forEach((task) => {
    sendReminder(`${task.title} is due ${localDateString(dateOnly(task.date)) === today ? 'today' : 'now'}.`, `task-${task._id}-${today}`);
  });
  state.records.timetable.forEach((item) => {
    if (localDateString(dateOnly(item.date)) !== today || !item.startTime) return;
    const [hour, minute] = item.startTime.split(':').map(Number);
    const starts = new Date(now);
    starts.setHours(hour, minute, 0, 0);
    const diff = starts - now;
    if (diff >= 0 && diff <= 15 * 60 * 1000) sendReminder(`${item.subject} study time starts soon.`, `schedule-${item._id}-${today}`);
  });
}

async function enableNotifications() {
  if (!('Notification' in window)) {
    toast('Browser notifications are not supported in this browser.', 'error');
    return;
  }
  const permission = await Notification.requestPermission();
  toast(permission === 'granted' ? 'Browser reminders are enabled.' : 'Browser notifications were not enabled.', permission === 'granted' ? 'success' : 'error');
}

function bindEvents() {
  $('#loginForm').addEventListener('submit', login);
  $('#recordForm').addEventListener('submit', saveRecord);
  $('#togglePassword').addEventListener('click', () => {
    const input = $('#password');
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    $('#togglePassword').innerHTML = `<i class="bi bi-eye${reveal ? '-slash' : ''}"></i>`;
    $('#togglePassword').setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
  });
  $('#logoutButton').addEventListener('click', () => logout());
  $('#sidebarToggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#notificationButton').addEventListener('click', enableNotifications);
  $('#themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    sessionStorage.setItem('studyflow-theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
  });
  if (sessionStorage.getItem('studyflow-theme') === 'dark') document.body.classList.add('dark-mode');

  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-page]');
    if (nav && nav.matches('.sidebar-nav [data-page]')) openPage(nav.dataset.page);
    const pageLink = event.target.closest('[data-page-link]');
    if (pageLink) openPage(pageLink.dataset.pageLink);
    const action = event.target.closest('[data-action]');
    if (action) openRecordModal(action.dataset.action.replace('add-', ''));
    const edit = event.target.closest('.edit-record');
    if (edit) {
      const card = edit.closest('[data-id]');
      const collection = card.closest('#taskList') ? 'tasks' : card.closest('#timetableList') ? 'timetable' : card.closest('#examGrid') ? 'exams' : 'subjects';
      const type = { tasks: 'task', timetable: 'timetable', exams: 'exam', subjects: 'subject' }[collection];
      const record = state.records[collection].find((item) => item._id === card.dataset.id);
      if (record) openRecordModal(type, record);
    }
    const del = event.target.closest('.delete-record');
    if (del) {
      const card = del.closest('[data-id]');
      const collection = card.closest('#taskList') ? 'tasks' : card.closest('#timetableList') ? 'timetable' : card.closest('#examGrid') ? 'exams' : 'subjects';
      const type = { tasks: 'task', timetable: 'timetable', exams: 'exam', subjects: 'subject' }[collection];
      deleteRecord(type, card.dataset.id);
    }
    const subjectLink = event.target.closest('.subject-tasks');
    if (subjectLink) {
      openPage('tasks');
      $('#taskSubjectFilter').value = subjectLink.dataset.subject;
      renderTasks();
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('.task-check')) {
      const task = state.records.tasks.find((item) => item._id === event.target.closest('[data-id]').dataset.id);
      if (task) toggleTask(task);
    }
    if (event.target.id === 'taskSubjectFilter') renderTasks();
    if (event.target.id === 'timetableDateFilter') renderTimetable();
  });
  document.addEventListener('click', (event) => {
    const taskFilter = event.target.closest('[data-task-filter]');
    if (taskFilter) {
      state.taskFilter = taskFilter.dataset.taskFilter;
      $$('[data-task-filter]').forEach((button) => button.classList.toggle('active', button === taskFilter));
      renderTasks();
    }
    const timetableView = event.target.closest('[data-timetable-view]');
    if (timetableView) {
      state.timetableView = timetableView.dataset.timetableView;
      $$('[data-timetable-view]').forEach((button) => button.classList.toggle('active', button === timetableView));
      renderTimetable();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  state.modal = new bootstrap.Modal($('#recordModal'));
  bindEvents();
  updateClock();
  if (state.token) {
    state.user = { displayName: 'Alex Morgan' };
    await enterApp();
  } else {
    showLogin();
  }
});
