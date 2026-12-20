import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { campuses } from "@/db/schema";

export const defaultCampusSeeds = [
  {
    slug: "nursery",
    name: "Nursery School",
    division: "nursery" as const,
    description: "A warm, joyful start to a lifelong love of learning.",
    address: "9/33 Olatunde Omole Street, Surulere, Lagos",
    admissionsEmail: process.env.NURSERY_ADMISSIONS_EMAIL?.trim() || null,
  },
  {
    slug: "primary",
    name: "Primary School",
    division: "primary" as const,
    description: "Strong foundations, confident voices, curious minds.",
    address: "9/33 Olatunde Omole Street, Surulere, Lagos",
    admissionsEmail: process.env.PRIMARY_ADMISSIONS_EMAIL?.trim() || null,
  },
  {
    slug: "college",
    name: "College",
    division: "college" as const,
    description: "Purposeful preparation for achievement and independent thought.",
    address: "9/33 Olatunde Omole Street, Surulere, Lagos",
    admissionsEmail: process.env.COLLEGE_ADMISSIONS_EMAIL?.trim() || null,
  },
];

export async function ensureDefaultCampuses() {
  await db.insert(campuses).values(defaultCampusSeeds).onConflictDoNothing({ target: campuses.slug });
  const records = await db.select().from(campuses).where(eq(campuses.active, true)).orderBy(asc(campuses.name));
  const divisionOrder = { nursery: 0, primary: 1, college: 2 } as const;
  return records.sort((left, right) => divisionOrder[left.division] - divisionOrder[right.division] || left.name.localeCompare(right.name));
}

export async function getCampusBySlug(slug: string) {
  const [campus] = await db.select().from(campuses).where(eq(campuses.slug, slug)).limit(1);
  return campus ?? null;
}
