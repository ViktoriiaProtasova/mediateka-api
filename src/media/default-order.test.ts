// Tests for specs/default-order-tests.md: the order of GET /media without sort.
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma.ts";
import {
  addItem,
  ids,
  list,
  newUser as newTestUser,
  rated,
} from "../test/api-helpers.ts";
import type { Agent } from "../test/api-helpers.ts";
import type { MediaStatusValue, MediaTypeValue } from "./media.schema.ts";

afterAll(async () => {
  await prisma.$disconnect();
});

const newUser = () => newTestUser("order");

type StoredItem = {
  createdAt: Date;
  type?: MediaTypeValue;
  status?: MediaStatusValue;
};

const T1 = new Date("2026-01-01T10:00:00.000Z");
const T2 = new Date("2026-01-01T11:00:00.000Z");
const T3 = new Date("2026-01-01T12:00:00.000Z");
const T4 = new Date("2026-01-01T13:00:00.000Z");

// Stored directly, one by one in the given order: the API cannot give items
// the same creation time. Returns the ids in the order they were added.
async function store(userId: number, items: StoredItem[]): Promise<number[]> {
  const stored: number[] = [];
  for (const [index, { createdAt, type, status }] of items.entries()) {
    const item = await prisma.mediaItem.create({
      data: {
        title: `Stored ${index}`,
        type: type ?? "book",
        status: status ?? "planned",
        completedAt: status === "completed" ? createdAt : null,
        createdAt,
        userId,
      },
      select: { id: true },
    });
    stored.push(item.id);
  }
  return stored;
}

// Precondition: ordered by creation time alone, without the tie-break, the
// items must come in another order than `expected`; otherwise the test would
// pass even with the tie-break removed.
async function expectDataChecksTieBreak(userId: number, expected: number[]) {
  const byCreationTimeAlone = await prisma.mediaItem.findMany({
    where: { userId },
    select: { id: true },
    orderBy: { createdAt: "desc" },
  });
  expect(
    byCreationTimeAlone.map((item) => item.id),
    "the stored items no longer check the tie-break (added later first): ordered by creation time alone they already come in the expected order",
  ).not.toEqual(expected);
}

// Reads every page in a row plus one past the last one.
async function readAllPages(
  agent: Agent,
  perPage: number,
  totalItems: number,
): Promise<number[]> {
  const totalPages = Math.ceil(totalItems / perPage);
  const all: number[] = [];
  for (let page = 1; page <= totalPages; page++) {
    const body = await list(agent, `perPage=${perPage}&page=${page}`);
    expect(body.totalItems).toBe(totalItems);
    expect(body.totalPages).toBe(totalPages);
    all.push(...ids(body));
  }
  const past = await list(agent, `perPage=${perPage}&page=${totalPages + 1}`);
  expect(past.items).toEqual([]);
  expect(past.totalItems).toBe(totalItems);
  expect(past.totalPages).toBe(totalPages);
  return all;
}

describe("GET /media default order", () => {
  it("returns items created through the API newest first", async () => {
    const { agent } = await newUser();
    const first = await addItem(agent);
    const second = await addItem(agent, { type: "movie" });
    const third = await addItem(agent, rated(4));
    const fourth = await addItem(agent, { status: "in_progress" });

    expect(ids(await list(agent))).toEqual([fourth, third, second, first]);
  });

  it("puts the item added later first among items with the same creation time", async () => {
    const { agent, userId } = await newUser();
    const [a, b, c, d] = await store(userId, [
      { createdAt: T2 },
      { createdAt: T2 },
      { createdAt: T2 },
      { createdAt: T2 },
    ]);
    const expected = [d, c, b, a];
    await expectDataChecksTieBreak(userId, expected);

    expect(ids(await list(agent))).toEqual(expected);
  });

  it("orders by creation time first and uses the tie-break only inside a same-time group", async () => {
    const { agent, userId } = await newUser();
    // Added in this order; `late` is added after the group with an earlier time.
    const [x, g1, g2, late, g3, z] = await store(userId, [
      { createdAt: T3 },
      { createdAt: T2 },
      { createdAt: T2 },
      { createdAt: T1 },
      { createdAt: T2 },
      { createdAt: T4 },
    ]);
    const expected = [z, x, g3, g2, g1, late];
    await expectDataChecksTieBreak(userId, expected);

    expect(ids(await list(agent))).toEqual(expected);
  });

  it("splits a same-time group across pages with every item exactly once, past-the-last page empty, the same on a repeat", async () => {
    const { agent, userId } = await newUser();
    const stored = await store(
      userId,
      Array.from({ length: 5 }, () => ({ createdAt: T2 })),
    );
    const expected = [...stored].reverse();
    await expectDataChecksTieBreak(userId, expected);

    const onePage = ids(await list(agent));
    expect(onePage).toEqual(expected);

    const paged = await readAllPages(agent, 2, 5);
    expect(paged).toEqual(onePage);
    expect(new Set(paged).size).toBe(5);

    expect(await readAllPages(agent, 2, 5)).toEqual(paged);
    expect(ids(await list(agent))).toEqual(onePage);
  });

  it.each([
    ["title", { title: "Changed title" }],
    ["type", { type: "game" }],
    ["status", { status: "in_progress" }],
    ["rating", { rating: 5 }],
  ] as const)(
    "PATCH %s does not move the item in the default list",
    async (_field, change) => {
      const { agent } = await newUser();
      await addItem(agent);
      await addItem(agent, { type: "movie" });
      // The changed item is neither first nor last; rated so a rating change is allowed.
      const middle = await addItem(agent, rated(3));
      await addItem(agent, { status: "in_progress" });
      await addItem(agent, { type: "series" });

      const before = ids(await list(agent));
      expect(before.indexOf(middle)).toBe(2);

      const res = await agent.patch(`/media/${middle}`).send(change);
      expect(res.status).toBe(200);

      expect(ids(await list(agent))).toEqual(before);
    },
  );

  it("keeps the relative order of same-time items with status, type and both filters", async () => {
    const { agent, userId } = await newUser();
    const items: StoredItem[] = [
      { createdAt: T2, type: "book", status: "completed" },
      { createdAt: T2, type: "movie", status: "completed" },
      { createdAt: T2, type: "book", status: "planned" },
      { createdAt: T2, type: "movie", status: "planned" },
      { createdAt: T2, type: "book", status: "completed" },
      { createdAt: T2, type: "movie", status: "in_progress" },
      { createdAt: T2, type: "book", status: "completed" },
    ];
    const stored = await store(userId, items);
    const unfiltered = ids(await list(agent));
    expect(unfiltered).toEqual([...stored].reverse());
    await expectDataChecksTieBreak(userId, unfiltered);

    const byId = new Map(stored.map((id, index) => [id, items[index]]));
    for (const [query, keep] of [
      ["status=completed", (item: StoredItem) => item.status === "completed"],
      ["type=book", (item: StoredItem) => item.type === "book"],
      [
        "status=completed&type=book",
        (item: StoredItem) =>
          item.status === "completed" && item.type === "book",
      ],
    ] as const) {
      const expected = unfiltered.filter((id) => keep(byId.get(id)!));
      // The filter leaves some same-time items out and keeps several.
      expect(expected.length).toBeGreaterThan(1);
      expect(expected.length).toBeLessThan(unfiltered.length);

      const body = await list(agent, query);
      expect(ids(body)).toEqual(expected);
      expect(body.totalItems).toBe(expected.length);
    }
  });
});
