import type { DatabaseSync } from 'node:sqlite';
import { ENTITY_TABLE_MAP } from '../entityTableMap';
import { hashState } from './canonical';

/** Trusted live schema graph; Graphify's AST export is supplementary, never an authorization source. */
export function buildSchemaContextGraph(db: DatabaseSync) {
  const entities = Object.entries(ENTITY_TABLE_MAP).sort(([a], [b]) => a.localeCompare(b)).map(([entity, table]) => {
    if (!/^[a-z_]+$/.test(table)) throw new Error('Untrusted schema mapping.');
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(column => ({
      name: String(column.name), type: String(column.type), required: Boolean(column.notnull),
      primaryKey: Boolean(column.pk), default: column.dflt_value,
    }));
    const foreignKeys = db.prepare(`PRAGMA foreign_key_list(${table})`).all().map(key => ({
      from: key.from, table: key.table, to: key.to,
    }));
    return { entity, table, columns, foreignKeys };
  });
  return { version: hashState(entities), entities };
}
