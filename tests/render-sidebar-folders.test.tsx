import React, { act } from "react";
import assert from "node:assert/strict";
import { it } from "node:test";
import { parseHTML } from "linkedom";
import { renderToStaticMarkup } from "react-dom/server";
import { NewFolderRow, SidebarFolderRow, SidebarFolderRule, sidebarFolderBox, sidebarRail, sidebarRowBox, sidebarRuleInset } from "../components/sidebar-folders.tsx";

const folder = { id: "f1", name: "Physics", parentId: null, createdAt: "2026-10-01T00:00:00.000Z" };
const row = (depth: number, open: boolean, compact = false) => renderToStaticMarkup(
	<SidebarFolderRow folder={folder} depth={depth} open={open} compact={compact} dropActive={false} renaming={false} draggable
		onToggle={() => {}} onContextMenu={() => {}} onMenuButton={() => {}} onRename={async () => {}} onRenameDone={() => {}} />,
);

it("nested rows still start at the parent's rail without a rule on the folder heading itself", () => {
	assert.equal(sidebarRail(0), 23);
	assert.deepEqual([sidebarRuleInset(0), sidebarRuleInset(1), sidebarRuleInset(2)], [0, 23, 41]);
	assert.deepEqual(sidebarRowBox(2), { marginLeft: 41, paddingLeft: 15 });
	assert.deepEqual(sidebarFolderBox(0), { marginLeft: 0, paddingLeft: 16 }, "the chevron glyph lines up with session titles at 20px");
	const html = row(1, false);
	assert.match(html, /data-testid="sidebar-folder-row-f1"[^>]*style="margin-left:23px"/);
	assert.match(html, /data-testid="sidebar-folder-f1"[^>]*style="padding-left:11px"/);
	assert.doesNotMatch(html + row(1, true), /data-sidebar-folder-rule|border-bottom/);
});

it("folder names use the sessions' 14px sans in both densities and the same compact styling as sessions when enabled", () => {
	assert.match(row(0, false), /\bfont-ui\b[^>]*\btext-sm\b[^>]*>Physics/);
	const compact = row(0, false, true);
	assert.match(compact, /\bh-8\b/);
	const button = compact.match(/<button\b[^>]*>/)?.[0] ?? "";
	assert.match(button, /hover:bg-accent/);
	assert.doesNotMatch(button, /transition-colors|duration-\d/);
	assert.match(compact, /\bfont-ui\b[^>]*>Physics/);
});

it("folder boundaries use top and bottom rules aligned to the parent rail", () => {
	assert.match(renderToStaticMarkup(<SidebarFolderRule depth={0} edge="top" />), /data-sidebar-folder-rule="top"[^>]*\btop-0[^>]*style="left:0"/);
	assert.match(renderToStaticMarkup(<SidebarFolderRule depth={2} edge="bottom" />), /data-sidebar-folder-rule="bottom"[^>]*\bbottom-0[^>]*style="left:41px"/);
	assert.match(renderToStaticMarkup(<NewFolderRow depth={1} onCreate={async () => {}} onDone={() => {}} />), /style="margin-left:23px;padding-left:11px"/);
});

it("the folder Delete reuses the session dialog's surface with plural wording", async () => {
	const { DeleteSessionBody, folderDeleteCopy } = await import("../components/delete-session-dialog.tsx");
	const copy = folderDeleteCopy({ sessions: 3, subfolders: 1, notes: 2, parentName: null });
	const html = renderToStaticMarkup(<DeleteSessionBody chat={{ id: "f1", title: "Physics" }} copy={copy} traces={false} busy={false}
		failure={null} onTraces={() => {}} onClose={() => {}} onRun={() => {}} />);
	assert.match(html, /data-testid="delete-folder-dialog"/);
	assert.match(html, /Delete folder\?/);
	assert.match(html, />Physics</);
	assert.match(html, /the 3 sessions and 1 subfolder inside/);
	assert.match(html, /2 imported notes files inside move to the top level\./);
	assert.match(html, /Also remove their graph traces/);
	assert.match(html, /data-testid="delete-traces-checkbox"/);
	const one = folderDeleteCopy({ sessions: 1, subfolders: 0, notes: 1, parentName: "Top" });
	assert.match(one.body, /the 1 session inside/);
	assert.match(one.body, /1 imported notes file inside moves to “Top”\./);
});

it("a folder row's “⋯” shows on hover, stays while its menu is open, and never toggles the folder", async () => {
	const button = (html: string) => html.match(/<button[^>]*data-testid="row-menu"[^>]*>/)![0];
	const idle = button(row(0, false));
	assert.match(idle, /aria-label="More actions for Physics"/);
	assert.match(idle, /aria-haspopup="menu"/);
	assert.match(idle, /aria-expanded="false"/);
	assert.match(idle, /pointer-events-none opacity-0 group-hover\/row:pointer-events-auto group-hover\/row:opacity-100/, "hidden, and out of a tap's way, until the row is hovered");
	const opened = renderToStaticMarkup(<SidebarFolderRow folder={folder} depth={0} open={false} dropActive={false} renaming={false} draggable menuOpen
		onToggle={() => {}} onContextMenu={() => {}} onMenuButton={() => {}} onRename={async () => {}} onRenameDone={() => {}} />);
	assert.match(opened, /data-testid="sidebar-folder-row-f1"[^>]*data-menu-open=""/, "the row stays highlighted under its menu");
	assert.match(button(opened), /aria-expanded="true"/);
	assert.doesNotMatch(button(opened).split(" ").join("\n"), /^(pointer-events-none|opacity-0)$/m);

	const { window, document } = parseHTML("<html><body><div id='root'></div></body></html>");
	const globals = { React, window, document, HTMLElement: window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true };
	const saved = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
	Object.assign(globalThis, globals);
	const { createRoot } = await import("react-dom/client");
	const root = createRoot(document.getElementById("root")!);
	const opens: (string | undefined)[] = [];
	let toggles = 0;
	try {
		await act(async () => root.render(<SidebarFolderRow folder={folder} depth={0} open={false} dropActive={false} renaming={false} draggable
			onToggle={() => { toggles++; }} onContextMenu={(event) => opens.push(event.currentTarget.dataset.testid)}
			onMenuButton={(anchor) => opens.push(anchor.dataset.testid)} onRename={async () => {}} onRenameDone={() => {}} />));
		await act(async () => { document.querySelector('[data-testid="sidebar-folder-f1"]')!.dispatchEvent(new window.Event("contextmenu", { bubbles: true, cancelable: true })); });
		await act(async () => { document.querySelector<HTMLElement>('[data-testid="row-menu"]')!.click(); });
		assert.deepEqual(opens, ["sidebar-folder-f1", "row-menu"], "one menu: from the row, or under the button");
		assert.equal(toggles, 0, "the button never opens or closes the folder");
	} finally {
		await act(async () => root.unmount());
		for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
	}
});
