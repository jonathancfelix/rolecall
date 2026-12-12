"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export function joinCodeFromInput(value: string): string {
  const parts = value
    .trim()
    .toUpperCase()
    .split(/[/?#\s]+/)
    .filter(Boolean);
  const last = parts[parts.length - 1] ?? "";
  return last.replace(/[^0-9A-Z]/g, "").slice(0, 8);
}

export function JoinCodeForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const code = joinCodeFromInput(value);
    if (!CODE_PATTERN.test(code)) {
      setError("Enter the 8-character code from the invite link.");
      return;
    }
    setError(null);
    router.push(`/r/${code}`);
  }

  return (
    <form onSubmit={onSubmit} className={compact ? "mt-4" : "mt-7"}>
      <label
        htmlFor="join-code"
        className="mb-1.5 block text-sm font-semibold text-slate-600"
      >
        Have a room code?
      </label>
      <div className="flex gap-2">
        <Input
          id="join-code"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError(null);
          }}
          placeholder="7KQ2M9AB"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "join-code-error" : undefined}
          className="font-mono uppercase tracking-[0.2em] placeholder:tracking-[0.2em]"
        />
        <Button type="submit" variant="secondary" className="shrink-0">
          Join
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      {error ? (
        <p id="join-code-error" className="mt-1.5 text-sm font-medium text-rose-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
