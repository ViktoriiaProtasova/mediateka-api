import { z } from "zod";
import { MediaStatus, MediaType } from "../../generated/prisma/enums.ts";

export const mediaTypeSchema = z.enum(MediaType);
export const mediaStatusSchema = z.enum(MediaStatus);

const titleSchema = z.string().trim().min(1).max(100);

export const ratingSchema = z.number().int().min(1).max(5);

export const createMediaSchema = z.strictObject({
  title: titleSchema,
  type: mediaTypeSchema,
  status: mediaStatusSchema.default("planned"),
  rating: ratingSchema.optional(),
});

export const updateMediaSchema = z
  .strictObject({
    title: titleSchema.optional(),
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    rating: ratingSchema.optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    error: "At least one field is required",
    // Skip when the body already has other errors, such as unknown fields.
    when: (payload) => payload.issues.length === 0,
  });

export const mediaSortSchema = z.enum(["rating"]);
export const sortOrderSchema = z.enum(["asc", "desc"]);

export const listMediaQuerySchema = z
  .object({
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    sort: mediaSortSchema.optional(),
    order: sortOrderSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((query) => query.order === undefined || query.sort !== undefined, {
    path: ["order"],
    error: "order is allowed only with sort=rating",
    // Run next to errors in other parameters, but not when order itself is invalid.
    when: (payload) =>
      !payload.issues.some((issue) => issue.path?.[0] === "order"),
  });

export const mediaIdParamsSchema = z.object({
  id: z.coerce.number().int().min(1).max(2147483647),
});

export type MediaTypeValue = z.infer<typeof mediaTypeSchema>;
export type MediaStatusValue = z.infer<typeof mediaStatusSchema>;
export type MediaSortValue = z.infer<typeof mediaSortSchema>;
export type SortOrderValue = z.infer<typeof sortOrderSchema>;
export type CreateMediaInput = z.infer<typeof createMediaSchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type MediaIdParams = z.infer<typeof mediaIdParamsSchema>;
