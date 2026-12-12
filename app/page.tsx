import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Dices,
  EyeOff,
  Link2,
  LockKeyhole,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/shared/site-header";
import { JoinCodeForm } from "@/components/shared/join-code-form";
import { buttonClasses } from "@/components/ui/button";

const steps = [
  {
    number: "01",
    title: "Create the room",
    body: "Name the project, set the group size, and add one role per person. You are member #1 and the host.",
    icon: Sparkles,
  },
  {
    number: "02",
    title: "Everyone ranks three",
    body: "Share one link. Each person joins with a name and taps their 1st, 2nd, and 3rd choice. Picks stay hidden.",
    icon: EyeOff,
  },
  {
    number: "03",
    title: "The last pick reveals all",
    body: "When everyone has submitted, the server runs the allocation and shows the full result to the group.",
    icon: Trophy,
  },
];

const features = [
  {
    title: "Strict priority rounds",
    body: "Every 1st choice is resolved before any 2nd choice, and every 2nd before any 3rd. Your top pick never loses to someone else's third.",
    icon: CheckCircle2,
  },
  {
    title: "Uniform random tie-breaks",
    body: "If two people want the same role in the same round, one wins with an equal chance. No speed advantage, no favourites.",
    icon: Dices,
  },
  {
    title: "Picks stay secret",
    body: "Nobody sees what you ranked until the result is out. The API never returns another member's preferences.",
    icon: LockKeyhole,
  },
  {
    title: "One link, no accounts",
    body: "No sign-up, no email, no password. Your seat lives in your browser; the host key is saved with it.",
    icon: Link2,
  },
  {
    title: "Built for a phone",
    body: "Tap-to-rank, thumb-sized controls, and a result view that reads well in the group chat.",
    icon: Smartphone,
  },
  {
    title: "Fair, not mysterious",
    body: "Every reveal shows the seed and algorithm version. The same picks and seed always produce the same result.",
    icon: EyeOff,
  },
];

const example = [
  { name: "Alice", first: "Presentation", result: "Research", rank: "3rd" },
  { name: "Bob", first: "Video", result: "Video", rank: "1st" },
  { name: "Carol", first: "Presentation", result: "Presentation", rank: "1st" },
  { name: "Dave", first: "Design", result: "Design", rank: "1st" },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative mx-auto w-full max-w-6xl px-5 pb-20 pt-10 sm:px-8 sm:pt-16">
          <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/70 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-violet-700 shadow-sm">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                Group projects, minus the wheel
              </span>

              <h1 className="mt-5 text-balance font-display text-5xl font-bold leading-[1.03] tracking-[-0.035em] text-slate-950 sm:text-6xl">
                Everyone ranks.
                <br />
                <span className="bg-gradient-to-r from-violet-600 via-indigo-600 to-violet-500 bg-clip-text text-transparent">
                  RoleCall decides.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-pretty text-lg leading-8 text-slate-600">
                A fair, no-login way to hand out group-project roles. Share one
                link, rank your top three, and get a complete assignment the
                moment the last person picks.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/new" className={buttonClasses({ size: "lg" })}>
                  <ArrowRight className="h-4 w-4" aria-hidden />
                  Start a project
                </Link>
                <Link
                  href="/how-it-works"
                  className={buttonClasses({ size: "lg", variant: "secondary" })}
                >
                  See how it works
                </Link>
              </div>

              <JoinCodeForm />
            </div>

            {/* Product sketch */}
            <div className="relative animate-fade-up [animation-delay:120ms]">
              <div
                aria-hidden
                className="absolute -right-8 -top-10 h-48 w-48 rounded-full bg-violet-300/40 blur-3xl"
              />
              <div
                aria-hidden
                className="absolute -bottom-10 -left-8 h-40 w-40 rounded-full bg-indigo-300/40 blur-3xl"
              />

              <div className="relative rotate-[-1.2deg] rounded-[2rem] border border-white/80 bg-white/90 p-5 shadow-[0_30px_80px_-30px_rgba(76,29,149,0.45)] backdrop-blur sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-500">
                      History Presentation
                    </p>
                    <p className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900">
                      Alice&apos;s room
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    4 of 4 picked
                  </span>
                </div>

                <div className="mt-5 space-y-2">
                  {[
                    { rank: "1st", emoji: "🎤", name: "Presentation", wide: true },
                    { rank: "2nd", emoji: "🎬", name: "Video editing", wide: true },
                    { rank: "3rd", emoji: "🔎", name: "Research", wide: false },
                  ].map((slot, index) => (
                    <div
                      key={slot.rank}
                      className="flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50/70 px-3 py-2.5"
                      style={{ animationDelay: `${180 + index * 70}ms` }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-600 text-[11px] font-black text-white">
                        {slot.rank}
                      </span>
                      <span className="text-xl" aria-hidden>
                        {slot.emoji}
                      </span>
                      <span className="text-sm font-semibold text-slate-800">
                        {slot.name}
                      </span>
                      <Check className="ml-auto h-4 w-4 text-violet-500" aria-hidden />
                    </div>
                  ))}
                </div>

                <div className="my-4 h-px bg-slate-100" />

                <div className="flex items-center justify-between gap-2">
                  <div className="flex -space-x-2">
                    {["A", "B", "C", "D"].map((letter, index) => (
                      <span
                        key={letter}
                        className={[
                          "grid h-8 w-8 place-items-center rounded-full border-2 border-white text-xs font-bold",
                          ["bg-violet-200 text-violet-800", "bg-amber-200 text-amber-800", "bg-emerald-200 text-emerald-800", "bg-sky-200 text-sky-800"][index],
                        ].join(" ")}
                      >
                        {letter}
                      </span>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                    <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden />
                    Roles revealed
                  </span>
                </div>
              </div>

              <div className="absolute -bottom-5 -left-3 flex animate-float items-center gap-2 rounded-2xl border border-white bg-white px-3.5 py-2.5 shadow-xl shadow-violet-900/10 sm:-left-6">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-600">
                  <Dices className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Tie-break
                  </p>
                  <p className="text-sm font-bold text-slate-800">
                    Seeded &amp; recorded
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-16 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-slate-200/70 pt-6 text-sm font-medium text-slate-500">
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-500" aria-hidden />
              2–30 people
            </span>
            <span className="inline-flex items-center gap-2">
              <EyeOff className="h-4 w-4 text-violet-500" aria-hidden />
              Hidden picks
            </span>
            <span className="inline-flex items-center gap-2">
              <Dices className="h-4 w-4 text-violet-500" aria-hidden />
              Random tie-breaks
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-violet-500" aria-hidden />
              One role each, guaranteed
            </span>
          </div>
        </section>

        {/* Three steps */}
        <section className="border-y border-slate-200/70 bg-white/50">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-violet-600">
                Three taps, one link
              </p>
              <h2 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                From “who wants what?” to done in one sitting.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {steps.map((step) => (
                <div
                  key={step.number}
                  className="group relative rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-lg hover:shadow-violet-900/5"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-violet-600 transition group-hover:bg-violet-600 group-hover:text-white">
                      <step.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="font-display text-3xl font-black text-slate-100">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold tracking-tight text-slate-900">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[15px] leading-7 text-slate-600">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Fairness example */}
        <section className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-violet-600">
                Fair by construction
              </p>
              <h2 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Your 2nd choice always beats someone else&apos;s 3rd.
              </h2>
              <p className="mt-4 text-pretty text-[17px] leading-8 text-slate-600">
                RoleCall runs up to three strict priority rounds. Uncontested
                picks are assigned immediately. Contested picks go to a seeded
                random draw. Anyone whose top three are taken gets a clear
                &ldquo;random fallback&rdquo; label — never a quiet shuffle.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Every member gets exactly one role.",
                  "Every role gets exactly one member.",
                  "Same picks + same seed = same result.",
                  "The seed and algorithm version appear with the results.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-[15px] text-slate-700">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                      <Check className="h-3 w-3" aria-hidden />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/how-it-works"
                className="mt-7 inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 hover:text-violet-900"
              >
                Read the full walkthrough
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>

            <div className="relative">
              <div
                aria-hidden
                className="absolute inset-4 -z-10 rounded-[2.5rem] bg-gradient-to-br from-violet-200/70 to-indigo-200/50 blur-2xl"
              />
              <div className="overflow-hidden rounded-3xl border border-white/80 bg-white shadow-xl shadow-violet-900/10">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
                      Seed 00000001…
                    </p>
                    <p className="mt-0.5 font-display text-lg font-bold text-slate-900">
                      History Presentation
                    </p>
                  </div>
                  <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">
                    Revealed
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {example.map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center gap-3 px-5 py-3.5"
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                        {row.name[0]}
                      </span>
                      <span className="w-14 text-sm font-semibold text-slate-700">
                        {row.name}
                      </span>
                      <span className="hidden flex-1 text-xs text-slate-400 sm:block">
                        wanted {row.first}
                      </span>
                      <span className="ml-auto text-sm font-semibold text-slate-900">
                        {row.result}
                      </span>
                      <span
                        className={[
                          "rounded-full px-2 py-1 text-[11px] font-bold",
                          row.rank === "1st"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700",
                        ].join(" ")}
                      >
                        {row.rank}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="bg-slate-50/80 px-5 py-3 text-xs text-slate-500">
                  Alice wanted Presentation 1st. Carol won the tie-break, so
                  Alice moved down her list to Research.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="border-y border-slate-200/70 bg-white/50">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-violet-600">
                Small app, real guarantees
              </p>
              <h2 className="mt-3 text-balance font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Everything a group chat needs. Nothing it doesn&apos;t.
              </h2>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <feature.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-bold tracking-tight text-slate-900">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">
                    {feature.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-violet-700 via-indigo-700 to-violet-800 px-6 py-12 text-center shadow-2xl shadow-violet-900/25 sm:px-12 sm:py-16">
            <div
              aria-hidden
              className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"
            />
            <div
              aria-hidden
              className="absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl"
            />
            <div className="relative mx-auto max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-violet-100 ring-1 ring-white/20">
                <Users className="h-3.5 w-3.5" aria-hidden />
                No accounts. No app install.
              </span>
              <h2 className="mt-5 text-balance font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                Give the wheel a rest.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-pretty text-[17px] leading-8 text-violet-100">
                Set up your room in about a minute. Then drop the link in the
                group chat and let everyone rank.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  href="/new"
                  className={buttonClasses({ size: "lg", variant: "inverse" })}
                >
                  <ArrowRight className="h-4 w-4" aria-hidden />
                  Create a room
                </Link>
                <Link
                  href="/how-it-works"
                  className={buttonClasses({
                    size: "lg",
                    variant: "ghost",
                    className:
                      "text-white ring-1 ring-white/30 hover:bg-white/10 hover:text-white",
                  })}
                >
                  How the algorithm works
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
