# mediateka-api — Product Requirements

## Product

A REST API for a personal media list. Each user is one person who keeps their own list of books, movies, series and games and tracks the status of each item. Users never see each other's items. There is no frontend; clients call the API over HTTP. The project runs locally only.

## Features

- **Accounts:** register with email and password, log in, log out, and get the current user. Login starts a session held in a cookie.
- **Media items:** create, list, view, update and delete items in your own list. An item has a title, a type (`book`, `movie`, `series`, `game`), a status (`planned`, `in_progress`, `completed`), a rating and a completion date.
- **List:** filter by status and by type, paginate, newest first by default; optionally sort by rating, highest or lowest first, with unrated items last. Items with the same creation time are ordered with the one added later first.
- **API documentation:** an OpenAPI description and a Swagger UI page at `/docs`.

There are no other features at present.

## Business rules

Confirmed by the product owner:

1. Each user sees and changes only their own items.
2. A rating is a whole number from 1 to 5.
3. Only completed items have a rating. When an item leaves `completed`, its rating is erased.
4. Clients do not set the completion date; there is no feature for it.
5. Title length, password length, session length and the number of items per user have no product rules. The current values are technical choices and may change.

Current behaviour taken from the code (not confirmed by the product owner):

6. A new item starts as `planned` unless a status is given.
7. The server sets the completion date when an item becomes `completed` and keeps it while the item stays completed. When the item leaves `completed`, the date is erased.
8. Another user's item is reported as not found, not as forbidden.
9. An email can be registered only once; it is compared in lower case.

## Open questions

- Is a rating required when an item is completed? Today it is optional.
- When an item leaves `completed`, should its completion date be erased (as today) or kept?
- Should moving an item back from `completed` to `planned` or `in_progress` be allowed? Today it is.
- Should duplicate items (same title and type in one user's list) be forbidden? Today they are allowed.
