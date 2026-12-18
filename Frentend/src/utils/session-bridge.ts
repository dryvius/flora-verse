export interface SessionGuard {
  epoch: () => number
  expire: (epoch: number, token: string | null) => Promise<boolean>
}

const idle: SessionGuard = {
  epoch: (): number => 0,
  expire: (): Promise<boolean> => Promise.resolve(false)
}

let guard: SessionGuard = idle

export function bindSessionGuard(next: SessionGuard): void {
  guard = next
}

export function currentSessionEpoch(): number {
  return guard.epoch()
}

export function notifySessionExpired(epoch: number, token: string | null): Promise<boolean> {
  return guard.expire(epoch, token)
}
