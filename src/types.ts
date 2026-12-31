export type Inline =
  | { t: 'text'; v: string; b?: boolean; i?: boolean }
  | { t: 'math'; tex: string; display?: boolean }
  | { t: 'link'; href: string; text: string }
  | { t: 'img'; src: string; alt?: string }
  | { t: 'br' };

export type Block =
  | { t: 'p' | 'quote'; c: Inline[] }
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'ul' | 'ol'; items: Inline[][] }
  | { t: 'table'; rows: Inline[][][] }
  | { t: 'fml' | 'ex' | 'warn' | 'insight'; c: Inline[] }
  | { t: 'img'; src: string; alt?: string };

export interface StudySection {
  id: string; num: string; title: string; scope: string;
  why: Inline[];
  defs: { t: string; tAst?: Inline[]; c: Inline[] }[];
  formulas: { tex: string; note: Inline[]; symbols?: SymbolInfo[] }[];
  examples: { title: string; titleAst?: Inline[]; steps: Inline[][]; ans: Inline[]; tip: Inline[] }[];
  traps: Inline[][];
  selfTest: string | null;
  notes?: Inline[][];
  links?: { label: string; url: string }[];
  /** 宋浩 750 原书知识精讲切片（并入现有章节的追加节） */
  bookSlices?: { title: string; src: string }[];
}
export type SubjectId = 'calculus' | 'linear' | 'probability';
export interface SubjectMeta { id: SubjectId; name: string; short: string }
export interface ResourceItem {
  id: string; parentId?: string; subject: SubjectId; kind: string; title: string; originalName: string;
  sourceUrl?: string; url: string | null; topics: string[]; status: string; note: string; examIds: string[];
  bytes?: number; sha256?: string | null;
  /** 原书逐页阅读图（如《高数不挂科（上）》66 页 WebP） */
  pages?: string[];
  /** 资料对应的知识库章节（双向跳转） */
  kbRefs?: { ch: number; sec: number; title: string }[];
}

export interface StudyChapter { id: string; chapter: string; scope: string; subject?: SubjectId; intro: Inline[]; sections: StudySection[] }
export interface OutlineChapter { id?: string; subject?: SubjectId; ch: string; brief: string; items: { kp: string; req: string; how: string; lv: number; kpAst?: Inline[]; howAst?: Inline[] }[] }
export interface KbChapter { id?: string; subject?: SubjectId; ch: string; brief: Inline[]; secs: { id?: string; topic?: string | null; t: string; book?: { page: number } | null; kpIds?: string[]; blocks: Block[] }[] }
export interface FormulaGroup { group: string; subject?: SubjectId; focus: string; items: { id: string; group: number; groupName: string; name: string; tex: string; note: Inline[] }[] }
export interface QuestionItem {
  id: string; type: string; topic: string; subject?: SubjectId; kp: string; diff: number; course: string; src: string;
  sid: string | null; text: string | null; ans: number | string | string[] | null; ansText: string | null;
  resourceIds?: string[]; verification?: string;
  qAst: Inline[]; optsAst: Inline[][]; expAst: Inline[]; ansAst: Inline[]; hasMulti: boolean;
  inExams?: string[]; mergedSources?: string[];
  /** V5 三级提示前两级（第三级为完整解析 expAst） */
  hints?: { l1: Inline[]; l2: Inline[] };
  /** V5 规范知识点 ID */
  kpIds?: string[];
}
export interface ExamPaperItem {
  id: string; topic: string; subject?: SubjectId; kp?: string; resourceIds?: string[]; qAst: Inline[]; optionsAst: Inline[][]; answerIndex: number | null;
  answerAst: Inline[]; solutionAst: Inline[]; ans?: number | string | string[] | null; ansText?: string | null;
}
export interface ExamPaper { id?: string; subject?: SubjectId; resourceIds?: string[]; full?: boolean; name: string; source: string; index: number; questions: ExamPaperItem[] }
export interface PaperMeta { key: string; name: string; kind: string; source: string; text: string; pageCount: number; images: string[] }
export interface LectureShot { i: number; n: number; g: string; src: string; sha256: string; bytes: number }
export interface MindNode { t: string; d?: string; scope?: string; topic?: string; q?: string; cards?: string[]; c?: MindNode[] }
export interface LectureSection { key: string; lecture?: number; title: string; scope?: string; bankTopic?: string; cardIds: string[] }
export interface LectureMap { key: string; title: string; shortTitle: string; tag: string; scope: string; bankTopic: string; desc: string; mapImage: string | null; sections: LectureSection[]; tree: MindNode }
export interface LectureCard { id: string; seq: number; lecture: number; lectureTitle: string; sectionKey: string; sectionTitle: string; title: string; scope: string; bankTopic: string; orderInSection: number; src: string; sha256: string; bytes: number; width: number; height: number; blocks: Block[] }
export interface LectureDoc { id: string; title: string; tag: string; color: string; items: Inline[][] }
export interface TreeNode { id: string; label: string; sub: string; x: number; y: number; type: string }
export interface TreeDef { name: string; desc: string; nodes: TreeNode[]; edges: { from: string; to: string; label?: string }[] }

export interface SymbolInfo { tex: string; name: string; read: string; meaning: string }
export interface VideoItem { id: string; kpId: string; title: string; url: string; provider: string; kind: 'video' | 'search'; status: 'ok' | 'unverified' | 'invalid'; checkedAt?: string; note?: string }
export interface VideoBundle { version: number; updatedAt?: string; items: VideoItem[] }
export interface DerivationStep { title: string; formula?: string; explain: string; symbols?: SymbolInfo[]; highlight?: string }
export interface Derivation { id: string; kpId: string; title: string; steps: DerivationStep[] }
export interface DerivationBundle { version: number; items: Derivation[] }
export interface KpNode { id: string; subject: SubjectId; name: string; parentId: string | null; chapterId: string; module: string; aliases: string[]; examWeight: number; summary?: string }
export interface KpBundle { version: number; items: KpNode[] }

export interface CoreBundle {
  version: string; katexVersion: string;
  study: StudyChapter[]; outline: OutlineChapter[]; kb: KbChapter[]; formulaSheet: FormulaGroup[];
  subjects: SubjectMeta[]; resources: ResourceItem[];
  meta: Record<string, { p?: string; c?: string[]; tr?: string[] }>;
  metaAst?: Record<string, { p?: Inline[]; c?: Inline[][]; tr?: Inline[][] }>;
  treesRich?: Record<string, Inline[]>;
  treesPlain?: Record<string, string>;
  sys: { ch: string; line: string; lineAst?: Inline[]; map: { t: string; d: string; dAst?: Inline[]; s: number[] }[]; blocks: { t: string; d: string; dAst?: Inline[]; s: number[] }[] }[];
  trees: Record<string, TreeDef>;
  chapterMeta: Record<string, { short: string; topic: string }>;
  scopeLabel: Record<string, string>;
  quotes: { q: string; by: string; tag: string }[];
  questionsMeta: { id: string; type: string; ans: unknown; subject?: SubjectId; topic: string; diff: number; course: string; q: string; kp: string }[];
  modName: Record<string, string>;
}
export interface QuestionsBundle { questions: QuestionItem[]; multiSolAst: Record<string, Inline[]>; flashDeck: FlashCard[]; dedupAlias?: Record<string, string>; inExams?: Record<string, string[]> }
export interface FlashCard { id: string; group: string; subject?: SubjectId; kind: 'formula' | 'concept'; title: string; tex?: string; note?: Inline[]; points?: Inline[][] }
export interface ExamsBundle { exams: ExamPaper[] }
export interface MapsBundle { lectureMaps: LectureMap[]; lectureDocs: LectureDoc[]; lectureCards: LectureCard[]; lectureSections: LectureSection[]; mindmapRich?: Record<string, Inline[]> }
export interface MediaBundle {
  papers: PaperMeta[]; paperPages: Record<string, { src: string; sha256: string; bytes: number }[]>;
  visualAssets: Record<string, string>;
  mediaFiles: Record<string, { bytes: number; sha256: string; mime: string }>;
  badges: string[];
}
export interface Bundles { core: CoreBundle; qb: QuestionsBundle; eb: ExamsBundle; mb: MapsBundle; media: MediaBundle; videos?: VideoBundle; derivations?: DerivationBundle; kp?: KpBundle }

export interface AppSettings {
  examDate: string; theme: 'light' | 'dark' | 'system'; pure: boolean; chapter: string;
  formulaOn: boolean; mapsMode: string; sidebarCollapsed: boolean; flyOn: boolean; quoteOn: boolean;
  palette: 'sky' | 'ink' | 'orbit';
  fontScale: number; dailyGoal: number; introSeen: boolean;
}
export interface AppState {
  schemaVersion: number; revision: number;
  mastered: Record<string, boolean>;
  records: Record<string, { ok: boolean; time: number }>;
  wrong: string[]; fav: string[]; studyDone: string[]; checkins: string[];
  wronghits: Record<string, number>;
  mockhist: { date: string; paper: string; correct: number; total: number; score: number; secs: number }[];
  mocksave: MockSession | null;
  mocklast?: MockReview | null;
  fc: Record<string, { lvl: number; ts: number }>;
  notes: Record<string, string>;
  reasons: Record<string, { r: string; ts: number }>;
  settings: AppSettings;
}
export interface MockAnswerEntry { sel?: number; ok?: boolean; text?: string; paperDone?: boolean; selfOk?: boolean }
export interface MockSession {
  name: string; qs: MockQuestion[]; idx: number; ans: Record<number, MockAnswerEntry>;
  startTs: number; order?: number[];
}
export interface MockReview {
  date?: string; paper: string; score: number; correct: number; total: number; secs: number;
  perQuestion: { index: number; ok: boolean; unanswered?: boolean; selfPending?: boolean }[];
  snapshot: { name: string; qs: MockQuestion[]; ans: Record<number, MockAnswerEntry>; order?: number[] };
}
export interface MockQuestion {
  id?: string; topic?: string; subject?: SubjectId; kp?: string; resourceIds?: string[]; qAst: Inline[]; optionsAst?: Inline[][];
  answerIndex?: number | null; ans?: unknown; ansText?: string | null; correctLabel?: string;
  solutionAst: Inline[];
  answerAst?: Inline[];
}
export interface StatsResult {
  totalQ: number; done: number; right: number; rate: number; wrongCount: number; favCount: number;
  todayDone: number; weekDone: number; checkinCount: number; streakDays: number; bestStreak: number;
  masteredCount: number; studyDoneCount: number;
  moduleStats: { topic: string; name: string; total: number; done: number; right: number; rate: number }[];
  kpStats: { kp: string; total: number; attempted: number; right: number; rate: number; lv: number }[];
  reasonDist: Record<string, number>;
  fcLearned: number; fcMastered: number; fcLevels: number[];
  examDate: string; hasExamDate: boolean; daysToExam: number; dailyGoal: number;
}

declare global {
  interface Window {
    __SINGLE_FILE__?: boolean;
    __V4_CONTENT_BUNDLES__?: { core: CoreBundle; qb: QuestionsBundle; eb: ExamsBundle; mb: MapsBundle; media: MediaBundle };
    __MEDIA_INLINE__?: Record<string, string>;
    MathCoreAndroid?: {
      dispatch: (req: string) => string;
      openExternal?: (url: string) => void;
      shareText?: (title: string, text: string) => void;
      notifyReady?: () => void;
    };
    __v4Back?: () => boolean;
    __v4Route?: { view: string; params: Record<string, unknown>; transport: string };
    __V4_READY__?: boolean;
  }
}
