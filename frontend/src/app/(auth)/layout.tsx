import type { ReactNode } from "react";
import { GuestGuard } from "@/components/layout/Guards";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <GuestGuard>{children}</GuestGuard>;
}
