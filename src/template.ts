/**
 * Templates - pure functions that turn tasks into HTML strings.
 * Nothing here touches the DOM; app.ts renders the result.
 */

/** An inline SVG icon from the sprite in index.html. */
function icon(name: string, extraClass?: string): string {
  const className = extraClass ? 'icon ' + extraClass : 'icon';
  return '<svg class="' + className + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
}

function renderEmptyState(): string {
  return (
    '<div class="empty-state">' +
    '<span class="empty-state__icon">' + icon('folder') + '</span>' +
    '<p class="empty-state__title">No tasks yet</p>' +
    '<p class="empty-state__hint">Tap + to add one</p>' +
    '</div>'
  );
}

function renderColumn(column: ColumnDefinition, entries: TaskEntry[]): string {
  const cards = entries.length === 0 ? renderEmptyState() : entries.map(renderTaskCard).join('');
  const taskWord = entries.length === 1 ? 'task' : 'tasks';

  return (
    '<section class="column column--' + column.tone + '" data-status="' + column.id + '">' +
    '<header class="column__header">' +
    '<span class="column__icon">' + icon(column.iconName) + '</span>' +
    '<div class="column__heading">' +
    '<h2 class="column__title">' + column.title + '</h2>' +
    '<p class="column__count">' + entries.length + ' ' + taskWord + '</p>' +
    '</div>' +
    '</header>' +
    '<div class="column__tasks" data-drop-status="' + column.id + '">' + cards + '</div>' +
    '</section>'
  );
}

function renderTaskCard(entry: TaskEntry): string {
  const task = entry.task;
  const isDone = task.status === 'completed';
  const overdue = isOverdue(task);
  const dueLabel = formatDueDate(task.dueDate);
  const dueClass = overdue ? ' is-overdue' : isDueSoon(task) ? ' is-soon' : '';
  const cardClass = 'task-card' + (isDone ? ' is-done' : '') + (overdue ? ' is-overdue' : '');

  return (
    '<article class="' + cardClass + '" draggable="true" data-task-id="' + task.id + '">' +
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
    '</article>'
  );
}

function renderBadges(task: Task): string {
  const badges: string[] = [];

  badges.push(
    '<span class="badge badge--' + task.priority + '">' +
      '<span class="badge__dot"></span>' +
      PRIORITY_LABELS[task.priority] +
      '</span>'
  );

  if (task.status === 'completed') {
    badges.push('<span class="badge badge--done">' + icon('check') + 'Done</span>');
  } else if (isOverdue(task)) {
    badges.push('<span class="badge badge--overdue">' + icon('warning') + 'Overdue</span>');
  } else if (isDueSoon(task)) {
    badges.push('<span class="badge badge--soon">Due Soon</span>');
  }

  return badges.join('');
}

/** One button per column the task is not already in. */
function renderMoveButtons(task: Task): string {
  return COLUMNS.filter((column) => column.id !== task.status)
    .map(
      (column) =>
        '<button type="button" class="move-btn move-btn--' + column.tone + '" data-action="move" data-task-id="' +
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
        '</span></button>'
    )
    .join('');
}
