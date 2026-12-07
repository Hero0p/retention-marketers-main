import { api } from "./axios";
import type { User } from "../lib/types";

export const authApi = {
  login: async (data: { email: string; password: string }): Promise<{ access_token: string }> => {
    const response = await api.post("/auth/login", data);
    return response.data;
  },

  register: async (data: { company_name: string; email: string; password: string }) => {
    const response = await api.post("/auth/register", data);
    return response.data;
  },

  /** Pass a token explicitly right after login, before it is stored. */
  me: async (token?: string): Promise<User> => {
    const response = await api.get("/auth/me", token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
    return response.data;
  },
};
