# Tests for sorting the media list by rating

Roadmap item: "tests: automated tests for every "Done when" item and edge case in specs/sort-by-rating.md, an npm test script and the command in CLAUDE.md".

## Goal

The behaviour of `GET /media` promised in `specs/sort-by-rating.md` is checked by automated tests that run with one command, so a change that breaks sorting goes red before it ships. From now on, a new feature or behaviour change arrives together with its tests.

`specs/sort-by-rating.md` is the source of truth for the behaviour under test; this spec says what the tests check and how they behave, and repeats that behaviour only where a test needs a sharper bound.

## Done when

### Coverage

- Every item in these sections of `specs/sort-by-rating.md` has a test that fails when the item is broken: "Turning sorting on", "Order of items", "Invalid parameters", "With other list parameters".
- Every case in its "Edge cases" section has a test.

### Running the tests

- `npm test` runs every test once and exits. It exits with code 0 when all tests pass and a non-zero code when any test fails.
- The tests read and write only `test.db`, which is created anew on every run. `dev.db` is the same after a run as before it.
- Each test is independent: it passes when run alone and in any order with the others. Each test has its own user with a unique email and its own items.
- Tests create their data through the API, as a client would. The one exception is the test for equal rating and equal creation time below.
- Tests wait on nothing but the requests they make: no fixed delays or sleeps. There is no hard limit on how long `npm test` takes.

### When a test goes red

When a test shows that the code disagrees with `specs/sort-by-rating.md`, work stops and the mismatch is reported to the user: which test, what was expected, what came back. The code stays as it is. A red test is never committed.

### Specific tests

- **Equal rating and equal creation time.** The test stores several items with exactly the same rating and the same creation time, bypassing the API. With `sort=rating`, for both `order=asc` and `order=desc`, these items come in the same relative order as in `GET /media` without `sort`. The test goes red when the last tie-break rule is removed from the rating sort: the items are stored so that their order without that rule differs from the default order. The test checks this itself: a direct query with the same sort but without the last tie-break must return the items in an order other than the default one; when the two orders match, the test fails with a message that its data no longer checks the last tie-break rule.
- **Filter, sort, paginate.** The user has items of several statuses, so that `status` leaves some out. Across several pages, the test checks the exact items on each page, their order, `totalItems` and `totalPages`.
- **Another user's items.** Another user has rated items. The first user's list with `sort=rating` holds only the first user's items, and `totalItems` counts only them.
- **Response codes.** Without a session, `sort=rating&order=asc` returns 401 `{"message":"Unauthorized"}`, and so does `sort=title`: the session is checked before the parameters. 200 and 400 are covered by the other tests. The test's name or description states that it checks 200, 400 and 401 on concrete examples and does not prove that no other code is returned.

### 400 responses

For every 400 case, the test checks:

- the body has `message`, a string, and `errors`, an object;
- the exact set of keys in `errors`: `order=asc&page=0` gives exactly `order` and `page`; `order=DESC&page=1` gives only `order`;
- exactly one error under `order` when `order` has an invalid value;
- the exact text only where `specs/sort-by-rating.md` gives it: `order is allowed only with sort=rating`. Texts from the validation library are left unchecked, so a library upgrade that rewords them keeps the tests green.

### CLAUDE.md

- Checks lists `npm test` beside lint, typecheck and format check, and it must pass like them.
- The line saying there are no tests and no `test` script is gone.
- CLAUDE.md says that a new feature or behaviour change comes with tests for its "Done when" items and edge cases in the same change.

## Edge cases

- A `test.db` left by an earlier run, including an interrupted one, does not change any result.
- Running the whole suite again gives the same result.
- `status=planned&sort=rating` and `status=in_progress&sort=rating` each have their own test: both return items newest first.
- `npm test` passes while `npm run dev` is running at the same time.

## Out of scope

- The "Docs" section of `specs/sort-by-rating.md` and any check that `docs/openapi.yaml` matches the code; these stay a manual check, as in `specs/api-docs.md`.
- Separate tests for the "Out of scope" items of `specs/sort-by-rating.md`. A `sort` value other than `rating` is already covered by the 400 tests.
- The `type` filter, including with sorting: roadmap item "tests for every "Done when" item and edge case in specs/filter-by-type.md".
- Ownership on every `/media` endpoint: roadmap item "tests for ownership on every /media endpoint". Only the one sorted-list test above is in scope.
- Any change to the behaviour of `GET /media`, including a fix for a mismatch a test reveals (see "When a test goes red").
