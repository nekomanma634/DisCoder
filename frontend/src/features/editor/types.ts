export type EditorMode = 'problem_algo' | 'problem_heuristic' | 'contest';

export type HeuristicScoreMode = 'absolute_max' | 'relative_max' | 'relative_min';

export type ContestTypeOption = 'algorithm' | 'heuristic';

export type PreviewTab = 'rendered' | 'markdown' | 'config';

export type ViewLayout = 'split' | 'edit' | 'preview';

export interface EditorDraft {
  mode: EditorMode;
  // 共通メタデータ
  id: string;
  title: string;
  body: string;
  // 問題用メタデータ
  contestId: string;
  score: number;
  timeLimit: number;
  memoryLimit: number;
  // ヒューリスティック問題用
  scoreMode: HeuristicScoreMode;
  relativeScale: number;
  partialScoring: boolean;
  // コンテスト用メタデータ
  contestType: ContestTypeOption;
  startTimeLocal: string; // datetime-local 形式: YYYY-MM-DDTHH:mm
  endTimeLocal: string;   // datetime-local 形式: YYYY-MM-DDTHH:mm
}

export interface ValidationIssue {
  field: string;
  message: string;
}