import { Dexie, type EntityTable } from 'dexie'
import type { Attempt } from './stats'

export const db = new Dexie('piano-trainer') as Dexie & {
  attempts: EntityTable<Attempt, 'id'>
}

db.version(1).stores({ attempts: '++id, at' })
