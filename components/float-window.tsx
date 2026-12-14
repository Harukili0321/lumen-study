"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { useOptionalInteractionLayers } from "@/components/interaction-layers";
import { floatViewport, type FloatViewport } from "@/components/float-viewport";
import {
	fitFigureWindowFrame,
	parseFigureWindowFrame,
	resizeFigureWindow,
	type FigureWindowFrame,
	type FigureWindowResizeEdge,
} from "@/components/figure-window-items";

/**
 * A FLOATING WINDOW over the session: the shell the figure window
 * (figure-window.tsx) and the question window (question-window.tsx) share.
 * Drag the title bar to move it, any edge or corner to resize it; the frame
 * is remembered on this device under `frameKey`. ‹ › step through the
 * owner's items; × (or Esc inside it) closes it.
 *
 * Two can be open at once. The one opened, clicked or focused last is in
 * front (owner, 2026-12-15: "点图窗口时把它提到前面"). FloatWindowLayer keeps
 * that order among the windows only: to the rest of the page they stay one
 * layer.
 *
 * Test ids derive from `testId`: the window itself, `-titlebar`, `-previous`,
 * `-position`, `-next`, `-controls`, `-close`.
 */

/** The title bar's icon buttons. */
export const FLOAT_WINDOW_BUTTON = "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40";

const RESIZE_HANDLES: { edge: FigureWindowResizeEdge; className: string }[] = [
	{ edge: "n", className: "inset-x-3 top-0 h-1.5 cursor-ns-resize" },
	{ edge: "s", className: "inset-x-3 bottom-0 h-1.5 cursor-ns-resize" },
	{ edge: "w", className: "inset-y-3 left-0 w-1.5 cursor-ew-resize" },
	{ edge: "e", className: "inset-y-3 right-0 w-1.5 cursor-ew-resize" },
	{ edge: "nw", className: "left-0 top-0 size-3 cursor-nwse-resize" },
	{ edge: "ne", className: "right-0 top-0 size-3 cursor-nesw-resize" },
	{ edge: "sw", className: "bottom-0 left-0 size-3 cursor-nesw-resize" },
	{ edge: "se", className: "bottom-0 right-0 size-3 cursor-nwse-resize" },
];

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// ─── Which window is in front ───────────────────────────────────────────────

const BASE_Z_INDEX = 50;
let frontWindow: string | null = null;
const frontListeners = new Set<() => void>();
function raiseWindow(id: string) {
	if (frontWindow === id) return;
	frontWindow = id;
	for (const listener of frontListeners) listener();
}
function subscribeFront(listener: () => void) {
	frontListeners.add(listener);
	return () => { frontListeners.delete(listener); };
}

/** The floating windows' layer: their front-to-back order stays inside it,
 *  so a raised window never climbs over the session's full-screen views or
 *  the app's dialogs. It takes no clicks itself. */
export function FloatWindowLayer({ children }: { children: ReactNode }) {
	return <div data-testid="float-window-layer" className="pointer-events-none fixed inset-0" style={{ zIndex: BASE_Z_INDEX }}>{children}</div>;
}

function storeFrame(key: string, frame: FigureWindowFrame | null) {
	if (!frame) return;
	try { window.localStorage.setItem(key, JSON.stringify(frame)); } catch { /* storage denied */ }
}

function readFrame(key: string): FigureWindowFrame | null {
	try { return parseFigureWindowFrame(window.localStorage.getItem(key)); } catch { return null; }
}

/** The owner's items, for the title bar's ‹ n / total ›. */
export interface FloatWindowStepper {
	/** The shown item's key: a step moves focus only when this changes. */
	key: string;
	/** The shown item's place, from 0; below 0 hides the stepper. */
	index: number;
	total: number;
	/** Null at either end. */
	previous: (() => void) | null;
	next: (() => void) | null;
	previousLabel: string;
	previousTitle: string;
	nextLabel: string;
	nextTitle: string;
}

export function FloatWindow({ testId, label, frameKey, defaultFrame, onClose, closeLabel, closeTitle, heading, stepper, controlsRef, attributes, className, children }: {
	testId: string;
	/** The dialog's accessible name. */
	label: string;
	/** The localStorage key the frame is remembered under. */
	frameKey: string;
	/** The first frame, when none is remembered. */
	defaultFrame: (viewport: FloatViewport) => FigureWindowFrame;
	onClose: () => void;
	closeLabel: string;
	closeTitle: string;
	/** The title bar's left side: icon, tag, name. */
	heading: ReactNode;
	stepper?: FloatWindowStepper;
	/** The title bar's slot for the shown item's own buttons. */
	controlsRef?: (element: HTMLDivElement | null) => void;
	/** Extra data attributes on the window. */
	attributes?: Record<`data-${string}`, string>;
	className?: string;
	children: ReactNode;
}) {
	const layers = useOptionalInteractionLayers();
	// In front once opened, and again when clicked or focused.
	const id = useId();
	const inFront = useSyncExternalStore(subscribeFront, () => frontWindow === id, () => false);
	useEffect(() => {
		raiseWindow(id);
		return () => { if (frontWindow === id) frontWindow = null; };
	}, [id]);
	const [frame, setFrame] = useState<FigureWindowFrame | null>(null);
	const frameRef = useRef(frame);
	frameRef.current = frame;
	const defaultFrameRef = useRef(defaultFrame);
	defaultFrameRef.current = defaultFrame;

	// The first frame, before paint: the remembered one, else the owner's
	// default. A window resize keeps it on screen.
	useIsoLayoutEffect(() => {
		const viewport = floatViewport();
		const stored = readFrame(frameKey);
		setFrame(stored ? fitFigureWindowFrame(stored, viewport) : defaultFrameRef.current(viewport));
		const refit = () => setFrame((current) => (current ? fitFigureWindowFrame(current, floatViewport()) : current));
		window.addEventListener("resize", refit);
		return () => window.removeEventListener("resize", refit);
	}, [frameKey]);

	const track = (event: React.PointerEvent<HTMLElement>, onMove: (event: PointerEvent) => void) => {
		const handle = event.currentTarget;
		handle.setPointerCapture(event.pointerId);
		const end = () => {
			handle.removeEventListener("pointermove", onMove);
			handle.removeEventListener("pointerup", end);
			handle.removeEventListener("pointercancel", end);
			storeFrame(frameKey, frameRef.current);
		};
		handle.addEventListener("pointermove", onMove);
		handle.addEventListener("pointerup", end);
		handle.addEventListener("pointercancel", end);
	};
	const startDrag = (event: React.PointerEvent<HTMLElement>) => {
		const start = frameRef.current;
		if (event.button !== 0 || !start || (event.target as Element).closest("button, a, input, textarea, select")) return;
		event.preventDefault();
		const dx = event.clientX - start.x, dy = event.clientY - start.y;
		track(event, (move) => setFrame(fitFigureWindowFrame({ ...start, x: move.clientX - dx, y: move.clientY - dy }, floatViewport())));
	};
	const startResize = (event: React.PointerEvent<HTMLElement>, edge: FigureWindowResizeEdge) => {
		const start = frameRef.current;
		if (event.button !== 0 || !start) return;
		event.preventDefault();
		const origin = { x: event.clientX, y: event.clientY };
		track(event, (move) => setFrame(resizeFigureWindow(start, edge, { x: move.clientX - origin.x, y: move.clientY - origin.y }, floatViewport())));
	};

	const previousRef = useRef<HTMLButtonElement>(null);
	const nextRef = useRef<HTMLButtonElement>(null);
	// Stepping onto the first or last item disables the button just pressed;
	// focus moves to the other one so it stays in the window (and Esc still closes it).
	const steppedRef = useRef<-1 | 1 | null>(null);
	const step = (go: () => void, direction: -1 | 1) => {
		steppedRef.current = direction;
		go();
	};
	useIsoLayoutEffect(() => {
		const direction = steppedRef.current;
		steppedRef.current = null;
		if (direction === null) return;
		const pressed = (direction < 0 ? previousRef : nextRef).current;
		if (pressed && !pressed.disabled) return;
		(direction < 0 ? nextRef : previousRef).current?.focus();
	}, [stepper?.key]);

	const style: React.CSSProperties = frame
		? { left: frame.x, top: frame.y, width: frame.width, height: frame.height }
		: { left: 0, top: 0, visibility: "hidden" };
	return (
		<div
			role="dialog"
			aria-label={label}
			data-testid={testId}
			{...attributes}
			data-front={inFront ? "" : undefined}
			style={{ position: "fixed", zIndex: BASE_Z_INDEX + (inFront ? 1 : 0), ...style }}
			onPointerDownCapture={() => raiseWindow(id)}
			onFocusCapture={() => raiseWindow(id)}
			className={`lh-no-drag pointer-events-auto flex flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-xl${className ? ` ${className}` : ""}`}
			onKeyDown={(event) => {
				if (event.key !== "Escape" || event.defaultPrevented) return;
				// Claimed: the same Esc must not also fold the dock or stop a turn.
				if (layers) layers.claimEscape(event);
				else event.preventDefault();
				event.stopPropagation();
				onClose();
			}}
		>
			<div
				data-testid={`${testId}-titlebar`}
				onPointerDown={startDrag}
				className="flex h-10 shrink-0 cursor-grab touch-none select-none items-center gap-1.5 border-b pl-3 pr-1.5 active:cursor-grabbing"
			>
				{heading}
				{stepper && stepper.index >= 0 && stepper.total > 1 && (
					<div className="flex shrink-0 items-center">
						<button type="button" aria-label={stepper.previousLabel} title={stepper.previousTitle} data-testid={`${testId}-previous`}
							ref={previousRef} disabled={!stepper.previous} onClick={() => stepper.previous && step(stepper.previous, -1)} className={FLOAT_WINDOW_BUTTON}>
							<ChevronLeftIcon className="size-4" />
						</button>
						<span className="px-0.5 text-xs tabular-nums text-muted-foreground" data-testid={`${testId}-position`}>{stepper.index + 1} / {stepper.total}</span>
						<button type="button" aria-label={stepper.nextLabel} title={stepper.nextTitle} data-testid={`${testId}-next`}
							ref={nextRef} disabled={!stepper.next} onClick={() => stepper.next && step(stepper.next, 1)} className={FLOAT_WINDOW_BUTTON}>
							<ChevronRightIcon className="size-4" />
						</button>
					</div>
				)}
				{controlsRef && <div ref={controlsRef} data-testid={`${testId}-controls`} className="flex shrink-0 items-center gap-0.5 empty:hidden" />}
				<button type="button" aria-label={closeLabel} title={closeTitle} data-testid={`${testId}-close`}
					onClick={onClose} className={FLOAT_WINDOW_BUTTON}>
					<XIcon className="size-4" />
				</button>
			</div>
			{children}
			{RESIZE_HANDLES.map(({ edge, className: handle }) => (
				<div key={edge} aria-hidden="true" data-float-window-resize={edge}
					className={`absolute touch-none ${handle}`} onPointerDown={(event) => startResize(event, edge)} />
			))}
		</div>
	);
}
