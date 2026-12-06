import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const stockEnabled = process.env.NEXT_PUBLIC_OFFDAY_STOCK_GUIDES === "1";
const stockReal = path.join(root, "src/data/offday/guides-stock.ts");
const stockStub = path.join(root, "src/data/offday/guides-stock.stub.ts");
// Public preview (flag off, or no local stock file): resolve to the empty stub
// so Colourbox path strings cannot enter the client JS.
const stockModule = stockEnabled && fs.existsSync(stockReal) ? stockReal : stockStub;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Off Day moved from /offday to the main domain. Old NFC tags and links keep working
  // (the query string, e.g. ?tag=voi, is carried over).
  async redirects() {
    return [
      { source: "/offday", destination: "/", permanent: false },
      { source: "/offday/wrapped", destination: "/wrapped", permanent: false },
    ];
  },
  turbopack: {
    resolveAlias: {
      "offday-stock-guides": stockModule,
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "offday-stock-guides": stockModule,
    };
    return config;
  },
};

export default nextConfig;
