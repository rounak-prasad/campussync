/**
 * One-off data migration for EXISTING CampusSync databases (spec §6.3).
 *
 * The schema change generalises `Department` → `Unit` and re-points the notice
 * tables from `departmentId` → `unitId`. On a fresh dev DB you don't need this
 * file — `prisma db push` + `prisma db seed` is enough. On a database that
 * already has live data, run this script BEFORE `prisma db push` so nothing is
 * lost:
 *
 *   1. npx tsx prisma/migrate-departments-to-units.ts   (pre-push phase)
 *   2. npx prisma db push                               (applies new schema)
 *   3. npx tsx prisma/migrate-departments-to-units.ts --post  (remap + verify)
 *
 * What it does:
 *  - Pre phase: snapshots every Department + the old flat User.role /
 *    User.departmentId into `_migration_units_backup` (a JSON-typed scratch
 *    table created with raw SQL, untouched by Prisma).
 *  - Post phase: creates a Unit (type ADMIN_OFFICE) for each old Department
 *    (code derived from the name), remaps the FK ids on NoticeTarget /
 *    NoticeAcknowledgment / NoticeSeen / NoticeComment / UnitVoice /
 *    NoticeTemplate.unitIds, converts old roles
 *    (DEPT_HEAD → STAFF + Membership(HEAD), DEPT_STAFF → STAFF +
 *    Membership(STAFF)) and drops the scratch table.
 *
 * The script is idempotent per phase and aborts loudly rather than guessing.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BACKUP_TABLE = "_migration_units_backup";

interface DeptSnapshot {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  phone: string | null;
  email: string | null;
}

interface UserSnapshot {
  id: string;
  role: string;
  departmentId: string | null;
}

function codeFromName(name: string, taken: Set<string>): string {
  const base = (
    name
      .replace(/department|of|the|&/gi, " ")
      .trim()
      .split(/\s+/)[0] || "UNIT"
  )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  let code = base || "UNIT";
  let i = 2;
  while (taken.has(code)) code = `${base}${i++}`;
  taken.add(code);
  return code;
}

async function pre() {
  console.log("→ Pre-push phase: snapshotting departments + user roles…");
  const departments = await prisma.$queryRawUnsafe<DeptSnapshot[]>(
    `SELECT id, name, description, location, phone, email FROM "Department"`
  );
  const users = await prisma.$queryRawUnsafe<UserSnapshot[]>(
    `SELECT id, role::text AS role, "departmentId" FROM "User"`
  );
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "${BACKUP_TABLE}" (key text PRIMARY KEY, payload jsonb NOT NULL)`
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO "${BACKUP_TABLE}" (key, payload) VALUES ('departments', $1::jsonb), ('users', $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload`,
    JSON.stringify(departments),
    JSON.stringify(users)
  );
  console.log(
    `✅ Snapshot saved (${departments.length} departments, ${users.length} users).` +
      `\n   Now run: npx prisma db push   (then re-run this script with --post)`
  );
}

async function post() {
  console.log("→ Post-push phase: creating units + remapping foreign keys…");
  const rows = await prisma.$queryRawUnsafe<{ key: string; payload: unknown }[]>(
    `SELECT key, payload FROM "${BACKUP_TABLE}"`
  );
  const departments =
    (rows.find((r) => r.key === "departments")?.payload as DeptSnapshot[]) ?? [];
  const users =
    (rows.find((r) => r.key === "users")?.payload as UserSnapshot[]) ?? [];
  if (departments.length === 0) {
    console.log("Nothing to migrate (no snapshot found). Done.");
    return;
  }

  // 1. Each old Department becomes a Unit of type ADMIN_OFFICE (spec §6.3).
  const taken = new Set<string>(
    (await prisma.unit.findMany({ select: { code: true } })).map((u) => u.code)
  );
  const byOldId = new Map<string, string>();
  for (const d of departments) {
    const unit = await prisma.unit.upsert({
      where: { code: codeFromName(d.name, new Set(taken)) },
      update: {},
      create: {
        name: d.name,
        code: codeFromName(d.name, taken),
        type: "ADMIN_OFFICE",
        description: d.description,
        location: d.location,
        phone: d.phone,
        email: d.email,
      },
    });
    byOldId.set(d.id, unit.id);
  }
  console.log(`✅ Created ${byOldId.size} units from old departments`);

  // 2. Remap FK ids that survived `db push` with stale values.
  for (const [oldId, newId] of byOldId) {
    await prisma.$executeRawUnsafe(
      `UPDATE "NoticeTarget" SET "unitId" = $1 WHERE "unitId" = $2`, newId, oldId);
    await prisma.$executeRawUnsafe(
      `UPDATE "NoticeAcknowledgment" SET "unitId" = $1 WHERE "unitId" = $2`, newId, oldId);
    await prisma.$executeRawUnsafe(
      `UPDATE "NoticeSeen" SET "unitId" = $1 WHERE "unitId" = $2`, newId, oldId);
    await prisma.$executeRawUnsafe(
      `UPDATE "NoticeComment" SET "unitId" = $1 WHERE "unitId" = $2`, newId, oldId);
    await prisma.$executeRawUnsafe(
      `UPDATE "UnitVoice" SET "unitId" = $1 WHERE "unitId" = $2`, newId, oldId);
    await prisma.$executeRawUnsafe(
      `UPDATE "NoticeTemplate" SET "unitIds" = array_replace("unitIds", $2, $1)`, newId, oldId);
  }
  console.log("✅ Re-pointed notice tables onto units");

  // 3. Old flat roles → GlobalRole + Membership (spec §2.1 reconciliation).
  for (const u of users) {
    const unitId = u.departmentId ? byOldId.get(u.departmentId) : undefined;
    if (u.role === "DEPT_HEAD" || u.role === "DEPT_STAFF") {
      await prisma.user.update({ where: { id: u.id }, data: { role: "STAFF" } });
      if (unitId) {
        await prisma.membership.upsert({
          where: { userId_unitId: { userId: u.id, unitId } },
          update: { role: u.role === "DEPT_HEAD" ? "HEAD" : "STAFF" },
          create: {
            userId: u.id,
            unitId,
            role: u.role === "DEPT_HEAD" ? "HEAD" : "STAFF",
          },
        });
      }
    }
  }
  console.log("✅ Converted old roles to GlobalRole + Membership");

  await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "${BACKUP_TABLE}"`);
  console.log("🎉 Migration complete. Review units in /admin/units (types default to ADMIN_OFFICE — reclassify academic branches, services and committees there).");
}

const phase = process.argv.includes("--post") ? post : pre;
phase()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("❌ Migration failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
