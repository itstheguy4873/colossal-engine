import { ScriptLanguage } from "../enums/ScriptLanguage";
import { SourceContainer } from "./SourceContainer";

export abstract class BaseScript extends SourceContainer {
	public get ClassName(): string {
		return "BaseScript";
	}
	public Enabled: boolean;
	public ScriptLanguage: ScriptLanguage

	constructor(Name: string) {
		super(Name);

		this.Enabled = true;
		this.ScriptLanguage = ScriptLanguage.TypeScript;
	}
}
