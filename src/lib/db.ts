import { Dexie, type EntityTable } from 'dexie'
import type { Attempt } from './stats'

export const db = new Dexie('piano-trainer') as Dexie & {
  attempts: EntityTable<Attempt, 'id'>
}

db.version(1).stores({ attempts: '++id, at' })

// Version 0.1 only had note reading and stored the note and clef separately.
db.version(2)
  .stores({ attempts: '++id, at' })
  .upgrade((tx) =>
    tx.table('attempts').toCollection().modify((a) => {
      a.mode = 'reading'
      a.item = `${a.note} ${a.clef}`
    }),
  )
