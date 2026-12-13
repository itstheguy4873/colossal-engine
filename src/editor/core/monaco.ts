import * as monaco from "monaco-editor";
import { loader } from "@monaco-editor/react";

import EditorWorker from "../../../node_modules/monaco-editor/esm/vs/editor/editor.worker.js?worker";

import TypeScriptWorker from "../../../node_modules/monaco-editor/esm/vs/language/typescript/ts.worker.js?worker";

/**
 * Wires Monaco to the bundled package and to Vite-built worker chunks.
 *
 * Imported for its side effects by `CodeView`; because that view is lazy, the
 * multi-megabyte Monaco bundle stays out of the editor shell's startup chunk.
 */
self.MonacoEnvironment = {
	getWorker(_workerId: string, label: string): Worker {
		if (label === "typescript" || label === "javascript") {
			return new TypeScriptWorker();
		}

		return new EditorWorker();
	},
};

// Skip the CDN loader and hand @monaco-editor/react the local instance instead.
loader.config({ monaco });

const TypeScript = monaco.typescript;

TypeScript.typescriptDefaults.setDiagnosticsOptions({
	// The engine globals (game, workspace, script, ...) are not declared to the
	// editor yet, so semantic errors would only be noise. Syntax errors still show.
	noSemanticValidation: true,
});

TypeScript.typescriptDefaults.setCompilerOptions({
	target: TypeScript.ScriptTarget.ES2020,
});
