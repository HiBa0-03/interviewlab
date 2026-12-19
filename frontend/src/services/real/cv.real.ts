import { apiFetch } from "@/lib/api/client";
import type { Cv } from "@/types";
import type { CvService } from "../contracts";

export const realCvService: CvService = {
  list: () => apiFetch<Cv[]>("/api/cvs"),
  get: (id) => apiFetch<Cv>(`/api/cvs/${id}`),
  upload(file) {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<Cv>("/api/cvs", { method: "POST", body: form });
  },
  remove: (id) => apiFetch<void>(`/api/cvs/${id}`, { method: "DELETE" }),
  retry: (id) => apiFetch<Cv>(`/api/cvs/${id}/retry`, { method: "POST" }),
};
