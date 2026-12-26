"use client";

import Link from "next/link";
import { APP_NAME } from "@fanxi/shared";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F2E9] px-4 text-[#20251F]">
      <div className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center space-y-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#AB422B]">
          {APP_NAME} · Error
        </div>
        <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
          Something went wrong
        </h1>
        <p className="text-xs leading-relaxed text-[#65685F]">
          We hit an unexpected issue loading this view. Your ratings and match history remain safe.
        </p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={reset}
            className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4] hover:opacity-95"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
          >
            Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
