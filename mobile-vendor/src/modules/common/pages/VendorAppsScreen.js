// @native
import { Div, H2, H3, Header, Main, P, Section, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import React from "react";
import { useNavigate } from "@/dom/router";
import { motion } from "@/dom/motion";
import { ArrowRight } from "@/dom/lucide";

/**
 * The business-side app picker at /partners: same look as the customer service
 * picker (ModuleSelectionScreen), but each card opens a partner app's login. Every
 * partner app's logout comes back here (VENDOR_APPS_PATH).
 */

export const VENDOR_APPS_PATH = "/partners";

const INK = "#1C1A17";
const INK_SOFT = "#6B635A";
const PAPER = "#FBF8F3";
const LINE = "#ECE5DA";
const GOLD = "#C9A04A";
const GOLD_DEEP = "#A97E2C";
const FONT = "'Inter', sans-serif";
const SERIF = "'Manrope', 'Inter', sans-serif";

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Order here is the order on screen.
const VENDOR_APPS = [
  {
    id: "restaurant",
    title: "Login to Restaurant",
    tagline: "Manage menu & orders",
    path: "/food/restaurant/login",
    image: unsplash("1577219491135-ce391730fb2c"), // chef plating in a kitchen
  },
  {
    id: "seller",
    title: "Login to Seller App",
    tagline: "Sell your products",
    path: "/seller/auth",
    image: unsplash("1556740758-90de374c12ad"), // shopkeeper at the counter
  },
  {
    id: "vendor",
    title: "Login to Vendor App",
    tagline: "Home service provider",
    path: "/service-provider/login",
    image: unsplash("1621905251189-08b45d6a269e"), // electrician at work
  },
  {
    id: "contractor",
    title: "Login to Contractor",
    tagline: "Construction projects",
    path: "/contractor/login",
    image: unsplash("1504307651254-35680f356dfd"), // workers on a construction site
  },
];

export default function VendorAppsScreen() {
  const navigate = useNavigate();

  return (
    <Div className="min-h-screen bg-[#FBF8F3]">
      <Div className="w-full pb-10" style={{ fontFamily: FONT, color: INK }}>
        <Header
          className="sticky top-0 z-40 px-4 pb-3 pt-4 backdrop-blur"
          style={{ backgroundColor: PAPER }}
        >
          <Span className="block text-[26px] font-extrabold leading-none tracking-tight">
            SMS<Span style={{ color: GOLD }}>PRO</Span>
          </Span>
          <Span className="mt-1 block whitespace-nowrap text-[7px] font-medium uppercase tracking-[0.22em]" style={{ color: INK_SOFT }}>
            Partner apps
          </Span>
        </Header>

        <Main className="px-4">
          <Section className="mt-6">
            <H2 className="mb-3 text-[22px] font-bold leading-none" style={{ fontFamily: SERIF, color: INK }}>
              Choose your app
            </H2>

            <Div className="grid grid-cols-2 gap-3">
              {VENDOR_APPS.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * idx, duration: 0.3 }}
                  onClick={() => navigate(item.path)}
                  className="group flex w-full flex-col overflow-hidden rounded-2xl bg-white p-2 text-left shadow-[0_2px_10px_rgba(0,0,0,0.05)] transition duration-200 active:scale-[0.98]"
                  style={{ border: `1px solid ${LINE}` }}
                >
                  <Span className="relative block aspect-4/3 w-full overflow-hidden rounded-xl bg-[#3a332c]">
                    <Img
                      src={item.image}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500"
                    />
                  </Span>
                  <Span className="flex flex-1 items-end gap-2 px-1 pb-1 pt-2.5">
                    <Span className="min-w-0 flex-1">
                      <Span className="block text-[14px] font-bold leading-tight" style={{ fontFamily: SERIF, color: INK }}>
                        {item.title}
                      </Span>
                      <Span className="mt-1 block text-[12px] leading-snug" style={{ color: INK_SOFT }}>
                        {item.tagline}
                      </Span>
                    </Span>
                    <Span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                      style={{ border: `1px solid ${LINE}`, color: GOLD_DEEP }}
                    >
                      <ArrowRight className="h-3.75 w-3.75" strokeWidth={2.2} />
                    </Span>
                  </Span>
                </motion.button>
              ))}
            </Div>
          </Section>

          <Section className="mt-6 rounded-2xl bg-white p-4" style={{ border: `1px solid ${LINE}` }}>
            <H3 className="text-[15px] font-bold" style={{ fontFamily: SERIF, color: INK }}>
              About partner apps
            </H3>
            <P className="mt-1.5 text-[13px] leading-relaxed" style={{ color: INK_SOFT }}>
              SMSPRO partner apps help you run and grow your business. Restaurants manage their menu and
              orders, sellers list products and track sales, vendors take home-service bookings, and
              contractors quote and deliver construction projects. Pick your app above and sign in with
              your registered mobile number.
            </P>
          </Section>

          <P className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; 2026 SMSPRO. All rights reserved.
          </P>
        </Main>
      </Div>
    </Div>
  );
}
