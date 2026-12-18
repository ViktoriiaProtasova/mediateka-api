# Tests for 401 without a session on every /media endpoint

Roadmap item: "tests for 401 without a session on every /media endpoint".

## Goal

Every `/media` endpoint is checked by automated tests in `npm test` to refuse a request that carries no valid session, so a change that lets a client without a session read or change items goes red before it ships. The refusal is 401 `{"message":"Unauthorized"}`, and the request changes no data.

`PRD.md` (Accounts: login starts a session held in a cookie; business rule 1) and the "Response codes" tests in `specs/sort-by-rating-tests.md` and `specs/filter-by-type-tests.md` are the source of truth for the behaviour under test. This spec says what the tests check and how they behave.

## Done when

### How the tests behave

The tests follow `specs/sort-by-rating-tests.md`, section "Running the tests", with one exception: the expired-session case below sets the session's `expiresAt` directly in `test.db`. Every other piece of data is created through the API.

When a test shows that the code disagrees with `PRD.md` or with this spec, work stops and the mismatch is reported to the user: which test, what was expected, what came back. The code stays as it is. A red test is never committed.

The endpoints are `GET /media`, `POST /media`, `GET /media/:id`, `PATCH /media/:id` and `DELETE /media/:id`. The unauthorized response is 401 `{"message":"Unauthorized"}`: status and body. The owner is a separate user with a working session who owns the items the requests target.

### Ways to have no session

Each of these five cases is tested on every endpoint, with a request that would succeed for the owner: a valid body, a valid query and the id of one of the owner's items.

1. **No cookie.** The request carries no `session` cookie.
2. **Empty cookie.** The `session` cookie is present and empty.
3. **Unknown token.** The `session` cookie holds a token the server never issued. It looks like a real one: the same length and the same characters as the tokens the server issues.
4. **After logout.** The owner logs out with `POST /auth/logout`; the request then carries the owner's old token.
5. **Expired session.** The owner logs in through the API; the test then moves the `expiresAt` of that session a day into the past in `test.db`; the request carries that session's token.

Each request returns the unauthorized response.

In cases 4 and 5, the token from the login response is checked before it is invalidated: it has the shape of an issued token (43 characters of base64url) and `GET /media` with it returns 200. So a refusal comes from the logout or the expiry, not from a broken token. The unknown token of case 3 is checked against the same shape.

### Nothing changes

In each of the five cases:

- **Create.** After `POST /media`, the owner's list holds the same items as before and `totalItems` is unchanged.
- **Change.** `PATCH /media/:id` on the owner's item sends a body that `PATCH` accepts from the owner. Afterwards the owner gets the item by id with every field as before, `updatedAt` included.
- **Delete.** After `DELETE /media/:id` on the owner's item, the owner still gets the item by id and finds it in their list.
- **Read.** For `GET /media` and `GET /media/:id`, the unauthorized response is the whole check.

In cases 4 and 5 the old token is the owner's, so the owner logs in again to check the result.

### The session is checked first

In case 1 only, each request below, which with the owner's session would return 400 or 404, returns the unauthorized response:

- `GET /media` with an invalid parameter, such as `page=0`.
- `POST /media` with an invalid body: no `title`; an unknown `type`; a `userId` field. One test each.
- `GET`, `PATCH` and `DELETE /media/:id` with an invalid id: `abc` and `0`.
- `GET`, `PATCH` and `DELETE /media/:id` with an id that belongs to no item.
- `GET`, `PATCH` and `DELETE /media/:id` on another user's item: 401, not 404.
- `PATCH /media/:id` with an invalid body on an existing item.

Each test first sends the same request with a session and checks that it returns the 400 or 404 above; for another user's item that session belongs to a user who does not own it. Then the request without a cookie returns the unauthorized response.

## Edge cases

- A token that worked until logout stops working right after it, on every endpoint.
- A session whose `expiresAt` has passed is refused even though its row still has a valid token.
- A request without a session on another user's item answers 401, so it tells nothing about whether the item exists.
- An unauthorized `PATCH` with a valid body leaves `updatedAt` as it was.
- An unauthorized `POST` with a body that would be valid creates nothing.

## Out of scope

- The `/auth` endpoints, including `GET /auth/me` and `POST /auth/logout` without a session.
- The `/docs` page and any check that `docs/openapi.yaml` matches the code; these stay a manual check, as in `specs/api-docs.md`.
- Headers of the 401 response, such as whether `Set-Cookie` clears the cookie. Only the status and body are checked.
- What happens to an expired or logged-out session in the database, whether it is deleted or kept. Only that it no longer gives access is checked.
- The expiry boundary: a session whose `expiresAt` equals the current moment. Only a session whose expiry has clearly passed is tested.
- Other malformed cookies: several `session` cookies, a very long token, a token with invalid characters.
- Requests with other errors in cases 2 to 5.
- Any change to the behaviour of `/media` or of authentication, including a fix for a mismatch a test reveals (see "How the tests behave").
