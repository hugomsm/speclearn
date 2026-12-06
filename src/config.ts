import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

export const courseIntroModeSchema = z.enum(["new-course", "first-time", "never"]);
export type CourseIntroMode = z.infer<typeof courseIntroModeSchema>;

export const booleanPreferenceSchema = z.enum(["true", "false"]).transform((value) => value === "true");
export type BooleanPreference = "auto_recap" | "track_notes";

const projectConfigSchema = z
  .object({
    course_intro: courseIntroModeSchema.optional(),
    auto_recap: z.boolean().optional(),
    track_notes: z.boolean().optional(),
  })
  .passthrough();

export type ProjectConfig = z.infer<typeof projectConfigSchema>;

export function projectConfigPath(projectRoot: string): string {
  return join(projectRoot, ".speclearn", "config.json");
}

async function readConfigFile(projectRoot: string): Promise<ProjectConfig | null> {
  let source: string;
  try {
    source = await readFile(projectConfigPath(projectRoot), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }

  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error(
      `Invalid .speclearn/config.json: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const parsed = projectConfigSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid .speclearn/config.json: ${parsed.error.message}`);
  }
  return parsed.data;
}

async function writeConfig(projectRoot: string, config: ProjectConfig): Promise<void> {
  const target = projectConfigPath(projectRoot);
  await mkdir(join(projectRoot, ".speclearn"), { recursive: true });
  await writeFile(target, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export async function readProjectConfig(projectRoot: string): Promise<ProjectConfig> {
  const config = await readConfigFile(projectRoot);
  return {
    ...config,
    course_intro: config?.course_intro ?? "new-course",
    auto_recap: config?.auto_recap ?? true,
    track_notes: config?.track_notes ?? false,
  };
}

export async function ensureProjectConfig(projectRoot: string): Promise<void> {
  const config = await readConfigFile(projectRoot);
  if (!config) {
    await writeConfig(projectRoot, {
      course_intro: "new-course",
      auto_recap: true,
      track_notes: false,
    });
  } else if (
    config.course_intro === undefined ||
    config.auto_recap === undefined ||
    config.track_notes === undefined
  ) {
    await writeConfig(projectRoot, {
      ...config,
      course_intro: config.course_intro ?? "new-course",
      auto_recap: config.auto_recap ?? true,
      track_notes: config.track_notes ?? false,
    });
  }
}

export async function setCourseIntro(
  projectRoot: string,
  mode: string,
): Promise<CourseIntroMode> {
  const parsedMode = courseIntroModeSchema.safeParse(mode);
  if (!parsedMode.success) {
    throw new Error("Unsupported course_intro mode. Choose new-course, first-time, or never.");
  }
  const config = await readConfigFile(projectRoot);
  await writeConfig(projectRoot, { ...config, course_intro: parsedMode.data });
  return parsedMode.data;
}

export async function setBooleanPreference(
  projectRoot: string,
  setting: BooleanPreference,
  value: string,
): Promise<boolean> {
  const parsedValue = booleanPreferenceSchema.safeParse(value);
  if (!parsedValue.success) {
    throw new Error(`Unsupported ${setting} value. Choose true or false.`);
  }
  const config = await readConfigFile(projectRoot);
  await writeConfig(projectRoot, { ...config, [setting]: parsedValue.data });
  return parsedValue.data;
}
