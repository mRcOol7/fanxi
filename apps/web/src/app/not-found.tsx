import Link from "next/link";
import { APP_NAME } from "@fanxi/shared";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F2E9] px-4 text-[#20251F]">
      <div className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center space-y-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
          {APP_NAME} · 404
        </div>
        <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
          Page Not Found
        </h1>
        <p className="text-xs leading-relaxed text-[#65685F]">
          The pitch you are looking for does not exist or the match link has expired.
        </p>
        <div className="pt-1">
          <Link
            href="/"
            className="inline-block bg-[#185440] px-5 py-2 text-xs font-semibold text-[#FCFAF4] hover:opacity-95"
          >
            Return to Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
