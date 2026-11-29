import { redirect, forbidden } from "next/navigation";
import { auth } from "@/auth";

export type CurrentUser = { id: string; email: string; name: string; role: "admin" | "member" };

export async function requireUser(): Promise<CurrentUser> {
  const session = await auth();
  if (!session?.user?.email) redirect("/signin");
  const { id, email, name, role } = session.user;
  return { id, email, name: name ?? email, role };
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") forbidden();
  return user;
}
