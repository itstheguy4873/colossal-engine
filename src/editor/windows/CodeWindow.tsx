import { lazy, Suspense } from "react";
import { BaseWindow } from "./BaseWindow";

const CodeView = lazy(() =>
	import("./CodeView").then((module) => ({ default: module.CodeView })),
);

export class CodeWindow extends BaseWindow {
	public readonly id = "codeEditor";
	public readonly title: string;

	public constructor(title = "Script Editor") {
		super();
		this.title = title;
	}

	public Render() {
		return (
			<Suspense fallback={<div className="ce-empty">Loading editor...</div>}>
				<CodeView />
			</Suspense>
		);
	}
}
