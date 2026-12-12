import Link from "next/link";
import { ArrowLeft, Home, SearchX } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { buttonClasses } from "@/components/ui/button";

export default function RoomNotFound() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-5 py-16 text-center">
      <Logo />
      <span className="mt-10 grid h-16 w-16 place-items-center rounded-3xl bg-violet-100 text-violet-600">
        <SearchX className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-slate-950">
        Room not found
      </h1>
      <p className="mt-2 text-pretty leading-7 text-slate-600">
        This room may have been deleted, expired, or the code is wrong.
        Double-check the link with whoever invited you.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Link href="/" className={buttonClasses()}>
          <Home className="h-4 w-4" aria-hidden />
          Go home
        </Link>
        <Link href="/new" className={buttonClasses({ variant: "secondary" })}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Create a new room
        </Link>
      </div>
    </div>
  );
}
