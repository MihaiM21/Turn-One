/** The key the API signs logins with. JWT__Key is the name the API uses too; JWT_SECRET is the site's older one. */
export const apiJwtKey = () => process.env.JWT__Key || process.env.JWT_SECRET || null
