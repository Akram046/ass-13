/**
 * KanbanBoard - the application controller.
 *
 * Owns the task list, keeps it in localStorage, renders the three columns and
 * handles the CRUD operations: create, read (the board), update (edit a card
 * or move it to another column) and delete.
 */

class KanbanBoard {
  private readonly storage: TaskStorage;
  private readonly voice: VoiceAssistant;

  private tasks: Task[] = [];
  private editingTaskId: string | null = null;
  private draggedTaskId: string | null = null;

  private readonly boardEl: HTMLElement;
  private readonly overlayEl: HTMLElement;
  private readonly formEl: HTMLFormElement;
  private readonly modalTitleTextEl: HTMLElement;
  private readonly modalIconEl: SVGUseElement;
  private readonly titleInput: HTMLInputElement;
  private readonly prioritySelect: HTMLSelectElement;
  private readonly dueDateInput: HTMLInputElement;
  private readonly descriptionInput: HTMLTextAreaElement;
  private readonly titleErrorEl: HTMLElement;
  private readonly dateErrorEl: HTMLElement;
  private readonly descriptionErrorEl: HTMLElement;
  private readonly charCountEl: HTMLElement;
  private readonly submitTextEl: HTMLElement;
  private readonly submitIconEl: SVGUseElement;
  private readonly addButton: HTMLButtonElement;
  private readonly voiceButton: HTMLButtonElement;
  private readonly voiceIconEl: SVGUseElement;
  private readonly toastRegionEl: HTMLElement;

  constructor() {
    this.storage = new TaskStorage(STORAGE_KEY);
    this.voice = new VoiceAssistant(readFlag(VOICE_KEY, true));

    this.boardEl = mustFind<HTMLElement>('columns-container');
    this.overlayEl = mustFind<HTMLElement>('modal-overlay');
    this.formEl = mustFind<HTMLFormElement>('task-form');
    this.modalTitleTextEl = mustFind<HTMLElement>('modal-title-text');
    this.modalIconEl = mustFindUse('modal-icon');
    this.titleInput = mustFind<HTMLInputElement>('task-title');
    this.prioritySelect = mustFind<HTMLSelectElement>('task-priority');
    this.dueDateInput = mustFind<HTMLInputElement>('task-due-date');
    this.descriptionInput = mustFind<HTMLTextAreaElement>('task-description');
    this.titleErrorEl = mustFind<HTMLElement>('title-error');
    this.dateErrorEl = mustFind<HTMLElement>('date-error');
    this.descriptionErrorEl = mustFind<HTMLElement>('description-error');
    this.charCountEl = mustFind<HTMLElement>('char-count');
    this.submitTextEl = mustFind<HTMLElement>('submit-btn-text');
    this.submitIconEl = mustFindUse('submit-icon');
    this.addButton = mustFind<HTMLButtonElement>('add-task-btn');
    this.voiceButton = mustFind<HTMLButtonElement>('voice-toggle');
    this.voiceIconEl = mustFindUse('voice-icon');
    this.toastRegionEl = mustFind<HTMLElement>('toast-region');

    this.tasks = this.storage.load();
    this.bindEvents();
    this.render();
    this.syncVoiceButton();
    this.voice.saySummary(this.tasks);
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  private bindEvents(): void {
    this.addButton.addEventListener('click', () => this.openAddModal());
    mustFind<HTMLButtonElement>('close-modal-btn').addEventListener('click', () => this.closeModal());
    mustFind<HTMLButtonElement>('cancel-btn').addEventListener('click', () => this.closeModal());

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

  private handleBoardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    const button = target !== null ? target.closest<HTMLButtonElement>('button[data-action]') : null;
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
    } else if (action === 'delete') {
      this.deleteTask(taskId);
    } else if (action === 'speak') {
      this.speakTask(taskId);
    } else if (action === 'move') {
      const status = button.dataset.status;
      if (isTaskStatus(status)) {
        this.moveTask(taskId, status);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Drag and drop (a second way to move a card, next to the buttons)
   * ------------------------------------------------------------------ */

  private handleDragStart(event: DragEvent): void {
    const target = event.target as Element | null;
    const card = target !== null ? target.closest<HTMLElement>('.task-card') : null;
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

  private handleDragEnd(): void {
    this.draggedTaskId = null;
    const dragging = this.boardEl.querySelectorAll('.task-card.is-dragging');
    dragging.forEach((card) => card.classList.remove('is-dragging'));
    this.clearDropHighlight();
  }

  private handleDragOver(event: DragEvent): void {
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

  private handleDragLeave(event: DragEvent): void {
    const zone = this.dropZoneOf(event);
    if (zone) {
      zone.classList.remove('is-drop-target');
    }
  }

  private handleDrop(event: DragEvent): void {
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

  private dropZoneOf(event: DragEvent): HTMLElement | null {
    const target = event.target as Element | null;
    return target !== null ? target.closest<HTMLElement>('[data-drop-status]') : null;
  }

  private clearDropHighlight(): void {
    const zones = this.boardEl.querySelectorAll('.column__tasks.is-drop-target');
    zones.forEach((zone) => zone.classList.remove('is-drop-target'));
  }

  /* ------------------------------------------------------------------ *
   * CRUD
   * ------------------------------------------------------------------ */

  private createTask(draft: TaskDraft): void {
    const task: Task = {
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

  private updateTask(taskId: string, draft: TaskDraft): void {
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

  private moveTask(taskId: string, status: TaskStatus): void {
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

  private deleteTask(taskId: string): void {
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

  private speakTask(taskId: string): void {
    const task = this.findTask(taskId);
    if (task) {
      this.voice.sayTask(task);
    }
  }

  private findTask(taskId: string): Task | undefined {
    return this.tasks.find((task) => task.id === taskId);
  }

  private persist(): void {
    const saved = this.storage.save(this.tasks);
    if (!saved) {
      this.toast('Could not save to this browser', 'error');
      this.voice.say(VOICE_TEXT.saveFailed);
    }
  }

  private columnTitle(status: TaskStatus): string {
    const column = COLUMNS.find((entry) => entry.id === status);
    return column ? column.title : status;
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  private render(): void {
    const entries: TaskEntry[] = this.tasks.map((task, index) => ({ task: task, number: index + 1 }));
    this.boardEl.innerHTML = COLUMNS.map((column) =>
      renderColumn(
        column,
        entries.filter((entry) => entry.task.status === column.id)
      )
    ).join('');
  }

  /* ------------------------------------------------------------------ *
   * Add / edit modal
   * ------------------------------------------------------------------ */

  private openAddModal(): void {
    this.editingTaskId = null;
    this.setModalMode('add');
    this.formEl.reset();
    this.prioritySelect.value = 'medium';
    this.updateCharCount();
    this.showModal();
    this.voice.say(VOICE_TEXT.addPrompt);
  }

  private openEditModal(taskId: string): void {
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

  private showModal(): void {
    this.clearAllErrors();
    this.overlayEl.classList.remove('is-hidden');
    document.body.style.overflow = 'hidden';
    this.titleInput.focus();
  }

  private closeModal(): void {
    this.editingTaskId = null;
    this.overlayEl.classList.add('is-hidden');
    document.body.style.overflow = '';
    this.formEl.reset();
    this.prioritySelect.value = 'medium';
    this.updateCharCount();
    this.clearAllErrors();
  }

  private setModalMode(mode: ModalMode): void {
    if (mode === 'add') {
      this.modalTitleTextEl.textContent = 'Create New Task';
      this.modalIconEl.setAttribute('href', '#i-plus-circle');
      this.submitTextEl.textContent = 'Add Task';
      this.submitIconEl.setAttribute('href', '#i-plus');
    } else {
      this.modalTitleTextEl.textContent = 'Edit Task';
      this.modalIconEl.setAttribute('href', '#i-pencil');
      this.submitTextEl.textContent = 'Save Changes';
      this.submitIconEl.setAttribute('href', '#i-save');
    }
  }

  private updateCharCount(): void {
    const length = this.descriptionInput.value.length;
    this.charCountEl.textContent = length + '/' + TASK_LIMITS.descriptionMax;
    this.charCountEl.classList.toggle('is-over', length > TASK_LIMITS.descriptionMax);
  }

  /* ------------------------------------------------------------------ *
   * Validation
   * ------------------------------------------------------------------ */

  private handleSubmit(event: Event): void {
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
    } else {
      this.createTask(draft);
      this.closeModal();
      this.toast('Task added successfully!');
      this.voice.say(VOICE_TEXT.taskAdded);
    }
  }

  private validate(): TaskDraft | null {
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
      this.showFieldError(
        this.titleInput,
        this.titleErrorEl,
        'Title must be at least ' + TASK_LIMITS.titleMin + ' characters'
      );
      this.voice.say(VOICE_TEXT.titleTooShort);
      this.titleInput.focus();
      return null;
    }

    if (title.length > TASK_LIMITS.titleMax) {
      this.showFieldError(
        this.titleInput,
        this.titleErrorEl,
        'Title must be less than ' + TASK_LIMITS.titleMax + ' characters'
      );
      this.voice.say(VOICE_TEXT.titleTooLong);
      this.titleInput.focus();
      return null;
    }

    if (description.length > TASK_LIMITS.descriptionMax) {
      this.showFieldError(
        this.descriptionInput,
        this.descriptionErrorEl,
        'Description must be less than ' + TASK_LIMITS.descriptionMax + ' characters'
      );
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

  private showFieldError(input: HTMLElement, errorEl: HTMLElement, message: string): void {
    input.classList.add('has-error');
    errorEl.textContent = message;
    errorEl.classList.remove('is-hidden');
  }

  private clearFieldError(input: HTMLElement, errorEl: HTMLElement): void {
    input.classList.remove('has-error');
    errorEl.textContent = '';
    errorEl.classList.add('is-hidden');
  }

  private clearAllErrors(): void {
    this.clearFieldError(this.titleInput, this.titleErrorEl);
    this.clearFieldError(this.dueDateInput, this.dateErrorEl);
    this.clearFieldError(this.descriptionInput, this.descriptionErrorEl);
  }

  /* ------------------------------------------------------------------ *
   * Toast + voice toggle
   * ------------------------------------------------------------------ */

  private toast(message: string, kind: ToastKind = 'success'): void {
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

  private toggleVoice(): void {
    const nextEnabled = !this.voice.isEnabled();
    if (nextEnabled) {
      this.voice.setEnabled(true);
      this.voice.say(VOICE_TEXT.voiceOn);
    } else {
      this.voice.say(VOICE_TEXT.voiceOff);
      this.voice.setEnabled(false);
    }
    writeFlag(VOICE_KEY, nextEnabled);
    this.syncVoiceButton();
  }

  private syncVoiceButton(): void {
    const enabled = this.voice.isEnabled();
    const label = enabled ? 'Voice announcements: on' : 'Voice announcements: off';
    this.voiceButton.classList.toggle('is-on', enabled);
    this.voiceButton.setAttribute('aria-pressed', String(enabled));
    this.voiceButton.setAttribute('title', label);
    this.voiceButton.setAttribute('aria-label', label);
    this.voiceIconEl.setAttribute('href', enabled ? '#i-speaker' : '#i-speaker-off');
  }
}

function startKanbanBoard(): void {
  try {
    new KanbanBoard();
  } catch (error) {
    console.error('Kanban: could not start', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startKanbanBoard);
} else {
  startKanbanBoard();
}
