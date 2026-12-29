import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ClientProviders } from "@/components/client-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Personal Dashboard",
  description: "Portfolio, travel, movies, and songs",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1117",
};

const sans = localFont({
  src: [
    { path: "./fonts/fira-sans-400.woff2", weight: "400" },
    { path: "./fonts/fira-sans-500.woff2", weight: "500" },
    { path: "./fonts/fira-sans-600.woff2", weight: "600" },
    { path: "./fonts/fira-sans-700.woff2", weight: "700" },
  ],
  variable: "--font-sans",
  display: "swap",
});

const mono = localFont({
  src: "./fonts/fira-code.woff2",
  weight: "400 600",
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

const isApiBuild = process.env.BUILD_TARGET === "api";

/** Runs before React so a hard refresh on /travel still reaches /travel/. */
const TRAILING_SLASH_BOOTSTRAP = `
(function () {
  var path = location.pathname;
  if (path.length > 1 && path.charAt(path.length - 1) !== "/" && path.indexOf("/api/") !== 0) {
    var last = path.slice(path.lastIndexOf("/") + 1);
    if (last.indexOf(".") === -1) location.replace(path + "/" + location.search + location.hash);
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        {!isApiBuild && (
          <script dangerouslySetInnerHTML={{ __html: TRAILING_SLASH_BOOTSTRAP }} />
        )}
        {isApiBuild ? children : <ClientProviders>{children}</ClientProviders>}
      </body>
    </html>
  );
}
