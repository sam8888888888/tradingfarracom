import { headers } from "next/headers";
import ReportingClient from "./ReportingClient";

export const metadata = {
  title: "Reporting — Command Center",
};

export default async function ReportingPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <ReportingClient role={role} />;
}
