/**
 * Small helpers: DOM lookups, escaping, dates and the localStorage flags.
 */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/** Escapes user text before it goes into innerHTML. */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

/** Looks up an element and fails loudly when index.html does not match. */
function mustFind<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error('Element #' + id + ' is missing from index.html');
  }
  return element as T;
}

/** Looks up the <use> element of an icon so its href can be swapped. */
function mustFindUse(id: string): SVGUseElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error('Icon #' + id + ' is missing from index.html');
  }
  return element as unknown as SVGUseElement;
}

/** Today at 00:00 local time. */
function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Turns "yyyy-mm-dd" into a local Date, or null when it is empty / invalid. */
function parseDueDate(value: string): Date | null {
  if (!value) {
    return null;
  }
  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
    return null;
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isOverdue(task: Task): boolean {
  if (task.status === 'completed') {
    return false;
  }
  const due = parseDueDate(task.dueDate);
  return due !== null && due.getTime() < startOfToday().getTime();
}

function isDueSoon(task: Task): boolean {
  if (task.status === 'completed' || isOverdue(task)) {
    return false;
  }
  const due = parseDueDate(task.dueDate);
  if (due === null) {
    return false;
  }
  const daysLeft = Math.ceil((due.getTime() - Date.now()) / 86400000);
  return daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS;
}

/** "Mar 14" style label for a due date. */
function formatDueDate(value: string): string {
  const due = parseDueDate(value);
  if (due === null) {
    return '';
  }
  return due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "Just now" / "12m ago" / "3h ago" / "2d ago" / "Mar 14". */
function timeAgo(isoDate: string): string {
  const created = new Date(isoDate).getTime();
  if (Number.isNaN(created)) {
    return '';
  }
  const minutes = Math.floor((Date.now() - created) / 60000);
  if (minutes < 1) {
    return 'Just now';
  }
  if (minutes < 60) {
    return minutes + 'm ago';
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours + 'h ago';
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return days + 'd ago';
  }
  return new Date(created).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Unique enough id for a task. */
function makeTaskId(): string {
  return 'task-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

/** Reads a true/false setting from localStorage. */
function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === 'true';
  } catch (error) {
    return fallback;
  }
}

/** Writes a true/false setting to localStorage. */
function writeFlag(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch (error) {
    // Saving the preference is not critical; the board keeps working.
  }
}
