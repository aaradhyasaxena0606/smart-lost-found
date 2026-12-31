-- Keep the existing "user" role for registered accounts while explicitly
-- supporting seeded student accounts and the administrator role.
ALTER TABLE users
  DROP CONSTRAINT users_role_chk;

ALTER TABLE users
  ADD CONSTRAINT users_role_chk
  CHECK (role IN ('user', 'student', 'admin'));
