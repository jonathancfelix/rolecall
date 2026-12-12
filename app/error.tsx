"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[rolecall] page error", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-5 py-16 text-center">
      <Logo />
      <h1 className="mt-10 font-display text-3xl font-bold tracking-tight text-slate-950">
        Something went wrong
      </h1>
      <p className="mt-2 text-pretty leading-7 text-slate-600">
        The room could not load. This is usually temporary — try again in a
        moment.
      </p>
      <Button
        className="mt-6"
        onClick={reset}
        icon={<RefreshCw className="h-4 w-4" aria-hidden />}
      >
        Try again
      </Button>
    </div>
  );
}
