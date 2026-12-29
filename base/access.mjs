// Who may open a tool: everyone ('team'), the owner, or only the people the owner named, owners included.
export const PROSPECTOR = { id: 'prospector', access: 'named' };

export const isNamed = (db, userId, tool) => !!db.prepare('SELECT 1 FROM tool_access WHERE user_id=? AND tool=? AND "on"=1').get(userId, tool);

// user: { id, role, active }. Anything unknown is refused
export function mayOpen(db, user, { id, access }) {
  if (!user?.active || !['owner', 'gtm_engineer'].includes(user.role)) return false;
  if (access === 'team') return true;
  if (access === 'owner') return user.role === 'owner';
  return access === 'named' && isNamed(db, user.id, id);
}

export function giveAccess(db, userId, tool, on) {
  if (tool === PROSPECTOR.id) db.prepare('UPDATE users SET prospects=? WHERE id=?').run(on ? 1 : 0, userId); // its old place. The database copies it
  else if (on) db.prepare('INSERT INTO tool_access (user_id, tool) VALUES (?,?) ON CONFLICT DO UPDATE SET "on"=1').run(userId, tool);
  else db.prepare('DELETE FROM tool_access WHERE user_id=? AND tool=?').run(userId, tool);
}

// Tools whose customers and lines only named people may see. makeTools adds those in tools/.
// ponytail: one that fails to load isn't known here. Prospector is the only one, and no other is planned. Save the list when there is a second
export const NAMED = new Set([PROSPECTOR.id]);
// The ones of those this person may not see. null is the app itself, which sees all. Forgetting to say who asks is an error, so it can't show too much
export function closedTo(db, user) {
  if (user === null) return [];
  if (!user?.id) throw new Error('say who is asking: a user, or null for the app itself');
  return [...NAMED].filter(t => !mayOpen(db, user, { id: t, access: 'named' }));
}
