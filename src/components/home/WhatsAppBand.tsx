import { MessageCircle, Phone } from "lucide-react";
import { CONTACT } from "@/lib/constants";

/**
 * For visitors who'd rather just tell someone what they want, common in
 * Kampala and a big share of real orders.
 */
export default function WhatsAppBand() {
  const text = encodeURIComponent("Hi Kafunda! I'd like to place an order.");
  return (
    <section className="mx-auto max-w-7xl px-2.5 py-3.5 sm:px-4 md:py-4 lg:px-5.5">
      <div className="flex flex-col gap-3 rounded-2xl bg-emerald-700 p-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5.5">
        <p className="text-xl font-black tracking-tight sm:text-2xl">Need help to order?</p>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <a
            href={`${CONTACT.whatsapp}?text=${text}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-base font-black text-emerald-700 hover:bg-emerald-50"
          >
            <MessageCircle className="h-5 w-5" /> WhatsApp
          </a>
          <a
            href={`tel:${CONTACT.phoneDial}`}
            className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-white/60 px-6 text-base font-black text-white hover:bg-white/10"
          >
            <Phone className="h-5 w-5" /> Call us
          </a>
        </div>
      </div>
    </section>
  );
}
