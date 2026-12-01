-- Clear dates saved before the 270-day check: they were expiration or due dates, not comment deadlines or hearings.
UPDATE "notices" SET "comment_deadline" = NULL WHERE "comment_deadline" > current_date + 270;--> statement-breakpoint
UPDATE "notices" SET "hearing_date" = NULL WHERE "hearing_date" > current_date + 270;
