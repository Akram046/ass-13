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

const COLUMN_VOICE: Record<TaskStatus, string> = {
  todo: 'قائمة الانتظار',
  'in-progress': 'قيد التنفيذ',
  completed: 'خلصت'
};

const PRIORITY_VOICE: Record<TaskPriority, string> = {
  low: 'أولوية منخفضة',
  medium: 'أولوية متوسطة',
  high: 'أولوية عالية'
};

class VoiceAssistant {
  private enabled: boolean;
  private readonly supported: boolean;
  private voice: SpeechSynthesisVoice | null = null;

  constructor(enabled: boolean) {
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
    } catch (error) {
      // Older engines only fire the handler through onvoiceschanged; not fatal.
      window.speechSynthesis.onvoiceschanged = () => this.pickVoice();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  isSupported(): boolean {
    return this.supported;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.supported) {
      window.speechSynthesis.cancel();
    }
  }

  /** Says one sentence. Silently does nothing when speech is off/unsupported. */
  say(text: string): void {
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
    } catch (error) {
      console.warn('Kanban: speech failed', error);
    }
  }

  /** Reads the whole board out loud after the page loads. */
  saySummary(tasks: Task[]): void {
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
  sayTask(task: Task): void {
    this.say(
      VOICE_TEXT.taskWord +
        ': ' +
        task.title +
        '. ' +
        COLUMN_VOICE[task.status] +
        '. ' +
        PRIORITY_VOICE[task.priority]
    );
  }

  private pickVoice(): void {
    if (!this.supported) {
      return;
    }
    const voices = window.speechSynthesis.getVoices();
    const arabicVoices = voices.filter((voice) => voice.lang.toLowerCase().indexOf('ar') === 0);
    const egyptian = arabicVoices.find((voice) => voice.lang.toLowerCase() === 'ar-eg');
    this.voice = egyptian !== undefined ? egyptian : arabicVoices.length > 0 ? arabicVoices[0] : null;
  }
}
