-- More Pennsylvania counties (2026-12-14): boards of elections, plus commissioners'/council meetings for election items.
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Delaware County Board of Elections', 'https://delcopa.gov/vote/boe', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://delcopa.gov/vote/boe');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Delaware County Council', 'https://delcopa.gov/council/calendar', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://delcopa.gov/council/calendar');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Chester County Commissioners and Board of Elections', 'https://www.chesco.org/AgendaCenter', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.chesco.org/AgendaCenter');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Lancaster County Board of Elections', 'https://co.lancaster.pa.us/AgendaCenter/Board-of-Elections-6', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://co.lancaster.pa.us/AgendaCenter/Board-of-Elections-6');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Lancaster County Commissioners', 'https://co.lancaster.pa.us/AgendaCenter', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://co.lancaster.pa.us/AgendaCenter');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Lehigh County Board of Elections', 'https://www.lehighcounty.org/Departments/Voter-Registration/Election-Board', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.lehighcounty.org/Departments/Voter-Registration/Election-Board');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Northampton County Election Commission', 'https://www.norcopa.gov/election-commission-agenda-minutes', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.norcopa.gov/election-commission-agenda-minutes');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Northampton County Council', 'https://www.norcopa.gov/master-calendar', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.norcopa.gov/master-calendar');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Luzerne County Board of Elections and Registration', 'https://www.luzernecounty.org/AgendaCenter/Search/?CIDs=8,2', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.luzernecounty.org/AgendaCenter/Search/?CIDs=8,2');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Luzerne County Council', 'https://www.luzernecounty.org/AgendaCenter', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.luzernecounty.org/AgendaCenter');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Berks County Commissioners and Election Board', 'https://www.berkspa.gov/departments/commissioners/meetings', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.berkspa.gov/departments/commissioners/meetings');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Erie County Board of Elections', 'https://www.eriecountycouncilpa.gov/elections-voting/election-board-meetings', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.eriecountycouncilpa.gov/elections-voting/election-board-meetings');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Erie County Council', 'https://www.eriecountycouncilpa.gov/county-council/agendas-and-meetings', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.eriecountycouncilpa.gov/county-council/agendas-and-meetings');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'York County Commissioners and Board of Elections (2026 page; update yearly)', 'https://www.yorkcountypa.gov/1275/_2026', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.yorkcountypa.gov/1275/_2026');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Westmoreland County Board of Elections', 'https://www.westmorelandcountypa.gov/264/Board-of-Elections', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.westmorelandcountypa.gov/264/Board-of-Elections');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Westmoreland County Commissioners', 'https://www.westmorelandcountypa.gov/AgendaCenter/Board-of-Commissioners-Meetings-13', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.westmorelandcountypa.gov/AgendaCenter/Board-of-Commissioners-Meetings-13');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Dauphin County Board of Elections', 'https://www.dauphincounty.gov/government/publicly-elected-officials/commissioners/commissioner-meetings/election-board-minutes', 'election' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.dauphincounty.gov/government/publicly-elected-officials/commissioners/commissioner-meetings/election-board-minutes');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Montgomery County Commissioners', 'https://www.montgomerycountypa.gov/your-government/administration/commissioners-office/board-commissioners-meeting', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.montgomerycountypa.gov/your-government/administration/commissioners-office/board-commissioners-meeting');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Bucks County Commissioners', 'https://www.buckscounty.gov/129/Meeting-Agendas-Minutes-Videos-Portal', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.buckscounty.gov/129/Meeting-Agendas-Minutes-Videos-Portal');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind") SELECT 'Pennsylvania', 'Allegheny County Council', 'https://allegheny.legistar.com/Calendar.aspx', 'general' WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://allegheny.legistar.com/Calendar.aspx');
