// The base's own tables. They come after Mailer's, which still holds the people, the settings and the do-not-contact list.
export const changes = [{ n: 1, name: 'who may open a tool, and when its jobs ran', up(db) {
  db.exec(`
    CREATE TABLE tool_access (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, tool TEXT NOT NULL, PRIMARY KEY (user_id, tool));
    CREATE TABLE job_runs (tool TEXT NOT NULL, job TEXT NOT NULL, last_at INTEGER NOT NULL, ok INTEGER NOT NULL, error TEXT, PRIMARY KEY (tool, job));

    INSERT INTO tool_access (user_id, tool) SELECT id, 'prospector' FROM users WHERE prospects=1;
    -- Until step 16 the old column is what gets written, and the database copies it. So it also holds when the version
    -- before this one runs for a while: nobody whose access was taken away there gets it back here
    CREATE TRIGGER prospector_access_changed AFTER UPDATE OF prospects ON users BEGIN
      DELETE FROM tool_access WHERE user_id=new.id AND tool='prospector';
      INSERT INTO tool_access (user_id, tool) SELECT new.id, 'prospector' WHERE new.prospects=1;
    END;
    CREATE TRIGGER prospector_access_added AFTER INSERT ON users WHEN new.prospects=1 BEGIN
      INSERT INTO tool_access (user_id, tool) VALUES (new.id, 'prospector');
    END;
  `);
} }];
