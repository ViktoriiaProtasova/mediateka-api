# mediateka-api

REST API for a personal media list: Express 5, Prisma 7 on SQLite, Zod 4, run as TypeScript directly by Node 24. Feature folders `src/auth/` and `src/media/`, each split into router (validation), controller (HTTP) and service (logic, calls `prisma` directly).

## Docs

- `PRD.md`: read before changing product behaviour (statuses, rating, completion date, ownership, accounts) or when a rule is unclear; its open questions are undecided, so ask instead of choosing.
- `ROADMAP.md`: read when choosing the next task or before starting one from it.
- `specs/`: one spec per feature; read it before implementing or changing that feature.
- `docs/openapi.yaml`: update it in the same change whenever an endpoint's parameters, request, response or errors change.

## Reuse before adding

- `validate({ body, query, params })` in `src/middleware/validate.ts` for all request validation. The parsed body replaces `req.body`; the parsed query and params go to `res.locals.query` and `res.locals.params`. Read them from there, not from `req.query` / `req.params`.
- `authenticate` and `getAuthUser(res)` in `src/middleware/authenticate.ts` for the logged-in user; `setSessionCookie` / `clearSessionCookie` / `readSessionToken` for the session cookie.
- `hashToken` in `src/helpers/hash-token.ts` for anything stored as a token hash.
- `applyCompletionRule` in `src/media/completion-rule.ts` for every change to `status`, `rating` or `completedAt`. It owns those three fields; services spread its result into Prisma `data`.
- `mediaSelect` in `src/media/media.service.ts` as the item response shape (it leaves out `userId`).
- Schemas in `src/media/media.schema.ts` (`mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema`, `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`) and `src/auth/auth.schema.ts` (`registerSchema`, `loginSchema`). Build enum schemas from `generated/prisma/enums.ts`, as these do.
- `env` in `src/config/env.ts` for configuration; add new variables to its schema and to `.env.example`.
- `newUser`, `PASSWORD`, `addItem`, `rated`, `list`, `ids`, `expect400` and `expectErrorBody` in `src/test/api-helpers.ts`: shared helpers for API tests. `newUser` returns `{ agent, userId, email }`; with `email` and `PASSWORD` a test can log the user in again. New tests import them instead of keeping their own copies.

## Checks

Run all four after a change; each must pass:

```sh
npm run lint
npm run typecheck
npm run format:check
npm test
```

Smoke check: start `npm run dev`, then `curl -i http://localhost:3000/auth/me` answers `401 {"message":"Unauthorized"}`. The smoke check only reads; logging in writes a session to `dev.db`.

Feature check: log in and create, change or delete items as the feature needs, then delete every item you created.

A new feature or behaviour change comes with tests for its spec's "Done when" items and edge cases in the same change.

## Gotchas

- Node runs the `.ts` files with type stripping: import local files with the `.ts` extension, use `import type` for types, and write no `enum`, `namespace` or constructor parameter properties (`erasableSyntaxOnly`).
- `generated/` holds the Prisma client and is gitignored; import Prisma types and enums from `generated/prisma/*.ts`.
- Errors: throw `createError(status, message)` from `http-errors` for HTTP errors; throw a `ZodError` with a `path` for a business-rule violation, so it comes out as the standard 400 `{ message, errors }` body. Express 5 forwards rejected promises, so handlers need no async wrapper.
- Ownership: every media query filters by `userId`; a missing or foreign item is `404 "Media item not found"`.
- Body schemas are `z.strictObject`, so unknown fields are rejected with 400.
- `listMediaQuerySchema` is not strict: a query parameter missing from it is silently dropped and `GET /media` still answers 200. To add a list parameter, add it to `listMediaQuerySchema`, to `list` in `src/media/media.controller.ts` (it passes fields one by one), and to `ListParams` and `list` in `src/media/media.service.ts`.
- `cookies.txt` from the README curl examples holds a live session token. `cookies*.txt` is in `.gitignore`, but still delete the file after checking: the token stays valid until the session expires or you log out.
- `npm run db:reset` erases all data in `dev.db`. The Vitest global setup deletes and recreates `test.db`.
- Windows: stopping a background `npm run dev` task can leave the `node --watch` process and its child alive on port 3000. Stop them by PID.
