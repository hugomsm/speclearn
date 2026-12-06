import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBuiltInAdapterRegistry } from "../src/adapters/index.js";

describe("SpecLearn agent adapters", () => {
  it("registers Claude, Copilot, Antigravity, Cursor, and Generic", () => {
    const registry = createBuiltInAdapterRegistry();
    expect(registry.list().map((adapter) => adapter.id)).toEqual([
      "claude",
      "copilot",
      "antigravity",
      "cursor",
      "generic",
    ]);
  });

  it("generates native Claude and Copilot command files", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-adapters-"));

    try {
      const registry = createBuiltInAdapterRegistry();
      await registry.get("claude")?.apply(root);
      await registry.get("copilot")?.apply(root);

      for (const name of ["propose", "start", "explain", "verify"]) {
        await expect(stat(join(root, ".claude", "commands", "slx", `${name}.md`))).resolves.toBeDefined();
        await expect(stat(join(root, ".github", "prompts", `slx-${name}.prompt.md`))).resolves.toBeDefined();
      }

      await expect(readFile(join(root, "CLAUDE.md"), "utf8")).resolves.toContain("SpecLearn Guardrails");
      await expect(readFile(join(root, ".github", "copilot-instructions.md"), "utf8")).resolves.toContain("SpecLearn Guardrails");
      const claudeStart = await readFile(join(root, ".claude", "commands", "slx", "start.md"), "utf8");
      const copilotStart = await readFile(join(root, ".github", "prompts", "slx-start.prompt.md"), "utf8");
      for (const output of [claudeStart, copilotStart]) {
        expect(output).toContain("Course Introduction");
        expect(output).toContain("Course introduction: show|skip");
        expect(output).toContain("--no-intro");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("generates Antigravity and Cursor integrations", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-adapters-"));

    try {
      const registry = createBuiltInAdapterRegistry();
      await registry.get("antigravity")?.apply(root);
      await registry.get("cursor")?.apply(root);

      for (const name of ["propose", "start", "explain", "verify"]) {
        await expect(stat(join(root, ".gemini", "commands", `slx-${name}.md`))).resolves.toBeDefined();
      }
      await expect(readFile(join(root, "ANTIGRAVITY.md"), "utf8")).resolves.toContain("SpecLearn Guardrails");
      await expect(readFile(join(root, ".cursor", "rules", "speclearn.mdc"), "utf8")).resolves.toContain("SpecLearn Guardrails");
      const antigravityStart = await readFile(join(root, ".gemini", "commands", "slx-start.md"), "utf8");
      const cursorRules = await readFile(join(root, ".cursor", "rules", "speclearn.mdc"), "utf8");
      for (const output of [antigravityStart, cursorRules]) {
        expect(output).toContain("Course Introduction");
        expect(output).toContain("course_intro: \"never\"");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("generates Generic agent skills and AGENTS.md guardrails", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-generic-adapters-"));

    try {
      const registry = createBuiltInAdapterRegistry();
      await registry.get("generic")?.apply(root);

      for (const name of ["slx-propose", "slx-start", "slx-explain", "slx-verify"]) {
        const skillPath = join(root, ".agents", "skills", name, "SKILL.md");
        await expect(stat(skillPath)).resolves.toBeDefined();
        const skillContent = await readFile(skillPath, "utf8");
        expect(skillContent).toContain(`name: ${name}`);
        expect(skillContent).toContain("---");
        expect(skillContent).toContain("SpecLearn");
        expect(skillContent).toContain("Never read or write files under `.speclearn/state/` directly");
      }
      const proposeSkill = await readFile(join(root, ".agents", "skills", "slx-propose", "SKILL.md"), "utf8");
      expect(proposeSkill).toContain(".speclearn/specs/<id>.course.md");
      expect(proposeSkill).toContain("YAML frontmatter");
      expect(proposeSkill).toContain("npx speclearn validate");
      const agentsRules = await readFile(join(root, "AGENTS.md"), "utf8");
      expect(agentsRules).toContain("SpecLearn Guardrails");
      expect(agentsRules).toContain("confirm each module");
      expect(agentsRules).toContain("speclearn verify --all");
      expect(agentsRules).toContain("limit code to eight lines per response");
      const startSkill = await readFile(join(root, ".agents", "skills", "slx-start", "SKILL.md"), "utf8");
      const explainSkill = await readFile(join(root, ".agents", "skills", "slx-explain", "SKILL.md"), "utf8");
      expect(startSkill).toContain("limit code to eight lines per response");
      expect(startSkill).toContain("Course Introduction");
      expect(startSkill).toContain("Course introduction: show|skip");
      expect(startSkill).toContain("--no-intro");
      expect(explainSkill).toContain("no more than eight lines");
      expect(explainSkill).toContain("full production file");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("allows a community adapter to register", () => {
    const registry = createBuiltInAdapterRegistry();
    registry.register({
      id: "community-agent",
      name: "Community Agent",
      async apply() {},
    });
    expect(registry.get("community-agent")?.name).toBe("Community Agent");
  });

  it("includes complete SDL skill content in every built-in adapter", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-sdl-adapters-"));

    try {
      const registry = createBuiltInAdapterRegistry();
      await registry.get("claude")?.apply(root);
      await registry.get("copilot")?.apply(root);
      await registry.get("antigravity")?.apply(root);
      await registry.get("cursor")?.apply(root);

      const claudePropose = await readFile(join(root, ".claude", "commands", "slx", "propose.md"), "utf8");
      const copilotStart = await readFile(join(root, ".github", "prompts", "slx-start.prompt.md"), "utf8");
      const antigravityExplain = await readFile(join(root, ".gemini", "commands", "slx-explain.md"), "utf8");
      const cursorRules = await readFile(join(root, ".cursor", "rules", "speclearn.mdc"), "utf8");

      expect(claudePropose).toContain("Universal Language Mirroring");
      expect(claudePropose).toContain("Never read or write files under `.speclearn/state/` directly");
      expect(copilotStart).toContain("three-minute diagnostic");
      expect(copilotStart).toContain("Course Introduction");
      expect(copilotStart).toContain("8–12 short lines");
      expect(copilotStart).toContain("Course introduction: show|skip");
      expect(copilotStart).toContain("--no-intro");
      expect(copilotStart).toContain("confirm each module");
      expect(copilotStart).toContain("recorded as `skipped`, not verified or completed");
      expect(copilotStart).toContain("limit code to eight lines per response");
      expect(antigravityExplain).toContain(".speclearn/scratchpad/");
      expect(antigravityExplain).toContain("Never read or write files under `.speclearn/state/` directly");
      expect(antigravityExplain).toContain("no more than eight lines");
      expect(antigravityExplain).toContain("full production file");
      expect(cursorRules).toContain("tamper-proof test verification");
      expect(cursorRules).toContain("Course Introduction");
      expect(cursorRules).toContain("course_intro: \"never\"");
      expect(cursorRules).toContain("speclearn verify --all");
      expect(cursorRules).toContain("limit code to eight lines per response");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
