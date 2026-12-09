export const NETWORK = import.meta.env.VITE_ZCASH_NETWORK ?? "main";
export const INDEXER_URL = import.meta.env.VITE_INDEXER_URL;
/** Each pool's first chunk from about a year before this build: where setup ends. */
export const SETUP_CHUNKS = __SETUP_CHUNKS__;

const PRIVATE_SERVER = "privateServer";
const listeners = new Set<() => void>();

/** The zero-indexer server the user set (2.11), if any. */
export const privateServer = () =>
  localStorage.getItem(PRIVATE_SERVER) ?? undefined;

/** Sets the zero-indexer server; an empty URL brings back the standard server. */
export function setPrivateServer(url?: string) {
  const base = url?.trim().replace(/\/+$/, "");
  if (base) localStorage.setItem(PRIVATE_SERVER, base);
  else localStorage.removeItem(PRIVATE_SERVER);
  listeners.forEach((listener) => listener());
}

/** Calls `listener` on each change of the server in this tab; returns its removal. */
export function onPrivateServer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The lightwalletd every call goes to: the server the user set, else the standard one. */
export const lightwalletdUrl = () =>
  privateServer() ?? import.meta.env.VITE_GRPC_URL;

/** Whether `url` can be a server: HTTPS, or HTTP on this computer for development. */
export function isServerUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url.trim());
    return (
      protocol === "https:" ||
      (protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname))
    );
  } catch {
    return false;
  }
}
