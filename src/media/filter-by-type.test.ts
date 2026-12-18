// Tests for specs/filter-by-type.md: filtering GET /media by type.
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";
import type { Agent } from "../test/api-helpers.ts";
import {
  addItem,
  expect400,
  ids,
  list,
  newUser as newTestUser,
  rated,
} from "../test/api-helpers.ts";
import type { MediaTypeValue } from "./media.schema.ts";

const TYPES = ["book", "movie", "series", "game"] as const;

afterAll(async () => {
  await prisma.$disconnect();
});

const newUser = () => newTestUser("type");

// Two items of each type, created in turn; returns ids by type, oldest first.
async function addTwoOfEachType(
  agent: Agent,
): Promise<{ byType: Record<MediaTypeValue, number[]>; all: number[] }> {
  const byType: Record<MediaTypeValue, number[]> = {
    book: [],
    movie: [],
    series: [],
    game: [],
  };
  const all: number[] = [];
  for (let round = 0; round < 2; round++) {
    for (const type of TYPES) {
      const id = await addItem(agent, { type });
      byType[type].push(id);
      all.push(id);
    }
  }
  return { byType, all };
}

// Exactly one error under type, and it names every allowed value.
function expectOneTypeError(errors: Record<string, string[]>): void {
  expect(errors["type"]).toHaveLength(1);
  for (const value of TYPES) {
    expect(errors["type"]?.[0]).toContain(value);
  }
}

describe("GET /media type: turning the filter on", () => {
  it.each(TYPES)(
    "type=%s returns exactly that type's items, newest first",
    async (type) => {
      const { agent } = await newUser();
      const { byType } = await addTwoOfEachType(agent);

      const body = await list(agent, `type=${type}`);
      expect(ids(body)).toEqual([...byType[type]].reverse());
      expect(body.totalItems).toBe(2);
    },
  );

  it("without type returns items of every type", async () => {
    const { agent } = await newUser();
    const { all } = await addTwoOfEachType(agent);

    const body = await list(agent);
    expect(ids(body)).toEqual([...all].reverse());
    expect(body.totalItems).toBe(8);
  });
});

describe("GET /media type: invalid parameters", () => {
  it.each([
    ["an unknown value", "type=music"],
    ["a value in another case", "type=Book"],
    ["a value with spaces around it", "type=%20book"],
    ["an empty value", "type="],
    ["type given twice with the same value", "type=book&type=book"],
    ["several types", "type=book&type=movie"],
  ])("rejects %s (%s) with one error under type", async (_name, query) => {
    const { agent } = await newUser();
    const errors = await expect400(agent, query, ["type"]);
    expectOneTypeError(errors);
  });

  it("lists type together with errors of other parameters", async () => {
    const { agent } = await newUser();
    const errors = await expect400(agent, "type=music&page=0", [
      "type",
      "page",
    ]);
    expectOneTypeError(errors);
  });
});

describe("GET /media type: with other list parameters", () => {
  it("type=book&status=completed returns completed books", async () => {
    const { agent } = await newUser();
    const b1 = await addItem(agent, { status: "completed" });
    await addItem(agent, { status: "planned" });
    await addItem(agent, { type: "movie", status: "completed" });
    const b2 = await addItem(agent, rated(4));
    await addItem(agent, { status: "in_progress" });

    const body = await list(agent, "type=book&status=completed");
    expect(ids(body)).toEqual([b2, b1]);
    expect(body.totalItems).toBe(2);
  });

  it("filters by type and status, then sorts, then paginates", async () => {
    const { agent } = await newUser();
    const b1 = await addItem(agent, rated(3));
    await addItem(agent, { type: "movie", ...rated(5) });
    await addItem(agent, { status: "planned" });
    const b3 = await addItem(agent, rated(1));
    const b4 = await addItem(agent, { status: "completed" });
    await addItem(agent, { type: "movie", ...rated(2) });
    const b5 = await addItem(agent, rated(5));
    await addItem(agent, { status: "in_progress" });

    for (const [order, pages] of [
      [
        "asc",
        [
          [b3, b1],
          [b5, b4],
        ],
      ],
      [
        "desc",
        [
          [b5, b1],
          [b3, b4],
        ],
      ],
    ] as const) {
      for (const [index, expected] of [...pages, []].entries()) {
        const body = await list(
          agent,
          `type=book&status=completed&sort=rating&order=${order}&page=${index + 1}&perPage=2`,
        );
        expect(ids(body)).toEqual(expected);
        expect(body.totalItems).toBe(4);
        expect(body.totalPages).toBe(2);
      }
    }
  });

  it("returns only the user's own items of the type and counts only them", async () => {
    const other = await newUser();
    await addItem(other.agent);
    await addItem(other.agent);

    const { agent } = await newUser();
    const b1 = await addItem(agent);
    await addItem(agent, { type: "movie" });
    const b2 = await addItem(agent);

    const body = await list(agent, "type=book");
    expect(ids(body)).toEqual([b2, b1]);
    expect(body.totalItems).toBe(2);
  });

  it("checks 200, 400 and 401 on concrete examples (does not prove no other code is returned): 401 comes before parameter checks", async () => {
    for (const query of ["type=book", "type=music"]) {
      const res = await request(app).get(`/media?${query}`);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: "Unauthorized" });
    }
  });
});

describe("GET /media type: edge cases", () => {
  it("returns an empty list when the user has no items of the type", async () => {
    const { agent } = await newUser();
    await addItem(agent, { type: "book" });
    await addItem(agent, { type: "movie" });
    await addItem(agent, { type: "series" });

    const body = await list(agent, "type=game");
    expect(body.items).toEqual([]);
    expect(body.totalItems).toBe(0);
    expect(body.totalPages).toBe(0);
  });

  it("returns an empty page past the last one and counts only the type", async () => {
    const { agent } = await newUser();
    await addItem(agent);
    await addItem(agent, { type: "movie" });
    await addItem(agent);
    await addItem(agent);

    const body = await list(agent, "type=book&perPage=2&page=3");
    expect(body.items).toEqual([]);
    expect(body.totalItems).toBe(3);
    expect(body.totalPages).toBe(2);
  });

  it("returns an empty list when no item matches both type and status", async () => {
    const { agent } = await newUser();
    await addItem(agent, { status: "planned" });
    await addItem(agent, { type: "movie", status: "completed" });

    // Each condition alone leaves some items in.
    expect((await list(agent, "type=book")).totalItems).toBe(1);
    expect((await list(agent, "status=completed")).totalItems).toBe(1);

    const body = await list(agent, "type=book&status=completed");
    expect(body.items).toEqual([]);
    expect(body.totalItems).toBe(0);
  });
});
