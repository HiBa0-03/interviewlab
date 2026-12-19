import type { ReactNode } from "react";
import { AuthGuard } from "@/components/layout/Guards";

/** Layout sans barre latérale : la salle d'entretien occupe tout l'écran. */
export default function ImmersiveLayout({ children }: { children: ReactNode }) {
  return <AuthGuard>{children}</AuthGuard>;
}
