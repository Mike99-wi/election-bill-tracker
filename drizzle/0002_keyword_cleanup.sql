-- One-time cleanup of the starting keyword list for databases created before it was tightened.
-- Only touches the starter terms (added_by = 'seed'); terms the team added are left alone.
-- Does nothing on a new, empty database (the starter list is added after migrations).
DELETE FROM "filter_terms"
WHERE "added_by" = 'seed' AND "type" = 'include'
  AND "term" IN ('secretary of state', 'county clerk', 'apportionment', 'runoff', 'voting');
--> statement-breakpoint
INSERT INTO "filter_terms" ("term", "type", "added_by")
SELECT v.term, v.type::term_type, 'seed'
FROM (VALUES ('vote by mail', 'include'), ('voting by mail', 'include'), ('voting rights', 'include'), ('runoff election', 'include'),
             ('election of directors', 'exclude'), ('elect to receive', 'exclude'), ('election to receive', 'exclude'), ('election to participate', 'exclude'), ('make an election', 'exclude'), ('makes an election', 'exclude'), ('made an election', 'exclude'), ('irrevocable election', 'exclude'), ('tax election', 'exclude')) AS v(term, type)
WHERE EXISTS (SELECT 1 FROM "filter_terms" WHERE "added_by" = 'seed')
ON CONFLICT ("term", "type") DO NOTHING;
