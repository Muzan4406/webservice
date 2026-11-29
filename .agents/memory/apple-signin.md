---
name: Apple sign-in verification
description: The security model for web-based Apple account sign-in.
---

Verify Apple identity tokens on the server using Apple's published JWKS. Require the Apple issuer, the configured Services ID as audience, a valid signature, an unexpired token, and a valid subject. Keep Apple client identifiers public; this ID-token verification flow does not require storing an Apple private key.

**Why:** Validating the signed token at the server avoids trusting browser-decoded claims and avoids keeping a long-lived Apple signing key in the application.

**How to apply:** Use the configured Apple Services ID as the expected audience and refresh Apple's public keys when their key ID rotates. Never accept user profile claims without verifying the identity token first.
