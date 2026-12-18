// Tests for specs/unauthorized-tests.md: every /media endpoint refuses a request without a valid session.
import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";
import { hashToken } from "../helpers/hash-token.ts";
import type { Agent } from "../test/api-helpers.ts";
import {
  PASSWORD,
  addItem,
  expectErrorBody,
  ids,
  list,
  newUser,
} from "../test/api-helpers.ts";
import type { MediaItem } from "./media.service.ts";

const UNAUTHORIZED = { message: "Unauthorized" };
const NOT_FOUND = { message: "Media item not found" };
const PATCH_BODY = { title: "New title" };
const DAY_MS = 24 * 60 * 60 * 1000;

type Owner = Awaited<ReturnType<typeof newUser>>;

afterAll(async () => {
  await prisma.$disconnect();
});

function expectUnauthorized(res: request.Response): void {
  expect(res.status).toBe(401);
  expect(res.body).toEqual(UNAUTHORIZED);
}

// The shape of the tokens createSession issues: 32 random bytes in base64url.
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

// Logs in through the API and returns the session token from Set-Cookie,
// after checking that the token gives access.
async function login(email: string): Promise<string> {
  const res = await request(app)
    .post("/auth/login")
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  const header: unknown = res.headers["set-cookie"];
  const cookies = Array.isArray(header) ? (header as string[]) : [];
  const match = cookies
    .map((cookie) => /^session=([^;]*)/.exec(cookie))
    .find((m) => m !== null);
  const token = match?.[1] ?? "";
  expect(token).toMatch(TOKEN_FORMAT);
  expect((await anon("get", "/media", token)).status).toBe(200);
  return token;
}

// A new agent with a fresh session of the owner.
async function loginAgain(email: string): Promise<Agent> {
  const agent = request.agent(app);
  const res = await agent
    .post("/auth/login")
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

// Sends a request without the agent's cookie jar; `token` becomes the session cookie when given.
type Method = "get" | "post" | "patch" | "delete";
function anon(method: Method, path: string, token: string | undefined) {
  const req = request(app)[method](path);
  return token === undefined ? req : req.set("Cookie", `session=${token}`);
}

async function snapshot(agent: Agent, id: number): Promise<MediaItem> {
  const res = await agent.get(`/media/${id}`);
  expect(res.status).toBe(200);
  return res.body as MediaItem;
}

// An id that belongs to no item: the user creates an item and deletes it.
async function missingId(agent: Agent): Promise<number> {
  const id = await addItem(agent);
  expect((await agent.delete(`/media/${id}`)).status).toBe(204);
  return id;
}

type Case = {
  name: string;
  // Returns the session cookie value to send, or undefined for no cookie.
  token: (owner: Owner) => Promise<string | undefined>;
  // The old token is the owner's, so the owner logs in again to check.
  relogin: boolean;
};

const CASES: Case[] = [
  {
    name: "no cookie",
    token: () => Promise.resolve(undefined),
    relogin: false,
  },
  { name: "empty cookie", token: () => Promise.resolve(""), relogin: false },
  {
    name: "unknown token",
    // Same length and characters as the tokens createSession issues.
    token: () => {
      const token = randomBytes(32).toString("base64url");
      expect(token).toMatch(TOKEN_FORMAT);
      return Promise.resolve(token);
    },
    relogin: false,
  },
  {
    name: "after logout",
    token: async (owner) => {
      const token = await login(owner.email);
      const res = await request(app)
        .post("/auth/logout")
        .set("Cookie", `session=${token}`);
      expect(res.status).toBe(204);
      return token;
    },
    relogin: true,
  },
  {
    name: "expired session",
    token: async (owner) => {
      const token = await login(owner.email);
      await prisma.session.update({
        where: { tokenHash: hashToken(token) },
        data: { expiresAt: new Date(Date.now() - DAY_MS) },
      });
      return token;
    },
    relogin: true,
  },
];

const checker = async (c: Case, owner: Owner): Promise<Agent> =>
  c.relogin ? loginAgain(owner.email) : owner.agent;

describe.each(CASES)("without a session ($name)", (c) => {
  it("GET /media returns unauthorized", async () => {
    const owner = await newUser("unauth");
    await addItem(owner.agent);
    const token = await c.token(owner);
    expectUnauthorized(await anon("get", "/media?page=1", token));
  });

  it("GET /media/:id returns unauthorized", async () => {
    const owner = await newUser("unauth");
    const id = await addItem(owner.agent);
    const token = await c.token(owner);
    expectUnauthorized(await anon("get", `/media/${id}`, token));
  });

  it("POST /media returns unauthorized and creates nothing", async () => {
    const owner = await newUser("unauth");
    await addItem(owner.agent);
    const before = await list(owner.agent);
    const token = await c.token(owner);

    const title = `Item ${randomUUID()}`;
    const res = await anon("post", "/media", token).send({
      title,
      type: "book",
    });
    expectUnauthorized(res);

    const after = await list(await checker(c, owner));
    expect(ids(after)).toEqual(ids(before));
    expect(after.totalItems).toBe(before.totalItems);
    expect(after.items.map((item) => item.title)).not.toContain(title);
  });

  it("PATCH /media/:id returns unauthorized and changes nothing", async () => {
    const owner = await newUser("unauth");
    // The same body is accepted from the owner on another item.
    const other = await addItem(owner.agent);
    expect(
      (await owner.agent.patch(`/media/${other}`).send(PATCH_BODY)).status,
    ).toBe(200);
    const id = await addItem(owner.agent);
    const before = await snapshot(owner.agent, id);
    const token = await c.token(owner);

    const res = await anon("patch", `/media/${id}`, token).send(PATCH_BODY);
    expectUnauthorized(res);

    expect(await snapshot(await checker(c, owner), id)).toEqual(before);
  });

  it("DELETE /media/:id returns unauthorized and keeps the item", async () => {
    const owner = await newUser("unauth");
    const id = await addItem(owner.agent);
    const token = await c.token(owner);

    expectUnauthorized(await anon("delete", `/media/${id}`, token));

    const agent = await checker(c, owner);
    expect((await agent.get(`/media/${id}`)).status).toBe(200);
    expect(ids(await list(agent))).toContain(id);
  });
});

// Case 1 only: each request first gets 400 or 404 with the owner's session,
// then 401 without a cookie.
describe("without a session: the session is checked first", () => {
  it("GET /media with page=0", async () => {
    const owner = await newUser("unauth");
    expectErrorBody(await owner.agent.get("/media?page=0"), ["page"]);
    expectUnauthorized(await anon("get", "/media?page=0", undefined));
  });

  it.each([
    ["no title", { type: "book" }, ["title"]],
    ["an unknown type", { title: "Item", type: "podcast" }, ["type"]],
    ["a userId field", { title: "Item", type: "book", userId: 1 }, ["userId"]],
  ] as const)("POST /media with %s", async (_name, body, keys) => {
    const owner = await newUser("unauth");
    expectErrorBody(await owner.agent.post("/media").send(body), [...keys]);
    expectUnauthorized(await anon("post", "/media", undefined).send(body));
  });

  const sendAs = {
    GET: (agent: Agent | undefined, id: number | string) =>
      agent
        ? agent.get(`/media/${id}`)
        : anon("get", `/media/${id}`, undefined),
    PATCH: (agent: Agent | undefined, id: number | string) =>
      (agent
        ? agent.patch(`/media/${id}`)
        : anon("patch", `/media/${id}`, undefined)
      ).send(PATCH_BODY),
    DELETE: (agent: Agent | undefined, id: number | string) =>
      agent
        ? agent.delete(`/media/${id}`)
        : anon("delete", `/media/${id}`, undefined),
  };
  const METHODS = ["GET", "PATCH", "DELETE"] as const;

  it.each(
    METHODS.flatMap((method) =>
      ["abc", "0"].map((id) => [method, id] as const),
    ),
  )("%s /media/:id with the invalid id %s", async (method, id) => {
    const owner = await newUser("unauth");
    expectErrorBody(await sendAs[method](owner.agent, id), ["id"]);
    expectUnauthorized(await sendAs[method](undefined, id));
  });

  it.each(METHODS)("%s /media/:id with an id of no item", async (method) => {
    const owner = await newUser("unauth");
    const id = await missingId(owner.agent);
    const res = await sendAs[method](owner.agent, id);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expectUnauthorized(await sendAs[method](undefined, id));
  });

  it.each(METHODS)(
    "%s /media/:id on another user's item returns 401, not 404",
    async (method) => {
      const owner = await newUser("unauth-owner");
      const other = await newUser("unauth-other");
      const id = await addItem(owner.agent);
      const res = await sendAs[method](other.agent, id);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
      expectUnauthorized(await sendAs[method](undefined, id));
    },
  );

  it("PATCH /media/:id with an invalid body on an existing item", async () => {
    const owner = await newUser("unauth");
    const id = await addItem(owner.agent);
    const body = { rating: 11 };
    expectErrorBody(await owner.agent.patch(`/media/${id}`).send(body), [
      "rating",
    ]);
    expectUnauthorized(
      await anon("patch", `/media/${id}`, undefined).send(body),
    );
  });
});
