const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@poker-coach/core"],
  webpack: (config) => {
    config.resolve.alias["@poker-coach/core/browser"] = path.resolve(
      __dirname,
      "../../packages/core/src/browser.ts"
    );
    config.resolve.alias["@poker-coach/db"] = path.resolve(
      __dirname,
      "../../packages/db/src/index.ts"
    );
    return config;
  },
};

module.exports = nextConfig;
