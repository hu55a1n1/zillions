// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";

import { setPrivateServer } from "../config";
import {
  type Block,
  fetchChainName,
  fetchLatestHeight,
  outputPositions,
  sendTransaction,
  treeSize,
} from "./lightwalletd";

const none = { sapling: 0, orchard: 0, ironwood: 0 };

// Mainnet block 3,503,058: its transactions add 3, 1, 2, 2, 2 and 2 Ironwood
// notes, ending the Ironwood tree at 659,384.
const block: Block = {
  time: 0,
  txids: new Map(),
  treeSizes: { sapling: 73_980_053, orchard: 50_471_686, ironwood: 659_384 },
  outputs: new Map(
    [0, 1, 2, 7, 8, 11, 13, 3].map((index, i) => [
      index,
      { ...none, ironwood: [3, 1, 0, 2, 2, 2, 2, 0][i] },
    ]),
  ),
  transparentInputs: [],
};

test("places a transaction's notes from the block's tree sizes", () => {
  const ironwood = (tx: number) =>
    outputPositions(block, tx).find((p) => p.pool === "ironwood");
  expect(ironwood(0)).toEqual({ pool: "ironwood", first: 659_372, count: 3 });
  expect(ironwood(7)).toEqual({ pool: "ironwood", first: 659_376, count: 2 });
  expect(ironwood(13)).toEqual({ pool: "ironwood", first: 659_382, count: 2 });
  // A pool the transaction doesn't touch: nothing to read there.
  expect(
    outputPositions(block, 7).find((p) => p.pool === "sapling")?.count,
  ).toBe(0);
});

test("counts a CommitmentTree's notes from its leaves and parents", () => {
  const node = (byte: string) => `01${byte.repeat(32)}`;
  expect(treeSize("000000")).toBe(0);
  expect(treeSize(`${node("aa")}0000`)).toBe(1);
  // Both leaves, and parents at levels 1 and 3 of four: 2 + 4 + 16.
  expect(
    treeSize(`${node("aa")}${node("bb")}0400${node("cc")}00${node("dd")}`),
  ).toBe(22);
});

/** A grpc-web reply: `message` in a data frame, then the trailers. */
function reply(message: number[], status = 0, reason = "") {
  const frame = (flag: number, payload: Uint8Array) => {
    const out = new Uint8Array(5 + payload.length);
    out[0] = flag;
    new DataView(out.buffer).setUint32(1, payload.length);
    out.set(payload, 5);
    return [...out];
  };
  const trailers = new TextEncoder().encode(
    `grpc-status: ${status}\r\ngrpc-message: ${reason}\r\n`,
  );
  return new Response(
    Uint8Array.from([
      ...(status ? [] : frame(0, Uint8Array.from(message))),
      ...frame(0x80, trailers),
    ]),
  );
}

/** A `SendResponse`: `error_code` -1 and `reason`. */
const refusal = (reason: string) => [
  0x08,
  ...[0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01],
  0x12,
  reason.length,
  ...new TextEncoder().encode(reason),
];

afterEach(() => {
  vi.unstubAllGlobals();
  setPrivateServer();
});

test("reads the chain name from a LightdInfo reply", async () => {
  // `version` "v0.4.18", then `chainName` "main".
  const info = [
    0x0a,
    0x07,
    ...new TextEncoder().encode("v0.4.18"),
    0x22,
    0x04,
    ...new TextEncoder().encode("main"),
  ];
  const fetch = vi.fn(async () => reply(info));
  vi.stubGlobal("fetch", fetch);
  expect(await fetchChainName("https://shim.example.com")).toBe("main");
  expect(fetch).toHaveBeenCalledWith(
    "https://shim.example.com/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetLightdInfo",
    expect.anything(),
  );
});

test("a server check refuses a web page and asks once", async () => {
  const fetch = vi.fn(
    async () => new Response("<!DOCTYPE html><html></html>", { status: 200 }),
  );
  vi.stubGlobal("fetch", fetch);
  await expect(fetchChainName("https://example.com")).rejects.toThrow(
    "malformed reply",
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("each call goes to the server set at that moment", async () => {
  const fetch = vi.fn(async () => reply([0x08, 0x01]));
  vi.stubGlobal("fetch", fetch);
  setPrivateServer("https://shim.example.com");
  await fetchLatestHeight();
  expect(fetch).toHaveBeenLastCalledWith(
    "https://shim.example.com/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetLatestBlock",
    expect.anything(),
  );
  setPrivateServer();
  await fetchLatestHeight();
  expect(fetch).toHaveBeenLastCalledWith(
    `${import.meta.env.VITE_GRPC_URL}/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetLatestBlock`,
    expect.anything(),
  );
});

test("a server's refusal reads as a sentence; an unknown reason as it is", async () => {
  vi.stubGlobal("fetch", async () => reply(refusal("tip_stale")));
  await expect(sendTransaction(new Uint8Array([1]))).rejects.toThrow(
    "The server's view of the chain is behind. Try again in a few minutes.",
  );
  vi.stubGlobal("fetch", async () => reply(refusal("bad-txns-inputs-spent")));
  await expect(sendTransaction(new Uint8Array([1]))).rejects.toThrow(
    "Broadcast rejected: bad-txns-inputs-spent",
  );
});

test("a transaction too large for a batch reads as a sentence", async () => {
  vi.stubGlobal("fetch", async () =>
    reply([], 8, "zero-indexer-shim: transaction exceeds the frame limit"),
  );
  await expect(sendTransaction(new Uint8Array([1]))).rejects.toThrow(
    "This transaction is too large for a batch. Use the standard server to send it.",
  );
});
