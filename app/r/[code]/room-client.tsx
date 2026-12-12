"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Dices,
  EyeOff,
  KeyRound,
  Link2,
  LockKeyhole,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { FieldLabel, Input } from "@/components/ui/input";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { loadToken, saveToken, clearToken } from "@/lib/client/storage";
import type {
  JoinRoomResponse,
  MemberState,
  RoomState,
  ResultState,
} from "@/lib/types";
import { avatarColor, cn, initials, rankLabel } from "@/lib/utils";

type ConfirmState =
  | { type: "remove"; member: MemberState }
  | { type: "force" }
  | { type: "delete" }
  | null;

const RANK_ORDER = ["1st", "2nd", "3rd"] as const;

export function RoomClient({
  initial,
  code,
}: {
  initial: RoomState;
  code: string;
}) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setToken(loadToken(code));
    setReady(true);
    setOrigin(window.location.origin);
  }, [code]);

  const { data, error, mutate, isValidating } = useSWR<RoomState>(
    `/api/rooms/${code}`,
    () =>
      apiFetch<RoomState>(`/api/rooms/${code}`, {
        token: loadToken(code),
      }),
    {
      fallbackData: initial,
      refreshInterval: (latest) =>
        latest?.room.status === "revealed" ? 0 : 2500,
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    },
  );

  const state = data ?? initial;
  const you = state.you;
  const revealed = state.room.status === "revealed";
  const shareUrl = `${origin}/r/${state.room.code}`;

  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [picks, setPicks] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [picksError, setPicksError] = useState<string | null>(null);

  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const memberIndex = useMemo(
    () => new Map(state.members.map((member, index) => [member.id, index])),
    [state.members],
  );
  const roleById = useMemo(
    () => new Map(state.roles.map((role) => [role.id, role])),
    [state.roles],
  );

  // Initialize the local picker when the viewer's seat becomes known.
  useEffect(() => {
    if (!you) {
      setPicks([]);
      setEditing(false);
      return;
    }
    setPicks(you.rankedRoleIds);
    setEditing(you.rankedRoleIds.length === 0);
    // Only reset when the seat changes; polling must not wipe an edit in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [you?.memberId]);

  const required = Math.min(3, state.roles.length);
  const hasSubmitted = (you?.rankedRoleIds.length ?? 0) > 0;
  const remaining = state.room.memberCount - state.progress.submitted;
  const seatsOpen = state.room.memberCount - state.members.length;

  const showSkeleton =
    !ready || (Boolean(token) && !you && isValidating && !error);

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (!joinName.trim()) {
      setJoinError("Add your name to claim a seat.");
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const result = await apiFetch<JoinRoomResponse>(
        `/api/rooms/${code}/join`,
        { method: "POST", body: { name: joinName.trim() } },
      );
      saveToken(code, result.token);
      setToken(result.token);
      setJoinName("");
      await mutate();
    } catch (caught) {
      setJoinError(
        caught instanceof ClientApiError
          ? caught.message
          : "Could not join the room. Please try again.",
      );
    } finally {
      setJoining(false);
    }
  }

  function toggleRole(roleId: string) {
    if (revealed) return;
    setPicksError(null);
    setPicks((current) => {
      if (current.includes(roleId)) {
        return current.filter((id) => id !== roleId);
      }
      if (current.length >= required) {
        setPicksError("Remove a pick first to choose a different role.");
        return current;
      }
      return [...current, roleId];
    });
  }

  async function submitPicks() {
    if (picks.length !== required) {
      setPicksError(`Choose ${required} ${required === 1 ? "role" : "roles"} first.`);
      return;
    }
    setSubmitting(true);
    setPicksError(null);
    try {
      const next = await apiFetch<RoomState>(
        `/api/rooms/${code}/me/preferences`,
        {
          method: "PUT",
          body: { roleIds: picks },
          token,
        },
      );
      await mutate(next, { revalidate: false });
      setEditing(false);
    } catch (caught) {
      setPicksError(
        caught instanceof ClientApiError
          ? caught.message
          : "Could not save your picks. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function executeConfirm() {
    if (!confirm) return;
    setActing(true);
    setActionError(null);
    try {
      if (confirm.type === "remove") {
        await apiFetch(
          `/api/rooms/${code}/members/${confirm.member.id}`,
          { method: "DELETE", token },
        );
        setConfirm(null);
        await mutate();
      } else if (confirm.type === "force") {
        const next = await apiFetch<RoomState>(`/api/rooms/${code}/reveal`, {
          method: "POST",
          token,
        });
        setConfirm(null);
        await mutate(next, { revalidate: false });
      } else {
        await apiFetch(`/api/rooms/${code}`, { method: "DELETE", token });
        clearToken(code);
        router.push("/");
        router.refresh();
      }
    } catch (caught) {
      setActionError(
        caught instanceof ClientApiError
          ? caught.message
          : "That action failed. Please try again.",
      );
    } finally {
      setActing(false);
    }
  }

  function openConfirm(next: ConfirmState) {
    setActionError(null);
    setConfirm(next);
  }

  function handleRestored(next: RoomState) {
    setToken(loadToken(code));
    void mutate(next, { revalidate: false });
  }

  if (error && error instanceof ClientApiError && error.code === "ROOM_NOT_FOUND") {
    return <RoomNotFound />;
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <header className="flex items-center justify-between gap-3 py-5">
          <Logo />
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-bold text-slate-500 sm:inline-flex">
              <LockKeyhole className="h-3.5 w-3.5 text-violet-500" aria-hidden />
              No accounts
            </span>
            <CopyButton value={shareUrl} label="Copy link" />
          </div>
        </header>

        {showSkeleton ? (
          <SkeletonView />
        ) : (
          <>
            <div className="mb-6 animate-fade-in">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">
                    Room {state.room.code}
                  </p>
                  <h1 className="mt-1 text-balance font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                    {state.room.title}
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-500">
                    {revealed
                      ? `Results revealed${state.room.revealedAt ? ` · ${formatDate(state.room.revealedAt)}` : ""}`
                      : `${state.progress.submitted} of ${state.room.memberCount} people have picked · picks are hidden`}
                  </p>
                </div>
                <StatusPill
                  revealed={revealed}
                  submitted={state.progress.submitted}
                  total={state.room.memberCount}
                />
              </div>

              {!revealed ? (
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-violet-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-[width] duration-500"
                    style={{
                      width: `${
                        (state.progress.submitted / Math.max(1, state.room.memberCount)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span>Could not refresh the room. Showing the last update.</span>
                <Button variant="secondary" size="sm" onClick={() => mutate()}>
                  <RefreshCw className="h-4 w-4" aria-hidden />
                  Retry
                </Button>
              </div>
            ) : null}

            {revealed ? (
              <ResultsView
                state={state}
                shareUrl={shareUrl}
                memberIndex={memberIndex}
                onRestored={handleRestored}
                onDelete={() => openConfirm({ type: "delete" })}
                canDelete={Boolean(you?.isHost)}
              />
            ) : you ? (
              <div className="grid gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
                <div className="space-y-5">
                  {editing || !hasSubmitted ? (
                    <PickerCard
                      state={state}
                      picks={picks}
                      required={required}
                      roleById={roleById}
                      onToggle={toggleRole}
                      onSubmit={submitPicks}
                      submitting={submitting}
                      error={picksError}
                      canCancel={hasSubmitted && editing}
                      onCancel={() => {
                        setPicks(you.rankedRoleIds);
                        setEditing(false);
                        setPicksError(null);
                      }}
                    />
                  ) : (
                    <SubmittedCard
                      state={state}
                      picks={picks}
                      remaining={remaining}
                      onEdit={() => setEditing(true)}
                    />
                  )}
                </div>

                <aside className="space-y-5">
                  <MembersCard
                    state={state}
                    youId={you.memberId}
                    memberIndex={memberIndex}
                    isHost={you.isHost}
                    onRemove={(member) =>
                      openConfirm({ type: "remove", member })
                    }
                  />
                  {you.isHost ? (
                    <HostCard
                      state={state}
                      onForce={() => openConfirm({ type: "force" })}
                      onDelete={() => openConfirm({ type: "delete" })}
                    />
                  ) : (
                    <RestoreKeyCard
                      code={code}
                      title="Host controls"
                      onRestored={handleRestored}
                    />
                  )}
                  <ShareCard shareUrl={shareUrl} seatsOpen={seatsOpen} />
                </aside>
              </div>
            ) : (
              <JoinView
                state={state}
                code={code}
                joinName={joinName}
                setJoinName={setJoinName}
                joining={joining}
                joinError={joinError}
                onJoin={handleJoin}
                shareUrl={shareUrl}
                onRestored={handleRestored}
              />
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => {
          if (!acting) setConfirm(null);
        }}
        onConfirm={executeConfirm}
        confirming={acting}
        danger={confirm?.type === "delete"}
        title={
          confirm?.type === "remove"
            ? `Remove ${confirm.member.name}?`
            : confirm?.type === "force"
              ? "Reveal now?"
              : "Delete this room?"
        }
        description={
          confirm?.type === "remove"
            ? `Their seat and picks will be deleted, and their name will be free for someone else. This cannot be undone.`
            : confirm?.type === "force"
              ? forceDescription(state)
              : "This permanently deletes the room, roles, members, picks, and results. Everyone with the link will lose access. This cannot be undone."
        }
        confirmLabel={
          confirm?.type === "remove"
            ? "Remove member"
            : confirm?.type === "force"
              ? "Reveal roles"
              : "Delete room"
        }
      >
        {actionError ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            {actionError}
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "";
  }
}

function forceDescription(state: RoomState): string {
  const missing = state.room.memberCount - state.progress.submitted;
  if (missing <= 0) {
    return "Everyone has picked. Reveal the final assignment now. This cannot be undone.";
  }
  const people = missing === 1 ? "1 person hasn't" : `${missing} people haven't`;
  return `${people} picked yet. If you reveal now, they will receive a random fallback role. This cannot be undone.`;
}

function StatusPill({
  revealed,
  submitted,
  total,
}: {
  revealed: boolean;
  submitted: number;
  total: number;
}) {
  if (revealed) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-2 text-sm font-bold text-emerald-700">
        <Trophy className="h-4 w-4" aria-hidden />
        Results in
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white px-3.5 py-2 text-sm font-bold text-violet-700">
      <Users className="h-4 w-4" aria-hidden />
      {submitted} / {total} picked
    </span>
  );
}

function Avatar({
  name,
  index,
  className,
}: {
  name: string;
  index: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full text-xs font-bold",
        avatarColor(index),
        className ?? "h-9 w-9",
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

function RankBadge({ rank }: { rank: 1 | 2 | 3 | null }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
        rank === 1
          ? "bg-emerald-100 text-emerald-700"
          : rank === 2
            ? "bg-sky-100 text-sky-700"
            : rank === 3
              ? "bg-violet-100 text-violet-700"
              : "bg-amber-100 text-amber-700",
      )}
    >
      {rankLabel(rank)}
    </span>
  );
}

function PickerCard({
  state,
  picks,
  required,
  roleById,
  onToggle,
  onSubmit,
  submitting,
  error,
  canCancel,
  onCancel,
}: {
  state: RoomState;
  picks: string[];
  required: number;
  roleById: Map<string, RoomState["roles"][number]>;
  onToggle: (roleId: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  canCancel: boolean;
  onCancel: () => void;
}) {
  return (
    <section className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-xl shadow-violet-900/5 backdrop-blur sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Pick your top {required}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Tap roles in order. Your picks stay secret until reveal.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-500">
          <EyeOff className="h-3.5 w-3.5" aria-hidden />
          Hidden
        </span>
      </div>

      <div className="mt-4 space-y-2" aria-live="polite">
        {Array.from({ length: required }, (_, index) => {
          const roleId = picks[index];
          const role = roleId ? roleById.get(roleId) : undefined;
          return (
            <div
              key={index}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2.5",
                role
                  ? "border-violet-200 bg-violet-50/70"
                  : "border-dashed border-slate-200 bg-slate-50/60",
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-black",
                  role
                    ? "bg-violet-600 text-white"
                    : "bg-white text-slate-400 ring-1 ring-slate-200",
                )}
              >
                {RANK_ORDER[index]}
              </span>
              {role ? (
                <>
                  <span className="text-xl" aria-hidden>
                    {role.emoji || "•"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
                    {role.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggle(role.id)}
                    aria-label={`Remove ${role.name}`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </>
              ) : (
                <span className="text-sm text-slate-400">
                  Tap a role below
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {state.roles.map((role) => {
          const index = picks.indexOf(role.id);
          const selected = index >= 0;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => onToggle(role.id)}
              aria-pressed={selected}
              className={cn(
                "group relative flex min-h-[4.25rem] items-start gap-3 rounded-2xl border p-3 text-left transition",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2",
                selected
                  ? "border-violet-300 bg-violet-50 shadow-sm"
                  : "border-slate-200 bg-white hover:border-violet-200 hover:bg-violet-50/40",
              )}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-xl">
                {role.emoji || "•"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">
                  {role.name}
                </span>
                {role.description ? (
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-4 text-slate-500">
                    {role.description}
                  </span>
                ) : null}
              </span>
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-black",
                  selected
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 text-slate-400 group-hover:bg-violet-100 group-hover:text-violet-600",
                )}
              >
                {selected ? index + 1 : <Plus className="h-3.5 w-3.5" aria-hidden />}
              </span>
            </button>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-slate-500">
          {picks.length} of {required} chosen. You can edit until the results are in.
        </p>
        <div className="flex gap-2">
          {canCancel ? (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button
            onClick={onSubmit}
            loading={submitting}
            disabled={picks.length !== required}
            icon={<Check className="h-4 w-4" aria-hidden />}
          >
            Submit picks
          </Button>
        </div>
      </div>
    </section>
  );
}

function SubmittedCard({
  state,
  picks,
  remaining,
  onEdit,
}: {
  state: RoomState;
  picks: string[];
  remaining: number;
  onEdit: () => void;
}) {
  const roleById = new Map(state.roles.map((role) => [role.id, role]));

  return (
    <section className="animate-pop rounded-3xl border border-emerald-200/80 bg-white/90 p-5 shadow-xl shadow-emerald-900/5 backdrop-blur sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Your picks are in
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {remaining <= 0
              ? "That was the last pick — results are on the way."
              : `Waiting for ${remaining} more ${remaining === 1 ? "person" : "people"}. Everyone sees the result at the same time.`}
          </p>
        </div>
        <span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-500 sm:inline-flex">
          Hidden from others
        </span>
      </div>

      <div className="mt-5 space-y-2">
        {picks.map((roleId, index) => {
          const role = roleById.get(roleId);
          if (!role) return null;
          return (
            <div
              key={roleId}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2.5"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-[11px] font-black text-slate-500 ring-1 ring-slate-200">
                {RANK_ORDER[index]}
              </span>
              <span className="text-xl" aria-hidden>
                {role.emoji || "•"}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
                {role.name}
              </span>
              <Check className="h-4 w-4 text-emerald-500" aria-hidden />
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex items-center gap-2 text-xs text-slate-500">
          <Clock className="h-3.5 w-3.5 text-violet-500" aria-hidden />
          {remaining <= 0 ? "Revealing now…" : "This page updates automatically."}
        </p>
        <Button variant="secondary" onClick={onEdit}>
          Edit picks
        </Button>
      </div>
    </section>
  );
}

function MembersCard({
  state,
  youId,
  memberIndex,
  isHost,
  onRemove,
}: {
  state: RoomState;
  youId: string;
  memberIndex: Map<string, number>;
  isHost: boolean;
  onRemove: (member: MemberState) => void;
}) {
  return (
    <section className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-violet-900/5 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
          Who&apos;s in
        </h2>
        <span className="text-xs font-bold text-slate-400">
          {state.members.length} / {state.room.memberCount}
        </span>
      </div>

      <ul className="mt-3 space-y-1">
        {state.members.map((member) => (
          <li
            key={member.id}
            className="flex items-center gap-3 rounded-xl px-1.5 py-2"
          >
            <Avatar
              name={member.name}
              index={memberIndex.get(member.id) ?? 0}
              className="h-9 w-9"
            />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-800">
                {member.name}
                {member.id === youId ? (
                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                    you
                  </span>
                ) : null}
                {member.isHost ? (
                  <Crown
                    className="h-3.5 w-3.5 shrink-0 text-amber-500"
                    aria-label="Host"
                  />
                ) : null}
              </p>
              <p className="text-xs text-slate-400">
                {member.hasSubmitted ? "Picked" : "Waiting"}
              </p>
            </div>
            {member.hasSubmitted ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-500"
                aria-label="Submitted"
              />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-slate-300" aria-label="Waiting" />
            )}
            {isHost && !member.isHost ? (
              <button
                type="button"
                onClick={() => onRemove(member)}
                aria-label={`Remove ${member.name}`}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <UserMinus className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {state.members.length < state.room.memberCount ? (
        <p className="mt-3 rounded-xl bg-violet-50 px-3 py-2 text-xs leading-5 text-violet-800">
          {state.room.memberCount - state.members.length} seat
          {state.room.memberCount - state.members.length === 1 ? "" : "s"} still
          open. Share the link to fill the room.
        </p>
      ) : null}
    </section>
  );
}

function HostCard({
  state,
  onForce,
  onDelete,
}: {
  state: RoomState;
  onForce: () => void;
  onDelete: () => void;
}) {
  const full = state.members.length === state.room.memberCount;
  const missing = state.room.memberCount - state.progress.submitted;

  return (
    <section className="rounded-3xl border border-amber-200/80 bg-amber-50/70 p-5">
      <div className="flex items-center gap-2">
        <Crown className="h-4 w-4 text-amber-600" aria-hidden />
        <h2 className="font-display text-lg font-bold tracking-tight text-amber-950">
          Host controls
        </h2>
      </div>
      <p className="mt-1 text-xs leading-5 text-amber-800/80">
        You can&apos;t choose assignments. You can manage who is in the room and
        start the reveal.
      </p>

      <div className="mt-3 space-y-2">
        <Button
          variant="secondary"
          className="w-full"
          onClick={onForce}
          disabled={!full}
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          Force reveal
        </Button>
        {!full ? (
          <p className="text-[11px] leading-4 text-amber-800/80">
            All seats must be claimed first ({state.members.length} of{" "}
            {state.room.memberCount}).
          </p>
        ) : missing > 0 ? (
          <p className="text-[11px] leading-4 text-amber-800/80">
            {missing} {missing === 1 ? "person hasn't" : "people haven't"} picked.
            They&apos;ll get random fallback roles.
          </p>
        ) : null}

        <Button
          variant="ghost"
          className="w-full text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete room
        </Button>
      </div>
    </section>
  );
}

function ShareCard({
  shareUrl,
  seatsOpen,
}: {
  shareUrl: string;
  seatsOpen: number;
}) {
  return (
    <section className="rounded-3xl border border-white/80 bg-white/80 p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Link2 className="h-4 w-4 text-violet-500" aria-hidden />
        <h2 className="text-sm font-bold text-slate-800">Invite the group</h2>
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        {seatsOpen > 0
          ? `${seatsOpen} seat${seatsOpen === 1 ? "" : "s"} still open. Anyone with the link can claim one.`
          : "The room is full. Everyone with the link can still watch for results."}
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600">
          {shareUrl}
        </span>
        <CopyButton value={shareUrl} compact />
      </div>
    </section>
  );
}

function RestoreKeyCard({
  code,
  title = "Restore your seat",
  onRestored,
}: {
  code: string;
  title?: string;
  onRestored: (state: RoomState) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    const candidate = value.trim();
    if (!candidate) {
      setError("Paste the key you saved when you created the room.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const next = await apiFetch<RoomState>(`/api/rooms/${code}`, {
        token: candidate,
      });
      if (!next.you) {
        setError("That key does not belong to a seat in this room.");
        return;
      }
      saveToken(code, candidate);
      setOpen(false);
      setValue("");
      onRestored(next);
    } catch (caught) {
      setError(
        caught instanceof ClientApiError
          ? caught.message
          : "Could not check that key.",
      );
    } finally {
      setChecking(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/50 px-4 py-3 text-sm font-semibold text-slate-500 transition hover:border-violet-300 hover:bg-white hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
      >
        <KeyRound className="h-4 w-4" aria-hidden />
        Have a key? Restore your seat
      </button>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800">{title}</h2>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          aria-label="Close"
          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        Paste the host key or a saved member key for this room.
      </p>
      <div className="mt-2">
        <FieldLabel htmlFor={`restore-${code}`}>Key</FieldLabel>
        <Input
          id={`restore-${code}`}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="Paste key…"
          autoComplete="off"
          spellCheck={false}
          className="font-mono text-xs"
        />
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : null}
      <Button
        size="sm"
        className="mt-3 w-full"
        onClick={restore}
        loading={checking}
      >
        Use key
      </Button>
    </section>
  );
}

function JoinView({
  state,
  code,
  joinName,
  setJoinName,
  joining,
  joinError,
  onJoin,
  onRestored,
}: {
  state: RoomState;
  code: string;
  joinName: string;
  setJoinName: (value: string) => void;
  joining: boolean;
  joinError: string | null;
  onJoin: (event: FormEvent) => void;
  shareUrl: string;
  onRestored: (state: RoomState) => void;
}) {
  const full = state.members.length >= state.room.memberCount;

  return (
    <div className="grid gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.7fr)]">
      <section className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-xl shadow-violet-900/5 backdrop-blur sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-xs font-bold text-violet-700">
          <Users className="h-3.5 w-3.5" aria-hidden />
          {state.members.length} of {state.room.memberCount} seats claimed
        </span>

        {full ? (
          <>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
              This room is full
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              All {state.room.memberCount} seats are claimed. Ask the host to
              remove a seat if someone dropped out, or restore your key if you
              already joined.
            </p>
            <div className="mt-5">
              <RestoreKeyCard code={code} onRestored={onRestored} />
            </div>
          </>
        ) : (
          <>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
              Join the room
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              No account needed. Pick a name your group will recognise, then
              rank your top {Math.min(3, state.roles.length)} roles.
            </p>

            <form onSubmit={onJoin} className="mt-5">
              <FieldLabel htmlFor="join-name" hint="1–30 characters">
                Your display name
              </FieldLabel>
              <Input
                id="join-name"
                value={joinName}
                onChange={(event) => setJoinName(event.target.value)}
                placeholder="Your name"
                maxLength={30}
                autoFocus
                autoComplete="nickname"
              />
              {joinError ? (
                <p
                  role="alert"
                  className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700"
                >
                  {joinError}
                </p>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="mt-4 w-full"
                loading={joining}
                icon={<ArrowRight className="h-4 w-4" aria-hidden />}
              >
                Claim a seat
              </Button>
            </form>

            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
              <LockKeyhole className="h-3.5 w-3.5" aria-hidden />
              Your seat is saved in this browser.
            </p>
          </>
        )}
      </section>

      <aside className="space-y-5">
        <section className="rounded-3xl border border-white/80 bg-white/80 p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
            The roles
          </h2>
          <ul className="mt-3 space-y-2">
            {state.roles.map((role) => (
              <li key={role.id} className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-base">
                  {role.emoji || "•"}
                </span>
                <span className="min-w-0 truncate text-sm font-medium text-slate-700">
                  {role.name}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {!full ? (
          <RestoreKeyCard code={code} onRestored={onRestored} />
        ) : null}
      </aside>
    </div>
  );
}

function ResultsView({
  state,
  shareUrl,
  memberIndex,
  onRestored,
  onDelete,
  canDelete,
}: {
  state: RoomState;
  shareUrl: string;
  memberIndex: Map<string, number>;
  onRestored: (state: RoomState) => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  const results = state.results ?? [];
  const you = state.you;
  const yourResult = you
    ? results.find((result) => result.memberId === you.memberId)
    : undefined;

  const summary = [
    `RoleCall — ${state.room.title}`,
    ...results.map(
      (result) =>
        `${result.memberName}: ${result.roleEmoji ?? ""} ${result.roleName} (${rankLabel(result.awardedRank)})`.trim(),
    ),
  ].join("\n");

  return (
    <div className="animate-fade-up space-y-5">
      {yourResult ? (
        <YourRoleHero result={yourResult} />
      ) : (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-700 via-indigo-700 to-violet-800 p-6 text-white shadow-xl shadow-violet-900/20 sm:p-8">
          <div
            aria-hidden
            className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-2xl"
          />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-violet-100 ring-1 ring-white/20">
              <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden />
              Results are in
            </span>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {state.room.title}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-violet-100">
              Everyone&apos;s role is below. You&apos;re viewing as a guest; the
              results are locked.
            </p>
          </div>
        </section>
      )}

      <div className="grid gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(19rem,0.7fr)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-3xl border border-white/80 bg-white/90 shadow-lg shadow-violet-900/5 backdrop-blur">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                Full assignment
              </h2>
              <CopyButton value={summary} label="Copy summary" />
            </div>
            <ul className="divide-y divide-slate-100">
              {results.map((result) => {
                const isYou = result.memberId === you?.memberId;
                return (
                  <li
                    key={result.memberId}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3.5 sm:px-5",
                      isYou && "bg-violet-50/70",
                    )}
                  >
                    <Avatar
                      name={result.memberName}
                      index={memberIndex.get(result.memberId) ?? 0}
                      className="h-9 w-9"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-800">
                        {result.memberName}
                        {isYou ? (
                          <span className="rounded bg-violet-200 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-800">
                            you
                          </span>
                        ) : null}
                      </p>
                      {result.roleDescription ? (
                        <p className="truncate text-xs text-slate-400">
                          {result.roleDescription}
                        </p>
                      ) : null}
                    </div>
                    <span className="hidden text-slate-300 sm:block" aria-hidden>
                      <ArrowRight className="h-4 w-4" />
                    </span>
                    <div className="flex max-w-[52%] items-center gap-2">
                      <span className="text-xl" aria-hidden>
                        {result.roleEmoji || "•"}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {result.roleName}
                      </span>
                    </div>
                    <RankBadge rank={result.awardedRank} />
                  </li>
                );
              })}
            </ul>
          </section>

          <FairnessCard state={state} shareUrl={shareUrl} />
        </div>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                Who was in
              </h2>
              <span className="text-xs font-bold text-slate-400">
                {state.members.length}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {state.members.map((member) => (
                <li key={member.id} className="flex items-center gap-2.5">
                  <Avatar
                    name={member.name}
                    index={memberIndex.get(member.id) ?? 0}
                    className="h-8 w-8"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
                    {member.name}
                  </span>
                  {member.isHost ? (
                    <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Host" />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          {!you ? (
            <RestoreKeyCard code={state.room.code} onRestored={onRestored} />
          ) : null}

          {canDelete ? (
            <section className="rounded-3xl border border-rose-200/70 bg-rose-50/70 p-5">
              <h2 className="text-sm font-bold text-rose-900">Host controls</h2>
              <p className="mt-1 text-xs leading-5 text-rose-800/80">
                Deleting the room removes the results and frees the code.
              </p>
              <Button
                variant="ghost"
                className="mt-2 w-full text-rose-600 hover:bg-rose-100 hover:text-rose-700"
                onClick={onDelete}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Delete room
              </Button>
            </section>
          ) : null}

          <section className="rounded-3xl border border-white/80 bg-white/80 p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-violet-500" aria-hidden />
              <h2 className="text-sm font-bold text-slate-800">Share the result</h2>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600">
                {shareUrl}
              </span>
              <CopyButton value={shareUrl} compact />
            </div>
            <Link
              href="/new"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:text-violet-900"
            >
              Start another room
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function YourRoleHero({ result }: { result: ResultState }) {
  const fallback = result.method === "fallback";
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-700 via-indigo-700 to-violet-800 p-6 text-white shadow-xl shadow-violet-900/20 sm:p-8">
      <div
        aria-hidden
        className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl"
      />
      <div
        aria-hidden
        className="absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-white/10 blur-3xl"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="grid h-20 w-20 shrink-0 place-items-center rounded-3xl bg-white/15 text-4xl ring-1 ring-white/20 backdrop-blur">
          {result.roleEmoji || "⭐"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-200">
            Your role
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            {result.roleName}
          </h2>
          <p className="mt-1.5 text-sm text-violet-100">
            {fallback
              ? "The roles you ranked were already taken, so you received a remaining role at random."
              : `You got your ${rankLabel(result.awardedRank).replace(" choice", "")} choice.`}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-xs font-bold sm:self-center",
            fallback
              ? "bg-amber-300/90 text-amber-950"
              : "bg-emerald-300/90 text-emerald-950",
          )}
        >
          {fallback ? (
            <Dices className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Check className="h-3.5 w-3.5" aria-hidden />
          )}
          {rankLabel(result.awardedRank)}
        </span>
      </div>
    </section>
  );
}

function FairnessCard({
  state,
  shareUrl,
}: {
  state: RoomState;
  shareUrl: string;
}) {
  return (
    <section className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Dices className="h-4 w-4 text-violet-500" aria-hidden />
        <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
          How this was decided
        </h2>
      </div>
      <p className="mt-1.5 text-sm leading-6 text-slate-600">
        Strict priority rounds: all 1st choices, then 2nd, then 3rd. Contested
        roles were settled by a seeded random draw. Same picks and seed always
        produce this exact result.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Algorithm
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-slate-800">
            v{state.room.algorithmVersion ?? "1.0"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Seed
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-800">
              {state.room.seed}
            </code>
            <CopyButton value={state.room.seed ?? ""} compact />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
        <Link
          href="/how-it-works"
          className="inline-flex items-center gap-1.5 font-bold text-violet-700 hover:text-violet-900"
        >
          Read the algorithm
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
        <span className="text-slate-300">·</span>
        <span className="text-slate-500">Picks were hidden until this reveal.</span>
      </div>
      <div className="sr-only">{shareUrl}</div>
    </section>
  );
}

function SkeletonView() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading room">
      <div className="h-4 w-24 animate-pulse rounded bg-violet-100" />
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-violet-100" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="h-96 animate-pulse rounded-3xl bg-white/70" />
        <div className="h-64 animate-pulse rounded-3xl bg-white/70" />
      </div>
    </div>
  );
}

function RoomNotFound() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-5 py-16 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-3xl bg-violet-100 text-violet-600">
        <X className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-slate-950">
        Room not found
      </h1>
      <p className="mt-2 text-slate-600">
        This room may have been deleted, or the code is wrong. Double-check the
        link with whoever invited you.
      </p>
      <div className="mt-6 flex gap-2">
        <Link href="/">
          <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" aria-hidden />}>
            Home
          </Button>
        </Link>
        <Link href="/new">
          <Button icon={<Plus className="h-4 w-4" aria-hidden />}>
            New room
          </Button>
        </Link>
      </div>
    </div>
  );
}
