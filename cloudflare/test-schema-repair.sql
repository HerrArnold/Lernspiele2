-- Additive repair for the isolated test D1 database. No production rows are copied.
CREATE TABLE IF NOT EXISTS class_assignment_verified (   assignment_id INTEGER NOT NULL,   user_id INTEGER NOT NULL,   verified_at TEXT NOT NULL,   PRIMARY KEY (assignment_id, user_id),   FOREIGN KEY (assignment_id) REFERENCES class_assignments(id),   FOREIGN KEY (user_id) REFERENCES users(id) );
CREATE TABLE IF NOT EXISTS classroom_mode (   id INTEGER PRIMARY KEY CHECK (id = 1),   mode TEXT NOT NULL DEFAULT 'arrival'     CHECK (mode IN ('arrival', 'lesson', 'discovery')),   updated_at TEXT DEFAULT CURRENT_TIMESTAMP );
CREATE TABLE IF NOT EXISTS classroom_policy (   id INTEGER PRIMARY KEY CHECK (id = 1),   kind TEXT NOT NULL     CHECK (kind IN ('arrival', 'subject', 'free', 'closed')),   subject TEXT,   required_assignment_ids TEXT NOT NULL DEFAULT '[]',   require_verified INTEGER NOT NULL DEFAULT 1,   expires_at TEXT NOT NULL,   updated_at TEXT NOT NULL );
CREATE TABLE IF NOT EXISTS messages (   id INTEGER PRIMARY KEY AUTOINCREMENT,   recipient_id INTEGER,   title TEXT NOT NULL,   body TEXT NOT NULL,   created_at TEXT DEFAULT CURRENT_TIMESTAMP,   read_at TEXT,   FOREIGN KEY (recipient_id) REFERENCES users(id) );
CREATE TABLE IF NOT EXISTS reminders (   id INTEGER PRIMARY KEY AUTOINCREMENT,   recipient_id INTEGER,   title TEXT NOT NULL,   body TEXT,   due_at TEXT,   created_at TEXT DEFAULT CURRENT_TIMESTAMP,   completed_at TEXT,   FOREIGN KEY (recipient_id) REFERENCES users(id) );
CREATE TABLE IF NOT EXISTS safari_advent_shares (   user_id INTEGER NOT NULL,   day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 24),   body TEXT NOT NULL DEFAULT '',   image_data BLOB,   image_mime TEXT,   submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   PRIMARY KEY (user_id, day) );
CREATE TABLE IF NOT EXISTS safari_game_stats (   user_id INTEGER NOT NULL,   game TEXT NOT NULL,   tries INTEGER NOT NULL DEFAULT 0,   first_percent INTEGER,   best_percent INTEGER,   answer_count INTEGER NOT NULL DEFAULT 0,   PRIMARY KEY (user_id, game) );
CREATE TABLE IF NOT EXISTS safari_learning_visits (
    user_id INTEGER NOT NULL,
    area TEXT NOT NULL,
    content TEXT NOT NULL,
    opens INTEGER NOT NULL DEFAULT 0,
    first_at TEXT NOT NULL,
    last_at TEXT NOT NULL,
    PRIMARY KEY(user_id,area,content)
  );
CREATE TABLE IF NOT EXISTS safari_live_activity (   username TEXT PRIMARY KEY,   area TEXT NOT NULL,   game TEXT,   last_seen TEXT NOT NULL );
CREATE TABLE IF NOT EXISTS safari_math_plan_done (
    user_id INTEGER NOT NULL,
    task_id TEXT NOT NULL,
    completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id,task_id)
  );
CREATE TABLE IF NOT EXISTS safari_message_reads (  message_id INTEGER NOT NULL,  username TEXT NOT NULL,  read_at TEXT NOT NULL,  PRIMARY KEY(message_id,username),  FOREIGN KEY(message_id) REFERENCES safari_teacher_messages(id) ON DELETE CASCADE );
CREATE TABLE IF NOT EXISTS safari_numberday_first (
    day_date TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    claimed_at TEXT NOT NULL,
    awarded_at TEXT,
    message_id INTEGER
  );
CREATE TABLE IF NOT EXISTS safari_perfect_first (
    user_id INTEGER NOT NULL,
    game TEXT NOT NULL,
    first_perfect_at TEXT NOT NULL,
    awarded_at TEXT,
    message_id INTEGER,
    PRIMARY KEY (user_id,game)
  );
CREATE TABLE IF NOT EXISTS safari_project_photos (   id INTEGER PRIMARY KEY AUTOINCREMENT,   project_id INTEGER NOT NULL     REFERENCES safari_projects(id) ON DELETE CASCADE,   image_data TEXT NOT NULL,   position INTEGER NOT NULL DEFAULT 1,   published_by TEXT NOT NULL,   published_at TEXT NOT NULL );
CREATE TABLE IF NOT EXISTS safari_projects (   id INTEGER PRIMARY KEY AUTOINCREMENT,   event_date TEXT NOT NULL,   title TEXT NOT NULL,   caption TEXT NOT NULL DEFAULT '',   image_data TEXT NOT NULL,   published_at TEXT NOT NULL,   published_by TEXT NOT NULL );
CREATE TABLE IF NOT EXISTS safari_teacher_messages (   id INTEGER PRIMARY KEY AUTOINCREMENT,   audience TEXT NOT NULL CHECK (audience IN ('all','child')),   recipient TEXT,   subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 100),   body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1500),   created_at TEXT NOT NULL,   created_by TEXT NOT NULL , kind TEXT NOT NULL DEFAULT 'message'  CHECK(kind IN ('message','update','success')));
