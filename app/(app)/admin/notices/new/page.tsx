import { redirect } from "next/navigation";

// Part 3 (permissions): notice authoring moved to the shared /notices/new page
// — authored by unit staff/deputies/heads and Leadership, not the platform
// admin (separation of duties). Old links land here and are forwarded.
export default function LegacyNewNoticePage() {
  redirect("/notices/new");
}
