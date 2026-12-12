import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Logo />
      <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
        <Link
          href="/how-it-works"
          className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white/70 hover:text-slate-900 sm:block"
        >
          How it works
        </Link>
        <Link
          href="/new"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
        >
          Start a room
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200/70 bg-white/40">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate-500 sm:flex-row sm:px-8">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="hidden text-slate-300 sm:inline">·</span>
          <span className="hidden sm:inline">Fair roles, no wheel.</span>
        </div>
        <div className="flex items-center gap-5">
          <Link href="/how-it-works" className="font-medium hover:text-slate-800">
            How it works
          </Link>
          <Link href="/new" className="font-medium hover:text-slate-800">
            New room
          </Link>
        </div>
      </div>
    </footer>
  );
}
