// One-time move of old chat messages from the trip document to their own collection.
// npm run migrate:messages   (add -- --apply to really write)

type Doc = Record<string, unknown>;

export interface MovedMessage {
  groupId: unknown;
  userId?: unknown;
  username?: string;
  color?: string;
  text: string;
  time: string;
  system: boolean;
  createdAt: Date;
}

// Old messages have only "HH:MM", so each gets the trip's creation time plus its index in ms, to keep the order
export function messagesToMove(g: Doc): MovedMessage[] {
  if (!Array.isArray(g.messages)) return [];
  const start = g.createdAt instanceof Date ? g.createdAt.getTime() : 0;
  return (g.messages as Doc[])
    .filter(m => typeof m?.text === 'string' && m.text !== '')
    .map((m, i) => ({
      groupId: g._id,
      ...(m.userId != null && { userId: m.userId }),
      ...(typeof m.username === 'string' && { username: m.username }),
      ...(typeof m.color === 'string' && { color: m.color }),
      text: m.text as string,
      time: typeof m.time === 'string' ? m.time : '',
      system: m.system === true,
      createdAt: new Date(start + i),
    }));
}
