"use client";

import { useEffect, useRef, useState } from "react";
import { FileTextIcon } from "lucide-react";
import { pdfLabel } from "@/src/core";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/hint";
import { MenuShell } from "@/components/menu-shell";
import { useInteractionLayers } from "@/components/interaction-layers";
import { blurAfterPointerClick } from "@/components/focus-hygiene";
import type { PdfReaderApi } from "./pdf-reader-context";
import { usePdfReaderStrings } from "@/components/i18n/pdf-reader";

/** The top bar's Files chip (owner design 2026-12-11): the PDFs this session
 *  refers to; a click opens one in the reader beside the lesson. Hidden
 *  while the session refers to none. */
export function PdfFilesButton({ api }: { api: PdfReaderApi }) {
	const t = usePdfReaderStrings();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	const interactions = useInteractionLayers();
	// A press outside the menu closes it, as the app's other menus do. An
	// open menu is the foreground popup, so left open it made the lesson's
	// question dock ignore Submit (2026-12-17).
	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			const menu = document.querySelector<HTMLElement>('[data-testid="pdf-files-menu"]');
			if (!interactions.isElementEligible(menu)) return;
			const target = event.target as Node;
			if (menu?.contains(target) || buttonRef.current?.contains(target)) return;
			setOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [open, interactions]);
	if (api.pdfs.length === 0) return null;
	return (
		<>
			<Hint label={open ? t.filesClose : t.filesOpen} side="bottom">
				<button
					ref={buttonRef}
					type="button"
					data-testid="pdf-files-chip"
					aria-expanded={open}
					aria-haspopup="menu"
					onClick={(event) => {
						blurAfterPointerClick(event);
						setOpen((value) => !value);
					}}
					className={cn(
						"lh-no-drag flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium uppercase tracking-wide transition-colors",
						open || api.current
							? "border-border bg-accent text-foreground"
							: "border-border/80 text-muted-foreground hover:border-border hover:text-foreground",
					)}
				>
					<FileTextIcon className="size-3.5 text-primary" aria-hidden />
					{t.files}
				</button>
			</Hint>
			{open && (
				<MenuShell testid="pdf-files-menu" anchorRef={buttonRef} preferredSide="down" align="right"
					menuClass="w-72 rounded-xl border bg-popover p-1 text-sm shadow-xl"
					onClose={() => { setOpen(false); return "closed"; }}>
					<div role="menu" aria-label={t.filesMenu} className="flex flex-col">
						{api.pdfs.map((path) => (
							<button key={path} type="button" role="menuitem" data-testid="pdf-files-item" title={path}
								onClick={() => { setOpen(false); api.open(path); }}
								className={cn("flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
									api.current?.path === path && "font-medium")}>
								<FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
								<span className="min-w-0 truncate">{pdfLabel(path)}</span>
							</button>
						))}
					</div>
				</MenuShell>
			)}
		</>
	);
}
