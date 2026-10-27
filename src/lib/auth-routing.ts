import { UserRole } from "./types";

export function dashboardForRole(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "editor") return "/editor";
  return "/dashboard";
}
