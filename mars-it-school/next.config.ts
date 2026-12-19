import type { NextConfig } from 'next';
const config: NextConfig = {
  devIndicators:false,
  turbopack:{root:process.cwd()},
  experimental:{cpus:2,workerThreads:true,useTypeScriptCli:false}
};
export default config;

