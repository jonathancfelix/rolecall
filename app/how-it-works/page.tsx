import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Dices,
  EyeOff,
  ListOrdered,
  LockKeyhole,
  Scale,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/shared/site-header";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How RoleCall assigns group-project roles: strict priority rounds, seeded random tie-breaks, and a clear random fallback.",
};

const example = [
  { name: "Alice", first: "Presentation", second: "Video", third: "Research", result: "Research", rank: "3rd" },
  { name: "Bob", first: "Video", second: "Presentation", third: "Design", result: "Video", rank: "1st" },
  { name: "Carol", first: "Presentation", second: "Design", third: "Video", result: "Presentation", rank: "1st" },
  { name: "Dave", first: "Design", second: "Research", third: "Video", result: "Design", rank: "1st" },
];

export default function HowItWorksPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto w-full max-w-4xl px-5 pb-14 pt-10 sm:px-8 sm:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/70 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-violet-700 shadow-sm">
            <Scale className="h-3.5 w-3.5" aria-hidden />
            The rules, in plain English
          </span>
          <h1 className="mt-5 text-balance font-display text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-slate-950 sm:text-5xl">
            Three rounds. One seeded shuffle. No favourites.
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-lg leading-8 text-slate-600">
            RoleCall gives everyone an equal shot at their ranked choices, then
            produces a complete assignment. Here is exactly how the result is
            made — including the parts that are random.
          </p>
        </section>

        <section className="border-y border-slate-200/70 bg-white/50">
          <div className="mx-auto w-full max-w-4xl px-5 py-14 sm:px-8">
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  icon: ListOrdered,
                  title: "Round 1 — 1st choices",
                  body: "Everyone proposes their top role. A role with one proposer is assigned immediately. If several people want it, one wins at random.",
                },
                {
                  icon: Users,
                  title: "Round 2 — 2nd choices",
                  body: "Anyone still unmatched proposes their 2nd choice, but only if it is still free. If it was taken, they wait instead of jumping ahead.",
                },
                {
                  icon: Trophy,
                  title: "Round 3 — 3rd choices",
                  body: "Same rule again. After that, leftover members and roles are paired by independent random shuffles. That result is labelled fallback.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <item.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-slate-900">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-violet-100 bg-violet-50/70 p-4 text-sm leading-6 text-violet-900">
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" aria-hidden />
              <p>
                <strong>Why strict rounds?</strong> If someone could jump to
                their 3rd choice while still in round 2, their 3rd pick could
                beat another person&apos;s 2nd pick. Strict rounds make the
                priority order mean what it says.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
            A worked example
          </h2>
          <p className="mt-2 max-w-2xl text-slate-600">
            Four people, four roles, seed <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">00000001…</code>.
          </p>

          <div className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">1st</th>
                    <th className="px-4 py-3">2nd</th>
                    <th className="px-4 py-3">3rd</th>
                    <th className="px-4 py-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {example.map((row) => (
                    <tr key={row.name}>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {row.name}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{row.first}</td>
                      <td className="px-4 py-3 text-slate-600">{row.second}</td>
                      <td className="px-4 py-3 text-slate-600">{row.third}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900">
                          {row.result}
                        </span>
                        <span
                          className={[
                            "ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold",
                            row.rank === "1st"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-violet-100 text-violet-700",
                          ].join(" ")}
                        >
                          {row.rank}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 text-sm leading-6 text-slate-600">
              <p>
                <strong>Round 1:</strong> Alice and Carol both want
                Presentation. Carol wins the random draw. Bob gets Video and
                Dave gets Design.
              </p>
              <p className="mt-1">
                <strong>Round 2:</strong> Alice&apos;s 2nd choice (Video) is
                taken, so she waits.
              </p>
              <p className="mt-1">
                <strong>Round 3:</strong> Alice&apos;s 3rd choice (Research) is
                free. She gets it. Everyone has one role and every role is
                filled.
              </p>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200/70 bg-white/50">
          <div className="mx-auto w-full max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
              What the algorithm guarantees
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: CheckCircle2,
                  title: "Complete and one-to-one",
                  body: "Every member gets exactly one role, and every role gets exactly one member. No empty seats, no shared roles.",
                },
                {
                  icon: ListOrdered,
                  title: "Lexicographic priority",
                  body: "All 1st choices are resolved before any 2nd, and all 2nd before any 3rd. A lower-ranked pick never displaces a higher-ranked one.",
                },
                {
                  icon: Dices,
                  title: "Equal tie-break chance",
                  body: "In a contested role, each proposer has a 1-in-n chance. Joining earlier or refreshing faster does not help.",
                },
                {
                  icon: ShieldCheck,
                  title: "Deterministic and auditable",
                  body: "The seed is stored with the result. The same roles, members, picks, IDs, and seed always produce the same assignment.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex gap-3 rounded-2xl border border-slate-200/80 bg-white p-5"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                    <item.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                <EyeOff className="h-3.5 w-3.5" aria-hidden />
                Honest caveats
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-950">
                Fair is not the same as perfect.
              </h2>
            </div>
            <ul className="space-y-4 text-sm leading-6 text-slate-600">
              <li className="flex gap-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <span>
                  <strong className="text-slate-900">Fallback can be unranked.</strong>{" "}
                  If there are more than three roles and your top three are all
                  taken, you receive a remaining role at random. The result is
                  labelled clearly.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <span>
                  <strong className="text-slate-900">Not strategy-proof.</strong>{" "}
                  Someone could rank strategically. Hiding picks until reveal
                  reduces the information available for gaming, but cannot
                  eliminate it.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <span>
                  <strong className="text-slate-900">The server generates the seed.</strong>{" "}
                  It is random and stored, which enables replay. It is not a
                  cryptographic commit–reveal scheme; for a class project, the
                  deployer is trusted.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <span>
                  <strong className="text-slate-900">The host has real powers.</strong>{" "}
                  They can remove members and force a reveal. They cannot choose
                  assignments, but they can change who is in the room. Only
                  claim seats in rooms you trust.
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-4xl px-5 pb-20 sm:px-8">
          <div className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-100 text-violet-700">
                  <Sparkles className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                    Ready to call the roles?
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Create a room, share the link, and let everyone rank.
                  </p>
                </div>
              </div>
              <Link
                href="/new"
                className={buttonClasses({ className: "shrink-0" })}
              >
                <ArrowRight className="h-4 w-4" aria-hidden />
                Start a room
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-4 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                No accounts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                Picks hidden until reveal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                One role per person
              </span>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
