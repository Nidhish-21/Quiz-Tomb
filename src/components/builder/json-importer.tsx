"use client";

import { useMemo, useState } from "react";
import { FileJson, Import } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { importedQuestionsSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";

export interface JsonImporterProps {
  onImport: (json: string, mode: "append" | "replace") => Promise<{ ok: boolean; error?: string }>;
  busy?: boolean;
}

const SAMPLE = `[
  {
    "prompt": "How many players are on the mat per team?",
    "options": ["5", "6", "7", "8"],
    "correctIndex": 2,
    "explanation": "Seven players per side.",
    "timerSeconds": 20,
    "pointsMultiplier": 1
  }
]`;

export function JsonImporter({ onImport, busy }: JsonImporterProps) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const preview = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed) return { valid: false, count: 0, message: "" as string | null };
    try {
      const raw = JSON.parse(trimmed);
      const parsed = importedQuestionsSchema.safeParse(raw);
      if (parsed.success) return { valid: true, count: parsed.data.length, message: null as string | null };
      return { valid: false, count: 0, message: parsed.error.issues[0]?.message ?? "Invalid questions" };
    } catch {
      return { valid: false, count: 0, message: "Not valid JSON" };
    }
  }, [text]);

  async function submit() {
    setWorking(true);
    setError(null);
    const result = await onImport(text, mode);
    setWorking(false);
    if (result.ok) {
      setText("");
      return;
    }
    setError(result.error ?? "Import failed.");
  }

  return (
    <div className="surface rounded-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-mist-100">
          <FileJson className="h-4 w-4 text-flux-400" />
          Import questions
        </h3>
        <div className="inline-flex rounded-full border border-mist-100/15 bg-arena-950/60 p-0.5">
          {(["append", "replace"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                mode === value ? "bg-gradient-flux text-white shadow-glow-flux" : "text-mist-400 hover:text-mist-100",
              )}
            >
              {value === "append" ? "Append" : "Replace all"}
            </button>
          ))}
        </div>
      </div>

      <Textarea
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        placeholder={SAMPLE}
        className="mono-code mt-3 min-h-32 text-xs"
      />

      <div className="mt-2 flex items-center justify-between gap-3">
        <p
          className={cn(
            "text-xs",
            !text.trim() ? "text-mist-400" : preview.valid ? "text-flux-400" : "text-coral-500",
          )}
        >
          {!text.trim()
            ? "Paste a JSON array of questions."
            : preview.valid
              ? `${preview.count} question${preview.count === 1 ? "" : "s"} ready`
              : preview.message}
        </p>
        <Button
          size="sm"
          onClick={() => void submit()}
          disabled={!preview.valid || busy || working}
          loading={busy || working}
        >
          <Import className="h-3.5 w-3.5" />
          Import
        </Button>
      </div>

      {mode === "replace" ? (
        <p className="mt-2 text-xs text-saffron-500">
          Replace deletes all existing questions in this quiz.
        </p>
      ) : null}
      {error ? <p className="mt-2 text-xs text-coral-500">{error}</p> : null}
    </div>
  );
}