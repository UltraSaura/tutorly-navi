# Support channel configuration

The Support page renders only real destinations supplied at build time. It does
not claim 24/7 coverage or a response-time promise. Configure one or more of
these public values in the existing Vercel project before enabling a contact
channel:

- `VITE_SUPPORT_EMAIL`: monitored support mailbox.
- `VITE_SUPPORT_PHONE`: staffed support number in international format.
- `VITE_SUPPORT_CHAT_URL`: HTTPS URL to an existing support chat service.

These are public frontend values, not secrets. Do not put credentials, private
tokens, or a personal account's private contact details in them. Verify each
destination in the deployment and its French and English labels before inviting
beta users. Until a destination is configured, the page displays that support
channels are unavailable. The FAQ remains available, and its documentation
button links to the FAQ section rather than a dead destination.

No support provider, database table, subscription, or paid service is created by
this application change.
