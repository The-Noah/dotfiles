export type Approval = "allow" | "deny" | "prompt";
export type Rule = { match: string; approval: Approval; code: boolean; reason?: string; source: string };
export type Decision =
  | { approval: "allow" }
  | { approval: "deny"; rule: Rule }
  | { approval: "prompt"; rule: Rule; rules: Rule[] };
export type Executed = { label: string; text: string; mode: "command" | "code" };

export declare const SHELL_OUT: RegExp;
export declare const OBFUSCATION: RegExp;
export declare const FFI_EXEC: RegExp;
export declare const TAMPER_EVAL: RegExp;
export declare const TAMPER_BASH: RegExp;
export declare const TAMPER_PATH: RegExp;
export declare const DECODE_EXEC: RegExp[];
export declare function collapse(text: string): string;
export declare function joinConcat(text: string): string;
export declare function candidates(text: string): string[];
export declare function globSource(glob: string): string;
export declare function compileRules(patterns: unknown): Rule[];
export declare function decide(rules: Rule[], texts: string[], mode: "command" | "code", approved?: string[]): Decision;
export declare function shellSegments(line: string): string[][];
export declare function executedTexts(input: string | string[], cwd: string): Executed[];
export declare function ruleWords(match: string): string[];
export declare function mentionsRule(match: string, text: string): boolean;
