/**
 * Integration checks against a dedicated local MySQL database only.
 * Run: node --env-file=.env.time-entries-test.local node_modules/tsx/dist/cli.mjs scripts/time-entries-integrity.ts
 * Creates fixture data and removes it in finally; never loads .env itself.
 */
import assert from "node:assert/strict";
import { eq, inArray } from "drizzle-orm";
import { timeEntriesService as service } from "../src/application/time-entries.service";
import { DomainError } from "../src/application/errors";
import { db } from "../src/infrastructure/db/client";
import { projects, stories, timeEntries, users } from "../src/infrastructure/db/schema";
import { timeEntriesRepo as repo } from "../src/infrastructure/repositories/time-entries.repo";

let checks = 0;
function check(label: string, condition: boolean) {
  assert.ok(condition, label);
  checks++;
  console.log(`ok ${checks} - ${label}`);
}

async function main() {
  const target = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname), "Local MySQL required");
  assert.equal(target.pathname, "/tapiz_boards_time_entries_test", "Dedicated test database required");
  assert.equal(process.env.DATABASE_POOL_LIMIT, "8", "Use the dedicated test environment");
  console.log(`Target: ${target.hostname}:${target.port || "3306"}${target.pathname}`);

  const authorId = crypto.randomUUID();
  const otherId = crypto.randomUUID();
  const inactiveId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const foreignProjectId = crypto.randomUUID();
  const storyId = crypto.randomUUID();
  const foreignStoryId = crypto.randomUUID();
  const userIds = [authorId, otherId, inactiveId];
  const projectIds = [projectId, foreignProjectId];
  const input = {
    storyId,
    workDate: "2024-02-29",
    durationMinutes: 90,
    description: "  Form validation  ",
  };

  try {
    await db.insert(users).values(userIds.map((id, index) => ({
      id, firstName: "Time", lastName: `User${index}`,
      email: `time-test-${id}@example.test`, passwordHash: "not-a-login-fixture",
      role: "member" as const, isActive: index !== 2,
    })));
    await db.insert(projects).values(projectIds.map((id) => ({ id, name: "Time test", ownerId: authorId })));
    await db.insert(stories).values([
      { id: storyId, projectId, title: "Local task", authorId },
      { id: foreignStoryId, projectId: foreignProjectId, title: "Foreign task", authorId },
    ]);

    check("author creates a work entry", (await service.create(projectId, authorId, {
      ...input, userId: otherId, userName: "Forged author",
    })).ok);
    const listed = await service.listByStory(projectId, authorId, storyId);
    assert.ok(listed.ok);
    check("saved entry is readable", listed.data.length === 1);
    const entry = listed.data[0];
    check("forged author fields are ignored", entry.userId === authorId && entry.userName === "Time User0");
    check("duration, leap date and trimmed description survive storage",
      entry.durationMinutes === 90 && entry.workDate === "2024-02-29" && entry.description === "Form validation");
    check("timestamps are ISO strings", !Number.isNaN(Date.parse(entry.createdAt)) && entry.createdAt.endsWith("Z"));

    for (const [label, patch] of [
      ["zero minutes", { durationMinutes: 0 }],
      ["negative minutes", { durationMinutes: -1 }],
      ["fractional minutes", { durationMinutes: 1.5 }],
      ["over 24 hours", { durationMinutes: 1441 }],
      ["invalid calendar date", { workDate: "2025-02-29" }],
      ["future date", { workDate: "9999-12-31" }],
      ["blank description", { description: "   " }],
      ["oversized description", { description: "x".repeat(1001) }],
    ] as const) {
      check(`rejects ${label}`, !(await service.create(projectId, authorId, { ...input, ...patch })).ok);
    }
    check("invalid requests created no rows", (await repo.listByStory(projectId, storyId)).length === 1);
    check("inactive user cannot create", !(await service.create(projectId, inactiveId, input)).ok);
    check("missing user cannot create", !(await service.create(projectId, crypto.randomUUID(), input)).ok);
    check("foreign story cannot be listed", !(await service.listByStory(projectId, authorId, foreignStoryId)).ok);
    await assert.rejects(service.create(projectId, authorId, { ...input, storyId: foreignStoryId }), DomainError);
    check("foreign story cannot receive an entry through this project", (await repo.listByStory(foreignProjectId, foreignStoryId)).length === 0);

    const changes = { workDate: input.workDate, durationMinutes: 120, description: "Server work" };
    check("other user cannot update", !(await service.updateOwn(projectId, otherId, entry.id, changes)).ok);
    check("other user cannot delete", !(await service.deleteOwn(projectId, otherId, entry.id)).ok);
    check("repository also rejects foreign author", !(await repo.updateOwn(projectId, entry.id, otherId, changes)));
    check("repository also rejects foreign project", !(await repo.deleteOwn(foreignProjectId, entry.id, authorId)));
    check("foreign project cannot read entry", await repo.findById(foreignProjectId, entry.id) === null);
    check("rejected writes preserve entry", (await repo.findById(projectId, entry.id))?.durationMinutes === 90);
    check("invalid update is rejected", !(await service.updateOwn(projectId, authorId, entry.id, { ...changes, durationMinutes: 0 })).ok);
    check("author updates own entry", (await service.updateOwn(projectId, authorId, entry.id, {
      ...changes, storyId: foreignStoryId, userId: otherId,
    })).ok);
    const updated = await repo.findById(projectId, entry.id);
    check("update changes content without moving story or author", updated?.durationMinutes === 120
      && updated.description === "Server work" && updated.storyId === storyId && updated.userId === authorId);
    check("saving unchanged values succeeds", (await service.updateOwn(projectId, authorId, entry.id, changes)).ok);

    // The existing product permits any active account to work on active projects.
    check("active nonmember can log own work", (await service.create(projectId, otherId, {
      ...input, workDate: "2024-03-01", durationMinutes: 30,
    })).ok);
    const both = await repo.listByStory(projectId, storyId);
    check("entries are sorted by work date descending", both.length === 2 && both[0].workDate === "2024-03-01");
    check("stored durations sum correctly", both.reduce((sum, item) => sum + item.durationMinutes, 0) === 150);

    await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, projectId));
    check("trashed project cannot be read through service", !(await service.listByStory(projectId, authorId, storyId)).ok);
    check("trashed project cannot receive new entries", !(await service.create(projectId, authorId, input)).ok);
    check("trashed project cannot be updated", !(await repo.updateOwn(projectId, entry.id, authorId, changes)));
    check("trashed project cannot be deleted from", !(await repo.deleteOwn(projectId, entry.id, authorId)));
    check("repository hides trashed project entries", (await repo.listByStory(projectId, storyId)).length === 0);
    await db.update(projects).set({ deletedAt: null }).where(eq(projects.id, projectId));
    check("restore preserves entries", (await repo.listByStory(projectId, storyId)).length === 2);

    const otherEntry = both.find((item) => item.userId === otherId)!;
    await db.delete(users).where(eq(users.id, otherId));
    const orphan = await repo.findById(projectId, otherEntry.id);
    check("account deletion keeps entry and author snapshot", orphan?.userId === null && orphan.userName === "Time User1");
    check("deleted account cannot mutate entries", !(await service.updateOwn(projectId, otherId, otherEntry.id, changes)).ok);
    check("author deletes own entry", (await service.deleteOwn(projectId, authorId, entry.id)).ok);
    check("deleted entry is absent", await repo.findById(projectId, entry.id) === null);
    check("repeated deletion is rejected", !(await service.deleteOwn(projectId, authorId, entry.id)).ok);
    await db.delete(stories).where(eq(stories.id, storyId));
    const remaining = await db.select({ id: timeEntries.id }).from(timeEntries).where(eq(timeEntries.storyId, storyId));
    check("story deletion cascades to its remaining work entries", remaining.length === 0);
  } finally {
    await db.delete(stories).where(inArray(stories.projectId, projectIds));
    await db.delete(projects).where(inArray(projects.id, projectIds));
    await db.delete(users).where(inArray(users.id, userIds));
    console.log("Fixture cleanup complete");
  }
  console.log(`All ${checks} integration checks passed`);
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
