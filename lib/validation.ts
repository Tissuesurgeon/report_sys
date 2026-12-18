import { z } from "zod";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use yyyy-mm-dd");
const value = z.union([z.literal(1), z.literal(-1), z.literal(0)]);

export const loginSchema = z.object({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) });

export const inspectorName = z.string().trim().min(2, "Enter the inspector's name to save.").max(60);

export const saveWeekSchema = z.object({
  inspectorName,
  baseUpdatedAt: z.string().datetime().nullable(),
  cells: z.array(z.object({ siteId: z.string().min(1), itemId: z.string().min(1), value: value.nullable() })).max(5000),
  visits: z.array(z.object({
    siteId: z.string().min(1),
    visitDay: z.number().int().min(1).max(5).nullable().optional(),
    note: z.string().max(500).nullable().optional(),
  })).max(1000),
});
export type SaveWeekInput = z.infer<typeof saveWeekSchema>;

export const siteCreateSchema = z.object({
  commandId: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  cabinNo: z.string().trim().min(1).max(20),
  serialNo: z.string().trim().max(40).nullable().optional(),
});

export const sitePatchSchema = z.object({
  commandId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  cabinNo: z.string().trim().min(1).max(20).optional(),
  serialNo: z.string().trim().max(40).nullable().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const orderSchema = z.object({ order: z.array(z.string().min(1)).min(1).max(1000) });

export const commandCreateSchema = z.object({ name: z.string().trim().min(1).max(60) });
export const commandPatchSchema = z.union([
  orderSchema,
  z.object({ id: z.string().min(1), name: z.string().trim().min(1).max(60) }),
]);

export const equipmentCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  shortLabel: z.string().trim().min(1).max(5),
});
export const equipmentPatchSchema = z.union([
  orderSchema,
  z.object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(100).optional(),
    shortLabel: z.string().trim().min(1).max(5).optional(),
    active: z.boolean().optional(),
  }),
]);

export const reportQuerySchema = z.object({
  from: ymd,
  to: ymd,
  sheets: z.string().optional().transform((s) => {
    const all = ["summary", "faults", "grid", "register"] as const;
    const picked = (s ?? "summary,faults,grid").split(",").map((x) => x.trim()).filter(Boolean);
    return all.filter((a) => picked.includes(a));
  }),
});
