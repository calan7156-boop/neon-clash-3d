import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rooms = sqliteTable("rooms",{
  code:text("code").primaryKey(),
  host:text("host").notNull(),
  guest:text("guest"),
  hostSeen:integer("host_seen").notNull(),
  guestSeen:integer("guest_seen").notNull(),
  created:integer("created").notNull()
});

export const packets = sqliteTable("packets",{
  code:text("code").notNull().references(()=>rooms.code,{onDelete:"cascade"}),
  seat:integer("seat").notNull(),
  seq:integer("seq").notNull(),
  body:text("body").notNull()
},t=>[primaryKey({columns:[t.code,t.seat,t.seq]})]);
