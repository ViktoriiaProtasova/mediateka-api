// Tests for specs/sort-by-rating.md: sorting GET /media by rating.
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";
import type { MediaStatusValue } from "./media.schema.ts";
import type { MediaItem } from "./media.service.ts";

type Agent = ReturnType<typeof request.agent>;

type ListBody = {
  items: MediaItem[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
};

type ErrorBody = {
  message: unknown;
  errors: unknown;
};

type ItemInput = {
  status?: MediaStatusValue;
  rating?: number;
};

const ORDER_WITHOUT_SORT = "order is allowed only with sort=rating";

afterAll(async () => {
  await prisma.$disconnect();
});

// A new user with a unique email; the agent keeps the session cookie.
async function newUser(): Promise<{ agent: Agent; userId: number }> {
  const agent = request.agent(app);
  const email = `sort-${randomUUID()}@test.local`;
  const res = await agent
    .post("/auth/register")
    .send({ email, password: "password123" });
  expect(res.status).toBe(201);
  return { agent, userId: (res.body as { id: number }).id };
}

async function addItem(agent: Agent, input: ItemInput = {}): Promise<number> {
  const res = await agent
    .post("/media")
    .send({ title: `Item ${randomUUID()}`, type: "book", ...input });
  expect(res.status).toBe(201);
  return (res.body as MediaItem).id;
}

const rated = (rating: number): ItemInput => ({ status: "completed", rating });

// The query string is passed as is, so repeated parameters stay repeated.
async function list(agent: Agent, query = ""): Promise<ListBody> {
  const res = await agent.get(`/media?${query}`);
  expect(res.status).toBe(200);
  return res.body as ListBody;
}

function ids(body: ListBody): number[] {
  return body.items.map((item) => item.id);
}

async function expect400(
  agent: Agent,
  query: string,
  keys: string[],
): Promise<Record<string, string[]>> {
  const res = await agent.get(`/media?${query}`);
  expect(res.status).toBe(400);
  const body = res.body as ErrorBody;
  expect(typeof body.message).toBe("string");
  expect(typeof body.errors).toBe("object");
  expect(body.errors).not.toBeNull();
  expect(Array.isArray(body.errors)).toBe(false);
  const errors = body.errors as Record<string, string[]>;
  expect(Object.keys(errors).sort()).toEqual([...keys].sort());
  return errors;
}

describe("GET /media sort=rating: turning sorting on", () => {
  it("sort=rating without order puts the highest rating first", async () => {
    const { agent } = await newUser();
    const r3 = await addItem(agent, rated(3));
    const r5 = await addItem(agent, rated(5));
    const r1 = await addItem(agent, rated(1));

    expect(ids(await list(agent, "sort=rating"))).toEqual([r5, r3, r1]);
  });

  it("order=desc puts the highest rating first, order=asc the lowest", async () => {
    const { agent } = await newUser();
    const r3 = await addItem(agent, rated(3));
    const r5 = await addItem(agent, rated(5));
    const r1 = await addItem(agent, rated(1));

    expect(ids(await list(agent, "sort=rating&order=desc"))).toEqual([
      r5,
      r3,
      r1,
    ]);
    expect(ids(await list(agent, "sort=rating&order=asc"))).toEqual([
      r1,
      r3,
      r5,
    ]);
  });

  it("without sort the list is newest first", async () => {
    const { agent } = await newUser();
    const r3 = await addItem(agent, rated(3));
    const r5 = await addItem(agent, rated(5));
    const planned = await addItem(agent);
    const r1 = await addItem(agent, rated(1));

    expect(ids(await list(agent))).toEqual([r1, planned, r5, r3]);
  });
});

describe("GET /media sort=rating: order of items", () => {
  it("puts unrated items last for desc and asc and counts them in the totals", async () => {
    const { agent } = await newUser();
    const r2 = await addItem(agent, rated(2));
    const planned = await addItem(agent, { status: "planned" });
    const r5 = await addItem(agent, rated(5));
    const inProgress = await addItem(agent, { status: "in_progress" });
    const completedUnrated = await addItem(agent, { status: "completed" });
    const r4 = await addItem(agent, rated(4));
    const unrated = [completedUnrated, inProgress, planned];

    for (const [order, ratedIds] of [
      ["desc", [r5, r4, r2]],
      ["asc", [r2, r4, r5]],
    ] as const) {
      const page1 = await list(agent, `sort=rating&order=${order}&perPage=3`);
      const page2 = await list(
        agent,
        `sort=rating&order=${order}&perPage=3&page=2`,
      );
      expect(ids(page1)).toEqual(ratedIds);
      expect(ids(page2)).toEqual(unrated);
      for (const page of [page1, page2]) {
        expect(page.totalItems).toBe(6);
        expect(page.totalPages).toBe(2);
      }
    }
  });

  it("orders equal ratings and unrated items newest first whatever the order", async () => {
    const { agent } = await newUser();
    const a4 = await addItem(agent, rated(4));
    const b4 = await addItem(agent, rated(4));
    const c2 = await addItem(agent, rated(2));
    const d4 = await addItem(agent, rated(4));
    const u1 = await addItem(agent, { status: "planned" });
    const u2 = await addItem(agent, { status: "completed" });

    expect(ids(await list(agent, "sort=rating&order=desc"))).toEqual([
      d4,
      b4,
      a4,
      c2,
      u2,
      u1,
    ]);
    expect(ids(await list(agent, "sort=rating&order=asc"))).toEqual([
      c2,
      d4,
      b4,
      a4,
      u2,
      u1,
    ]);
  });

  it("keeps items with equal rating and equal creation time in the default order", async () => {
    const { userId, agent } = await newUser();
    // Stored directly: the API cannot give items the same creation time.
    const createdAt = new Date("2026-01-01T12:00:00.000Z");
    await prisma.mediaItem.createMany({
      data: ["First", "Second", "Third"].map((title) => ({
        title,
        type: "book",
        status: "completed",
        rating: 4,
        completedAt: createdAt,
        createdAt,
        userId,
      })),
    });

    const defaultOrder = ids(await list(agent));
    expect(defaultOrder).toHaveLength(3);

    // Precondition: without the last tie-break (id desc) the database must
    // return these items in another order than the default one; otherwise
    // the checks below would pass even with that rule removed.
    const withoutLastRule = await prisma.mediaItem.findMany({
      where: { userId },
      select: { id: true },
      orderBy: [
        { rating: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
    });
    expect(
      withoutLastRule.map((item) => item.id),
      "the stored items no longer check the last order rule (id desc): without it they already come in the default order",
    ).not.toEqual(defaultOrder);

    expect(ids(await list(agent, "sort=rating&order=asc"))).toEqual(
      defaultOrder,
    );
    expect(ids(await list(agent, "sort=rating&order=desc"))).toEqual(
      defaultOrder,
    );
  });
});

describe("GET /media sort=rating: invalid parameters", () => {
  it("rejects a sort value other than rating", async () => {
    const { agent } = await newUser();
    await expect400(agent, "sort=title", ["sort"]);
  });

  it.each(["DESC", "up"])(
    "rejects order=%s with exactly one error under order",
    async (value) => {
      const { agent } = await newUser();
      const errors = await expect400(agent, `sort=rating&order=${value}`, [
        "order",
      ]);
      expect(errors["order"]).toHaveLength(1);
    },
  );

  it.each(["asc", "desc"])("rejects order=%s without sort", async (value) => {
    const { agent } = await newUser();
    const errors = await expect400(agent, `order=${value}`, ["order"]);
    expect(errors["order"]).toEqual([ORDER_WITHOUT_SORT]);
  });

  it("lists order without sort together with errors of other parameters", async () => {
    const { agent } = await newUser();
    const errors = await expect400(agent, "order=asc&page=0", [
      "order",
      "page",
    ]);
    expect(errors["order"]).toEqual([ORDER_WITHOUT_SORT]);
  });

  it("lists only the invalid value under order when order is invalid and sort is missing", async () => {
    const { agent } = await newUser();
    const errors = await expect400(agent, "order=DESC&page=1", ["order"]);
    expect(errors["order"]).toHaveLength(1);
  });

  it("rejects sort given more than once", async () => {
    const { agent } = await newUser();
    await expect400(agent, "sort=rating&sort=rating", ["sort"]);
  });

  it("rejects order given more than once", async () => {
    const { agent } = await newUser();
    const errors = await expect400(agent, "sort=rating&order=asc&order=asc", [
      "order",
    ]);
    expect(errors["order"]).toHaveLength(1);
  });
});

describe("GET /media sort=rating: with other list parameters", () => {
  it("filters, then sorts, then paginates", async () => {
    const { agent } = await newUser();
    const c3 = await addItem(agent, rated(3));
    await addItem(agent, { status: "planned" });
    const c1 = await addItem(agent, rated(1));
    const cu1 = await addItem(agent, { status: "completed" });
    await addItem(agent, { status: "in_progress" });
    const c5 = await addItem(agent, rated(5));
    const c1b = await addItem(agent, rated(1));
    const cu2 = await addItem(agent, { status: "completed" });

    for (const [order, pages] of [
      [
        "asc",
        [
          [c1b, c1],
          [c3, c5],
          [cu2, cu1],
        ],
      ],
      [
        "desc",
        [
          [c5, c3],
          [c1b, c1],
          [cu2, cu1],
        ],
      ],
    ] as const) {
      for (const [index, expected] of [...pages, []].entries()) {
        const body = await list(
          agent,
          `status=completed&sort=rating&order=${order}&perPage=2&page=${index + 1}`,
        );
        expect(ids(body)).toEqual(expected);
        expect(body.totalItems).toBe(6);
        expect(body.totalPages).toBe(3);
      }
    }
  });

  it("does not change totalItems or totalPages", async () => {
    const { agent } = await newUser();
    await addItem(agent, rated(2));
    await addItem(agent, { status: "planned" });
    await addItem(agent, rated(5));
    await addItem(agent, { status: "completed" });
    await addItem(agent, rated(4));

    for (const filter of ["perPage=2", "status=completed&perPage=2"]) {
      const unsorted = await list(agent, filter);
      const sorted = await list(agent, `${filter}&sort=rating`);
      expect(sorted.totalItems).toBe(unsorted.totalItems);
      expect(sorted.totalPages).toBe(unsorted.totalPages);
    }
  });

  it("returns only the user's own items and counts only them", async () => {
    const other = await newUser();
    await addItem(other.agent, rated(5));
    await addItem(other.agent, rated(4));
    await addItem(other.agent, { status: "planned" });

    const { agent } = await newUser();
    const r3 = await addItem(agent, rated(3));
    const r1 = await addItem(agent, rated(1));
    const unrated = await addItem(agent);

    const body = await list(agent, "sort=rating");
    expect(ids(body)).toEqual([r3, r1, unrated]);
    expect(body.totalItems).toBe(3);
  });

  it("checks 200, 400 and 401 on concrete examples (does not prove no other code is returned): 401 comes before parameter checks", async () => {
    for (const query of ["sort=rating&order=asc", "sort=title"]) {
      const res = await request(app).get(`/media?${query}`);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: "Unauthorized" });
    }
  });
});

describe("GET /media sort=rating: edge cases", () => {
  it.each(["planned", "in_progress"] as const)(
    "status=%s&sort=rating returns items newest first",
    async (status) => {
      const { agent } = await newUser();
      const first = await addItem(agent, { status });
      await addItem(agent, rated(5));
      const second = await addItem(agent, { status });
      await addItem(agent, { status: "completed" });
      const third = await addItem(agent, { status });

      const body = await list(agent, `status=${status}&sort=rating`);
      expect(ids(body)).toEqual([third, second, first]);
      expect(body.totalItems).toBe(3);
    },
  );

  it("returns an empty page past the last one with sort=rating", async () => {
    const { agent } = await newUser();
    await addItem(agent, rated(3));
    await addItem(agent, rated(4));

    const body = await list(agent, "sort=rating&perPage=1&page=3");
    expect(body.items).toEqual([]);
    expect(body.totalItems).toBe(2);
    expect(body.totalPages).toBe(2);
  });
});
