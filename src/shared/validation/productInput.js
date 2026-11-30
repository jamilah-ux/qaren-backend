import { z } from "zod";

export const productInputSchema = z
  .object({
    productId: z.string().min(1).max(100),
    name: z.string().min(1).max(200),
    price: z.number().positive(),
    store: z.string().max(100).optional(),
    category: z.string().max(100).optional(),
    rating: z.number().min(0).max(5).nullable().optional(),
    reviews: z.number().nonnegative().nullable().optional(),
    lang: z.enum(["ar", "en"]).optional(),
  })
  .strict();