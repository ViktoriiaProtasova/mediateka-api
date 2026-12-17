# Sort the media list by rating

Roadmap item: "sort the media list by rating".

## Goal

A user can order their own list in `GET /media` by rating, highest or lowest first, to find their best and worst completed items. Without asking for it, the list keeps its current order, newest first.

## Done when

### Turning sorting on

- `sort=rating` orders the list by rating.
- `order` sets the direction: `desc` puts the highest rating first, `asc` the lowest. With `sort=rating` and no `order`, the direction is `desc`.
- Without `sort`, the list is ordered as today, newest first.

### Order of items

- Items without a rating always come last, after every rated item, for both `desc` and `asc`. They stay in the list and count towards `totalItems` and `totalPages`.
- Items with the same rating are ordered newest first, whatever the `order`. Items without a rating are ordered the same way among themselves. `asc` reverses only the order of ratings, never the order of dates.
- Items with the same rating and the same creation time are in the same order as in the default list.

### Invalid parameters

Each case returns 400 with the standard `{ message, errors }` body, the problem listed under the parameter's name:

- `sort` with any value other than `rating`.
- `order` with any value other than `asc` or `desc`. Values are case-sensitive: `order=DESC` is 400.
- `order` without `sort`: the error is under `order`, because `order` works only together with `sort`. Its text is `order is allowed only with sort=rating`. It comes together with the errors of other parameters: `order=asc&page=0` lists both `order` and `page`. When `order` itself has an invalid value, only that error is listed under `order`.

### With other list parameters

- `status`, `sort`, `order`, `page` and `perPage` work together: the list is filtered first, then sorted, then split into pages.
- Sorting does not change `totalItems` or `totalPages`.
- `GET /media` still returns only 200, 400 and 401.

### Docs

- `docs/openapi.yaml` describes `sort` and `order`, their default and the new 400 cases, with examples.
- `PRD.md`, section Features, the List line mentions sorting by rating. This change ships with the code.

## Edge cases

- `status=planned&sort=rating` (or `in_progress`): 200. No item has a rating, so the list is newest first.
- A page past the last one with `sort=rating`: 200 with an empty `items` list, as without sorting.
- `sort` or `order` given more than once, even with the same value (`sort=rating&sort=rating`): 400 with the standard error body under that parameter's name, as for a repeated `status`.

## Out of scope

- Sorting by any other field: title, type, status, completion date.
- Sorting by several fields at once.
- Reversing the default order: `order` without `sort`, or oldest first.
- Filtering by type: a separate roadmap item.
- Changing the rating rules, including the PRD's open question whether a completed item needs a rating.
