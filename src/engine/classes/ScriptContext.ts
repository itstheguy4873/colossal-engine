import type { DataModel } from "./DataModel";
import { BaseScript } from "./BaseScript";
import { BaseService } from "./BaseService";
import { ModuleScript } from "./ModuleScript";
import { SourceContainer } from "./SourceContainer";
import { ScriptLanguage } from "../enums/ScriptLanguage";
import { InstanceFactory } from "../core/Factory";
import { CFrame } from "../datatypes/CFrame";
import { Color3 } from "../datatypes/Color3";
import { Vector3 } from "../datatypes/Vector3";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
	...Parameters: string[]
) => (...Values: unknown[]) => Promise<unknown>;

let EsbuildModule: Promise<typeof import("esbuild-wasm")> | null = null;

/**
 * Loads and starts the WASM compiler once per page.
 *
 * The import is dynamic so the ~300 kB gzipped compiler is not part of the
 * editor's startup bundle; the wasm binary is only fetched on the first
 * compile. `initialize` throws when called more than once, so concurrent first
 * compiles share this promise.
 */
const LoadEsbuild = (): Promise<typeof import("esbuild-wasm")> => {
	if (!EsbuildModule) {
		EsbuildModule = Promise.all([
			import("esbuild-wasm"),
			import("esbuild-wasm/esbuild.wasm?url"),
		])
			.then(async ([Esbuild, Wasm]) => {
				await Esbuild.initialize({ wasmURL: Wasm.default });
				return Esbuild;
			})
			.catch((Error: unknown) => {
				// Let the next compile retry instead of caching a rejected promise.
				EsbuildModule = null;
				throw Error;
			});
	}

	return EsbuildModule;
};

/**
 * Hosts the script runtime.
 *
 * `CompileTypeScript` turns a `Source` string into runnable JavaScript with
 * esbuild's WASM build; `ExecuteScript` then evaluates that JavaScript with the
 * Roblox-style globals (`game`, `workspace`, `script`, `Instance`, ...).
 * `ModuleScript`s are executed through `Require`, which caches the result per
 * context and detects recursive requires.
 */
export class ScriptContext extends BaseService {
	public static readonly Concrete = true;

	public get ClassName(): string {
		return "ScriptContext";
	}

	private readonly ModuleCache = new Map<ModuleScript, Promise<unknown>>();
	private readonly ResolvingModules = new Set<ModuleScript>();

	constructor(Name: string) {
		super(Name);
	}

	/**
	 * Transpiles a script's TypeScript `Source` into JavaScript.
	 *
	 * The source is transformed, not type-checked: esbuild strips the types and
	 * keeps the statements, so a run can fail at runtime even when it compiles.
	 * A future Lua backend can branch on `script.ScriptLanguage` here.
	 */
	public async CompileTypeScript(script: SourceContainer): Promise<string> {
		const Language =
			script instanceof BaseScript ? script.ScriptLanguage : ScriptLanguage.TypeScript;

		if (Language === ScriptLanguage.Lua) {
			throw new Error(`Lua scripts are not supported yet: ${script.GetFullName()}`);
		}

		const Esbuild = await LoadEsbuild();

		const Result = await Esbuild.transform(script.Source, {
			loader: "ts",
			target: "es2022",
			charset: "utf8",
			sourcefile: `${script.GetFullName()}.ts`,
			logLevel: "silent",
		});

		return Result.code;
	}

	/**
	 * Compiles and runs one script, returning whatever its body returns.
	 *
	 * `Enabled = false` on a `Script`/`LocalScript` is a no-op, matching Roblox:
	 * disabled scripts never start. A `ModuleScript` is not auto-run anywhere;
	 * `Require` is the only caller that should execute one.
	 */
	public async ExecuteScript(script: SourceContainer): Promise<unknown> {
		if (script instanceof BaseScript && !script.Enabled) return undefined;

		const Source = await this.CompileTypeScript(script);
		const Globals = this.BuildGlobals(script);
		const SourceURL = script.GetFullName().replace(/[\r\n]/g, " ");

		const Compiled = new AsyncFunction(
			...Object.keys(Globals),
			`"use strict";\n${Source}\n//# sourceURL=${SourceURL}.js`,
		);

		return await Compiled(...Object.values(Globals));
	}

	/**
	 * Roblox-style `require(ModuleScript)`: runs the module once and caches its
	 * returned value. Modules are cached per `ScriptContext`, so a module shared
	 * by several scripts has one instance, and a module that errors is not
	 * cached so a later require can retry.
	 */
	public Require(module: ModuleScript): Promise<unknown> {
		// Checked before the cache: a module that is still resolving and is asked
		// for again is a cycle (A requires B, B requires A), not a cache hit.
		if (this.ResolvingModules.has(module)) {
			throw new Error(`Requested module was required recursively: ${module.GetFullName()}`);
		}

		const Cached = this.ModuleCache.get(module);

		if (Cached) return Cached;

		this.ResolvingModules.add(module);

		const Pending = this.ExecuteScript(module)
			.catch((Error: unknown) => {
				this.ModuleCache.delete(module);
				throw Error;
			})
			.finally(() => {
				this.ResolvingModules.delete(module);
			});

		this.ModuleCache.set(module, Pending);

		return Pending;
	}

	/** The globals handed to every script, mirroring the Roblox environment. */
	private BuildGlobals(script: SourceContainer): Record<string, unknown> {
		const DataModel = this.Parent as DataModel | null;

		if (!DataModel) {
			throw new Error(
				"ScriptContext must be parented to a DataModel before running scripts.",
			);
		}

		return {
			game: DataModel,
			workspace: DataModel.GetService("Workspace"),
			script,
			Instance: InstanceFactory,
			CFrame,
			Vector3,
			Color3,
			print: (...Values: unknown[]) => console.log(...Values),
			warn: (...Values: unknown[]) => console.warn(...Values),
			error: (Message: unknown) => {
				throw new Error(String(Message));
			},
			require: (Module: ModuleScript) => this.Require(Module),
		};
	}
}
