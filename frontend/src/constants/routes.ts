export const ROUTES = {
  home: '/',
  contests: '/contests',
  ranking: '/ranking',
  editor: '/editor',
  contestDetail: (contestId: string) => `/contests/${contestId}`,
  contestRanking: (contestId: string) => `/contests/${contestId}/ranking`,
  problemDetail: (contestId: string, taskId: string) =>
    `/contests/${contestId}/tasks/${taskId}`,
  userProfile: (discordId: string) => `/users/${discordId}`,
} as const;