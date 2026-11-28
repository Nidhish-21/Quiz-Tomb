"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_NAME } from "@/lib/constants";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/room-code";
import { cn } from "@/lib/utils";

/** Minimal centred card for joining with a 6-digit room code (SPEC §11.5). */
export function EnterCode() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ready = isValidRoomCode(value);

  function submit() {
    const code = normalizeRoomCode(value);
    if (!isValidRoomCode(code)) {
      setError("Enter the 6-digit code from the host.");
      return;
    }
    setError(null);
    router.push(`/play/${code}`);
  }

  return (
    <div className="surface w-full max-w-sm p-6 text-center">
      <h1 className="font-display text-2xl font-semibold">Join a room</h1>
      <p className="mt-2 text-sm text-mist-400">
        Type the 6-digit code the host shared in {SITE_NAME}.
      </p>

      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="room-code" className="sr-only">
          Room code
        </label>
        <input
          id="room-code"
          ref={inputRef}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={6}
          autoFocus
          value={value}
          onChange={(event) => {
            setValue(normalizeRoomCode(event.target.value).slice(0, 6));
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          className={cn(
            "mono-code w-full rounded-2xl border bg-arena-950/70 py-4 text-center text-3xl tracking-[0.4em] text-mist-100",
            "placeholder:text-mist-400/40 focus:outline-none",
            error ? "border-coral-500/70" : "border-mist-100/15 focus:border-lime-400/70",
          )}
          placeholder="000000"
        />

        {error ? <p className="mt-2 text-xs text-coral-500">{error}</p> : null}

        <Button type="submit" size="lg" className="mt-4 w-full" disabled={!ready}>
          Continue
        </Button>
      </form>

      <p className="mt-6 inline-flex items-center gap-2 text-xs text-mist-400">
        <QrCode className="h-4 w-4" />
        Scan the QR on the host screen to jump straight in.
      </p>
    </div>
  );
}