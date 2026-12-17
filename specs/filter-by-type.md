# Filter the media list by type

Roadmap item: "filter the media list by type".

## Goal

A user can narrow their own list in `GET /media` to one type (`book`, `movie`, `series` or `game`), for example to see only their books. Without asking for it, the list keeps showing every type.

## Done when

### Turning the filter on

- `type` with one of `book`, `movie`, `series`, `game` returns only items of that type.
- Without `type`, the list holds items of every type, as today.

### Invalid parameters

Each case returns 400 with the standard `{ message, errors }` body, the problem listed under `type`. The error text is the standard validation text, which lists the allowed values:

- An unknown value: `type=music`.
- A value in another case: `type=Book`. Values are case-sensitive.
- A value with spaces around it: `type=%20book`. Spaces are kept as part of the value, as for `status`.
- An empty value: `type=`.
- `type` given more than once, even with the same value: `type=book&type=book`.

When other parameters are invalid too, all errors come together: `type=music&page=0` lists both `type` and `page`.

### With other list parameters

- `type`, `status`, `sort`, `order`, `page` and `perPage` work together: the list is filtered by every given condition first, then sorted, then split into pages. `type=book&status=completed` returns completed books.
- `totalItems` and `totalPages` count only the items that pass the filter.
- `GET /media` still returns only 200, 400 and 401.

### Docs

- `docs/openapi.yaml` describes `type` and its 400 cases, with examples.
- `PRD.md`, section Features, the List line mentions filtering by type. This change ships with the code.

## Edge cases

- No items of the requested type: 200 with an empty `items` list, `totalItems: 0` and `totalPages: 0`.
- A page past the last one with `type`: 200 with an empty `items` list, as without the filter.
- `type` together with `status` that no item matches: 200 with an empty `items` list.

## Out of scope

- Choosing several types at once.
- Filtering by other fields: rating, completion date, title.
- Search.
- New item types.
- Changes to the status filter or to sorting.
