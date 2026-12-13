import { z } from "zod";

export const noticeSchema = z.object({
  token: z.uuid(),
  type: z.enum(["withdrawal_notice", "monitoring_quote", "monitoring_cancel"]),
  name: z.string().trim().min(2).max(120).regex(/^[^\p{Cc}]+$/u),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  note: z.string().trim().max(500),
  locale: z.enum(["tr","en"]),
  website: z.literal(""),
}).strict();

export const followUpSchema = z.object({
  start: z.iso.date().refine(day=>[11,12,1,2,3].includes(Number(day.slice(5,7)))),
  feeKurus: z.number().int().positive().max(1000000000),
  delivered: z.array(z.number().int().min(0).max(5)).max(6).refine(a=>new Set(a).size===a.length),
  ended: z.boolean(),
}).strict();
export type FollowUp = z.infer<typeof followUpSchema>;

export function reports(start: string) {
  const [year, month] = start.split("-").map(Number);
  // First spring after the November–March sowing season.
  const first = year + (month >= 11 ? 1 : 0);
  return Array.from({length:6}, (_,i)=>({year:first+Math.floor(i/2), spring:i%2===0}));
}
export function unusedFee(plan:FollowUp) {
  return Math.round(plan.feeKurus*(6-plan.delivered.length)/6);
}
