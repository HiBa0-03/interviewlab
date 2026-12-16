import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { User } from "@/types";
import type { AuthService } from "../contracts";

export const realAuthService: AuthService = {
  register: (input) => apiFetch<User>("/api/auth/register", { method: "POST", json: input }),

  login: (email, password) => apiFetch<User>("/api/auth/login", { method: "POST", json: { email, password } }),

  logout: () => apiFetch<void>("/api/auth/logout", { method: "POST" }),

  async me() {
    try {
      return await apiFetch<User>("/api/auth/me");
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 404)) return null;
      throw error;
    }
  },
};
