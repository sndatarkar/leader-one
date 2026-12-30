// The people who use the app, and the log of what they did, for a tool that shows both.
export const nameOf = (O, id) => O.db.prepare('SELECT name FROM users WHERE id=?').get(id ?? 0)?.name ?? null;
// who did what, newest first: only actions that start with this word
export const whoDidWhat = (O, word, limit = 200) => O.db.prepare(`SELECT a.ts, a.action, a.lead_key ref, u.name FROM activity a LEFT JOIN users u ON u.id=a.user_id WHERE substr(a.action,1,length(?1))=?1 ORDER BY a.id DESC LIMIT ?2`).all(word, limit);
