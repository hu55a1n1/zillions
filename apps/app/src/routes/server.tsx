import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { twMerge } from "tailwind-merge";
import { FormPage } from "../components/FormPage";
import { EnableNav } from "../components/MainNav";
import { FormCard, FormError } from "../components/TransferForm";
import { ActionButton } from "../components/ui/ActionButton";
import { inputClassName, textButtonClassName } from "../components/ui/utils";
import { usePrivateServer } from "../hooks/usePrivateServer";
import { fetchChainName } from "../lib/wallet/chain/lightwalletd";
import { isServerUrl, NETWORK, setPrivateServer } from "../lib/wallet/config";

export const Route = createFileRoute("/server")({
  component: ServerRoute,
});

/** The lightwalletd server the wallet uses (2.11): a custom server, or the standard one. */
function ServerRoute() {
  const server = usePrivateServer();
  const [url, setUrl] = useState(server ?? "");
  const check = useRef<AbortController>(undefined);
  // A check still running when the user leaves, or picks the standard server, saves nothing.
  useEffect(() => () => check.current?.abort(), []);

  const save = useMutation({
    mutationFn: async (url: string) => {
      const base = url.trim().replace(/\/+$/, "");
      if (!base) return setPrivateServer();
      if (!isServerUrl(base)) {
        throw new Error("Enter an HTTPS URL.");
      }
      check.current?.abort();
      check.current = new AbortController();
      const { signal } = check.current;
      let chain;
      try {
        chain = await fetchChainName(base, signal);
      } catch (cause) {
        if (signal.aborted) return;
        throw new Error(
          "This server did not answer as a lightwalletd server.",
          {
            cause,
          },
        );
      }
      if (signal.aborted) return;
      if (chain !== NETWORK) {
        throw new Error("This server is on a different Zcash network.");
      }
      setPrivateServer(base);
    },
  });

  return (
    <FormPage title="Custom server" onSubmit={() => save.mutate(url)}>
      {/* Outside WalletProvider, which is what enables the nav on other pages. */}
      <EnableNav />
      <FormCard heading="Server URL" htmlFor="server-url">
        <input
          id="server-url"
          name="server"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Leave empty to use the standard server"
          className={twMerge(
            inputClassName,
            // 16px on phones: iOS zooms into any smaller field on focus.
            "h-11 text-base sm:text-sm text-ellipsis",
          )}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </FormCard>
      <div>
        <ActionButton
          size="md"
          className="w-full h-12"
          backgroundColor="gold-button"
          disabled={
            save.isPending || url.trim().replace(/\/+$/, "") === (server ?? "")
          }
        >
          {save.isPending ? "Checking…" : "Save"}
        </ActionButton>
        {save.error && <FormError>{save.error.message}</FormError>}
      </div>
      {server && (
        <button
          type="button"
          className={twMerge(textButtonClassName, "mx-auto text-sm")}
          onClick={() => {
            check.current?.abort();
            save.reset();
            setUrl("");
            setPrivateServer();
          }}
        >
          Use the standard server
        </button>
      )}
      <p className="text-xs text-neutral-600 text-center">
        This server sees your IP address and your wallet's requests. It can
        delay or drop your transactions.
      </p>
    </FormPage>
  );
}
