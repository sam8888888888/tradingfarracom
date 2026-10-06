import { headers } from "next/headers";
import ReportingClient from "./ReportingClient";

export const metadata = {
  title: "Reporting — Command Center",
};

export default function ReportingPage() {
  const role = headers().get("x-user-role") || "guest";
  return <ReportingClient role={role} />;
}
