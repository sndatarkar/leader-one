// Who may open a tool: everyone ('team'), the owner, or only the people the owner named, owners included.
export const PROSPECTOR = { id: 'prospector', access: 'named' };

export const isNamed = (db, userId, tool) => !!db.prepare('SELECT 1 FROM tool_access WHERE user_id=? AND tool=?').get(userId, tool);

// user: { id, role, active }. Anything unknown is refused
export function mayOpen(db, user, { id, access }) {
  if (!user?.active || !['owner', 'gtm_engineer'].includes(user.role)) return false;
  if (access === 'team') return true;
  if (access === 'owner') return user.role === 'owner';
  return access === 'named' && isNamed(db, user.id, id);
}

export function giveAccess(db, userId, tool, on) {
  if (tool === PROSPECTOR.id) db.prepare('UPDATE users SET prospects=? WHERE id=?').run(on ? 1 : 0, userId); // its old place. The database copies it
  else if (on) db.prepare('INSERT OR IGNORE INTO tool_access (user_id, tool) VALUES (?,?)').run(userId, tool);
  else db.prepare('DELETE FROM tool_access WHERE user_id=? AND tool=?').run(userId, tool);
}
