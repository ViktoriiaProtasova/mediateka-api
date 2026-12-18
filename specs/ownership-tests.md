# Tests for ownership on every /media endpoint

Roadmap item: "tests for ownership on every /media endpoint".

## Goal

Business rules 1 and 8 of `PRD.md` are checked by automated tests in `npm test` on every `/media` endpoint, so a change that lets one user see or change another user's items goes red before it ships. Rule 1: each user sees and changes only their own items. Rule 8: another user's item is reported as not found.

`PRD.md` is the source of truth for the behaviour under test. This spec says what the tests check and how they behave.

## Done when

### How the tests behave

The tests follow `specs/sort-by-rating-tests.md`, section "Running the tests", with no exception: every item is created through the API.

When a test shows that the code disagrees with `PRD.md` or with this spec, work stops and the mismatch is reported to the user: which test, what was expected, what came back. The code stays as it is. A red test is never committed.

Each test has two users, A and B. B has items of their own. The not-found response is 404 `{"message":"Media item not found"}`.

### Another user's item

- **View.** A's `GET /media/:id` on B's item returns the not-found response.
- **Change.** A's `PATCH /media/:id` on B's item returns the not-found response. A sends a body that `PATCH` accepts on an item of A's own, so the 404 comes from ownership and not from validation. Afterwards B gets the item by id with every field as before, `updatedAt` included.
- **Delete.** A's `DELETE /media/:id` on B's item returns the not-found response. Afterwards B still gets the item by id and finds it in their list.
- **List.** A's `GET /media` without parameters holds exactly A's items, and `totalItems` counts only them.
- **Create.** An item A creates with `POST /media` is visible to A. B does not see it: it is missing from B's list, and B's `GET /media/:id` on it returns the not-found response.

### Another user's item looks like a missing one

For each of `GET`, `PATCH` and `DELETE /media/:id`, A gets the same status and the same body for B's item as for an id that belongs to no item. The `PATCH` requests send the same body. A's response does not tell whether B's item exists.

### `userId` in the body

A body with `userId` is always rejected, whatever its value. Each case below has its own test for `userId` set to B's id and for `userId` set to A's own id.

- **Create.** `POST /media` with `userId` returns 400. Afterwards the item is in neither A's list nor B's list.
- **Change.** `PATCH /media/:id` with `userId` on an item of A's own returns 400. Afterwards A gets the item by id with every field as before, `updatedAt` included, and it is missing from B's list.
- **Change with another field.** `PATCH /media/:id` with `userId` and a new `title` on an item of A's own returns 400. Afterwards A gets the item by id with every field as before, the old `title` and `updatedAt` included, and it is missing from B's list.

### 400 responses

For every 400 case, the test checks:

- the body has `message`, a string, and `errors`, an object;
- the exact set of keys in `errors`: only `userId`;
- exactly one error under `userId`.

The texts come from the validation library and are left unchecked, so a library upgrade that rewords them keeps the tests green.

## Edge cases

- A `PATCH` on B's item changes nothing in it, `updatedAt` included, even though the request body is valid.
- A `DELETE` on B's item leaves it both in B's list and reachable by id.
- An id that belongs to no item gets the same answer as B's item on `GET`, `PATCH` and `DELETE /media/:id`.
- A has no items and B has some: A's `GET /media` returns 200 with an empty `items` list, `totalItems: 0` and `totalPages: 0`.
- `userId` set to A's own id is rejected like any other value.

## Out of scope

- 401 without a session: roadmap item "tests for 401 without a session on every /media endpoint".
- Ownership of the sorted and the filtered list: covered in `specs/sort-by-rating-tests.md` and `specs/filter-by-type-tests.md`. Here the list is checked without parameters.
- An invalid id in the path, such as `/media/0`, `/media/abc` or a number too large for an id.
- Validation of the `POST` and `PATCH` bodies other than `userId`.
- Which code a `PATCH` with an invalid body on B's item returns, 400 or 404.
- The rules for status, rating and completion date.
- The `/auth` endpoints.
- Deleting a user and what happens to their items; there is no such feature.
- Any check that `docs/openapi.yaml` matches the code; it stays a manual check, as in `specs/api-docs.md`.
- Any change to the behaviour of `/media`, including a fix for a mismatch a test reveals (see "How the tests behave").
