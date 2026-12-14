-- Bills from legislature websites whose page showed no date were stamped with the day they were found,
-- so last session's bills looked new. Hide them and take them out of "new"; nothing is deleted.
UPDATE "bills" SET "hidden" = true, "backfilled" = true
WHERE "source" = 'web'
  AND ("introduced_date" = ("first_seen_at" AT TIME ZONE 'UTC')::date
       OR "introduced_date" = ("first_seen_at" AT TIME ZONE 'America/Chicago')::date);
