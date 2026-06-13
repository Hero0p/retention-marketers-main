import { api } from "./axios";

export const authApi = {
  login: async (data: any) => {
    const response = await api.post("/auth/login", {
      email: data.email,
      password: data.password
    });
    return response.data;
  },
  
  register: async (data: any) => {
    const response = await api.post("/auth/register", data);
    return response.data;
  },
  
  me: async () => {
    const response = await api.get("/auth/me");
    return response.data;
  }
};
