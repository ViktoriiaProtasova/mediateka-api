# Tests for filtering the media list by type

Roadmap item: "tests for every "Done when" item and edge case in specs/filter-by-type.md".

## Goal

The behaviour of `GET /media` promised in `specs/filter-by-type.md` is checked by automated tests in `npm test`, so a change that breaks the `type` filter goes red before it ships.

`specs/filter-by-type.md` is the source of truth for the behaviour under test. This spec says what the tests check and how they behave, and repeats that behaviour only where a test needs a sharper bound.

## Done when

### Coverage

- Every item in these sections of `specs/filter-by-type.md` has a test that fails when the item is broken: "Turning the filter on", "Invalid parameters", "With other list parameters".
- Every case in its "Edge cases" section has a test.

### How the tests behave

The tests follow `specs/sort-by-rating-tests.md`, section "Running the tests", with no exception: every item is created through the API.

When a test shows that the code disagrees with `specs/filter-by-type.md`, work stops and the mismatch is reported to the user: which test, what was expected, what came back. The code stays as it is. A red test is never committed.

### Specific tests

- **Each type.** The user has several items of each of the four types. For each of `book`, `movie`, `series` and `game` a separate test checks that `type=<value>` returns exactly that type's items, by id, newest first, and that `totalItems` equals their number.
- **No type.** The same kind of user, without `type`, gets all their items of all four types.
- **All parameters together.** One test sends `type`, `status`, `sort=rating`, `order`, `page` and `perPage` in one request. The user's items differ in type and status, so that `type` and `status` each leave some items out. For both `order=asc` and `order=desc`, across every page and one page past the last, the test checks the exact items on each page, their order, `totalItems` and `totalPages`.
- **Several types.** `type=book&type=movie` returns 400 with exactly one error under `type`.
- **Another user's items.** Another user has items of the same type. The first user's list with `type=book` holds only the first user's books, and `totalItems` counts only them.
- **Response codes.** Without a session, `type=book` returns 401 `{"message":"Unauthorized"}`, and so does `type=music`: the session is checked before the parameters. 200 and 400 are covered by the other tests. The test's name or description states that it checks 200, 400 and 401 on concrete examples and does not prove that no other code is returned.

### 400 responses

For every 400 case, the test checks:

- the body has `message`, a string, and `errors`, an object;
- the exact set of keys in `errors`: `type=music&page=0` gives exactly `type` and `page`; each single invalid `type` case gives only `type`;
- exactly one error under `type`;
- that the error under `type` contains each of `book`, `movie`, `series` and `game`. The rest of its wording is left unchecked, so a validation library upgrade that rewords it keeps the tests green.

## Edge cases

- No items of the requested type: 200 with an empty `items` list, `totalItems: 0` and `totalPages: 0`. The user has items of the other types.
- A page past the last one with `type`: 200 with an empty `items` list, and `totalItems` and `totalPages` count the items of that type.
- `type` together with a `status` that no item matches: 200 with an empty `items` list. The user has items of that type with other statuses and items of that status with other types, so each condition alone leaves some items in.

## Out of scope

- The "Docs" section of `specs/filter-by-type.md` (`docs/openapi.yaml` and the List line in `PRD.md`); it stays a manual check, as in `specs/api-docs.md`.
- Separate tests for the "Out of scope" items of `specs/filter-by-type.md`, except `type=book&type=movie` above. `type=book,movie` is an unknown value and needs no test of its own.
- Ownership on every `/media` endpoint: roadmap item "tests for ownership on every /media endpoint". Only the one filtered-list test above is in scope.
- The default list order for items with the same creation time: roadmap item "tests for the default list order, including items with the same creation time".
- Any change to the behaviour of `GET /media`, including a fix for a mismatch a test reveals (see "How the tests behave").
