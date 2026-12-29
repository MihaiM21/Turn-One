/** The page itself or one under it: `/live2` never lights up `/live`. */
export const pathMatches = (path: string, prefix: string): boolean => path === prefix || (prefix !== "/" && path.startsWith(`${prefix}/`));
