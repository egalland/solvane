import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const presence = sqliteTable(
  "presence",
  {
    id: text("id").primaryKey(),
    avatar: text("avatar").notNull(),
    busy: integer("busy").notNull(),
    seen: integer("seen").notNull(),
    sent: integer("sent").notNull().default(0),
  },
  (row) => [index("presence_seen").on(row.seen)],
);

// Une invitation et le combat qui en résulte partagent une seule ligne.
// NULL libère un joueur qui a fermé le résultat, indépendamment de l’autre.
export const duels = sqliteTable(
  "duels",
  {
    id: text("id").primaryKey(),
    a: text("a"),
    b: text("b"),
    state: text("state").notNull(),
    rev: integer("rev").notNull(),
    deadline: integer("deadline").notNull(),
    expires: integer("expires").notNull(),
  },
  (row) => [index("duels_a").on(row.a), index("duels_b").on(row.b), index("duels_expires").on(row.expires)],
);
