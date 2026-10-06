import { headers } from "next/headers";
import InvestorClient from "./InvestorClient";

export const metadata = {
  title: "Investor Center — Command Center",
};

export default function InvestorPage() {
  const role = headers().get("x-user-role") || "guest";
  return <InvestorClient role={role} />;
}
