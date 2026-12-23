declare module 'virtual:fdh-terminology-packages' {
  const packages: Record<string, import('../types.js').CodeSystemResource[]>;
  export const packageMetadata: Record<string, {
    packageName?: string;
    title?: string;
    version?: string;
    directDependency?: boolean;
    transitiveDependency?: boolean;
    deduplicated?: boolean;
  }>;
  export default packages;
}
