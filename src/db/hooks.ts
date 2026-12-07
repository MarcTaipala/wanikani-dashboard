import { useLiveQuery } from 'dexie-react-hooks'
import { getDb, type MetaKey, type MetaValues } from './db'

/** A value from the meta table that re-renders when it changes. Undefined while loading or unset. */
export function useMeta<K extends MetaKey>(key: K): MetaValues[K] | undefined {
  return useLiveQuery(() => getDb().getMeta(key), [key])
}

/** Number of logged study events. */
export function useEventCount(): number | undefined {
  return useLiveQuery(() => getDb().events.count(), [])
}
