import type {
  AnnouncementItem,
  AnnouncementsPayload,
  ContestMeta,
  ContestRankingData,
  ContestSummary,
  LanguageEntry,
  ProblemConfig,
  RawLanguageConfig,
  UserDetail,
  UsersIndexData,
  UserSummary,
} from '../types/discoder';
import {
  fetchPublicJson,
  fetchPublicJsonOrDefault,
  fetchPublicMarkdown,
  isAbortError,
} from '../utils/fetch';

const CONTEST_NOT_FOUND_MD =
  '### 404\nお探しのコンテストMarkdownファイルが見つかりません。Goの `/export_web` コマンドが実行されているか確認してください。';

const PROBLEM_NOT_FOUND_MD = '### 404\n問題のMarkdownファイルが見つかりません。';

const LANGUAGE_NAME_MAP: Record<string, string> = {
  '.cpp': 'C++',
  '.py': 'Python 3',
  '.pypy': 'PyPy 3',
  '.rs': 'Rust',
  '.java': 'Java',
  '.go': 'Go',
  '.c': 'C',
  '.cs': 'C#',
  '.js': 'JavaScript',
  '.rb': 'Ruby',
};

function parseLanguagesJson(raw: Record<string, RawLanguageConfig>): LanguageEntry[] {
  return Object.entries(raw).map(([ext, cfg]) => ({
    ext,
    name: LANGUAGE_NAME_MAP[ext] || cfg.package || ext,
    runtime: cfg.check_cmd || cfg.package || '-',
    compileCmd: (cfg.compile_cmd || '').replace('/host/{filepath}', '<source>'),
    runCmd: (cfg.run_cmd || '').replace('/host/{filepath}', '<source>'),
  }));
}

export interface HomeDataBundle {
  contests: ContestSummary[];
  users: UserSummary[];
  announcements: AnnouncementItem[];
  languages: LanguageEntry[];
}

export interface ContestDetailBundle {
  content: string;
  meta: ContestMeta | null;
}

export interface ProblemDetailBundle {
  content: string;
  config: ProblemConfig | null;
}

export interface ContestRankingBundle {
  rankingData: ContestRankingData | null;
  meta: ContestMeta | null;
  errorMsg: string | null;
}

export const discoderApi = {
  async getContestsIndex(options?: {
    cacheBust?: boolean;
    signal?: AbortSignal;
  }): Promise<ContestMeta[]> {
    const data = await fetchPublicJsonOrDefault<ContestMeta[]>('contests/index.json', [], options);
    return Array.isArray(data) ? data : [];
  },

  async getContestDetail(contestId: string, signal?: AbortSignal): Promise<ContestDetailBundle> {
    const [content, meta] = await Promise.all([
      fetchPublicMarkdown(`contests/${contestId}/contest.md`, CONTEST_NOT_FOUND_MD, { signal }),
      fetchPublicJsonOrDefault<ContestMeta | null>(`contests/${contestId}/meta.json`, null, {
        signal,
      }),
    ]);
    return { content, meta };
  },

  async getProblemDetail(
    contestId: string,
    taskId: string,
    signal?: AbortSignal
  ): Promise<ProblemDetailBundle> {
    const basePath = `contests/${contestId}/problems/${taskId}`;
    const [content, config] = await Promise.all([
      fetchPublicMarkdown(`${basePath}/statement.md`, PROBLEM_NOT_FOUND_MD, { signal }),
      fetchPublicJsonOrDefault<ProblemConfig | null>(`${basePath}/config.json`, null, { signal }),
    ]);
    return { content, config };
  },

  async getContestRankingBundle(
    contestId: string,
    signal?: AbortSignal
  ): Promise<ContestRankingBundle> {
    const rankingPromise = fetchPublicJson<ContestRankingData>(
      `contests/${contestId}/ranking.json`,
      {
        cacheBust: true,
        notFoundMessage: 'ランキングファイル (ranking.json) が見つかりません。',
        signal,
      }
    );
    const metaPromise = fetchPublicJsonOrDefault<ContestMeta | null>(
      `contests/${contestId}/meta.json`,
      null,
      { cacheBust: true, signal }
    );

    try {
      const [rankingData, meta] = await Promise.all([rankingPromise, metaPromise]);
      return { rankingData, meta, errorMsg: null };
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) throw err;
      const meta = await metaPromise;
      return {
        rankingData: null,
        meta,
        errorMsg:
          err instanceof Error ? err.message : 'ランキングデータの読み込みに失敗しました。',
      };
    }
  },

  async getUsersIndex(signal?: AbortSignal): Promise<UsersIndexData> {
    return fetchPublicJson<UsersIndexData>('users/index.json', {
      cacheBust: true,
      notFoundMessage: 'ユーザーランキングデータ (users/index.json) が見つかりません。',
      signal,
    });
  },

  async getUserDetail(discordId: string, signal?: AbortSignal): Promise<UserDetail> {
    return fetchPublicJson<UserDetail>(`users/${discordId}.json`, {
      cacheBust: true,
      notFoundMessage: 'ユーザー情報が見つかりません。',
      signal,
    });
  },

  async getHomeBundle(signal?: AbortSignal): Promise<HomeDataBundle> {
    const [contests, usersData, announcementsData, languagesRaw] = await Promise.all([
      fetchPublicJsonOrDefault<ContestSummary[]>('contests/index.json', [], {
        cacheBust: true,
        signal,
      }),
      fetchPublicJsonOrDefault<UsersIndexData>(
        'users/index.json',
        { updated_at: '', users: [] },
        { cacheBust: true, signal }
      ),
      fetchPublicJsonOrDefault<AnnouncementsPayload>(
        'announcements.json',
        { updated_at: '', channel_id: '', announcements: [] },
        { cacheBust: true, signal }
      ),
      fetchPublicJsonOrDefault<Record<string, RawLanguageConfig>>(
        'languages.json',
        {},
        { cacheBust: true, signal }
      ),
    ]);

    return {
      contests: Array.isArray(contests) ? contests : [],
      users: Array.isArray(usersData) ? [] : usersData.users || [],
      announcements: Array.isArray(announcementsData) ? [] : announcementsData.announcements || [],
      languages:
        languagesRaw && !Array.isArray(languagesRaw) ? parseLanguagesJson(languagesRaw) : [],
    };
  },
};