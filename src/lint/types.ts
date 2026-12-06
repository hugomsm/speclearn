import type { InitialCheck } from "./live.js";

export type LintSeverity = "error" | "warning";

export interface LintDiagnostic {
  severity: LintSeverity;
  rule: string;
  message: string;
  suggestion: string;
  course?: string;
  module?: string;
  file?: string;
  line?: number | undefined;
}

export interface CourseLintResult {
  courseFile: string;
  courseId?: string;
  diagnostics: LintDiagnostic[];
  baselineChecks?: InitialCheck[];
}

export interface LintOptions {
  checkTests?: boolean;
}

