import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/shared/site-header";
import { CreateWizard } from "./create-wizard";

export const metadata: Metadata = {
  title: "Create a room",
  description:
    "Set the project title, group size, and roles. RoleCall handles the rest.",
};

export default function NewRoomPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-6 sm:px-8">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back home
        </Link>
        <CreateWizard />
      </main>
    </div>
  );
}
