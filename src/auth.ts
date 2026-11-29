import NextAuth, { type DefaultSession } from "next-auth";
import Resend from "next-auth/providers/resend";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { getDb } from "@/db/client";
import { users, accounts, sessions, verificationTokens } from "@/db/schema";
import { isAllowed } from "@/lib/auth/allowlist";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & { id: string; email: string; role: "admin" | "member" };
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const db = getDb();
  return {
    adapter: // eslint-disable-next-line @typescript-eslint/no-explicit-any
    DrizzleAdapter(db as any, { usersTable: users, accountsTable: accounts, sessionsTable: sessions, verificationTokensTable: verificationTokens } as any),
    providers: [Resend({ from: process.env.EMAIL_FROM })],
    pages: { signIn: "/signin", verifyRequest: "/signin?sent=1", error: "/signin" },
    session: { strategy: "database" },
    callbacks: {
      // Only people already on the team list get a sign-in link; nobody else gets a row.
      async signIn({ user, email }) {
        const address = user?.email ?? (email as { email?: string } | undefined)?.email ?? "";
        return isAllowed(db, address);
      },
      async session({ session, user }) {
        const u = user as typeof user & { role?: "admin" | "member" };
        session.user = { ...session.user, id: u.id, email: u.email, role: u.role ?? "member" };
        return session;
      },
    },
  };
});
