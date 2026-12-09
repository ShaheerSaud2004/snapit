import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const instrument = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Snap-it · photograph the paper, get the screen",
  description: "Photograph a bill, a ticket, a prescription or a form and get the screen for dealing with it.",
  applicationName: "Snap-it",
  appleWebApp: { capable: true, title: "Snap-it", statusBarStyle: "default" },
  openGraph: {
    title: "Snap-it",
    description: "Snap the paper. Get the screen. Bills, tickets, prescriptions and forms, already dealt with.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#f3efe6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${instrument.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
