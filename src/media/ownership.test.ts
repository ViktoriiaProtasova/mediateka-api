// Tests for specs/ownership-tests.md: each user sees and changes only their own items.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma.ts";
import type { Agent } from "../test/api-helpers.ts";
import {
  addItem,
  expectErrorBody,
  ids,
  list,
  newUser as newTestUser,
} from "../test/api-helpers.ts";
import type { MediaItem } from "./media.service.ts";

const NOT_FOUND = { message: "Media item not found" };
const PATCH_BODY = { title: "New title" };

afterAll(async () => {
  await prisma.$disconnect();
});

// Two users, A and B; B has two items of their own, bItem is the first.
async function twoUsers() {
  const a = await newTestUser("owner-a");
  const b = await newTestUser("owner-b");
  const bItem = await addItem(b.agent);
  await addItem(b.agent);
  return { a, b, bItem };
}

const send = {
  GET: (agent: Agent, id: number) => agent.get(`/media/${id}`),
  PATCH: (agent: Agent, id: number) =>
    agent.patch(`/media/${id}`).send(PATCH_BODY),
  DELETE: (agent: Agent, id: number) => agent.delete(`/media/${id}`),
};

async function snapshot(agent: Agent, id: number): Promise<MediaItem> {
  const res = await send.GET(agent, id);
  expect(res.status).toBe(200);
  return res.body as MediaItem;
}

// An id that belongs to no item: A creates an item and deletes it.
async function missingId(agent: Agent): Promise<number> {
  const id = await addItem(agent);
  expect((await agent.delete(`/media/${id}`)).status).toBe(204);
  return id;
}

describe("ownership: another user's item", () => {
  it("GET /media/:id on B's item returns not found", async () => {
    const { a, bItem } = await twoUsers();
    const res = await send.GET(a.agent, bItem);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it("PATCH /media/:id on B's item returns not found and changes nothing", async () => {
    const { a, b, bItem } = await twoUsers();
    // The same body is accepted on A's own item.
    const own = await addItem(a.agent);
    expect((await send.PATCH(a.agent, own)).status).toBe(200);

    const before = await snapshot(b.agent, bItem);
    const res = await send.PATCH(a.agent, bItem);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect(await snapshot(b.agent, bItem)).toEqual(before);
  });

  it("DELETE /media/:id on B's item returns not found and keeps it", async () => {
    const { a, b, bItem } = await twoUsers();
    const res = await send.DELETE(a.agent, bItem);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect((await send.GET(b.agent, bItem)).status).toBe(200);
    expect(ids(await list(b.agent))).toContain(bItem);
  });

  it("GET /media holds exactly A's items and counts only them", async () => {
    const { a } = await twoUsers();
    const a1 = await addItem(a.agent);
    const a2 = await addItem(a.agent);
    const body = await list(a.agent);
    expect(ids(body)).toEqual([a2, a1]);
    expect(body.totalItems).toBe(2);
  });

  it("GET /media is empty when A has no items and B has some", async () => {
    const { a } = await twoUsers();
    const body = await list(a.agent);
    expect(body.items).toEqual([]);
    expect(body.totalItems).toBe(0);
    expect(body.totalPages).toBe(0);
  });

  it("an item A creates is visible to A and not to B", async () => {
    const { a, b } = await twoUsers();
    const id = await addItem(a.agent);
    expect((await send.GET(a.agent, id)).status).toBe(200);
    expect(ids(await list(a.agent))).toContain(id);

    expect(ids(await list(b.agent))).not.toContain(id);
    const res = await send.GET(b.agent, id);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });
});

describe("ownership: another user's item looks like a missing one", () => {
  it.each(["GET", "PATCH", "DELETE"] as const)(
    "%s /media/:id answers the same for B's item and for a missing id",
    async (method) => {
      const { a, bItem } = await twoUsers();
      const missing = await missingId(a.agent);
      const foreign = await send[method](a.agent, bItem);
      const absent = await send[method](a.agent, missing);
      expect(foreign.status).toBe(absent.status);
      expect(foreign.body).toEqual(absent.body);
    },
  );
});

describe("ownership: userId in the body", () => {
  type Users = Awaited<ReturnType<typeof twoUsers>>;
  const USER_IDS: [string, (u: Users) => number][] = [
    ["B's id", (u) => u.b.userId],
    ["A's own id", (u) => u.a.userId],
  ];

  function expectUserIdError(res: Parameters<typeof expectErrorBody>[0]) {
    const errors = expectErrorBody(res, ["userId"]);
    expect(errors["userId"]).toHaveLength(1);
  }

  it.each(USER_IDS)(
    "POST /media with userId set to %s returns 400 and creates nothing",
    async (_name, pick) => {
      const users = await twoUsers();
      const { a, b } = users;
      const title = `Item ${randomUUID()}`;
      const res = await a.agent
        .post("/media")
        .send({ title, type: "book", userId: pick(users) });
      expectUserIdError(res);

      const listA = await list(a.agent);
      const listB = await list(b.agent);
      expect(listA.totalItems).toBe(0);
      expect(listB.totalItems).toBe(2);
      for (const body of [listA, listB]) {
        expect(body.items.map((item) => item.title)).not.toContain(title);
      }
    },
  );

  it.each(USER_IDS)(
    "PATCH /media/:id with userId set to %s returns 400 and changes nothing",
    async (_name, pick) => {
      const users = await twoUsers();
      const { a, b } = users;
      const id = await addItem(a.agent);
      const before = await snapshot(a.agent, id);

      const res = await a.agent
        .patch(`/media/${id}`)
        .send({ userId: pick(users) });
      expectUserIdError(res);
      expect(await snapshot(a.agent, id)).toEqual(before);
      expect(ids(await list(b.agent))).not.toContain(id);
    },
  );

  it.each(USER_IDS)(
    "PATCH /media/:id with userId set to %s and a new title returns 400 and changes nothing",
    async (_name, pick) => {
      const users = await twoUsers();
      const { a, b } = users;
      const id = await addItem(a.agent);
      const before = await snapshot(a.agent, id);

      const res = await a.agent
        .patch(`/media/${id}`)
        .send({ userId: pick(users), title: "New title" });
      expectUserIdError(res);
      expect(await snapshot(a.agent, id)).toEqual(before);
      expect(ids(await list(b.agent))).not.toContain(id);
    },
  );
});
