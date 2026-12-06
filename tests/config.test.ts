import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ensureProjectConfig,
  readProjectConfig,
  setBooleanPreference,
} from "../src/config.js";

describe("project recap preferences", () => {
  it("uses recap defaults when no config file exists", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-config-defaults-"));
    try {
      await expect(readProjectConfig(root)).resolves.toMatchObject({
        course_intro: "new-course",
        auto_recap: true,
        track_notes: false,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("adds missing defaults and preserves explicit and unrelated settings", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-config-preserve-"));
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      await writeFile(
        configPath,
        JSON.stringify({ custom_setting: "keep", auto_recap: false }),
        "utf8",
      );

      await ensureProjectConfig(root);

      const config = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
      expect(config).toEqual({
        custom_setting: "keep",
        course_intro: "new-course",
        auto_recap: false,
        track_notes: false,
      });
      await expect(readProjectConfig(root)).resolves.toMatchObject({
        auto_recap: false,
        track_notes: false,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("sets boolean recap preferences and preserves unrelated keys", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-config-set-"));
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      await writeFile(configPath, JSON.stringify({ custom_setting: "keep" }), "utf8");

      await expect(setBooleanPreference(root, "auto_recap", "false")).resolves.toBe(false);
      await expect(setBooleanPreference(root, "track_notes", "true")).resolves.toBe(true);

      expect(JSON.parse(await readFile(configPath, "utf8"))).toEqual({
        custom_setting: "keep",
        auto_recap: false,
        track_notes: true,
      });
      await expect(setBooleanPreference(root, "auto_recap", "yes")).rejects.toThrow(
        "Choose true or false",
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports invalid stored recap preferences without replacing the file", async () => {
    const root = await mkdtemp(join(tmpdir(), "speclearn-config-invalid-"));
    const configPath = join(root, ".speclearn", "config.json");
    try {
      await mkdir(join(root, ".speclearn"), { recursive: true });
      const source = JSON.stringify({ auto_recap: "yes" });
      await writeFile(configPath, source, "utf8");

      await expect(readProjectConfig(root)).rejects.toThrow("Invalid .speclearn/config.json");
      await expect(readFile(configPath, "utf8")).resolves.toBe(source);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
