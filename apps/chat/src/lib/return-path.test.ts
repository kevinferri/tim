import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReturnPath } from "./return-path";

beforeEach(() => {
  vi.stubEnv("FRONTEND_URL", "https://tim.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getReturnPath", () => {
  it.each([
    ["/circles/c1/topics/t1", "/circles/c1/topics/t1"],
    ["/invite/abc?from=x#top", "/invite/abc?from=x#top"],
    // NextAuth passes full URLs.
    ["https://tim.test/circles/c1", "/circles/c1"],
  ])("keeps Tim's own page %s", (target, expected) => {
    expect(getReturnPath(target)).toBe(expected);
  });

  it.each([
    "https://evil.com",
    "https://tim.test.evil.com/",
    "https://tim.test@evil.com/",
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/.//evil.com",
    "/x/..//evil.com",
    "https://tim.test//evil.com",
    "javascript:alert(1)",
    "https://",
  ])("never leaves Tim for %j", (target) => {
    expect(getReturnPath(target)).toBe("/");
  });

  it.each([
    "/signin",
    "/signin?callbackUrl=/circles/c1",
    "/force-signout",
    "/api/auth/signout",
    "",
    undefined,
    ["/circles/c1", "/circles/c2"],
  ])("goes Home for %j", (target) => {
    expect(getReturnPath(target)).toBe("/");
  });
});
