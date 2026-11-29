import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, isValidAdminToken } from "./session";

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  return isValidAdminToken(token, process.env.ADMIN_PASSWORD);
}

/** For Settings pages and actions: send anyone without the admin password to the password page. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/settings/login");
}
