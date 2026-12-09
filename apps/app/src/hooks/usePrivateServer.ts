import { useSyncExternalStore } from "react";
import { onPrivateServer, privateServer } from "../lib/wallet/config";

function subscribe(onChange: () => void) {
  // Another tab's change arrives as a `storage` event.
  window.addEventListener("storage", onChange);
  const remove = onPrivateServer(onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    remove();
  };
}

/** The zero-indexer server the user set (2.11), if any. */
export const usePrivateServer = () =>
  useSyncExternalStore(subscribe, privateServer);
