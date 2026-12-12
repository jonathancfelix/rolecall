import Link from "next/link";
import { Shuffle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  href = "/",
}: {
  className?: string;
  href?: string | null;
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-500/25">
        <Shuffle className="h-5 w-5" aria-hidden />
      </span>
      <span className="font-display text-xl font-bold tracking-tight text-slate-900">
        Role<span className="text-violet-600">Call</span>
      </span>
    </span>
  );

  if (!href) return content;
  return (
    <Link
      href={href}
      className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
    >
      {content}
    </Link>
  );
}
