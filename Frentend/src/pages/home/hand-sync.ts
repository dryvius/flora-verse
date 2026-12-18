export interface HandSync {
  background: () => number | null
  action: () => number | null
  end: (ticket: number) => boolean
  fresh: (ticket: number) => boolean
  reset: () => void
}

export function createHandSync(): HandSync {
  let wave = 0
  let busyTicket = 0
  return {
    background: (): number | null => {
      if (busyTicket !== 0) return null
      wave += 1
      return wave
    },
    action: (): number | null => {
      if (busyTicket !== 0) return null
      wave += 1
      busyTicket = wave
      return wave
    },
    end: (ticket: number): boolean => {
      if (busyTicket !== ticket) return false
      busyTicket = 0
      return true
    },
    fresh: (ticket: number): boolean => ticket === wave,
    reset: (): void => {
      wave += 1
      busyTicket = 0
    }
  }
}
