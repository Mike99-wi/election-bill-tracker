import { describe, it, expect } from "vitest";
import { adminToken, isValidAdminToken, passwordMatches } from "@/lib/admin/session";

describe("admin password", () => {
  it("accepts only the right password", () => {
    expect(passwordMatches("hunter2", "hunter2")).toBe(true);
    expect(passwordMatches("hunter3", "hunter2")).toBe(false);
    expect(passwordMatches("", "hunter2")).toBe(false);
  });
  it("never matches when no password is configured", () => {
    expect(passwordMatches("", "")).toBe(false);
    expect(passwordMatches("x", undefined)).toBe(false);
    expect(isValidAdminToken(adminToken("anything"), undefined)).toBe(false);
  });
  it("token is tied to the current password", () => {
    const t = adminToken("hunter2");
    expect(isValidAdminToken(t, "hunter2")).toBe(true);
    expect(isValidAdminToken(t, "changed")).toBe(false);
    expect(isValidAdminToken("garbage", "hunter2")).toBe(false);
    expect(isValidAdminToken(undefined, "hunter2")).toBe(false);
    expect(t).not.toContain("hunter2");
  });
});
