import { headers } from "next/headers";
import HomeClient from "./HomeClient";

export default async function Page() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <HomeClient role={role} />;
}
