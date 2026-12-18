// Shared helpers for API tests: users, items, GET /media requests and 400 body checks.
import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect } from "vitest";
import { app } from "../app.ts";
import type {
  MediaStatusValue,
  MediaTypeValue,
} from "../media/media.schema.ts";
import type { MediaItem } from "../media/media.service.ts";

export type Agent = ReturnType<typeof request.agent>;

export type ListBody = {
  items: MediaItem[];
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
};

export type ErrorBody = {
  message: unknown;
  errors: unknown;
};

export type ItemInput = {
  type?: MediaTypeValue;
  status?: MediaStatusValue;
  rating?: number;
};

// The password of every user newUser creates.
export const PASSWORD = "password123";

// A new user with a unique email; the agent keeps the session cookie.
export async function newUser(
  prefix: string,
): Promise<{ agent: Agent; userId: number; email: string }> {
  const agent = request.agent(app);
  const email = `${prefix}-${randomUUID()}@test.local`;
  const res = await agent
    .post("/auth/register")
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(201);
  return { agent, userId: (res.body as { id: number }).id, email };
}

// Creates an item through the API; the type is book unless given.
export async function addItem(
  agent: Agent,
  input: ItemInput = {},
): Promise<number> {
  const res = await agent
    .post("/media")
    .send({ title: `Item ${randomUUID()}`, type: "book", ...input });
  expect(res.status).toBe(201);
  return (res.body as MediaItem).id;
}

export const rated = (rating: number): ItemInput => ({
  status: "completed",
  rating,
});

// The query string is passed as is, so repeated parameters stay repeated.
export async function list(agent: Agent, query = ""): Promise<ListBody> {
  const res = await agent.get(`/media?${query}`);
  expect(res.status).toBe(200);
  return res.body as ListBody;
}

export function ids(body: ListBody): number[] {
  return body.items.map((item) => item.id);
}

// Checks a GET /media 400 response; see expectErrorBody.
export async function expect400(
  agent: Agent,
  query: string,
  keys: string[],
): Promise<Record<string, string[]>> {
  return expectErrorBody(await agent.get(`/media?${query}`), keys);
}

// Checks any 400 response: message is a string, errors an object with exactly `keys`.
export function expectErrorBody(
  res: request.Response,
  keys: string[],
): Record<string, string[]> {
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
