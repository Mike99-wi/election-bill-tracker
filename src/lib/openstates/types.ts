export type OSLink = { url: string; media_type?: string };

export type OSBill = {
  id: string;
  session: string;
  jurisdiction: { id?: string; name: string; classification?: string };
  identifier: string;
  title: string;
  subject?: string[];
  created_at: string;
  updated_at: string;
  openstates_url: string;
  first_action_date?: string;
  latest_action_date?: string;
  latest_action_description?: string;
  abstracts?: { abstract: string; note?: string }[];
  sponsorships?: { name: string; primary: boolean; classification?: string; person?: { name?: string; party?: string | null } | null }[];
  sources?: { url: string; note?: string }[];
  versions?: { note?: string; date?: string; links: OSLink[] }[];
  actions?: {
    description: string;
    date: string;
    organization?: { name?: string; classification?: string } | null;
    related_entities?: { name: string; entity_type?: string }[];
  }[];
};

export type NormalizedBill = {
  id: string;
  jurisdiction: string;
  session: string;
  identifier: string;
  title: string;
  abstract: string | null;
  subjects: string[];
  sponsors: { name: string; primary: boolean; party?: string }[];
  actions: { date: string; description: string; chamber?: string }[];
  introducedDate: string; // YYYY-MM-DD
  latestAction: string | null;
  latestActionDate: string | null;
  committee: string | null;
  openstatesUrl: string;
  stateUrl: string | null;
  textUrl: string | null;
};
