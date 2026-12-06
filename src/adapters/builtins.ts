import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { AgentAdapter } from "./types.js";
import { managedSection, MANAGED_END, MANAGED_START, SLX_COMMAND_TEMPLATES } from "./templates.js";

async function writeFileIdempotent(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  let existing = "";
  try {
    existing = await readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  if (existing !== content) {
    await writeFile(filePath, content, "utf8");
  }
}

async function updateManagedSection(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  let existing = "";
  try {
    existing = await readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  const start = existing.indexOf(MANAGED_START);
  const end = existing.indexOf(MANAGED_END);
  let updated: string;
  if (start >= 0 && end > start) {
    updated = `${existing.slice(0, start)}${content}${existing.slice(end + MANAGED_END.length)}`;
  } else {
    const separator = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
    updated = `${existing}${separator}${content}\n`;
  }
  await writeFile(filePath, updated, "utf8");
}

export const claudeAdapter: AgentAdapter = {
  id: "claude",
  name: "Claude Code",
  async apply(projectRoot: string) {
    const commands = {
      propose: "propose.md",
      start: "start.md",
      status: "status.md",
      explain: "explain.md",
      verify: "verify.md",
      recap: "recap.md",
    };
    for (const [name, fileName] of Object.entries(commands)) {
      await writeFileIdempotent(
        join(projectRoot, ".claude", "commands", "slx", fileName),
        SLX_COMMAND_TEMPLATES[name as keyof typeof SLX_COMMAND_TEMPLATES],
      );
    }
    await updateManagedSection(join(projectRoot, "CLAUDE.md"), managedSection());
  },
};

export const copilotAdapter: AgentAdapter = {
  id: "copilot",
  name: "GitHub Copilot",
  async apply(projectRoot: string) {
    for (const [name, template] of Object.entries(SLX_COMMAND_TEMPLATES)) {
      await writeFileIdempotent(
        join(projectRoot, ".github", "prompts", `slx-${name}.prompt.md`),
        template,
      );
    }
    await updateManagedSection(
      join(projectRoot, ".github", "copilot-instructions.md"),
      managedSection(),
    );
  },
};

export const antigravityAdapter: AgentAdapter = {
  id: "antigravity",
  name: "Antigravity",
  async apply(projectRoot: string) {
    for (const [name, template] of Object.entries(SLX_COMMAND_TEMPLATES)) {
      await writeFileIdempotent(
        join(projectRoot, ".gemini", "commands", `slx-${name}.md`),
        template,
      );
    }
    await updateManagedSection(join(projectRoot, "ANTIGRAVITY.md"), managedSection());
  },
};

export const cursorAdapter: AgentAdapter = {
  id: "cursor",
  name: "Cursor",
  async apply(projectRoot: string) {
    const content = [
      "---",
      "description: SpecLearn /slx learning workflows and guardrails",
      "alwaysApply: true",
      "---",
      "",
      managedSection(["- Use the `.speclearn/specs/` course and module data for active learning context."]),
      "",
      ...Object.values(SLX_COMMAND_TEMPLATES),
    ].join("\n");
    await writeFileIdempotent(join(projectRoot, ".cursor", "rules", "speclearn.mdc"), content);
  },
};

export const genericAdapter: AgentAdapter = {
  id: "generic",
  name: "Generic Agent (.agents/skills)",
  async apply(projectRoot: string) {
    const commands = {
      propose: {
        name: "slx-propose",
        description: "Propose a new SpecLearn course grounded in your repository's real stack and ADRs",
      },
      start: {
        name: "slx-start",
        description: "Start a course module in an isolated learning environment",
      },
      status: {
        name: "slx-status",
        description: "Show progress for a selected SpecLearn course",
      },
      explain: {
        name: "slx-explain",
        description: "Teach and experiment with a universal concept in an isolated scratchpad",
      },
      verify: {
        name: "slx-verify",
        description: "Check your work: run tests and record module completion",
      },
      recap: {
        name: "slx-recap",
        description: "Write or update a concise, evidence-based learning recap",
      },
    };

    for (const [key, meta] of Object.entries(commands)) {
      const template = SLX_COMMAND_TEMPLATES[key as keyof typeof SLX_COMMAND_TEMPLATES];
      const content = [
        "---",
        `name: ${meta.name}`,
        `description: ${meta.description}`,
        "---",
        "",
        template,
      ].join("\n");
      await writeFileIdempotent(
        join(projectRoot, ".agents", "skills", meta.name, "SKILL.md"),
        content,
      );
    }
    await updateManagedSection(join(projectRoot, "AGENTS.md"), managedSection());
  },
};
