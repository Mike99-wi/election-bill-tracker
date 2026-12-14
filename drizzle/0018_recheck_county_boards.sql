-- County boards: re-read under the wider election-administration rule (voting equipment funding, election vendors,
-- election office budgets and appointments), instead of waiting up to a week.
UPDATE "meeting_sources" SET "last_checked_at" = NULL WHERE "kind" = 'general';
