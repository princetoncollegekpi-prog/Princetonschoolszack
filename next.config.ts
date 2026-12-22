import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // Bare domain to www. API calls are left alone because a 301 can turn a POST into a GET.
    return [{ source: "/:path((?!api/).*)", has: [{ type: "host", value: "princetonschools.com.ng" }], destination: "https://www.princetonschools.com.ng/:path", statusCode: 301 }];
  },
};

export default nextConfig;
