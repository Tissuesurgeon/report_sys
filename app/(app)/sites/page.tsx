import "@/lib/tz";
import SitesClient from "@/components/sites/SitesClient";
import { getRegister } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function SitesPage() {
  const reg = await getRegister({ includeInactive: true });
  return <SitesClient initial={reg} />;
}
