export const PENDING_BLOCK = '请先核对上次收录，不会重复提交'

export function allowNewCapture(intent: { idempotencyKey: string } | null): boolean {
  return intent === null
}

export function heldKey(intent: { idempotencyKey: string } | null): string | null {
  return intent?.idempotencyKey ?? null
}
