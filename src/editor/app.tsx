import { useEffect, useRef, useState } from "react";
import { DockLayout, type LayoutData } from "rc-dock";

import { Engine, SourceContainer } from "../engine";
import { WebBackend } from "../engine/web";
import { EditorLogic } from "./editor/EditorLogic";
import { EditorContextImpl } from "./core/EditorContext";
import {
	EditorProvider,
	useInstanceName,
	useSelectedInstance,
	type EditorServices,
} from "./core/EditorProvider";
import { LayoutManager } from "./layouts/LayoutManager";

/**
 * The editor shell: one engine, one selection context, one dock.
 *
 * The engine is created once per mount (the viewport element it owns is moved
 * into SceneWindow), then started from an effect so teardown can wait for
 * startup to finish before stopping it.
 */
export function App() {
	const [services] = useState<EditorServices>(() => {
		const mount = document.createElement("div");
		const engine = new Engine("Colossal Engine", new WebBackend(mount));
		const context = new EditorContextImpl();

		context.engine = engine;

		return { engine, context };
	});

	const [layoutManager] = useState(() => new LayoutManager(services.engine.Name));
	const [editorLogic] = useState(() => new EditorLogic(services.engine));
	const [initialLayout] = useState<LayoutData>(() => layoutManager.LoadLayout());

	useEffect(() => {
		const startTask = services.engine.Start();

		editorLogic.Start();

		return () => {
			editorLogic.Stop();

			// `Engine.Stop()` is a no-op until `Start()` has finished, so wait for
			// it to settle. Otherwise a teardown during startup is ignored and the
			// frame loop keeps rendering into a removed element.
			void startTask.then(() => services.engine.Stop());
		};
	}, [editorLogic, services]);

	return (
		<EditorProvider value={services}>
			<div
				className="ce-app"
				onContextMenu={(event) => event.preventDefault()}
			>
				<EditorDock
					layoutManager={layoutManager}
					initialLayout={initialLayout}
				/>
			</div>
		</EditorProvider>
	);
}

/**
 * The dock, plus the one piece of chrome that follows selection: the code
 * tab's title. rc-dock stores the title in the layout, so it is rewritten
 * whenever the selected script (or its `Name`) changes.
 */
function EditorDock({
	layoutManager,
	initialLayout,
}: {
	layoutManager: LayoutManager;
	initialLayout: LayoutData;
}) {
	const dockRef = useRef<DockLayout | null>(null);
	const selected = useSelectedInstance();
	const script = selected instanceof SourceContainer ? selected : null;
	const name = useInstanceName(script);
	const title = name ?? "Script Editor";

	useEffect(() => {
		const dock = dockRef.current;

		if (!dock) return;

		const tab = layoutManager.LoadTab({ id: "codeEditor" });

		dock.updateTab("codeEditor", { ...tab, title }, false);
	}, [layoutManager, title]);

	return (
		<DockLayout
			ref={dockRef}
			defaultLayout={initialLayout}
			loadTab={layoutManager.LoadTab}
			saveTab={layoutManager.SaveTab}
			onLayoutChange={(layout) => layoutManager.SaveLayout(layout)}
			style={{ position: "absolute", inset: 0 }}
		/>
	);
}
