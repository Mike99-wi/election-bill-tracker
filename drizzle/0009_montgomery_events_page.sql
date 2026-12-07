-- Montgomery's Board of Elections page lists no meetings; its meetings are on the county events calendar.
UPDATE "meeting_sources" SET "url" = 'https://www.montgomerycountypa.gov/events?department=27&page=0&category=40'
WHERE "url" = 'https://www.montgomerycountypa.gov/your-government/administration/boards-commissions/board-elections';
