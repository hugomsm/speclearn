import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addCourse, listCourses } from "../src/courses/library.js";
import { writeProgress } from "../src/state/progress.js";

const courseYaml = (id: string, title = "Course") => `schema_version: "1.0"
id: ${id}
title: ${title}
author: SpecLearn Tests
tier: community
level: beginner
estimated_hours: 1
mode: sandbox
modules:
  - id: foundation
    title: Foundation
    universal_concepts: [Testing]
    arch_context: [Application]
    target_files: [src/index.js]
    verification:
      test_command: node tests/foundation.test.js
      test_files: [tests/foundation.test.js]
      rubric_checks: [Checks meaningful behavior]
`;

const specOnlyCourseYaml = (id: string) =>
  courseYaml(id)
    .replace("test_command: node tests/foundation.test.js", "test_command: pnpm test")
    .replace("      test_files: [tests/foundation.test.js]\n", "");

const roots: string[] = [];

async function createTempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "speclearn-course-library-"));
  roots.push(root);
  return root;
}

async function createSource(root: string, id = "shared-course"): Promise<string> {
  const source = join(root, "source");
  await mkdir(join(source, "tests"), { recursive: true });
  await writeFile(join(source, "COURSE-SPEC.course.yaml"), courseYaml(id), "utf8");
  await writeFile(
    join(source, "tests", "foundation.test.js"),
    "expect(result).toBe('meaningful');\n",
    "utf8",
  );
  return source;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("course library", () => {
  it("installs a local package only after static lint and preserves its file layout", async () => {
    const root = await createTempRoot();
    const source = await createSource(root);
    await mkdir(join(source, "node_modules"), { recursive: true });
    await writeFile(join(source, "node_modules", "should-not-install.js"), "throw new Error();", "utf8");

    const result = await addCourse(root, source);

    expect(result.course.id).toBe("shared-course");
    expect(result.path).toBe(".speclearn/specs/shared-course/COURSE-SPEC.course.yaml");
    await expect(
      readFile(join(root, ".speclearn", "specs", "shared-course", "tests", "foundation.test.js"), "utf8"),
    ).resolves.toContain("meaningful");
    expect(await readdir(join(root, ".speclearn", "specs", "shared-course"))).not.toContain("node_modules");
  });

  it("installs a single local course file as a spec-only package", async () => {
    const root = await createTempRoot();
    const sourceFile = join(root, "single.course.yaml");
    await writeFile(sourceFile, specOnlyCourseYaml("single-course"), "utf8");

    const result = await addCourse(root, sourceFile);

    expect(result.path).toBe(".speclearn/specs/single-course/single.course.yaml");
    await expect(
      readFile(join(root, ".speclearn", "specs", "single-course", "single.course.yaml"), "utf8"),
    ).resolves.toContain("id: single-course");
  });

  it("does not install malformed packages or replace the previous course on lint errors", async () => {
    const root = await createTempRoot();
    const source = await createSource(root);
    await addCourse(root, source);
    const previousSpec = join(root, ".speclearn", "specs", "shared-course", "COURSE-SPEC.course.yaml");
    const previous = await readFile(previousSpec, "utf8");
    await writeFile(join(source, "COURSE-SPEC.course.yaml"), courseYaml("shared-course", ""), "utf8");

    await expect(addCourse(root, source, { force: true })).rejects.toThrow("Invalid COURSE-SPEC");
    await expect(readFile(previousSpec, "utf8")).resolves.toBe(previous);
  });

  it("preserves the current install when staged lint reports missing harness files", async () => {
    const root = await createTempRoot();
    const source = await createSource(root);
    await addCourse(root, source);
    const previousSpec = join(root, ".speclearn", "specs", "shared-course", "COURSE-SPEC.course.yaml");
    const previous = await readFile(previousSpec, "utf8");
    await writeFile(
      join(source, "COURSE-SPEC.course.yaml"),
      courseYaml("shared-course").replace("tests/foundation.test.js", "tests/missing.test.js"),
      "utf8",
    );

    await expect(addCourse(root, source, { force: true })).rejects.toThrow("Course lint failed");
    await expect(readFile(previousSpec, "utf8")).resolves.toBe(previous);
  });

  it("requires explicit replacement consent and honors --force", async () => {
    const root = await createTempRoot();
    const source = await createSource(root);
    await addCourse(root, source);
    await writeFile(join(source, "COURSE-SPEC.course.yaml"), courseYaml("shared-course", "Updated"), "utf8");

    await expect(addCourse(root, source)).rejects.toThrow("pass --force");
    const installedSpec = join(root, ".speclearn", "specs", "shared-course", "COURSE-SPEC.course.yaml");
    const previousSpec = await readFile(installedSpec, "utf8");
    await expect(
      addCourse(root, source, { confirmReplacement: async () => false }),
    ).rejects.toThrow("Confirm replacement");
    await expect(readFile(installedSpec, "utf8")).resolves.toBe(previousSpec);
    const confirmReplacement = vi.fn(async () => true);
    const result = await addCourse(root, source, { confirmReplacement });
    expect(result.replaced).toBe(true);
    expect(confirmReplacement).toHaveBeenCalledWith("shared-course");
    await expect(addCourse(root, source, { force: true })).resolves.toMatchObject({ replaced: true });
  });

  it("loads a GitHub shorthand source as untrusted data without running commands", async () => {
    const root = await createTempRoot();
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/contents/path")) {
        return new Response(
          JSON.stringify([
            {
              type: "file",
              path: "path/COURSE-SPEC.course.yaml",
              download_url: "https://raw.githubusercontent.com/owner/repository/main/path/COURSE-SPEC.course.yaml",
            },
            {
              type: "file",
              path: "path/tests/foundation.test.js",
              download_url: "https://raw.githubusercontent.com/owner/repository/main/path/tests/foundation.test.js",
            },
          ]),
          { status: 200 },
        );
      }
      return new Response(
        url.endsWith(".yaml") ? courseYaml("remote-course") : "expect(result).toBe('meaningful');\n",
        { status: 200 },
      );
    });

    const result = await addCourse(root, "github:owner/repository/path", {
      fetcher,
    });

    expect(result.course.id).toBe("remote-course");
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(String(fetcher.mock.calls[1]?.[0])).toContain("raw.githubusercontent.com/owner/repository/main/path/COURSE-SPEC.course.yaml");
  });

  it("loads a direct HTTPS raw-file source", async () => {
    const root = await createTempRoot();
    const fetcher = vi.fn<typeof fetch>(async () => new Response(specOnlyCourseYaml("raw-course"), { status: 200 }));

    const result = await addCourse(
      root,
      "https://raw.githubusercontent.com/owner/repository/main/raw-course.course.yaml",
      { fetcher },
    );

    expect(result.course.id).toBe("raw-course");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rejects unsafe GitHub package paths before installation", async () => {
    const root = await createTempRoot();
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            type: "file",
            path: "owner/repository/../outside.course.yaml",
            download_url: "https://raw.githubusercontent.com/owner/repository/main/outside.course.yaml",
          },
        ]),
        { status: 200 },
      ),
    );

    await expect(
      addCourse(root, "github:owner/repository/courses", { fetcher: fetcher as typeof fetch }),
    ).rejects.toThrow(/outside|unsafe/i);
    await expect(readdir(join(root, ".speclearn", "specs"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects unsupported protocols and redirects that leave HTTPS without changing installs", async () => {
    const root = await createTempRoot();
    await expect(addCourse(root, "http://example.test/course.course.yaml")).rejects.toThrow("must use HTTPS");
    const fetcher = vi.fn<typeof fetch>(async () =>
      new Response(null, { status: 302, headers: { location: "http://example.test/course.course.yaml" } }),
    );

    await expect(
      addCourse(root, "https://raw.githubusercontent.com/owner/repository/main/course.course.yaml", {
        fetcher,
      }),
    ).rejects.toThrow("must use HTTPS");
    expect(fetcher).toHaveBeenCalledOnce();
    await expect(readdir(join(root, ".speclearn", "specs"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("reports remote fetch failures without creating installed-course data", async () => {
    const root = await createTempRoot();
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new Error("network unavailable");
    });

    await expect(
      addCourse(root, "https://raw.githubusercontent.com/owner/repository/main/course.course.yaml", {
        fetcher,
      }),
    ).rejects.toThrow("network unavailable");
    await expect(readdir(join(root, ".speclearn", "specs"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects a local directory with multiple valid course specs", async () => {
    const root = await createTempRoot();
    const source = await createSource(root);
    await writeFile(join(source, "second.course.yaml"), courseYaml("second-course"), "utf8");

    await expect(addCourse(root, source)).rejects.toThrow("multiple valid COURSE-SPEC documents");
    await expect(readdir(join(root, ".speclearn", "specs"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("lists installed courses with legacy and concurrent progress without mutating state", async () => {
    const root = await createTempRoot();
    const specsRoot = join(root, ".speclearn", "specs");
    await mkdir(specsRoot, { recursive: true });
    await writeFile(join(specsRoot, "one.course.yaml"), courseYaml("one"), "utf8");
    await writeFile(join(specsRoot, "two.course.yaml"), courseYaml("two"), "utf8");
    await writeFile(join(specsRoot, "bad.course.yaml"), "not: a course\n", "utf8");
    await writeProgress(root, {
      active_course_id: "one",
      sandbox: {},
      modules: [{ id: "foundation", status: "skipped" }],
    });
    await writeProgress(root, {
      active_course_id: "two",
      sandbox: {},
      modules: [{ id: "foundation", status: "in_progress" }],
    });
    const progressPath = join(root, ".speclearn", "state", "progress.json");
    const before = await readFile(progressPath, "utf8");

    const courses = await listCourses(root);

    expect(courses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "one", status: "completed", completed: 0, skipped: 1 }),
        expect.objectContaining({ id: "two", status: "in_progress", completed: 0, skipped: 0 }),
        expect.objectContaining({ id: "bad.course.yaml", error: expect.any(String) }),
      ]),
    );
    await expect(readFile(progressPath, "utf8")).resolves.toBe(before);
  });

  it("reads legacy progress as in progress without migrating it during listing", async () => {
    const root = await createTempRoot();
    const specsRoot = join(root, ".speclearn", "specs");
    const stateRoot = join(root, ".speclearn", "state");
    await mkdir(specsRoot, { recursive: true });
    await mkdir(stateRoot, { recursive: true });
    await writeFile(join(specsRoot, "legacy.course.yaml"), courseYaml("legacy-course"), "utf8");
    const statePath = join(stateRoot, "progress.json");
    const legacy = JSON.stringify({
      active_course_id: "legacy-course",
      sandbox: {},
      modules: [{ id: "foundation", status: "completed" }],
    });
    await writeFile(statePath, legacy, "utf8");

    const courses = await listCourses(root);

    expect(courses).toContainEqual(expect.objectContaining({
      id: "legacy-course",
      status: "in_progress",
      completed: 0,
    }));
    await expect(readFile(statePath, "utf8")).resolves.toBe(legacy);
  });
});
