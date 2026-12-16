import { apiFetch } from "@/lib/api/client";
import type { CvUpload } from "@/types";
import type { CvService } from "../contracts";

export const realCvService: CvService = {
  upload(file) {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<CvUpload>("/api/cvs", { method: "POST", body: form });
  },
};
