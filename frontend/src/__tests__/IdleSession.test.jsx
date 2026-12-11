import React from "react";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, act, fireEvent, cleanup } from "@testing-library/react";
import { AuthProvider, useAuth } from "../context/AuthContext.jsx";

vi.mock("../api/client.js", () => ({
  fetchMe: vi.fn(async () => ({ data: { id: 1, username: "admin", role: "superadmin", is_superadmin: true } })),
  login: vi.fn(),
}));
const memory = new Map();
vi.stubGlobal("localStorage", {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
  clear: () => memory.clear(),
});
function Probe() {
  const { token } = useAuth();
  return <div>{token ? "signed-in" : "signed-out"}</div>;
}
const show = async () => {
  render(<AuthProvider><Probe /></AuthProvider>);
  await act(async () => {});
};
const advance = async (ms) => act(async () => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  localStorage.setItem("um_token", "session-one");
  localStorage.setItem("um_last_activity", String(Date.now()));
});
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("panel inactivity", () => {
  it("logs out after ten idle minutes despite background polling", async () => {
    await show();
    await advance(600000);
    expect(screen.getByText("signed-out")).toBeTruthy();
    expect(localStorage.getItem("um_token")).toBeNull();
  });
  it("user interaction extends the session", async () => {
    await show();
    await advance(540000);
    fireEvent.keyDown(window, { key: "a" });
    await advance(120000);
    expect(screen.getByText("signed-in")).toBeTruthy();
    await advance(480000);
    expect(screen.getByText("signed-out")).toBeTruthy();
  });
  it("an expired session cannot be revived by reloading", async () => {
    localStorage.setItem("um_last_activity", String(Date.now() - 600000));
    await show();
    expect(screen.getByText("signed-out")).toBeTruthy();
  });
  it("activity in another tab extends this tab too", async () => {
    await show();
    await advance(540000);
    localStorage.setItem("um_last_activity", String(Date.now()));
    fireEvent(window, new Event("storage"));
    await advance(120000);
    expect(screen.getByText("signed-in")).toBeTruthy();
  });
  it("follows a newer token from another tab without deleting it", async () => {
    await show();
    localStorage.setItem("um_token", "session-two");
    fireEvent(window, new Event("storage"));
    await act(async () => {});
    expect(localStorage.getItem("um_token")).toBe("session-two");
    expect(screen.getByText("signed-in")).toBeTruthy();
  });
});
