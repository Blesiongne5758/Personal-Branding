import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { aiChatMessages, comments, orders, storeSnapshots, userFavorites, users } from './schema.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
}) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || '',
        photoUrl: params.photoUrl || '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          displayName: params.displayName || '',
          photoUrl: params.photoUrl || '',
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed (getOrCreateUser):', error);
    throw new Error('Gagal menyinkronkan profil akun.', { cause: error });
  }
}

export async function getUserBootstrapData(userUid: string) {
  try {
    const [userOrders, userFavRows, userAiRows] = await Promise.all([
      db.select().from(orders).where(eq(orders.userUid, userUid)).orderBy(desc(orders.createdAt)),
      db.select().from(userFavorites).where(eq(userFavorites.userUid, userUid)),
      db
        .select()
        .from(aiChatMessages)
        .where(eq(aiChatMessages.userUid, userUid))
        .orderBy(asc(aiChatMessages.createdAt)),
    ]);

    return {
      orders: userOrders.map((o) => ({
        id: o.orderCode,
        status: (o.status === 'Lunas' ? 'Lunas' : 'Booking') as 'Booking' | 'Lunas',
        name: o.customerName,
        wa: o.wa,
        email: o.email,
        address: o.address,
        payment: o.payment,
        proof: o.proof,
        total: o.total,
        items: o.items,
        createdAt: o.createdAtLabel,
      })),
      favorites: userFavRows.map((f) => f.itemKey),
      aiMessages: userAiRows.map((m) => ({
        id: m.msgKey,
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: m.text,
        time: m.timeLabel,
        modelUsed: m.modelUsed || undefined,
      })),
    };
  } catch (error) {
    console.error('Database query failed (getUserBootstrapData):', error);
    throw new Error('Gagal memuat data akun.', { cause: error });
  }
}

export async function saveUserOrder(params: {
  orderCode: string;
  userUid: string;
  status: string;
  customerName: string;
  wa: string;
  email: string;
  address: string;
  payment: string;
  proof: string;
  total: number;
  items: string[];
  createdAtLabel: string;
}) {
  try {
    const inserted = await db
      .insert(orders)
      .values(params)
      .onConflictDoUpdate({
        target: orders.orderCode,
        set: { status: params.status },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed (saveUserOrder):', error);
    throw new Error('Gagal menyimpan data pesanan.', { cause: error });
  }
}

export async function updateUserOrderStatus(userUid: string, orderCode: string, status: string) {
  try {
    const updated = await db
      .update(orders)
      .set({ status })
      .where(and(eq(orders.orderCode, orderCode), eq(orders.userUid, userUid)))
      .returning();
    return updated[0] || null;
  } catch (error) {
    console.error('Database query failed (updateUserOrderStatus):', error);
    throw new Error('Gagal memperbarui status pesanan.', { cause: error });
  }
}

export async function listPublicComments() {
  try {
    const rows = await db.select().from(comments).orderBy(desc(comments.createdAt)).limit(200);
    return rows;
  } catch (error) {
    console.error('Database query failed (listPublicComments):', error);
    throw new Error('Gagal memuat komentar showcase.', { cause: error });
  }
}

export async function saveUserComment(params: {
  commentKey: string;
  showcaseKey: string;
  userUid: string;
  authorName: string;
  timeLabel: string;
  text: string;
}) {
  try {
    const inserted = await db.insert(comments).values(params).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed (saveUserComment):', error);
    throw new Error('Gagal menyimpan komentar.', { cause: error });
  }
}

export async function deleteCommentByKey(commentKey: string) {
  try {
    const deleted = await db
      .delete(comments)
      .where(eq(comments.commentKey, commentKey))
      .returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Database query failed (deleteCommentByKey):', error);
    throw new Error('Gagal menghapus komentar.', { cause: error });
  }
}

export async function toggleUserFavoriteDb(userUid: string, itemKey: string, isFavorite: boolean) {
  try {
    if (isFavorite) {
      await db
        .insert(userFavorites)
        .values({ userUid, itemKey })
        .onConflictDoNothing();
    } else {
      await db
        .delete(userFavorites)
        .where(and(eq(userFavorites.userUid, userUid), eq(userFavorites.itemKey, itemKey)));
    }
    return { ok: true };
  } catch (error) {
    console.error('Database query failed (toggleUserFavoriteDb):', error);
    throw new Error('Gagal memperbarui daftar favorit.', { cause: error });
  }
}

export async function appendAiChatMessages(
  userUid: string,
  entries: Array<{
    msgKey: string;
    role: 'user' | 'assistant';
    text: string;
    modelUsed?: string;
    timeLabel: string;
  }>
) {
  if (entries.length === 0) return;
  try {
    await db
      .insert(aiChatMessages)
      .values(
        entries.map((entry) => ({
          msgKey: entry.msgKey,
          userUid,
          role: entry.role,
          text: entry.text,
          modelUsed: entry.modelUsed || null,
          timeLabel: entry.timeLabel,
        }))
      )
      .onConflictDoNothing();
  } catch (error) {
    console.error('Database query failed (appendAiChatMessages):', error);
    throw new Error('Gagal menyimpan riwayat percakapan AI.', { cause: error });
  }
}

export async function clearUserAiChatMessages(userUid: string) {
  try {
    await db.delete(aiChatMessages).where(eq(aiChatMessages.userUid, userUid));
  } catch (error) {
    console.error('Database query failed (clearUserAiChatMessages):', error);
    throw new Error('Gagal membersihkan riwayat percakapan AI.', { cause: error });
  }
}

export async function getStoreSnapshot(scope: string): Promise<Record<string, unknown> | null> {
  try {
    const rows = await db
      .select()
      .from(storeSnapshots)
      .where(eq(storeSnapshots.scope, scope))
      .limit(1);
    return rows[0]?.payload || null;
  } catch (error) {
    console.error(`Database query failed (getStoreSnapshot:${scope}):`, error);
    return null;
  }
}

export async function upsertStoreSnapshot(scope: string, payload: Record<string, unknown>) {
  try {
    const rows = await db
      .insert(storeSnapshots)
      .values({
        scope,
        payload,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: storeSnapshots.scope,
        set: {
          payload,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error(`Database query failed (upsertStoreSnapshot:${scope}):`, error);
    throw new Error('Gagal menyimpan pengaturan dan katalog ke database.', { cause: error });
  }
}

export async function deleteStoreSnapshot(scope: string): Promise<boolean> {
  try {
    await db.delete(storeSnapshots).where(eq(storeSnapshots.scope, scope));
    return true;
  } catch (error) {
    console.error(`Database query failed (deleteStoreSnapshot:${scope}):`, error);
    return false;
  }
}

