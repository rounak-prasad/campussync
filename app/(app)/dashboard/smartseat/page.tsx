import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { RailwayRoomBookingStudio } from "@/components/RailwayRoomBookingStudio";

export const dynamic = "force-dynamic";

export default async function SmartSeatManagementPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return <RailwayRoomBookingStudio />;
}
