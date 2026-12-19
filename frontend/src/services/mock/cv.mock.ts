import { ApiError } from "@/lib/api/errors";
import type { Cv } from "@/types";
import type { CvService } from "../contracts";
import { delay, getDb, requireUser, saveDb, uid, type MockCv } from "./store";

const toCv = ({ userId: _userId, uploadedAtMs: _uploadedAtMs, ...cv }: MockCv): Cv => {
  void _userId;
  void _uploadedAtMs;
  return cv;
};

export const mockCvService: CvService = {
  async list() {
    await delay(350);
    const db = await getDb();
    const user = requireUser(db);
    return db.cvs
      .filter((c) => c.userId === user.id)
      .sort((a, b) => b.uploadedAtMs - a.uploadedAtMs)
      .map(toCv);
  },

  async get(id) {
    const db = await getDb();
    const user = requireUser(db);
    const cv = db.cvs.find((c) => c.id === id && c.userId === user.id);
    if (!cv) throw new ApiError(404, "CV_NOT_FOUND", "CV introuvable.");
    return toCv(cv);
  },

  async upload(file) {
    await delay(700);
    const db = await getDb();
    const user = requireUser(db);
    const now = Date.now();
    const cv: MockCv = {
      id: uid(),
      userId: user.id,
      originalFilename: file.name,
      status: "ANALYZING",
      uploadedAt: new Date(now).toISOString(),
      uploadedAtMs: now,
    };
    db.cvs.push(cv);
    saveDb(db);
    return toCv(cv);
  },

  async remove(id) {
    await delay(350);
    const db = await getDb();
    const user = requireUser(db);
    db.cvs = db.cvs.filter((c) => !(c.id === id && c.userId === user.id));
    // Comme dans la base PostgreSQL : les simulations restent mais perdent le lien vers le CV (ON DELETE SET NULL).
    for (const sim of db.simulations) if (sim.cvId === id) sim.cvId = null;
    saveDb(db);
  },

  async retry(id) {
    await delay(300);
    const db = await getDb();
    const user = requireUser(db);
    const cv = db.cvs.find((c) => c.id === id && c.userId === user.id);
    if (!cv) throw new ApiError(404, "CV_NOT_FOUND", "CV introuvable.");
    cv.status = "ANALYZING";
    cv.errorMessage = undefined;
    cv.uploadedAtMs = Date.now();
    // Un fichier "fail" échouerait à nouveau : on retire le mot pour que la 2e tentative réussisse.
    cv.originalFilename = cv.originalFilename.replace(/fail/gi, "retry");
    saveDb(db);
    return toCv(cv);
  },
};
