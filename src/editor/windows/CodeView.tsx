import { Editor } from "@monaco-editor/react";

import { BaseScript, ScriptLanguage, SourceContainer } from "../../engine";
import { useInstanceName, useSelectedInstance } from "../core/EditorProvider";
import "../core/monaco";

/**
 * The script editor follows the Explorer selection: picking a Script,
 * LocalScript, or ModuleScript shows its `Source`, and typing writes it back.
 */
export function CodeView() {
	const selected = useSelectedInstance();
	const script = selected instanceof SourceContainer ? selected : null;
	const name = useInstanceName(script);

	if (!script) {
		return (
			<div className="ce-empty">
				<span>No script selected</span>
				<small>Select a Script, LocalScript, or ModuleScript in the Explorer.</small>
			</div>
		);
	}

	const language =
		script instanceof BaseScript && script.ScriptLanguage === ScriptLanguage.Lua
			? "lua"
			: "typescript";

	return (
		<div className="ce-code">
			<div className="ce-code-header">
				<span className="ce-code-name">{name ?? script.Name}</span>
				<span className="ce-code-path">{script.GetFullName()}</span>
			</div>
			<div className="ce-code-editor">
				<Editor
					path={`${script.GetFullName()}.${language === "lua" ? "lua" : "ts"}`}
					language={language}
					theme="vs-dark"
					value={script.Source}
					onChange={(value) => {
						script.Source = value ?? "";
					}}
					options={{
						automaticLayout: true,
						fontSize: 13,
						minimap: { enabled: false },
						scrollBeyondLastLine: false,
						tabSize: 4,
						padding: { top: 8, bottom: 8 },
						renderLineHighlight: "line",
					}}
				/>
			</div>
		</div>
	);
}
