import { headers } from "next/headers";
import RoadmapClient from "./RoadmapClient";

export const metadata = {
  title: "Roadmap — How to Be Billionaire",
};

export default async function RoadmapPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <RoadmapClient role={role} />;
}
