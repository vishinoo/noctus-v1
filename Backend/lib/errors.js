// A route's catch block often re-throws whatever a dependency (Supabase,
// Stripe, an axios call to a third-party API) said, verbatim, straight into
// the JSON response. In production that can leak internal hostnames, table
// names, or SDK internals to the client. Mirrors the redaction the global
// error handler in server.js already does for errors that reach it —
// most 500s are formatted by the route itself before that ever runs, so
// this needs to be applied at the source.
export function safeErrorMessage(err) {
  if (process.env.NODE_ENV !== 'production') return err?.message || 'Internal server error';
  return 'Internal server error';
}
