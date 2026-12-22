"use client";

import { Button } from "@/components/ui/button";
import { useServerText } from "@/components/i18n/server-text";
import { useSessionStrings } from "@/components/i18n/session";
import { readTurnError } from "@/components/turn-error.ts";

/** A failed turn at the end of the transcript: what kind of failure it was,
 *  then the provider's own words. `refusalLabel`: a classifier refusal's
 *  category (components/session-core.ts). */
export function TurnErrorBar({ message, refusalLabel, onRetry }: { message: string; refusalLabel?: string; onRetry?: () => void }) {
	const t = useSessionStrings();
	const said = useServerText();
	const reading = readTurnError(message);
	const detail = reading.kind === "busy" ? "" : [refusalLabel && `[${refusalLabel}]`, said(reading.message), reading.status !== null && `(${reading.status})`].filter(Boolean).join(" ");
	return (
		<div role="alert" data-testid="turn-error" data-error-kind={reading.kind} className="flex items-start justify-between gap-3 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
			<div className="min-w-0">
				<p className="font-medium">{t.turnError[reading.kind]}</p>
				{detail && <p className="mt-0.5 break-words text-xs text-muted-foreground">{detail}</p>}
			</div>
			{onRetry && (
				<Button variant="outline" size="xs" data-testid="retry-failed-turn" onClick={onRetry}>
					{t.retry}
				</Button>
			)}
		</div>
	);
}
