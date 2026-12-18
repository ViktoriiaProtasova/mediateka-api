# Roadmap

- done: API documentation: an OpenAPI description in `docs/openapi.yaml` and a Swagger UI page; when an endpoint changes, the description is updated together with the code
- done: sort the media list by rating
- done: filter the media list by type
- done: tests: automated tests for every "Done when" item and edge case in specs/sort-by-rating.md, an npm test script and the command in CLAUDE.md
- done: tests for ownership on every /media endpoint
- done: tests for every "Done when" item and edge case in specs/filter-by-type.md
- in progress: tests for the default list order, including items with the same creation time; the same-creation-time rule is stated in one sentence in the List line of `PRD.md` and in the `GET /media` description in `docs/openapi.yaml`, in the same commit as the tests
- done: tests for 401 without a session on every /media endpoint
