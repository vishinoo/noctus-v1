export function isOwnerEmail(email) {
  const o = process.env.OWNER_EMAIL;
  return !!o && typeof email === 'string' && email === o;
}