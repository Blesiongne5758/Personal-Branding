import { relations } from 'drizzle-orm';
import { integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('').notNull(),
  photoUrl: text('photo_url').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull(),
  customerName: text('customer_name').notNull(),
  wa: text('wa').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  payment: text('payment').notNull(),
  proof: text('proof').notNull(),
  total: integer('total').notNull(),
  items: jsonb('items').$type<string[]>().notNull(),
  createdAtLabel: text('created_at_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  commentKey: text('comment_key').notNull().unique(),
  showcaseKey: text('showcase_key').notNull(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  timeLabel: text('time_label').notNull(),
  text: text('text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userFavorites = pgTable(
  'user_favorites',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    itemKey: text('item_key').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_favorites_uid_item_idx').on(table.userUid, table.itemKey)]
);

export const aiChatMessages = pgTable('ai_chat_messages', {
  id: serial('id').primaryKey(),
  msgKey: text('msg_key').notNull().unique(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  text: text('text').notNull(),
  modelUsed: text('model_used'),
  timeLabel: text('time_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeSnapshots = pgTable('store_snapshots', {
  id: serial('id').primaryKey(),
  scope: text('scope').notNull().unique(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  comments: many(comments),
  favorites: many(userFavorites),
  aiMessages: many(aiChatMessages),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, {
    fields: [orders.userUid],
    references: [users.uid],
  }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  user: one(users, {
    fields: [comments.userUid],
    references: [users.uid],
  }),
}));

export const userFavoritesRelations = relations(userFavorites, ({ one }) => ({
  user: one(users, {
    fields: [userFavorites.userUid],
    references: [users.uid],
  }),
}));

export const aiChatMessagesRelations = relations(aiChatMessages, ({ one }) => ({
  user: one(users, {
    fields: [aiChatMessages.userUid],
    references: [users.uid],
  }),
}));
