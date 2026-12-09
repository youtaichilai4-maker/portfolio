/** @type {import('next').NextConfig} */
const nextConfig = {
    // Static export → `out/`, served by the Cloudflare Worker in workers/site
    // (which also renders /notes from D1).
    output: "export",
    images: { unoptimized: true },
};

export default nextConfig;
