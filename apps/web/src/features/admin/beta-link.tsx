"use client";
import { useState } from "react";
import { w } from "@tartan/i18n/web";
import { Button } from "@/components/ui/button";
export function BetaLink({ url, label = w.admin.testers.copy }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  return (
    <div>
      <Button
        variant="secondary"
        className="whitespace-normal"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setFallback(false);
          } catch {
            setCopied(false);
            setFallback(true);
          }
        }}
      >
        <span role="status">{copied ? w.admin.testers.copied : label}</span>
      </Button>
      {fallback && (
        <input
          className="block min-h-11 w-full rounded-button border border-card-line px-3"
          aria-label={label}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
