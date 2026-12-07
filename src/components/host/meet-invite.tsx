"use client";

import Image from "next/image";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sanitizeMeetUrl } from "@/lib/constants";

export interface MeetInviteProps {
  quizTitle: string;
  code: string;
  /** Optional Google Meet link appended on its own line (SPEC §11.9). */
  meetUrl?: string;
}

export function inviteText(quizTitle: string, joinUrl: string, code: string, meetUrl?: string): string {
  const lines = [`🎯 Quiz Tomb — ${quizTitle}`, `Join: ${joinUrl}`, `Code: ${code}`];
  const meet = sanitizeMeetUrl(meetUrl);
  if (meet) lines.push(meet);
  return lines.join("\n");
}

// `window.location.origin` only exists in the browser. `useSyncExternalStore`
// lets the server snapshot stay empty (matching the HTML Next.js renders) and
// swaps in the real origin after hydration — no mismatch, no setState-in-effect.
const subscribeToOrigin = () => () => {};
const getBrowserOrigin = () => window.location.origin;
const getServerOrigin = () => "";

/** Invite card: copy-to-clipboard text plus a QR of the join URL (SPEC §11.9 / §13 contract). */
export function MeetInvite({ quizTitle, code, meetUrl }: MeetInviteProps) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(subscribeToOrigin, getBrowserOrigin, getServerOrigin);
  const joinUrl = `${origin}/play/${code}`;
  const shareableMeetUrl = sanitizeMeetUrl(meetUrl);
  const text = useMemo(
    () => inviteText(quizTitle, joinUrl, code, shareableMeetUrl),
    [quizTitle, joinUrl, code, shareableMeetUrl],
  );
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(joinUrl)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="surface rounded-card p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Invite</p>
          <p className="mono-code mt-2 truncate text-sm text-flux-400">{joinUrl}</p>
          {shareableMeetUrl ? (
            <p className="mt-1 truncate text-xs text-mist-400/80">{shareableMeetUrl}</p>
          ) : null}
          <Button variant="secondary" size="sm" onClick={copy} className="mt-3">
            {copied ? <Check className="h-4 w-4 text-flux-400" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy invite"}
          </Button>
        </div>
        <Image
          src={qrSrc}
          width={112}
          height={112}
          alt={`QR code to join room ${code}`}
          className="h-28 w-28 shrink-0 rounded-xl border border-mist-100/10 bg-white p-1.5"
        />
      </div>
    </div>
  );
}