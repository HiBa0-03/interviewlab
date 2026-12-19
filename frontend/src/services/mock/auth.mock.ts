import { ApiError } from "@/lib/api/errors";
import type { AuthService } from "../contracts";
import { delay, getDb, hashPassword, requireUser, saveDb, toPublicUser, uid } from "./store";

export const mockAuthService: AuthService = {
  async register(input) {
    await delay(500);
    const db = await getDb();
    const email = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      throw new ApiError(409, "EMAIL_ALREADY_USED", "Cette adresse e-mail est déjà utilisée.");
    }
    const user = {
      id: uid(),
      lastName: input.lastName.trim(),
      firstName: input.firstName.trim(),
      email,
      createdAt: new Date().toISOString(),
      passwordHash: await hashPassword(input.password),
    };
    db.users.push(user);
    saveDb(db);
    return toPublicUser(user);
  },

  async login(email, password) {
    await delay(500);
    const db = await getDb();
    const user = db.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || user.passwordHash !== (await hashPassword(password))) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Adresse e-mail ou mot de passe incorrect.");
    }
    db.sessionUserId = user.id;
    saveDb(db);
    return toPublicUser(user);
  },

  async logout() {
    const db = await getDb();
    db.sessionUserId = null;
    saveDb(db);
  },

  async me() {
    const db = await getDb();
    const user = db.users.find((u) => u.id === db.sessionUserId);
    return user ? toPublicUser(user) : null;
  },

  async deleteAccount() {
    await delay(500);
    const db = await getDb();
    const user = requireUser(db);
    db.users = db.users.filter((u) => u.id !== user.id);
    db.cvs = db.cvs.filter((c) => c.userId !== user.id);
    db.simulations = db.simulations.filter((s) => s.userId !== user.id);
    db.sessionUserId = null;
    saveDb(db);
  },
};
