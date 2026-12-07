import { dashboardApi } from "./dashboard";

export const repliesApi = {
  getReplies: (limit = 500) => dashboardApi.getRecentReplies(limit),
};
