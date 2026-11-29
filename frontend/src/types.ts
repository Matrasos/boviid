export type User = {
  id: number;
  full_name: string;
  permissions: string[];
  username: string;
  role: string;
  role_name: string;
  write_kinds: string[];
};
export type Animal = {
  id: string;
  inventory: string;
  inj: string;
  name: string;
  birth_date: string;
  sex: string;
  breed: string;
  group: string;
  status: string;
  origin: string;
  needs_review: boolean;
  version: number;
  mother_id?: string | null;
  father_id?: number | null;
  mother_label?: string | null;
  father_label?: string | null;
  merged_into_id?: string | null;
};
export type Event = {
  id: string;
  animal_id: string | null;
  kind: string;
  date: string;
  payload: Record<string, unknown>;
  raw: Record<string, unknown>;
  source_sheet: string;
  source_row: number;
  author: string;
  animal_label?: string;
};
export type Issue = {
  id: number;
  category: string;
  title: string;
  message: string;
  status: string;
  animal_id: string | null;
  event: Event | null;
  candidates: Animal[];
  evidence: Record<string, unknown>;
  resolution: string;
  updated_at: string;
  resolved_by: string | null;
};
export type Hold = {
  id: number;
  animal_id: string;
  inventory: string;
  drug: string;
  days: number;
  last_dose: string | null;
  due: string | null;
  state: string;
  release_note: string;
};
export type Page<T> = {
  results: T[];
  count: number;
  page: number;
  pages: number;
};
export type Passport = Animal & {
  raw: Record<string, unknown>;
  source_row: number;
  mother: Animal | null;
  father: { code: string; name: string } | null;
  offspring: Animal[];
  identifiers: { kind: string; value: string; current: boolean }[];
  counts: { kind: string; count: number }[];
  issues: Issue[];
  holds: Hold[];
  milk: ({ date: string } & Record<string, unknown>)[];
  calvings: ({ date: string } & Record<string, unknown>)[];
  audit: Record<string, unknown>[];
  merged_sources: (Animal & {
    raw: Record<string, unknown>;
    source_row: number;
  })[];
};
