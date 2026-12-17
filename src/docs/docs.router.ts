import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { parse } from "yaml";

const SPEC_FILE = "docs/openapi.yaml";

function loadSpec(): { text: string; spec: Record<string, unknown> } {
  try {
    const text = readFileSync(
      join(import.meta.dirname, "..", "..", SPEC_FILE),
      "utf8",
    );
    const spec: unknown = parse(text);
    if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
      throw new Error("the file is not a YAML mapping");
    }
    return { text, spec: spec as Record<string, unknown> };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot load ${SPEC_FILE}: ${reason}`, { cause: error });
  }
}

const { text, spec } = loadSpec();

export const docsRouter = Router();

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("application/yaml").send(text);
});
// swagger-ui-dist also ships the stock Petstore page, which loads its
// description from petstore.swagger.io: leave this router for notFound.
docsRouter.get(
  ["/index.html", "/swagger-initializer.js"],
  (_req, _res, next) => {
    next("router");
  },
);
docsRouter.use(swaggerUi.serve);
docsRouter.get(
  "/",
  swaggerUi.setup(spec, {
    customSiteTitle: "mediateka-api docs",
    // The default validator badge loads an image from validator.swagger.io.
    swaggerOptions: { validatorUrl: null },
  }),
);
