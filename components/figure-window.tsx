"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { FloatWindow } from "@/components/float-window";
import { VisualWindowBody } from "@/components/artifacts/visual-card";
import { DemoWindowBody } from "@/components/artifacts/demo-card";
import { ImageWindowBody } from "@/components/artifacts/image-card";
import { DiagramWindowBody } from "@/components/md-blocks";
import { DrawingWindowBody } from "@/components/artifacts/drawing-window";
import {
	FIGURE_WINDOW_ICONS,
	FIGURE_WINDOW_TAGS,
	type FigureWindowApi,
	type FigureWindowBodyProps,
	type FigureWindowSlots,
} from "@/components/figure-window-context";
import {
	FIGURE_WINDOW_FRAME_KEY,
	defaultFigureWindowFrame,
	steppedItem,
	type FigureWindowItem,
} from "@/components/figure-window-items";
import { useFigureStrings } from "@/components/i18n/figures";

/**
 * THE FIGURE WINDOW (owner, 2026-12-11; figure-window-items.ts explains the
 * feature): one floating window over the session, showing one figure, demo,
 * image or diagram at a time while the lesson stays readable beside it.
 * Drag the title bar to move it, any edge or corner to resize it; the frame
 * is remembered on this device. ‹ › step through the lesson's items in
 * transcript order; × (or Esc inside it) closes it.
 *
 * A figure or demo still being made shows as its 「正在画」 drawing until
 * the finished result replaces it (artifacts/drawing-window.tsx).
 *
 * Rendered as session content: the session's full-screen views and app
 * dialogs cover it without closing it. The frame, the title bar and Esc are
 * the shared shell's (float-window.tsx).
 */

/** The window, while it shows an item. `areaRef` is the session area: the
 *  first frame sits at its top right. */
export function FigureWindow({ api, areaRef }: { api: FigureWindowApi; areaRef: RefObject<HTMLElement | null> }) {
	if (!api.current) return null;
	return <FigureWindowShell api={api} item={api.current} areaRef={areaRef} />;
}

function FigureWindowShell({ api, item, areaRef }: { api: FigureWindowApi; item: FigureWindowItem; areaRef: RefObject<HTMLElement | null> }) {
	const t = useFigureStrings();

	// The content area's size: the bodies fit their content to it.
	const [stage, setStage] = useState({ w: 0, h: 0 });
	const observerRef = useRef<ResizeObserver | null>(null);
	const stageRef = useCallback((element: HTMLDivElement | null) => {
		observerRef.current?.disconnect();
		observerRef.current = null;
		if (!element) return;
		const measure = () => setStage((prev) => {
			const next = { w: element.clientWidth, h: element.clientHeight };
			return prev.w === next.w && prev.h === next.h ? prev : next;
		});
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		observerRef.current = observer;
	}, []);
	useEffect(() => () => observerRef.current?.disconnect(), []);

	const index = api.items.findIndex((other) => other.key === item.key);
	const previous = steppedItem(api.items, item.key, -1);
	const next = steppedItem(api.items, item.key, 1);
	const Icon = FIGURE_WINDOW_ICONS[item.kind];
	const tag = item.kind === "drawing" && item.error !== undefined ? t.drawingFailedTag
		: item.kind === "drawing" && item.ready ? t.drawingReadyTag
		: (t.tags ?? FIGURE_WINDOW_TAGS)[item.kind];

	// The title bar belongs to the window, not to the item: stepping to
	// another item keeps it (and the focused ‹ › button) in place. Each
	// item's own buttons are portaled into its slot.
	const [controlsHost, setControlsHost] = useState<HTMLDivElement | null>(null);
	const layout = (slots: FigureWindowSlots) => (
		<>
			{controlsHost && slots.controls ? createPortal(slots.controls, controlsHost) : null}
			{slots.notice ? <div className="shrink-0 px-2">{slots.notice}</div> : null}
			<div ref={stageRef} className="relative min-h-0 flex-1" data-testid="figure-window-body">
				<div className="absolute inset-0">{slots.body}</div>
			</div>
		</>
	);

	return (
		<FloatWindow
			testId="figure-window"
			label={t.figureWindow(item.name)}
			attributes={{ "data-item-kind": item.kind }}
			// group/md: the diagram's copy button shows while the pointer is over the window.
			className="group/md"
			frameKey={FIGURE_WINDOW_FRAME_KEY}
			defaultFrame={(viewport) => {
				const area = areaRef.current?.getBoundingClientRect();
				return defaultFigureWindowFrame({ top: area?.top ?? 60, right: area?.right ?? viewport.width }, viewport);
			}}
			onClose={api.close}
			closeLabel={t.closeFigureWindow}
			closeTitle={t.closeEsc}
			heading={<>
				<Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
				{tag && <span className="shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">{tag}</span>}
				<span className="min-w-0 flex-1 truncate text-sm font-medium" title={item.name} data-testid="figure-window-name">{item.name}</span>
			</>}
			stepper={{
				key: item.key, index, total: api.items.length,
				previous: previous ? () => api.show(previous) : null,
				next: next ? () => api.show(next) : null,
				previousLabel: t.previousFigure, previousTitle: t.previous, nextLabel: t.nextFigure, nextTitle: t.next,
			}}
			controlsRef={setControlsHost}
		>
			<FigureWindowBody key={item.key} item={item} stage={stage} layout={layout} />
		</FloatWindow>
	);
}

function FigureWindowBody({ item, stage, layout }: FigureWindowBodyProps<FigureWindowItem>) {
	switch (item.kind) {
		case "figure": return <VisualWindowBody item={item} stage={stage} layout={layout} />;
		case "demo": return <DemoWindowBody item={item} stage={stage} layout={layout} />;
		case "image": return <ImageWindowBody item={item} stage={stage} layout={layout} />;
		case "diagram": return <DiagramWindowBody item={item} stage={stage} layout={layout} />;
		case "drawing": return <DrawingWindowBody item={item} stage={stage} layout={layout} />;
	}
}
