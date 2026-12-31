import { Truck, Wallet, Store, BadgePercent } from "lucide-react";
import { DELIVERY, FREE_DELIVERY, STORES } from "@/lib/constants";

/** The four doubts that stop a first-time buyer, a few words each. */
const ITEMS = [
  { icon: Truck, text: `Delivery in ${DELIVERY.estimatedTime.replace("-", "–")}` },
  { icon: Wallet, text: "Pay on delivery" },
  { icon: Store, text: `${STORES.length} shops in Kampala` },
  { icon: BadgePercent, text: FREE_DELIVERY.shortLabel },
];

export default function TrustStrip() {
  return (
    <section className="mx-auto max-w-7xl px-2.5 sm:px-4 lg:px-5.5">
      <ul className="grid grid-cols-2 gap-x-2 gap-y-3 rounded-2xl border border-kafunda-bone-soft bg-white p-3 sm:p-4.5 lg:grid-cols-4">
        {ITEMS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2.5 text-sm font-bold leading-tight text-kafunda-ink">
            <Icon className="h-6 w-6 shrink-0 text-kafunda-green" /> {text}
          </li>
        ))}
      </ul>
    </section>
  );
}
