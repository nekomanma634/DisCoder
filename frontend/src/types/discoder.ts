export type ContestPhase = 'active' | 'upcoming' | 'ended';

export interface ProblemMeta {
  id: string;
  title: string;
  score: number;
  time_limit: number;
  memory_limit: number;
}

export interface ProblemConfig {
  time_limit: number;
  memory_limit: number;
  score: number;
}

export interface ContestSummary {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  problems?: ProblemMeta[];
}

export interface ContestMeta extends ContestSummary {
  contest_type?: 'algorithm' | 'heuristic' | string;
}

export interface SolvedProblem {
  score: number;
  raw_score?: number;
  submission_count?: number;
  case_scores?: Record<string, number>;
  ac_time: string;
  is_upsolve?: boolean;
}

export interface RankingEntry {
  rank: number;
  username: string;
  score: number;
  last_ac: string | null;
  joined_after_end?: boolean;
  solved?: Record<string, SolvedProblem>;
}

export interface ContestRankingData {
  contest_id: string;
  contest_type?: 'algorithm' | 'heuristic' | string;
  score_mode?: string;
  updated_at: string;
  rankings: RankingEntry[];
  upsolve_rankings?: RankingEntry[];
}

export type RankingMode = 'official' | 'upsolve';

export interface UserSummary {
  discord_id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  role: string;
  rating: number;
  max_rating: number;
  color: string;
  color_hex: string;
  rated_matches: number;
  total_ac: number;
  registered_at: string;
}

export interface UsersIndexData {
  updated_at: string;
  users: UserSummary[];
}

export interface RatingHistoryItem {
  contest_id: string;
  contest_title: string;
  rank: number;
  participants_count: number;
  score: number;
  performance: number;
  old_rating: number;
  new_rating: number;
  diff: number;
  rated_at: string;
}

export interface UserDetail extends UserSummary {
  updated_at: string;
  history: RatingHistoryItem[];
}

export interface RawLanguageConfig {
  package?: string;
  check_cmd?: string;
  version_cmd?: string;
  compile_cmd?: string;
  run_cmd?: string;
}

export interface LanguageEntry {
  ext: string;
  name: string;
  runtime: string;
  compileCmd: string;
  runCmd: string;
}

export interface AnnouncementItem {
  id: string;
  tag: string;
  title: string;
  body: string;
  author_name?: string;
  author_avatar?: string;
  published_at: string;
  edited_at?: string | null;
  discord_url?: string;
  images?: string[];
}

export interface AnnouncementsPayload {
  updated_at: string;
  channel_id: string;
  announcements: AnnouncementItem[];
}