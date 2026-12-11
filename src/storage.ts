/**
 * TaskStorage - reads and writes the task list in localStorage.
 *
 * Everything is wrapped in try/catch: a browser that blocks localStorage
 * (private mode, strict settings) must still get a working board, it just
 * will not remember the tasks after a reload.
 */
class TaskStorage {
  private readonly key: string;

  constructor(key: string) {
    this.key = key;
  }

  /** Returns true when the tasks were written. */
  save(tasks: Task[]): boolean {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(tasks));
      return true;
    } catch (error) {
      console.warn('Kanban: could not save tasks to localStorage', error);
      return false;
    }
  }

  /** Returns the stored tasks, or an empty list when there are none. */
  load(): Task[] {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(this.key);
    } catch (error) {
      console.warn('Kanban: could not read localStorage', error);
      return [];
    }

    if (!raw) {
      return [];
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      const tasks: Task[] = [];
      parsed.forEach((entry) => {
        const task = normaliseTask(entry);
        if (task !== null) {
          tasks.push(task);
        }
      });
      return tasks;
    } catch (error) {
      console.warn('Kanban: stored tasks are not valid JSON', error);
      return [];
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(this.key);
    } catch (error) {
      console.warn('Kanban: could not clear localStorage', error);
    }
  }
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return value === 'todo' || value === 'in-progress' || value === 'completed';
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return value === 'low' || value === 'medium' || value === 'high';
}

/** Rebuilds a task from stored data, dropping anything unusable. */
function normaliseTask(value: unknown): Task | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const raw = value as Record<string, unknown>;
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
