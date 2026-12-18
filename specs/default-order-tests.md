# Tests for the default list order

Roadmap item: "tests for the default list order, including items with the same creation time; the same-creation-time rule is stated in one sentence in the List line of `PRD.md` and in the `GET /media` description in `docs/openapi.yaml`, in the same commit as the tests".

## Goal

The order of `GET /media` without `sort` is checked by automated tests in `npm test`, so a change that reorders the default list goes red before it ships. That includes items with exactly the same creation time, whose order no document has stated until now; this change also writes that rule down in `PRD.md` and `docs/openapi.yaml`.

`PRD.md` (List: newest first by default) and the rule below are the source of truth for the behaviour under test. This spec says what the tests check and how they behave.

## The rule

In `GET /media` without `sort`:

- Creation time decides first: an item with a later creation time comes before one with an earlier creation time, even when it was added to the list earlier.
- Changing an item does not move it: the order follows creation time, not the time of the last change.
- The **tie-break**: among items with exactly the same creation time, the item added to the list later comes first. The tie-break applies only to equal creation times and never overrides them.
- The `status` and `type` filters only leave items out. The items they keep, same-time items included, come in the same relative order as in the unfiltered list.
- Pagination only splits the list. Read page after page, every item appears exactly once, and the pages together give the same order as the whole list on one page.

## Done when

### How the tests behave

The tests follow `specs/sort-by-rating-tests.md`, section "Running the tests", with one exception: items that need exactly the same creation time, or a creation time earlier than that of items added before them, are stored directly in `test.db`, because the API sets the creation time itself and cannot give items such times. A test that needs such items may store all of its items directly, so that their creation times are set in one place. Every other piece of data is created through the API.

A test with stored same-time items checks that its data still tests the tie-break: ordered by creation time alone, without the tie-break, those items must come back in an order other than the expected one. When the two orders match, the test fails with a message that its data no longer checks the tie-break.

When a test shows that the code disagrees with `PRD.md` or with this spec, work stops and the mismatch is reported to the user: which test, what was expected, what came back. The code stays as it is. A red test is never committed.

### Specific tests

- **Newest first.** Items created one after another through the API come newest first, checked by id.
- **Same creation time.** Several items stored with exactly the same creation time come in the order of the tie-break: the one added last comes first.
- **Creation time before the tie-break.** One list mixes a same-time group with items of earlier and later creation times, and holds at least one item added to the list later than others but with an earlier creation time. The whole list comes in the order of the rule: creation time first, the tie-break only inside the same-time group.
- **Across pages.** A same-time group spans several pages. The test reads every page in a row: each item appears exactly once, none is missing, and the pages together give the same order as the list on one page. One page past the last returns 200 with an empty `items` list, and `totalItems` and `totalPages` count every item. Sending the same requests again gives the same order.
- **Change does not move.** For each of `title`, `type`, `status` and `rating`, a `PATCH /media/:id` on an item that is neither first nor last in the list leaves the default list in exactly the same order as before the change.
- **With filters.** The same-time items differ in `status` and `type`, so each filter leaves some of them out. With `status`, with `type` and with both, the items in the response come in the same relative order as in the unfiltered list.

### Red runs

Each of these two breaks of the default order turns at least one test red:

- the tie-break is removed, so same-time items are ordered by creation time alone;
- the list is ordered by when items were added alone, ignoring creation time.

### Docs

In the same commit as the tests, one sentence states the tie-break:

- in `PRD.md`, section Features, the List line;
- in `docs/openapi.yaml`, the description of `GET /media`.

## Edge cases

- All items of the list have the same creation time: the whole list is in the order of the tie-break.
- An item added later with an earlier creation time comes after items with a later creation time.
- A same-time group split across a page boundary: no item appears on both pages, and none falls between them.
- A filter that leaves only some of a same-time group: those items keep their relative order.
- The same request sent twice gives the same order.
- A page past the last one, when a same-time group spans the pages: 200 with an empty `items` list.
- The most recently changed item stays at its place; it does not move to the top.

## Out of scope

- The order with `sort=rating`, including ties on rating and creation time: covered in `specs/sort-by-rating-tests.md`.
- 401 without a session: covered in `specs/unauthorized-tests.md`.
- Ownership of the list: covered in `specs/ownership-tests.md`, `specs/sort-by-rating-tests.md` and `specs/filter-by-type-tests.md`.
- 400 responses for invalid list parameters: covered in the sort and filter test specs.
- Oldest first or any other order without `sort`; there is no such feature.
- Any check that `PRD.md` or `docs/openapi.yaml` matches the code; it stays a manual check, as in `specs/api-docs.md`.
- Any change to the behaviour of `GET /media`, including a fix for a mismatch a test reveals (see "How the tests behave"). The one sentence in each of the two docs above is the only change besides the tests.
