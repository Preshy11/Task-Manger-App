// ===== State =====
let tasks = [];
let editingId = null;
let currentFilter = { priority: 'all', status: 'all', sort: 'newest', search: '' };

// ===== DOM refs =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const taskForm = $('#taskForm');
const taskTitle = $('#taskTitle');
const taskDesc = $('#taskDesc');
const taskPriority = $('#taskPriority');
const taskDeadline = $('#taskDeadline');
const submitBtn = $('#submitBtn');
const cancelEditBtn = $('#cancelEditBtn');
const toggleFormBtn = $('#toggleFormBtn');
const tasksContainer = $('#tasksContainer');
const emptyState = $('#emptyState');
const taskCount = $('#taskCount');
const totalTasks = $('#totalTasks');
const completedTasks = $('#completedTasks');
const pendingTasks = $('#pendingTasks');
const overdueTasks = $('#overdueTasks');
const searchInput = $('#searchInput');
const filterPriority = $('#filterPriority');
const filterStatus = $('#filterStatus');
const sortBy = $('#sortBy');
const themeToggle = $('#themeToggle');
const editModal = $('#editModal');
const editForm = $('#editForm');
const editTitle = $('#editTitle');
const editDesc = $('#editDesc');
const editPriority = $('#editPriority');
const editDeadline = $('#editDeadline');
const modalClose = $('#modalClose');
const modalCancelBtn = $('#modalCancelBtn');
const rewardPoints = $('#rewardPoints');
const levelBadge = $('#levelBadge');
const toastContainer = $('#toastContainer');

// ===== Utility =====
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(d1, d2) {
  const a = new Date(d1), b = new Date(d2);
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

function isOverdue(deadline) {
  if (!deadline) return false;
  return daysBetween(deadline, todayStr()) > 0 && daysBetween(todayStr(), deadline) < 0;
}

function daysUntil(deadline) {
  if (!deadline) return null;
  return daysBetween(todayStr(), deadline);
}

// ===== Toast Notifications =====
function showToast(message, type = 'info', duration = 4000) {
  const icons = {
    success: '\u2705',
    warning: '\u26A0\uFE0F',
    error: '\u274C',
    info: '\u2139\uFE0F'
  };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-message">${message}</span>
    <button class="toast-close" aria-label="Close">&times;</button>
  `;
  toast.querySelector('.toast-close').addEventListener('click', () => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  });
  toastContainer.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) {
      toast.style.animation = 'toastOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }
  }, duration);
}

// ===== Dark Mode =====
function initTheme() {
  const saved = localStorage.getItem('taskflow-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  themeToggle.textContent = saved === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('taskflow-theme', next);
  themeToggle.textContent = next === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19';
  showToast(`Switched to ${next} mode`, 'info');
}

themeToggle.addEventListener('click', toggleTheme);

// ===== Reward System =====
function getLevel(points) {
  if (points < 50) return 1;
  if (points < 150) return 2;
  if (points < 300) return 3;
  if (points < 500) return 4;
  if (points < 800) return 5;
  if (points < 1200) return 6;
  if (points < 1700) return 7;
  if (points < 2300) return 8;
  if (points < 3000) return 9;
  return 10;
}

function recalculateRewards() {
  const total = tasks.reduce((sum, t) => {
    if (!t.completed) return sum;
    return sum + (t.priority === 'high' ? 15 : t.priority === 'medium' ? 10 : 5);
  }, 0);
  const level = getLevel(total);
  rewardPoints.textContent = total;
  levelBadge.textContent = `Level ${level}`;
}

// ===== Stats =====
function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending = total - completed;
  const overdue = tasks.filter(t => !t.completed && t.deadline && daysBetween(t.deadline, todayStr()) > 0).length;

  totalTasks.textContent = total;
  completedTasks.textContent = completed;
  pendingTasks.textContent = pending;
  overdueTasks.textContent = overdue;
}

// ===== Persistence =====
function saveTasks() {
  localStorage.setItem('taskflow-tasks', JSON.stringify(tasks));
}

function loadTasks() {
  try {
    const data = localStorage.getItem('taskflow-tasks');
    tasks = data ? JSON.parse(data) : [];
    // Fix legacy data
    tasks = tasks.filter(t => t && typeof t === 'object').map(t => ({
      ...t,
      completed: !!t.completed,
      createdAt: t.createdAt || t.id || Date.now()
    }));
  } catch {
    tasks = [];
  }
}

// ===== Render Tasks =====
function getFilteredTasks() {
  let filtered = [...tasks];

  // Search
  if (currentFilter.search) {
    const q = currentFilter.search.toLowerCase();
    filtered = filtered.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.description && t.description.toLowerCase().includes(q))
    );
  }

  // Priority filter
  if (currentFilter.priority !== 'all') {
    filtered = filtered.filter(t => t.priority === currentFilter.priority);
  }

  // Status filter
  if (currentFilter.status === 'pending') {
    filtered = filtered.filter(t => !t.completed);
  } else if (currentFilter.status === 'completed') {
    filtered = filtered.filter(t => t.completed);
  }

  // Sort
  const sort = currentFilter.sort;
  filtered.sort((a, b) => {
    if (sort === 'newest') return b.createdAt - a.createdAt;
    if (sort === 'oldest') return a.createdAt - b.createdAt;
    if (sort === 'priority') {
      const order = { high: 0, medium: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    }
    if (sort === 'deadline') {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return a.deadline.localeCompare(b.deadline);
    }
    return 0;
  });

  return filtered;
}

function renderTasks() {
  const filtered = getFilteredTasks();

  // Clear container but keep empty state
  Array.from(tasksContainer.children).forEach(child => {
    if (child !== emptyState) child.remove();
  });

  if (filtered.length === 0) {
    emptyState.style.display = 'block';
    const msg = tasks.length === 0
      ? { title: 'No tasks yet', desc: 'Add your first task to get started!' }
      : { title: 'No matching tasks', desc: 'Try adjusting your search or filters.' };
    emptyState.querySelector('h3').textContent = msg.title;
    emptyState.querySelector('p').textContent = msg.desc;
  } else {
    emptyState.style.display = 'none';
  }

  filtered.forEach(task => {
    const card = createTaskCard(task);
    tasksContainer.appendChild(card);
  });

  taskCount.textContent = `${filtered.length} of ${tasks.length} task${tasks.length !== 1 ? 's' : ''}`;
  updateStats();
  recalculateRewards();
}

function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = `task-card priority-${task.priority}`;
  if (task.completed) card.classList.add('completed');
  card.dataset.id = task.id;

  const deadlineInfo = deadlineDisplay(task.deadline);

  card.innerHTML = `
    <div class="task-check">
      <input type="checkbox" ${task.completed ? 'checked' : ''} aria-label="Toggle completion">
    </div>
    <div class="task-content">
      <div class="task-title">${escapeHtml(task.title)}</div>
      ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
      <div class="task-meta">
        <span class="priority-badge ${task.priority}">${task.priority}</span>
        ${task.deadline ? `<span class="deadline-badge ${deadlineInfo.cls}">${deadlineInfo.icon} ${deadlineInfo.text}</span>` : ''}
      </div>
    </div>
    <div class="task-actions">
      <button class="btn btn-outline btn-sm edit-btn" aria-label="Edit task">Edit</button>
      <button class="btn btn-danger btn-sm delete-btn" aria-label="Delete task">Del</button>
    </div>
  `;

  // Checkbox toggle
  const checkbox = card.querySelector('input[type="checkbox"]');
  checkbox.addEventListener('change', () => toggleComplete(task.id));

  // Edit button
  card.querySelector('.edit-btn').addEventListener('click', () => openEditModal(task.id));

  // Delete button
  card.querySelector('.delete-btn').addEventListener('click', () => deleteTask(task.id));

  return card;
}

function deadlineDisplay(deadline) {
  if (!deadline) return { text: '', icon: '', cls: '' };
  const days = daysUntil(deadline);
  if (days < 0) return { text: `Overdue by ${Math.abs(days)}d`, icon: '\u26A0\uFE0F', cls: 'overdue' };
  if (days === 0) return { text: 'Due today', icon: '\uD83D\uDD14', cls: 'due-soon' };
  if (days === 1) return { text: 'Due tomorrow', icon: '\uD83D\uDD14', cls: 'due-soon' };
  if (days <= 3) return { text: `Due in ${days}d`, icon: '\uD83D\uDD14', cls: 'due-soon' };
  return { text: deadline, icon: '\uD83D\uDCC5', cls: '' };
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== CRUD Operations =====
function addTask(e) {
  e.preventDefault();
  const title = taskTitle.value.trim();
  if (!title) { showToast('Please enter a task title.', 'warning'); return; }

  const task = {
    id: generateId(),
    title,
    description: taskDesc.value.trim(),
    priority: taskPriority.value,
    deadline: taskDeadline.value || '',
    completed: false,
    createdAt: Date.now()
  };

  tasks.unshift(task);
  saveTasks();
  renderTasks();
  taskForm.reset();
  showToast('Task added successfully!', 'success');
  taskTitle.focus();
}

function deleteTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  if (!confirm(`Delete "${task.title}"?`)) return;
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
  showToast('Task deleted.', 'info');
}

function toggleComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  if (task.completed) {
    task.completedAt = Date.now();
    const points = task.priority === 'high' ? 15 : task.priority === 'medium' ? 10 : 5;
    showToast(`+${points} pts for completing "${task.title}"!`, 'success', 3500);
  } else {
    task.completedAt = null;
  }
  saveTasks();
  renderTasks();
}

// ===== Edit Modal =====
function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  editingId = id;
  editTitle.value = task.title;
  editDesc.value = task.description || '';
  editPriority.value = task.priority;
  editDeadline.value = task.deadline || '';
  editModal.classList.add('active');
  editTitle.focus();
}

function closeEditModal() {
  editModal.classList.remove('active');
  editingId = null;
  editForm.reset();
}

function saveEdit(e) {
  e.preventDefault();
  const title = editTitle.value.trim();
  if (!title) { showToast('Title cannot be empty.', 'warning'); return; }
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task) return;
  task.title = title;
  task.description = editDesc.value.trim();
  task.priority = editPriority.value;
  task.deadline = editDeadline.value || '';
  saveTasks();
  renderTasks();
  closeEditModal();
  showToast('Task updated!', 'success');
}

// ===== Form Toggle =====
let formVisible = true;
function toggleForm() {
  formVisible = !formVisible;
  taskForm.style.display = formVisible ? 'flex' : 'none';
  toggleFormBtn.textContent = formVisible ? '\u2212 Hide' : '+ Show';
}

// ===== Search & Filter =====
function updateFilters() {
  currentFilter.search = searchInput.value;
  currentFilter.priority = filterPriority.value;
  currentFilter.status = filterStatus.value;
  currentFilter.sort = sortBy.value;
  renderTasks();
}

// ===== Notification Checks =====
function checkDeadlines() {
  const now = new Date();
  const today = todayStr();

  tasks.forEach(task => {
    if (task.completed || !task.deadline) return;

    const days = daysUntil(task.deadline);
    if (days < 0) {
      // Overdue
      const overdueBy = Math.abs(days);
      if (overdueBy === 1) {
        showToast(`Overdue: "${task.title}" is 1 day overdue!`, 'error', 5000);
      } else if (overdueBy % 7 === 0 && overdueBy <= 30) {
        showToast(`Overdue: "${task.title}" is ${overdueBy} days overdue!`, 'error', 5000);
      }
    } else if (days === 0) {
      showToast(`Due today: "${task.title}"`, 'warning', 5000);
    } else if (days === 1) {
      showToast(`Due tomorrow: "${task.title}"`, 'warning', 5000);
    } else if (days <= 3) {
      // Only notify once - check if we have a flag
      const notifiedKey = `taskflow-notified-${task.id}-${task.deadline}`;
      if (!localStorage.getItem(notifiedKey)) {
        showToast(`Reminder: "${task.title}" is due in ${days} days`, 'info', 5000);
        localStorage.setItem(notifiedKey, '1');
      }
    }
  });
}

function checkWelcomeBack() {
  const lastVisit = localStorage.getItem('taskflow-last-visit');
  const now = new Date().toISOString();
  if (lastVisit) {
    const diff = Math.floor((Date.now() - new Date(lastVisit).getTime()) / (1000 * 60 * 60));
    if (diff >= 24) {
      const days = Math.floor(diff / 24);
      showToast(`Welcome back! You have ${tasks.filter(t => !t.completed).length} pending tasks.`, 'info', 5000);
    }
  }
  localStorage.setItem('taskflow-last-visit', now);
}

// ===== Init =====
function init() {
  initTheme();
  loadTasks();
  renderTasks();
  checkWelcomeBack();

  // Check deadlines on load (with small delay for UI to settle)
  setTimeout(checkDeadlines, 1500);

  // Periodic deadline check (every 60 seconds)
  setInterval(checkDeadlines, 60000);

  // Event listeners
  taskForm.addEventListener('submit', addTask);
  toggleFormBtn.addEventListener('click', toggleForm);
  cancelEditBtn.addEventListener('click', () => {
    taskForm.reset();
    submitBtn.textContent = 'Add Task';
    cancelEditBtn.style.display = 'none';
  });

  editForm.addEventListener('submit', saveEdit);
  modalClose.addEventListener('click', closeEditModal);
  modalCancelBtn.addEventListener('click', closeEditModal);
  editModal.addEventListener('click', (e) => {
    if (e.target === editModal) closeEditModal();
  });

  searchInput.addEventListener('input', updateFilters);
  filterPriority.addEventListener('change', updateFilters);
  filterStatus.addEventListener('change', updateFilters);
  sortBy.addEventListener('change', updateFilters);

  // Keyboard shortcut: Escape to close modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeEditModal();
  });
}

// Start the app
document.addEventListener('DOMContentLoaded', init);
