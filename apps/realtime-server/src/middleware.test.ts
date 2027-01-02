import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { middleware } from "./middleware";

const IDENTITY = {
  id: "ada",
  name: "Ada Lovelace",
  displayName: "Ada",
  imageUrl: null,
  status: "busy",
  lastStatusUpdate: "2027-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function connect(token?: string) {
  const socket = { handshake: { auth: { token } }, data: {} as any };
  const next = vi.fn();
  middleware(socket as any, next);
  return { user: socket.data.user, next };
}

beforeEach(() => vi.stubEnv("JWT_SECRET", "test-secret"));
afterEach(() => vi.unstubAllEnvs());

describe("middleware", () => {
  it("keeps only public fields, even if the token carries an email", () => {
    const token = jwt.sign(
      { ...IDENTITY, email: "ada@example.com" },
      "test-secret",
    );

    const { user, next } = connect(token);

    expect(next).toHaveBeenCalledWith();
    expect(user).toEqual({
      ...IDENTITY,
      state: { isIdle: false, isTyping: false },
    });
  });

  it("rejects a missing or wrongly signed token", () => {
    for (const token of [undefined, jwt.sign(IDENTITY, "other-secret")]) {
      const { user, next } = connect(token);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(user).toBeUndefined();
    }
  });
});
