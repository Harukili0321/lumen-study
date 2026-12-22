"use client";

import Link from "next/link";
import { TopBar } from "@/components/top-bar";
import { useAppChromeStrings } from "@/components/i18n/app-chrome";

/** An address with nothing behind it, such as a deleted session. Next's own
 *  page is English and recolors the whole window from the system's light or
 *  dark, whatever the app's theme. */
export function PageNotFound() {
	const t = useAppChromeStrings();
	return (
		<div className="flex h-dvh min-w-0 flex-col">
			<TopBar />
			<div className="px-5 py-4 text-sm text-muted-foreground">
				<p>{t.pageNotFound}</p>
				<Link href="/" className="mt-3 inline-block underline">{t.backToHome}</Link>
			</div>
		</div>
	);
}
