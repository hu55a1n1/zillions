// @vitest-environment jsdom
import { expect, test, vi } from "vitest";

import {
  isServerUrl,
  lightwalletdUrl,
  onPrivateServer,
  privateServer,
  setPrivateServer,
} from "./config";

test("a server is HTTPS, or HTTP on this computer", () => {
  expect(isServerUrl("https://shim.example.com")).toBe(true);
  expect(isServerUrl("http://localhost:9069")).toBe(true);
  expect(isServerUrl("http://127.0.0.1:9069")).toBe(true);
  expect(isServerUrl("http://shim.example.com")).toBe(false);
  expect(isServerUrl("ftp://shim.example.com")).toBe(false);
  expect(isServerUrl("javascript:alert(1)")).toBe(false);
  expect(isServerUrl("shim.example.com")).toBe(false);
  expect(isServerUrl("")).toBe(false);
});

test("the server set replaces the standard one until it's cleared", () => {
  const listener = vi.fn();
  const remove = onPrivateServer(listener);
  setPrivateServer(" https://shim.example.com/ ");
  expect(privateServer()).toBe("https://shim.example.com");
  expect(lightwalletdUrl()).toBe("https://shim.example.com");
  setPrivateServer("");
  expect(privateServer()).toBeUndefined();
  expect(lightwalletdUrl()).toBe(import.meta.env.VITE_GRPC_URL);
  expect(listener).toHaveBeenCalledTimes(2);
  remove();
  setPrivateServer();
  expect(listener).toHaveBeenCalledTimes(2);
});
