import { describe, it, expect } from "vitest";
import { matchBill, loadFilterTerms, type FilterTerms } from "@/lib/filter/match";
import { createTestDb } from "../helpers/testDb";
import { filterTerms } from "@/db/schema";

const terms: FilterTerms = {
  include: ["voter", "mail-in", "absentee", "election"],
  exclude: ["election of directors"],
  subjects: ["Elections"],
};
const bill = (title: string, abstract: string | null = null, subjects: string[] = []) => ({ title, abstract, subjects });

describe("matchBill", () => {
  it("matches plural", () => expect(matchBill(bill("Voters' rights"), terms)).toEqual(["voter"]));
  it("whole word only", () => expect(matchBill(bill("devoted funding"), terms)).toEqual([]));
  it("hyphen and space variants", () => {
    expect(matchBill(bill("mail in ballots"), terms)).toEqual(["mail-in"]);
    expect(matchBill(bill("mail-in ballots"), terms)).toEqual(["mail-in"]);
  });
  it("exclusion alone does not match", () =>
    expect(matchBill(bill("Election of directors for water districts"), terms)).toEqual([]));
  it("exclusion plus real term matches", () =>
    expect(matchBill(bill("Election of directors; absentee ballot changes"), terms)).toEqual(["absentee"]));
  it("subject match", () =>
    expect(matchBill(bill("Unrelated title", null, ["ELECTIONS"]), terms)).toEqual(["subject:Elections"]));
  it("null abstract ok", () => expect(matchBill(bill("Elections code", null), terms)).toEqual(["election"]));
  it("matches in abstract and dedupes", () =>
    expect(matchBill(bill("Voter rolls", "voter list maintenance", ["Elections"]), terms)).toEqual([
      "voter",
      "subject:Elections",
    ]));
});

describe("loadFilterTerms", () => {
  it("groups terms by type", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values([
      { term: "ballot", type: "include" },
      { term: "elect to receive", type: "exclude" },
      { term: "Elections", type: "subject" },
      { term: "ranked choice", type: "priority" },
    ]);
    // Priority topics are tracked as keywords too.
    expect(await loadFilterTerms(db)).toEqual({ include: ["ballot", "ranked choice"], exclude: ["elect to receive"], subjects: ["Elections"], priority: ["ranked choice"] });
  });
});

describe("broad words count only in the title", () => {
  const t: FilterTerms = { include: ["election", "voter", "absentee", "voter registration"], exclude: [], subjects: [] };
  it("ignores 'election' and 'voter' used in passing in a summary", () => {
    expect(matchBill(bill("Surveillance pricing.", "approved by the voters as Proposition 24 at the November 3, 2020, statewide general election"), t)).toEqual([]);
    expect(matchBill(bill("Library and museum districts", "subject to approval by a majority of the qualified voters; elections conducted under state law"), t)).toEqual([]);
  });
  it("still matches specific terms in a summary", () => {
    expect(matchBill(bill("Relating to county clerks", "changes to voter registration and absentee applications"), t)).toEqual(["absentee", "voter registration"]);
  });
  it("matches broad words in the title", () => {
    expect(matchBill(bill("Elections; photo identification"), t)).toEqual(["election"]);
  });
});
