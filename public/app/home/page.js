import { headers } from "next/headers";
import HomeClient from "./HomeClient";

export default function Page() {
  const role = headers().get("x-user-role") || "guest";
  return <HomeClient role={role} />;
}
