"use client";

import { useState } from "react";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LIMITS, CATEGORY_LABELS } from "@/lib/constants";
import type { SportCategory } from "@/lib/types";

export interface JoinFormProps {
  quizTitle: string;
  category: SportCategory;
  code: string;
  loading: boolean;
  error?: string | null;
  onJoin: (name: string) => void;
  /** Seeded from the signed-in Google profile, still editable. */
  defaultName?: string;
  /** Google account the player signed in with. */
  accountEmail?: string | null;
}

export function JoinForm({
  quizTitle,
  category,
  code,
  loading,
  error,
  onJoin,
  defaultName,
  accountEmail,
}: JoinFormProps) {
  const [name, setName] = useState(defaultName ?? "");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() && !loading) onJoin(name.trim());
      }}
      className="surface w-full max-w-md p-6"
    >
      <div className="flex items-center gap-2 text-xs text-mist-400">
        <ScanLine className="h-4 w-4 text-flux-400" />
        <span>{CATEGORY_LABELS[category]}</span>
        <span className="mono-code ml-auto rounded-lg bg-arena-950/70 px-2 py-1 text-flux-400">
          {code}
        </span>
      </div>

      <h1 className="font-display mt-4 text-2xl leading-tight font-semibold text-balance">{quizTitle}</h1>
      <p className="mt-2 text-sm text-mist-400">
        Confirm the name your teammates will see — you can change it before joining.
      </p>

      {accountEmail ? (
        <p className="mt-3 text-xs text-mist-400">
          Signed in as <span className="text-mist-100">{accountEmail}</span>
        </p>
      ) : null}

      <div className="mt-6">
        <label htmlFor="player-name" className="sr-only">
          Your display name
        </label>
        <Input
          id="player-name"
          autoFocus
          autoComplete="off"
          enterKeyHint="go"
          maxLength={LIMITS.maxName}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          error={error}
          aria-invalid={error ? true : undefined}
          className="text-center text-lg"
        />
      </div>

      <Button type="submit" size="lg" className="mt-4 w-full" loading={loading} disabled={!name.trim()}>
        Let&apos;s play
      </Button>

      <p className="mt-4 text-center text-xs text-mist-400">
        Up to {LIMITS.maxParticipants} players · answers are scored on the server
      </p>
    </form>
  );
}