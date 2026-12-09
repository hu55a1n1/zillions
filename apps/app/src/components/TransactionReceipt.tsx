import { useMutation } from "@tanstack/react-query";
import { type ComponentProps, type ReactNode, useState } from "react";
import { GoCheckCircle } from "react-icons/go";
import { twMerge } from "tailwind-merge";
import { useGetTransactionHistory } from "../hooks/useGetTransactionHistory";
import {
  LATE,
  type PendingTx,
  replan,
  usePendingProgress,
} from "../hooks/usePendingProgress";
import { useWallet } from "../hooks/useWallet";
import { SpinnerIcon } from "../icons/SpinnerIcon";
import { TransactionReceiptCard } from "./TransactionReceiptCard";
import { pillButtonClassName } from "./ui/utils";

/**
 * "Transaction submitted" with `tx`'s time left, followed in history until
 * it's mined, then "Transaction completed". A late hub-queued one offers
 * **Send again**, and its countdown starts again from the resend.
 */
function SubmittedBanner({ tx }: { tx: PendingTx }) {
  const wallet = useWallet();
  // Unix seconds of the last resend; history keeps the first broadcast.
  const [resentAt, setResentAt] = useState<number>();
  const resend = useMutation({
    mutationFn: () => wallet.resend(tx.txid),
    onSuccess: () => {
      replan(tx.txid);
      setResentAt(Math.floor(Date.now() / 1000));
    },
  });
  const { detail } = usePendingProgress({
    ...tx,
    timestamp: resentAt ?? tx.timestamp,
  });
  const mined = useGetTransactionHistory().data?.some(
    (h) => h.txid === tx.txid && h.status === "Confirmed",
  );
  return (
    <div className="px-10 max-sm:px-6 mt-10">
      <div
        role="status"
        className={`max-w-120 mx-auto px-5 py-4 flex items-center gap-3 rounded-lg transition-colors ${mined ? "bg-green/15" : "bg-gold/15"}`}
      >
        {mined ? (
          <>
            <GoCheckCircle
              aria-hidden="true"
              className="size-4 shrink-0 text-green"
            />
            <div className="text-sm font-semibold">Transaction completed</div>
          </>
        ) : (
          <>
            <SpinnerIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-gold"
            />
            <div>
              <div className="text-sm font-semibold">Transaction submitted</div>
              <div className="text-xs text-gray-600">Processing · {detail}</div>
              {tx.hubQueued && detail === LATE && (
                <button
                  type="button"
                  className={twMerge(pillButtonClassName, "mt-2")}
                  disabled={resend.isPending}
                  onClick={() => resend.mutate()}
                >
                  Send again
                </button>
              )}
              {resend.error && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {resend.error.message}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** `tx`'s receipt, with a banner that follows it until it's mined if it's pending as the page opens; `children` go under it. */
export function TransactionReceipt({
  tx,
  children,
}: ComponentProps<typeof TransactionReceiptCard> & { children?: ReactNode }) {
  const [followed] = useState(tx.status === "Pending");
  return (
    <>
      {followed && <SubmittedBanner tx={tx} />}
      <TransactionReceiptCard tx={tx} />
      {children && (
        <div className="px-8 pb-10 max-sm:px-6">
          <div className="isolate mx-auto max-w-120 flex flex-col">
            {children}
          </div>
        </div>
      )}
    </>
  );
}
