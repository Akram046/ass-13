"use strict";
/**
 * Shared types, constants and column definitions.
 *
 * Every source file in src/ is a plain script (no import/export) so that
 * `tsc` can concatenate all of them into one classic script with outFile.
 * That single file is what index.html loads, which is why the board also
 * works when the page is opened straight from disk (file://).
 */
/** localStorage key that holds the task list. */
const STORAGE_KEY = 'kanban-tasks';
/** localStorage key that remembers whether spoken feedback is on. */
const VOICE_KEY = 'kanban-voice-enabled';
const TASK_LIMITS = {
    titleMin: 3,
    titleMax: 100,
    descriptionMax: 500
};
/** A task this many days away (or less) is flagged as "due soon". */
const DUE_SOON_DAYS = 2;
const COLUMNS = [
    {
        id: 'todo',
        title: 'To Do',
        iconName: 'clipboard',
        tone: 'todo',
        moveLabel: 'To Do',
        moveIcon: 'undo'
    },
    {
        id: 'in-progress',
        title: 'In Progress',
        iconName: 'clock',
        tone: 'progress',
        moveLabel: 'Start',
        moveIcon: 'play'
    },
    {
        id: 'completed',
        title: 'Completed',
        iconName: 'check-circle',
        tone: 'done',
        moveLabel: 'Complete',
        moveIcon: 'check'
    }
];
const PRIORITY_LABELS = {
    low: 'Low',
    medium: 'Medium',
    high: 'High'
};
/**
 * Small helpers: DOM lookups, escaping, dates and the localStorage flags.
 */
const HTML_ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
};
/** Escapes user text before it goes into innerHTML. */
function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}
/** Looks up an element and fails loudly when index.html does not match. */
function mustFind(id) {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error('Element #' + id + ' is missing from index.html');
    }
    return element;
}
/** Looks up the <use> element of an icon so its href can be swapped. */
function mustFindUse(id) {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error('Icon #' + id + ' is missing from index.html');
    }
    return element;
}
/** Today at 00:00 local time. */
function startOfToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
/** Turns "yyyy-mm-dd" into a local Date, or null when it is empty / invalid. */
function parseDueDate(value) {
    if (!value) {
        return null;
    }
    const parts = value.split('-').map(Number);
    if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
        return null;
    }
    return new Date(parts[0], parts[1] - 1, parts[2]);
}
function isOverdue(task) {
    if (task.status === 'completed') {
        return false;
    }
    const due = parseDueDate(task.dueDate);
    return due !== null && due.getTime() < startOfToday().getTime();
}
function isDueSoon(task) {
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
function formatDueDate(value) {
    const due = parseDueDate(value);
    if (due === null) {
        return '';
    }
    return due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
/** "Just now" / "12m ago" / "3h ago" / "2d ago" / "Mar 14". */
function timeAgo(isoDate) {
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
function makeTaskId() {
    return 'task-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}
/** Reads a true/false setting from localStorage. */
function readFlag(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : raw === 'true';
    }
    catch (error) {
        return fallback;
    }
}
/** Writes a true/false setting to localStorage. */
function writeFlag(key, value) {
    try {
        window.localStorage.setItem(key, String(value));
    }
    catch (error) {
        // Saving the preference is not critical; the board keeps working.
    }
}
/**
 * TaskStorage - reads and writes the task list in localStorage.
 *
 * Everything is wrapped in try/catch: a browser that blocks localStorage
 * (private mode, strict settings) must still get a working board, it just
 * will not remember the tasks after a reload.
 */
class TaskStorage {
    constructor(key) {
        this.key = key;
    }
    /** Returns true when the tasks were written. */
    save(tasks) {
        try {
            window.localStorage.setItem(this.key, JSON.stringify(tasks));
            return true;
        }
        catch (error) {
            console.warn('Kanban: could not save tasks to localStorage', error);
            return false;
        }
    }
    /** Returns the stored tasks, or an empty list when there are none. */
    load() {
        let raw = null;
        try {
            raw = window.localStorage.getItem(this.key);
        }
        catch (error) {
            console.warn('Kanban: could not read localStorage', error);
            return [];
        }
        if (!raw) {
            return [];
        }
        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }
            const tasks = [];
            parsed.forEach((entry) => {
                const task = normaliseTask(entry);
                if (task !== null) {
                    tasks.push(task);
                }
            });
            return tasks;
        }
        catch (error) {
            console.warn('Kanban: stored tasks are not valid JSON', error);
            return [];
        }
    }
    clear() {
        try {
            window.localStorage.removeItem(this.key);
        }
        catch (error) {
            console.warn('Kanban: could not clear localStorage', error);
        }
    }
}
function isTaskStatus(value) {
    return value === 'todo' || value === 'in-progress' || value === 'completed';
}
function isTaskPriority(value) {
    return value === 'low' || value === 'medium' || value === 'high';
}
/** Rebuilds a task from stored data, dropping anything unusable. */
function normaliseTask(value) {
    if (typeof value !== 'object' || value === null) {
        return null;
    }
    const raw = value;
    const title = typeof raw.title === 'string' ? raw.title : '';
    if (title.trim() === '') {
        return null;
    }
    return {
        id: typeof raw.id === 'string' && raw.id !== '' ? raw.id : makeTaskId(),
        title: title,
        description: typeof raw.description === 'string' ? raw.description : '',
        status: isTaskStatus(raw.status) ? raw.status : 'todo',
        priority: isTaskPriority(raw.priority) ? raw.priority : 'medium',
        dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : '',
        createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString()
    };
}
/**
 * VoiceAssistant - spoken feedback in Egyptian Arabic.
 *
 * The app is used by someone who cannot read, so every action is also
 * announced out loud and each card has a button that reads it. Speech is
 * optional: when the browser has no speech engine, or the user switches it
 * off with the speaker button in the header, the board works exactly the same.
 */
const VOICE_TEXT = {
    voiceOn: 'الصوت شغال',
    voiceOff: 'الصوت اتقفل',
    taskAdded: 'تمت إضافة المهمة',
    taskUpdated: 'تم تعديل المهمة',
    taskDeleted: 'تم حذف المهمة',
    titleRequired: 'اكتب اسم المهمة الأول',
    titleTooShort: 'اسم المهمة قصير، اكتب تلات حروف على الأقل',
    titleTooLong: 'اسم المهمة طويل أوي',
    dateInPast: 'التاريخ ده فات، اختار تاريخ جاي',
    addPrompt: 'اكتب اسم المهمة، وبعدين اختار الأولوية والتاريخ',
    saveFailed: 'مش قادر أحفظ المهام على الجهاز، بس اللوحة شغالة',
    emptyBoard: 'اللوحة فاضية، دوس على علامة الزائد عشان تضيف مهمة',
    oneTask: 'عندك مهمة واحدة',
    manyTasksPrefix: 'عندك',
    manyTasksSuffix: 'مهمة',
    movedTo: 'اتنقلت إلى',
    taskWord: 'مهمة'
};
const COLUMN_VOICE = {
    todo: 'قائمة الانتظار',
    'in-progress': 'قيد التنفيذ',
    completed: 'خلصت'
};
const PRIORITY_VOICE = {
    low: 'أولوية منخفضة',
    medium: 'أولوية متوسطة',
    high: 'أولوية عالية'
};
class VoiceAssistant {
    constructor(enabled) {
        this.voice = null;
        this.enabled = enabled;
        this.supported =
            typeof window !== 'undefined' &&
                'speechSynthesis' in window &&
                typeof window.SpeechSynthesisUtterance !== 'undefined';
        if (!this.supported) {
            return;
        }
        this.pickVoice();
        try {
            window.speechSynthesis.addEventListener('voiceschanged', () => this.pickVoice());
        }
        catch (error) {
            // Older engines only fire the handler through onvoiceschanged; not fatal.
            window.speechSynthesis.onvoiceschanged = () => this.pickVoice();
        }
    }
    isEnabled() {
        return this.enabled;
    }
    isSupported() {
        return this.supported;
    }
    setEnabled(enabled) {
        this.enabled = enabled;
        if (!enabled && this.supported) {
            window.speechSynthesis.cancel();
        }
    }
    /** Says one sentence. Silently does nothing when speech is off/unsupported. */
    say(text) {
        if (!this.enabled || !this.supported || text === '') {
            return;
        }
        try {
            const synthesis = window.speechSynthesis;
            synthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'ar-EG';
            utterance.rate = 1;
            utterance.pitch = 1;
            if (this.voice !== null) {
                utterance.voice = this.voice;
            }
            synthesis.speak(utterance);
        }
        catch (error) {
            console.warn('Kanban: speech failed', error);
        }
    }
    /** Reads the whole board out loud after the page loads. */
    saySummary(tasks) {
        if (tasks.length === 0) {
            this.say(VOICE_TEXT.emptyBoard);
            return;
        }
        if (tasks.length === 1) {
            this.say(VOICE_TEXT.oneTask);
            return;
        }
        this.say(VOICE_TEXT.manyTasksPrefix + ' ' + tasks.length + ' ' + VOICE_TEXT.manyTasksSuffix);
    }
    /** Reads one card: title, column and priority. */
    sayTask(task) {
        this.say(VOICE_TEXT.taskWord +
            ': ' +
            task.title +
            '. ' +
            COLUMN_VOICE[task.status] +
            '. ' +
            PRIORITY_VOICE[task.priority]);
    }
    pickVoice() {
        if (!this.supported) {
            return;
        }
        const voices = window.speechSynthesis.getVoices();
        const arabicVoices = voices.filter((voice) => voice.lang.toLowerCase().indexOf('ar') === 0);
        const egyptian = arabicVoices.find((voice) => voice.lang.toLowerCase() === 'ar-eg');
        this.voice = egyptian !== undefined ? egyptian : arabicVoices.length > 0 ? arabicVoices[0] : null;
    }
}
/**
 * Templates - pure functions that turn tasks into HTML strings.
 * Nothing here touches the DOM; app.ts renders the result.
 */
/** An inline SVG icon from the sprite in index.html. */
function icon(name, extraClass) {
    const className = extraClass ? 'icon ' + extraClass : 'icon';
    return '<svg class="' + className + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
}
function renderEmptyState() {
    return ('<div class="empty-state">' +
        '<span class="empty-state__icon">' + icon('folder') + '</span>' +
        '<p class="empty-state__title">No tasks yet</p>' +
        '<p class="empty-state__hint">Tap + to add one</p>' +
        '</div>');
}
function renderColumn(column, entries) {
    const cards = entries.length === 0 ? renderEmptyState() : entries.map(renderTaskCard).join('');
    const taskWord = entries.length === 1 ? 'task' : 'tasks';
    return ('<section class="column column--' + column.tone + '" data-status="' + column.id + '">' +
        '<header class="column__header">' +
        '<span class="column__icon">' + icon(column.iconName) + '</span>' +
        '<div class="column__heading">' +
        '<h2 class="column__title">' + column.title + '</h2>' +
        '<p class="column__count">' + entries.length + ' ' + taskWord + '</p>' +
        '</div>' +
        '</header>' +
        '<div class="column__tasks" data-drop-status="' + column.id + '">' + cards + '</div>' +
        '</section>');
}
function renderTaskCard(entry) {
    const task = entry.task;
    const isDone = task.status === 'completed';
    const overdue = isOverdue(task);
    const dueLabel = formatDueDate(task.dueDate);
    const dueClass = overdue ? ' is-overdue' : isDueSoon(task) ? ' is-soon' : '';
    const cardClass = 'task-card' + (isDone ? ' is-done' : '') + (overdue ? ' is-overdue' : '');
    return ('<article class="' + cardClass + '" draggable="true" data-task-id="' + task.id + '">' +
        '<div class="task-card__top">' +
        '<span class="task-card__status">' +
        '<span class="dot dot--' + task.status + '"></span>' +
        '<span class="task-card__number">#' + String(entry.number).padStart(3, '0') + '</span>' +
        '</span>' +
        '<div class="task-card__tools">' +
        '<button type="button" class="tool-btn tool-btn--voice" data-action="speak" data-task-id="' + task.id +
        '" title="Read this task aloud" aria-label="Read this task aloud">' + icon('speaker') + '</button>' +
        '<button type="button" class="tool-btn" data-action="edit" data-task-id="' + task.id +
        '" title="Edit task" aria-label="Edit task">' + icon('pencil') + '</button>' +
        '<button type="button" class="tool-btn tool-btn--danger" data-action="delete" data-task-id="' + task.id +
        '" title="Delete task" aria-label="Delete task">' + icon('trash') + '</button>' +
        '</div>' +
        '</div>' +
        '<h3 class="task-card__title">' + escapeHtml(task.title) + '</h3>' +
        (task.description !== ''
            ? '<p class="task-card__description">' + escapeHtml(task.description) + '</p>'
            : '') +
        '<div class="task-card__badges">' + renderBadges(task) + '</div>' +
        '<div class="task-card__meta">' +
        (dueLabel !== ''
            ? '<span class="task-card__meta-item' + dueClass + '">' + icon('calendar') + dueLabel + '</span>'
            : '') +
        '<span class="task-card__meta-item" title="Created ' +
        escapeHtml(new Date(task.createdAt).toLocaleString()) +
        '">' + icon('clock') + timeAgo(task.createdAt) + '</span>' +
        '</div>' +
        '<div class="task-card__actions">' + renderMoveButtons(task) + '</div>' +
        '</article>');
}
function renderBadges(task) {
    const badges = [];
    badges.push('<span class="badge badge--' + task.priority + '">' +
        '<span class="badge__dot"></span>' +
        PRIORITY_LABELS[task.priority] +
        '</span>');
    if (task.status === 'completed') {
        badges.push('<span class="badge badge--done">' + icon('check') + 'Done</span>');
    }
    else if (isOverdue(task)) {
        badges.push('<span class="badge badge--overdue">' + icon('warning') + 'Overdue</span>');
    }
    else if (isDueSoon(task)) {
        badges.push('<span class="badge badge--soon">Due Soon</span>');
    }
    return badges.join('');
}
/** One button per column the task is not already in. */
function renderMoveButtons(task) {
    return COLUMNS.filter((column) => column.id !== task.status)
        .map((column) => '<button type="button" class="move-btn move-btn--' + column.tone + '" data-action="move" data-task-id="' +
        task.id +
        '" data-status="' +
        column.id +
        '" title="Move to ' +
        column.title +
        '" aria-label="Move to ' +
        column.title +
        '">' +
        icon(column.moveIcon) +
        '<span>' +
        column.moveLabel +
        '</span></button>')
        .join('');
}
/**
 * KanbanBoard - the application controller.
 *
 * Owns the task list, keeps it in localStorage, renders the three columns and
 * handles the CRUD operations: create, read (the board), update (edit a card
 * or move it to another column) and delete.
 */
class KanbanBoard {
    constructor() {
        this.tasks = [];
        this.editingTaskId = null;
        this.draggedTaskId = null;
        this.storage = new TaskStorage(STORAGE_KEY);
        this.voice = new VoiceAssistant(readFlag(VOICE_KEY, true));
        this.boardEl = mustFind('columns-container');
        this.overlayEl = mustFind('modal-overlay');
        this.formEl = mustFind('task-form');
        this.modalTitleTextEl = mustFind('modal-title-text');
        this.modalIconEl = mustFindUse('modal-icon');
        this.titleInput = mustFind('task-title');
        this.prioritySelect = mustFind('task-priority');
        this.dueDateInput = mustFind('task-due-date');
        this.descriptionInput = mustFind('task-description');
        this.titleErrorEl = mustFind('title-error');
        this.dateErrorEl = mustFind('date-error');
        this.descriptionErrorEl = mustFind('description-error');
        this.charCountEl = mustFind('char-count');
        this.submitTextEl = mustFind('submit-btn-text');
        this.submitIconEl = mustFindUse('submit-icon');
        this.addButton = mustFind('add-task-btn');
        this.voiceButton = mustFind('voice-toggle');
        this.voiceIconEl = mustFindUse('voice-icon');
        this.toastRegionEl = mustFind('toast-region');
        this.tasks = this.storage.load();
        this.bindEvents();
        this.render();
        this.syncVoiceButton();
        this.voice.saySummary(this.tasks);
    }
    /* ------------------------------------------------------------------ *
     * Events
     * ------------------------------------------------------------------ */
    bindEvents() {
        this.addButton.addEventListener('click', () => this.openAddModal());
        mustFind('close-modal-btn').addEventListener('click', () => this.closeModal());
        mustFind('cancel-btn').addEventListener('click', () => this.closeModal());
        this.overlayEl.addEventListener('click', (event) => {
            if (event.target === this.overlayEl) {
                this.closeModal();
            }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !this.overlayEl.classList.contains('is-hidden')) {
                this.closeModal();
            }
        });
        this.formEl.addEventListener('submit', (event) => this.handleSubmit(event));
        this.descriptionInput.addEventListener('input', () => this.updateCharCount());
        this.titleInput.addEventListener('input', () => this.clearFieldError(this.titleInput, this.titleErrorEl));
        this.dueDateInput.addEventListener('input', () => this.clearFieldError(this.dueDateInput, this.dateErrorEl));
        this.boardEl.addEventListener('click', (event) => this.handleBoardClick(event));
        this.boardEl.addEventListener('dragstart', (event) => this.handleDragStart(event));
        this.boardEl.addEventListener('dragend', () => this.handleDragEnd());
        this.boardEl.addEventListener('dragover', (event) => this.handleDragOver(event));
        this.boardEl.addEventListener('dragleave', (event) => this.handleDragLeave(event));
        this.boardEl.addEventListener('drop', (event) => this.handleDrop(event));
        this.voiceButton.addEventListener('click', () => this.toggleVoice());
    }
    handleBoardClick(event) {
        const target = event.target;
        const button = target !== null ? target.closest('button[data-action]') : null;
        if (!button) {
            return;
        }
        const taskId = button.dataset.taskId;
        const action = button.dataset.action;
        if (!taskId || !action) {
            return;
        }
        if (action === 'edit') {
            this.openEditModal(taskId);
        }
        else if (action === 'delete') {
            this.deleteTask(taskId);
        }
        else if (action === 'speak') {
            this.speakTask(taskId);
        }
        else if (action === 'move') {
            const status = button.dataset.status;
            if (isTaskStatus(status)) {
                this.moveTask(taskId, status);
            }
        }
    }
    /* ------------------------------------------------------------------ *
     * Drag and drop (a second way to move a card, next to the buttons)
     * ------------------------------------------------------------------ */
    handleDragStart(event) {
        const target = event.target;
        const card = target !== null ? target.closest('.task-card') : null;
        if (!card || !event.dataTransfer) {
            return;
        }
        const taskId = card.dataset.taskId;
        if (!taskId) {
            return;
        }
        this.draggedTaskId = taskId;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', taskId);
        card.classList.add('is-dragging');
    }
    handleDragEnd() {
        this.draggedTaskId = null;
        const dragging = this.boardEl.querySelectorAll('.task-card.is-dragging');
        dragging.forEach((card) => card.classList.remove('is-dragging'));
        this.clearDropHighlight();
    }
    handleDragOver(event) {
        const zone = this.dropZoneOf(event);
        if (!zone) {
            return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'move';
        }
        this.clearDropHighlight();
        zone.classList.add('is-drop-target');
    }
    handleDragLeave(event) {
        const zone = this.dropZoneOf(event);
        if (zone) {
            zone.classList.remove('is-drop-target');
        }
    }
    handleDrop(event) {
        const zone = this.dropZoneOf(event);
        if (!zone) {
            return;
        }
        event.preventDefault();
        const droppedId = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
        const taskId = droppedId !== '' ? droppedId : this.draggedTaskId;
        const status = zone.dataset.dropStatus;
        this.clearDropHighlight();
        this.draggedTaskId = null;
        if (taskId && isTaskStatus(status)) {
            this.moveTask(taskId, status);
        }
    }
    dropZoneOf(event) {
        const target = event.target;
        return target !== null ? target.closest('[data-drop-status]') : null;
    }
    clearDropHighlight() {
        const zones = this.boardEl.querySelectorAll('.column__tasks.is-drop-target');
        zones.forEach((zone) => zone.classList.remove('is-drop-target'));
    }
    /* ------------------------------------------------------------------ *
     * CRUD
     * ------------------------------------------------------------------ */
    createTask(draft) {
        const task = {
            id: makeTaskId(),
            title: draft.title,
            description: draft.description,
            status: 'todo',
            priority: draft.priority,
            dueDate: draft.dueDate,
            createdAt: new Date().toISOString()
        };
        this.tasks.push(task);
        this.persist();
        this.render();
    }
    updateTask(taskId, draft) {
        const task = this.findTask(taskId);
        if (!task) {
            return;
        }
        task.title = draft.title;
        task.description = draft.description;
        task.priority = draft.priority;
        task.dueDate = draft.dueDate;
        this.persist();
        this.render();
    }
    moveTask(taskId, status) {
        const task = this.findTask(taskId);
        if (!task || task.status === status) {
            return;
        }
        task.status = status;
        this.persist();
        this.render();
        this.toast('Task moved to ' + this.columnTitle(status));
        this.voice.say(VOICE_TEXT.movedTo + ' ' + COLUMN_VOICE[status]);
    }
    deleteTask(taskId) {
        const task = this.findTask(taskId);
        if (!task) {
            return;
        }
        const confirmed = window.confirm('تحذف المهمة: ' + task.title + ' ؟');
        if (!confirmed) {
            return;
        }
        this.tasks = this.tasks.filter((entry) => entry.id !== taskId);
        this.persist();
        this.render();
        this.toast('Task deleted');
        this.voice.say(VOICE_TEXT.taskDeleted);
    }
    speakTask(taskId) {
        const task = this.findTask(taskId);
        if (task) {
            this.voice.sayTask(task);
        }
    }
    findTask(taskId) {
        return this.tasks.find((task) => task.id === taskId);
    }
    persist() {
        const saved = this.storage.save(this.tasks);
        if (!saved) {
            this.toast('Could not save to this browser', 'error');
            this.voice.say(VOICE_TEXT.saveFailed);
        }
    }
    columnTitle(status) {
        const column = COLUMNS.find((entry) => entry.id === status);
        return column ? column.title : status;
    }
    /* ------------------------------------------------------------------ *
     * Rendering
     * ------------------------------------------------------------------ */
    render() {
        const entries = this.tasks.map((task, index) => ({ task: task, number: index + 1 }));
        this.boardEl.innerHTML = COLUMNS.map((column) => renderColumn(column, entries.filter((entry) => entry.task.status === column.id))).join('');
    }
    /* ------------------------------------------------------------------ *
     * Add / edit modal
     * ------------------------------------------------------------------ */
    openAddModal() {
        this.editingTaskId = null;
        this.setModalMode('add');
        this.formEl.reset();
        this.prioritySelect.value = 'medium';
        this.updateCharCount();
        this.showModal();
        this.voice.say(VOICE_TEXT.addPrompt);
    }
    openEditModal(taskId) {
        const task = this.findTask(taskId);
        if (!task) {
            return;
        }
        this.editingTaskId = taskId;
        this.setModalMode('edit');
        this.titleInput.value = task.title;
        this.descriptionInput.value = task.description;
        this.prioritySelect.value = task.priority;
        this.dueDateInput.value = task.dueDate;
        this.updateCharCount();
        this.showModal();
    }
    showModal() {
        this.clearAllErrors();
        this.overlayEl.classList.remove('is-hidden');
        document.body.style.overflow = 'hidden';
        this.titleInput.focus();
    }
    closeModal() {
        this.editingTaskId = null;
        this.overlayEl.classList.add('is-hidden');
        document.body.style.overflow = '';
        this.formEl.reset();
        this.prioritySelect.value = 'medium';
        this.updateCharCount();
        this.clearAllErrors();
    }
    setModalMode(mode) {
        if (mode === 'add') {
            this.modalTitleTextEl.textContent = 'Create New Task';
            this.modalIconEl.setAttribute('href', '#i-plus-circle');
            this.submitTextEl.textContent = 'Add Task';
            this.submitIconEl.setAttribute('href', '#i-plus');
        }
        else {
            this.modalTitleTextEl.textContent = 'Edit Task';
            this.modalIconEl.setAttribute('href', '#i-pencil');
            this.submitTextEl.textContent = 'Save Changes';
            this.submitIconEl.setAttribute('href', '#i-save');
        }
    }
    updateCharCount() {
        const length = this.descriptionInput.value.length;
        this.charCountEl.textContent = length + '/' + TASK_LIMITS.descriptionMax;
        this.charCountEl.classList.toggle('is-over', length > TASK_LIMITS.descriptionMax);
    }
    /* ------------------------------------------------------------------ *
     * Validation
     * ------------------------------------------------------------------ */
    handleSubmit(event) {
        event.preventDefault();
        const draft = this.validate();
        if (!draft) {
            return;
        }
        if (this.editingTaskId !== null) {
            const taskId = this.editingTaskId;
            this.updateTask(taskId, draft);
            this.closeModal();
            this.toast('Task updated successfully!');
            this.voice.say(VOICE_TEXT.taskUpdated);
        }
        else {
            this.createTask(draft);
            this.closeModal();
            this.toast('Task added successfully!');
            this.voice.say(VOICE_TEXT.taskAdded);
        }
    }
    validate() {
        this.clearAllErrors();
        const title = this.titleInput.value.trim();
        const description = this.descriptionInput.value.trim();
        const dueDate = this.dueDateInput.value;
        if (title === '') {
            this.showFieldError(this.titleInput, this.titleErrorEl, 'Task title is required');
            this.voice.say(VOICE_TEXT.titleRequired);
            this.titleInput.focus();
            return null;
        }
        if (title.length < TASK_LIMITS.titleMin) {
            this.showFieldError(this.titleInput, this.titleErrorEl, 'Title must be at least ' + TASK_LIMITS.titleMin + ' characters');
            this.voice.say(VOICE_TEXT.titleTooShort);
            this.titleInput.focus();
            return null;
        }
        if (title.length > TASK_LIMITS.titleMax) {
            this.showFieldError(this.titleInput, this.titleErrorEl, 'Title must be less than ' + TASK_LIMITS.titleMax + ' characters');
            this.voice.say(VOICE_TEXT.titleTooLong);
            this.titleInput.focus();
            return null;
        }
        if (description.length > TASK_LIMITS.descriptionMax) {
            this.showFieldError(this.descriptionInput, this.descriptionErrorEl, 'Description must be less than ' + TASK_LIMITS.descriptionMax + ' characters');
            return null;
        }
        const due = parseDueDate(dueDate);
        if (due !== null && due.getTime() < startOfToday().getTime()) {
            this.showFieldError(this.dueDateInput, this.dateErrorEl, 'Due date cannot be in the past');
            this.voice.say(VOICE_TEXT.dateInPast);
            this.dueDateInput.focus();
            return null;
        }
        const priority = this.prioritySelect.value;
        return {
            title: title,
            description: description,
            priority: isTaskPriority(priority) ? priority : 'medium',
            dueDate: dueDate
        };
    }
    showFieldError(input, errorEl, message) {
        input.classList.add('has-error');
        errorEl.textContent = message;
        errorEl.classList.remove('is-hidden');
    }
    clearFieldError(input, errorEl) {
        input.classList.remove('has-error');
        errorEl.textContent = '';
        errorEl.classList.add('is-hidden');
    }
    clearAllErrors() {
        this.clearFieldError(this.titleInput, this.titleErrorEl);
        this.clearFieldError(this.dueDateInput, this.dateErrorEl);
        this.clearFieldError(this.descriptionInput, this.descriptionErrorEl);
    }
    /* ------------------------------------------------------------------ *
     * Toast + voice toggle
     * ------------------------------------------------------------------ */
    toast(message, kind = 'success') {
        const element = document.createElement('div');
        element.className = 'toast toast--' + kind;
        element.innerHTML =
            icon(kind === 'success' ? 'check-circle' : 'warning') + '<span>' + escapeHtml(message) + '</span>';
        this.toastRegionEl.innerHTML = '';
        this.toastRegionEl.appendChild(element);
        window.setTimeout(() => {
            element.classList.add('is-fading');
            window.setTimeout(() => element.remove(), 300);
        }, 3000);
    }
    toggleVoice() {
        const nextEnabled = !this.voice.isEnabled();
        if (nextEnabled) {
            this.voice.setEnabled(true);
            this.voice.say(VOICE_TEXT.voiceOn);
        }
        else {
            this.voice.say(VOICE_TEXT.voiceOff);
            this.voice.setEnabled(false);
        }
        writeFlag(VOICE_KEY, nextEnabled);
        this.syncVoiceButton();
    }
    syncVoiceButton() {
        const enabled = this.voice.isEnabled();
        const label = enabled ? 'Voice announcements: on' : 'Voice announcements: off';
        this.voiceButton.classList.toggle('is-on', enabled);
        this.voiceButton.setAttribute('aria-pressed', String(enabled));
        this.voiceButton.setAttribute('title', label);
        this.voiceButton.setAttribute('aria-label', label);
        this.voiceIconEl.setAttribute('href', enabled ? '#i-speaker' : '#i-speaker-off');
    }
}
function startKanbanBoard() {
    try {
        new KanbanBoard();
    }
    catch (error) {
        console.error('Kanban: could not start', error);
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startKanbanBoard);
}
else {
    startKanbanBoard();
}
