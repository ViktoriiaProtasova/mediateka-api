# API documentation

Roadmap item: "API documentation".

## Goal

A person running the API locally can read every `/auth` and `/media` endpoint in a browser and call them from the same page, with no other client. The description lives in `docs/openapi.yaml` and changes together with the code, so it always matches the API's current behaviour.

## Done when

### The page and the file

- `GET /docs` redirects with 301 to `/docs/`, which shows a Swagger UI page built from `docs/openapi.yaml`.
- `GET /docs/openapi.yaml` returns the description file itself.
- Any other path under `/docs` that is not one of the page's own files returns `404 Route not found`. The stock Petstore page that ships with Swagger UI (`/docs/index.html`, `/docs/swagger-initializer.js`) is not served.
- Both answer without logging in, whatever the `NODE_ENV`.
- The description covers `/auth` and `/media` only; `/docs` and `/docs/openapi.yaml` do not appear in it.
- All text in the description and on the page is in English.
- The page works without internet access and loads nothing from other sites.

### Calling the API from the page

- "Try it out" works for every endpoint.
- The `session` cookie is described as the way to authenticate. `POST /auth/register` and `POST /auth/login` are described as setting it; `POST /auth/logout` as clearing it.
- The example request body of `POST /auth/login` holds the demo user from `README.md`, so "Try it out" logs in without typing.
- After logging in through `POST /auth/login` on the page, `/media` requests from the page succeed.

### The introduction

The description's introduction says, briefly:

- to log in through `POST /auth/login`, not the Authorize button;
- that malformed JSON returns 400 on any endpoint, because the body is parsed before routing;
- that any endpoint can return `500 Internal server error`, and an unknown route returns `404 Route not found`.

### Behaviour described

- The description states the API's current behaviour, every field, parameter, limit and default included, with no "unconfirmed" labels. The PRD rules taken from the code (6–9) read like any other rule. The PRD's open questions stay out of it.
- Each endpoint lists exactly the statuses it can return, besides the 500 and 404 from the introduction:

  | Endpoint              | Statuses                                  |
  | --------------------- | ----------------------------------------- |
  | `POST /auth/register` | 201, 400, 409 `Email is already taken`    |
  | `POST /auth/login`    | 200, 400, 401 `Invalid email or password` |
  | `POST /auth/logout`   | 204, also without a session               |
  | `GET /auth/me`        | 200, 401                                  |
  | `GET /media`          | 200, 400, 401                             |
  | `POST /media`         | 201, 400, 401                             |
  | `GET /media/{id}`     | 200, 400, 401, 404 `Media item not found` |
  | `PATCH /media/{id}`   | 200, 400, 401, 404 `Media item not found` |
  | `DELETE /media/{id}`  | 204, 400, 401, 404 `Media item not found` |

- The two error bodies are each described once and referenced from the endpoints:
  - `400 { message, errors }`: `errors` maps a field name to its messages. An unknown body field appears under its own name with `Unrecognized key`. Under `body` go only problems with the body as a whole: malformed JSON, a body that is not an object, an empty `PATCH`.
  - `{ message }` for every other error status.

### Examples

- Every request body, every success response and every error status has an example.
- Each example matches what the API actually returns for that request.

### Keeping it current

- `CLAUDE.md`, section Docs, has the line: "`docs/openapi.yaml`: update it in the same change whenever an endpoint's parameters, request, response or errors change."
- `README.md` has a line linking to `http://localhost:3000/docs`.
- `PRD.md`, section Features, lists API documentation. This change ships with the code.

## Edge cases

- `docs/openapi.yaml` is missing or does not parse as YAML: the server does not start, and the error names the file and the reason.
- `docs/openapi.yaml` changes while the server runs: the page and the file show the change after a restart. Updating without a restart is not required.
- `POST /auth/logout` from the page without a session: 204, as for any logout.

## Out of scope

- Sorting the list by rating and filtering it by type: separate roadmap items, described in `docs/openapi.yaml` when they ship.
- An automated check that the description matches the code.
- Generating the description from the request schemas: `docs/openapi.yaml` is written by hand.
- Changing the behaviour of existing endpoints. A problem found in the code is reported to the product owner and left as it is.
