/**
 * Shared types, constants and column definitions.
 *
 * Every source file in src/ is a plain script (no import/export) so that
 * `tsc` can concatenate all of them into one classic script with outFile.
 * That single file is what index.html loads, which is why the board also
 * works when the page is opened straight from disk (file://).
 */

/** The three Kanban columns. */
type TaskStatus = 'todo' | 'in-progress' | 'completed';

type TaskPriority = 'low' | 'medium' | 'high';

type ToastKind = 'success' | 'error';

type ModalMode = 'add' | 'edit';

/** One task as it is stored in localStorage. */
interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** yyyy-mm-dd, or an empty string when the task has no due date. */
  dueDate: string;
  /** ISO date string. */
  createdAt: string;
}

/** The values the add / edit form produces. */
interface TaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
}

/** A task plus its position on the board (used for the #001 numbering). */
interface TaskEntry {
  task: Task;
  number: number;
}

interface ColumnDefinition {
  id: TaskStatus;
  title: string;
  /** Name of the inline SVG symbol in index.html. */
  iconName: string;
  /** CSS tone used for the column icon colour. */
  tone: string;
  /** Label of the button that moves a task into this column. */
  moveLabel: string;
  /** Icon of the button that moves a task into this column. */
  moveIcon: string;
}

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

const COLUMNS: ColumnDefinition[] = [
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

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High'
};
