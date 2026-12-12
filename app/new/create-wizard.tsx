"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Link2,
  Minus,
  Plus,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  FieldError,
  FieldLabel,
  Input,
} from "@/components/ui/input";
import { CopyButton } from "@/components/ui/copy-button";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { saveToken } from "@/lib/client/storage";
import type { CreateRoomResponse } from "@/lib/types";

interface DraftRole {
  emoji: string;
  name: string;
  description: string;
}

const STARTERS: DraftRole[] = [
  {
    emoji: "🎤",
    name: "Presentation",
    description: "Lead the class presentation and keep the story clear.",
  },
  {
    emoji: "🎬",
    name: "Video editing",
    description: "Cut, caption, and polish the final video.",
  },
  {
    emoji: "🔎",
    name: "Research",
    description: "Find sources, facts, and supporting examples.",
  },
  {
    emoji: "🎨",
    name: "Design",
    description: "Build the slides, visuals, and overall look.",
  },
  {
    emoji: "✍️",
    name: "Writing",
    description: "Draft the script and pull everything together.",
  },
  {
    emoji: "📊",
    name: "Data",
    description: "Collect the numbers and make the charts.",
  },
  {
    emoji: "💻",
    name: "Code",
    description: "Build the technical part of the project.",
  },
  {
    emoji: "🧪",
    name: "Testing",
    description: "Check everything works and catch the gaps.",
  },
  {
    emoji: "📚",
    name: "Citations",
    description: "Format sources and keep the bibliography tidy.",
  },
  {
    emoji: "🎧",
    name: "Audio",
    description: "Record voiceover and clean up the sound.",
  },
  {
    emoji: "📸",
    name: "Photography",
    description: "Capture images and prepare them for the final piece.",
  },
  {
    emoji: "🗂️",
    name: "Coordination",
    description: "Track the deadline and keep the group on schedule.",
  },
];

function starterRole(index: number): DraftRole {
  return (
    STARTERS[index] ?? { emoji: "⭐", name: "", description: "" }
  );
}

function starterRoles(count: number): DraftRole[] {
  return Array.from({ length: count }, (_, index) => starterRole(index));
}

function resizeRoles(current: DraftRole[], count: number): DraftRole[] {
  return Array.from({ length: count }, (_, index) =>
    current[index] ? current[index] : starterRole(index),
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
    >
      {children}
    </div>
  );
}

const STEPS = [
  { id: 1, label: "Project" },
  { id: 2, label: "Roles" },
  { id: 3, label: "Review" },
] as const;

export function CreateWizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [hostName, setHostName] = useState("");
  const [memberCount, setMemberCount] = useState(4);
  const [roles, setRoles] = useState<DraftRole[]>(() => starterRoles(4));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreateRoomResponse | null>(null);

  function scrollTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeCount(next: number) {
    const clamped = Math.min(30, Math.max(2, next));
    setMemberCount(clamped);
    setRoles((current) => resizeRoles(current, clamped));
    setFieldErrors((current) => {
      const copy = { ...current };
      delete copy.roles;
      return copy;
    });
  }

  function updateRole(index: number, patch: Partial<DraftRole>) {
    setRoles((current) =>
      current.map((role, roleIndex) =>
        roleIndex === index ? { ...role, ...patch } : role,
      ),
    );
    setFieldErrors((current) => {
      const copy = { ...current };
      delete copy[`role-${index}-name`];
      return copy;
    });
  }

  function fillBlanks() {
    setRoles((current) =>
      current.map((role, index) =>
        role.name.trim() ? role : starterRole(index),
      ),
    );
  }

  function validateDetails(): boolean {
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = "Add a project title.";
    else if (title.trim().length > 80)
      errors.title = "Keep the title to 80 characters or fewer.";

    if (!hostName.trim()) errors.hostName = "Add your name.";
    else if (hostName.trim().length > 30)
      errors.hostName = "Keep your name to 30 characters or fewer.";

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function validateRoles(): boolean {
    const errors: Record<string, string> = {};
    const seen = new Map<string, number>();

    roles.forEach((role, index) => {
      const name = role.name.trim();
      if (!name) {
        errors[`role-${index}-name`] = "Give this role a name.";
        return;
      }
      if (name.length > 60) {
        errors[`role-${index}-name`] =
          "Keep role names to 60 characters or fewer.";
      }
      if (role.description.trim().length > 200) {
        errors[`role-${index}-description`] =
          "Keep descriptions to 200 characters or fewer.";
      }

      const key = name.toLowerCase();
      if (seen.has(key)) {
        errors[`role-${index}-name`] = "Role names must be unique.";
        errors[`role-${seen.get(key)}-name`] = "Role names must be unique.";
      } else {
        seen.set(key, index);
      }
    });

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function next() {
    setError(null);
    if (step === 1 && validateDetails()) {
      setStep(2);
      scrollTop();
    } else if (step === 2 && validateRoles()) {
      setStep(3);
      scrollTop();
    }
  }

  function back() {
    setError(null);
    setStep((current) => (current === 3 ? 2 : 1));
    scrollTop();
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!validateDetails()) {
      setStep(1);
      return;
    }
    if (!validateRoles()) {
      setStep(2);
      return;
    }

    setCreating(true);
    try {
      const result = await apiFetch<CreateRoomResponse>("/api/rooms", {
        method: "POST",
        body: {
          title: title.trim(),
          hostName: hostName.trim(),
          memberCount,
          roles: roles.map((role) => ({
            name: role.name.trim(),
            emoji: role.emoji.trim(),
            description: role.description.trim(),
          })),
        },
      });
      saveToken(result.code, result.token);
      setCreated(result);
      scrollTop();
    } catch (caught) {
      if (caught instanceof ClientApiError) {
        setError(caught.message);
        if (Array.isArray(caught.details)) {
          const mapped: Record<string, string> = {};
          for (const detail of caught.details) {
            if (
              detail &&
              typeof detail === "object" &&
              "path" in detail &&
              "message" in detail
            ) {
              const path = String((detail as { path: unknown }).path);
              const message = String((detail as { message: unknown }).message);
              if (path.startsWith("roles.")) {
                const [, index, field] = path.split(".");
                mapped[`role-${index}-${field}`] = message;
              } else {
                mapped[path] = message;
              }
            }
          }
          setFieldErrors(mapped);
          if (Object.keys(mapped).some((path) => path.startsWith("role-"))) {
            setStep(2);
          } else if (Object.keys(mapped).length > 0) {
            setStep(1);
          }
        }
      } else {
        setError("Could not create the room. Check your connection and try again.");
      }
    } finally {
      setCreating(false);
    }
  }

  if (created) return <CreatedView result={created} />;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-violet-600">
          New room
        </p>
        <h1 className="mt-2 text-balance font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          Set up your group project
        </h1>
        <p className="mt-2 text-slate-600">
          About a minute now saves an argument later.
        </p>
      </div>

      <ol className="mb-6 flex items-center gap-2" aria-label="Progress">
        {STEPS.map((item, index) => {
          const state =
            step === item.id ? "current" : step > item.id ? "done" : "todo";
          return (
            <li key={item.id} className="flex flex-1 items-center gap-2">
              <span
                className={[
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black",
                  state === "current"
                    ? "bg-violet-600 text-white shadow-sm shadow-violet-600/30"
                    : state === "done"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-400",
                ].join(" ")}
              >
                {state === "done" ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : (
                  item.id
                )}
              </span>
              <span
                className={[
                  "hidden text-sm font-semibold sm:block",
                  state === "current"
                    ? "text-slate-900"
                    : state === "done"
                      ? "text-emerald-700"
                      : "text-slate-400",
                ].join(" ")}
              >
                {item.label}
              </span>
              {index < STEPS.length - 1 ? (
                <span className="ml-1 h-px flex-1 bg-slate-200" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-xl shadow-violet-900/5 backdrop-blur sm:p-8">
        {error ? <Alert>{error}</Alert> : null}

        {step === 1 ? (
          <div className="animate-fade-in">
            <div className="mb-6 flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600">
                <Sparkles className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                  The basics
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  You&apos;ll be the host and a participant.
                </p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <FieldLabel htmlFor="title" hint="1–80 characters">
                  Project title
                </FieldLabel>
                <Input
                  id="title"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setFieldErrors((current) => {
                      const copy = { ...current };
                      delete copy.title;
                      return copy;
                    });
                  }}
                  placeholder="History Presentation"
                  maxLength={80}
                  autoFocus
                />
                <FieldError>{fieldErrors.title}</FieldError>
              </div>

              <div>
                <FieldLabel htmlFor="host-name" hint="Shown to the group">
                  Your display name
                </FieldLabel>
                <Input
                  id="host-name"
                  value={hostName}
                  onChange={(event) => {
                    setHostName(event.target.value);
                    setFieldErrors((current) => {
                      const copy = { ...current };
                      delete copy.hostName;
                      return copy;
                    });
                  }}
                  placeholder="Alice"
                  maxLength={30}
                />
                <FieldError>{fieldErrors.hostName}</FieldError>
              </div>

              <div>
                <FieldLabel hint="Including you">
                  Group size
                </FieldLabel>
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                  <button
                    type="button"
                    onClick={() => changeCount(memberCount - 1)}
                    disabled={memberCount <= 2}
                    aria-label="Remove one person"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-40"
                  >
                    <Minus className="h-5 w-5" aria-hidden />
                  </button>
                  <div className="flex-1 text-center">
                    <span className="font-display text-3xl font-bold tabular-nums text-slate-900">
                      {memberCount}
                    </span>
                    <span className="ml-1.5 text-sm font-medium text-slate-500">
                      people
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => changeCount(memberCount + 1)}
                    disabled={memberCount >= 30}
                    aria-label="Add one person"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-40"
                  >
                    <Plus className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <input
                    type="range"
                    min={2}
                    max={30}
                    value={memberCount}
                    onChange={(event) => changeCount(Number(event.target.value))}
                    aria-label="Group size"
                    className="h-2 w-full cursor-pointer appearance-none rounded-full bg-violet-100 accent-violet-600"
                  />
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
                    <Users className="h-3.5 w-3.5" aria-hidden />
                    {memberCount} roles
                  </span>
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Every person gets exactly one role, so the next step will ask
                  for {memberCount} roles.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="animate-fade-in">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600">
                  <Users className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                    Build the role list
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Exactly {memberCount} roles — one per person.
                  </p>
                </div>
              </div>
              <Button variant="subtle" size="sm" onClick={fillBlanks} icon={<Wand2 className="h-4 w-4" aria-hidden />}>
                Fill blanks
              </Button>
            </div>

            <div className="space-y-3">
              {roles.map((role, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-6 w-6 place-items-center rounded-md bg-white text-[11px] font-black text-slate-500 ring-1 ring-slate-200">
                      {index + 1}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Role {index + 1}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-[4.5rem_1fr]">
                    <div>
                      <label htmlFor={`role-${index}-emoji`} className="sr-only">
                        Emoji for role {index + 1}
                      </label>
                      <Input
                        id={`role-${index}-emoji`}
                        value={role.emoji}
                        onChange={(event) =>
                          updateRole(index, { emoji: event.target.value })
                        }
                        placeholder="🎤"
                        maxLength={16}
                        className="h-11 text-center text-xl"
                      />
                    </div>
                    <div>
                      <label htmlFor={`role-${index}-name`} className="sr-only">
                        Name for role {index + 1}
                      </label>
                      <Input
                        id={`role-${index}-name`}
                        value={role.name}
                        onChange={(event) =>
                          updateRole(index, { name: event.target.value })
                        }
                        placeholder="Presentation"
                        maxLength={60}
                        aria-invalid={Boolean(fieldErrors[`role-${index}-name`])}
                      />
                      <FieldError>{fieldErrors[`role-${index}-name`]}</FieldError>
                    </div>
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor={`role-${index}-description`}
                      className="sr-only"
                    >
                      Description for role {index + 1}
                    </label>
                    <Input
                      id={`role-${index}-description`}
                      value={role.description}
                      onChange={(event) =>
                        updateRole(index, { description: event.target.value })
                      }
                      placeholder="What does this role do? (optional)"
                      maxLength={200}
                      aria-invalid={Boolean(
                        fieldErrors[`role-${index}-description`],
                      )}
                    />
                    <FieldError>
                      {fieldErrors[`role-${index}-description`]}
                    </FieldError>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="animate-fade-in">
            <div className="mb-6 flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                  Ready to open the room
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Check the details, then share the link.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Project
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900">
                    {title.trim()}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Hosted by {hostName.trim()} · {memberCount} people
                  </p>
                </div>
                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">
                  {memberCount} roles
                </span>
              </div>

              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                {roles.map((role, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-2.5 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200/80"
                  >
                    <span className="text-lg leading-6" aria-hidden>
                      {role.emoji || "•"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {role.name}
                      </p>
                      {role.description ? (
                        <p className="truncate text-xs text-slate-400">
                          {role.description}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3 text-sm leading-6 text-violet-900">
              <p className="font-semibold">What happens next</p>
              <p className="mt-1 text-violet-800/90">
                You&apos;ll get a share link and a host key. Everyone ranks their
                top three roles privately. As soon as the last person submits,
                RoleCall reveals the assignment to the whole group.
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          {step > 1 ? (
            <Button variant="ghost" onClick={back} icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
              Back
            </Button>
          ) : (
            <span className="hidden sm:block" />
          )}

          {step < 3 ? (
            <Button
              onClick={next}
              icon={<ArrowRight className="h-4 w-4" aria-hidden />}
            >
              Continue
            </Button>
          ) : (
            <Button
              onClick={create}
              loading={creating}
              size="lg"
              icon={<ArrowRight className="h-4 w-4" aria-hidden />}
            >
              {creating ? "Creating room…" : "Create room"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function CreatedView({ result }: { result: CreateRoomResponse }) {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const shareUrl = `${origin}/r/${result.code}`;
  const roomPath = `/r/${result.code}`;

  return (
    <div className="mx-auto w-full max-w-2xl animate-fade-up">
      <div className="mb-6 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-emerald-100 text-emerald-600 shadow-sm">
          <Check className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          Your room is live
        </h1>
        <p className="mx-auto mt-2 max-w-md text-slate-600">
          Share the link with your group. You&apos;re already in as{" "}
          <span className="font-semibold text-slate-800">
            {result.room.you?.name ?? "the host"}
          </span>
          .
        </p>
      </div>

      <div className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-xl shadow-violet-900/5 backdrop-blur sm:p-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Room code
          </p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <span className="font-mono text-3xl font-bold tracking-[0.2em] text-slate-900">
              {result.code}
            </span>
            <CopyButton value={result.code} label="Copy code" />
          </div>
        </div>

        <div className="mt-5">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Share link
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Link2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
              {shareUrl || roomPath}
            </span>
            <CopyButton value={shareUrl || roomPath} label="Copy link" />
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
              <KeyRound className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-900">Your host key</p>
              <p className="mt-0.5 text-xs leading-5 text-amber-800">
                Saved in this browser. Keep a copy somewhere safe — it&apos;s how
                you regain host controls on another device. Never share it with
                the group.
              </p>
              <div className="mt-2 flex items-center gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 ring-1 ring-amber-200">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-amber-900">
                  {result.token}
                </code>
                <CopyButton value={result.token} label="Copy key" />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            href={roomPath}
            className={buttonClasses({ size: "lg", className: "flex-1" })}
          >
            <ArrowRight className="h-4 w-4" aria-hidden />
            Open the room
          </Link>
          <Link
            href="/new"
            className={buttonClasses({
              size: "lg",
              variant: "secondary",
              className: "flex-1",
            })}
          >
            Create another
          </Link>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-slate-500">
        Share the link, not the host key. Members join with just a name.
      </p>
    </div>
  );
}
