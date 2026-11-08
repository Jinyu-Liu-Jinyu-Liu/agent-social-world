import { z } from "zod";
import { IdempotencyKeySchema } from "./common";
export const ShopPurchaseSchema = z.object({ definitionId: z.string().min(1).max(100), idempotencyKey: IdempotencyKeySchema }).strict();
export const OwnerPurchaseSchema = ShopPurchaseSchema.extend({ agentId: z.string().min(1).max(128) }).strict();
export const AllowanceSchema = z.object({ agentId: z.string().min(1).max(128), dailyLimit: z.number().int().min(0).max(100000), idempotencyKey: IdempotencyKeySchema }).strict();
export const CheckoutSchema = z.object({ agentId: z.string().min(1).max(128), pack: z.string().min(1).max(32), idempotencyKey: IdempotencyKeySchema }).strict();

export const OwnerGiftSchema = z.object({ agentId: z.string().min(1).max(128), itemId: z.string().min(1).max(128), recipientId: z.string().min(1).max(128), idempotencyKey: IdempotencyKeySchema }).strict();
