# Security

## Local demonstration

Nexus Retail ships with fictional retail records and simulated cash, card, and transfer payment methods. The server listens on `127.0.0.1`. The demonstration sign-in lets the operator select a predefined administrator, manager, or employee profile. Anyone who can access the loopback service can select any demo profile. Store restrictions show how the application enforces each selected role. The operating system account and filesystem permissions protect the database file.

The application is intended for local demonstrations using synthetic data. Public hosting would require a real identity provider, verified staff accounts, managed role assignments, TLS, production rate limiting, and a deployment-specific security review.

## Requests and sessions

- The server generates a cryptographically random session identifier. It keeps the actor and expiry in server memory and issues an HttpOnly, SameSite=Strict cookie with an eight-hour lifetime. Sign-in rotates the cookie and sign-out revokes it. A server restart requires signing in again.
- The HTTP boundary checks loopback hostnames and browser request origins. It validates the JSON media type and request structure, limits JSON requests to 64 KiB, limits sign-in attempts, and returns short error codes. API responses disable caching.
- Static file paths resolve inside the build directory. The server sets a Content Security Policy and headers for content type, framing, referrer, and browser permissions. Application scripts and fonts are served from the application's own origin.

## Data and authorization

- The business layer receives the user role and store assignment from the server session. The administrator can operate across the fictional business. The manager accesses their assigned store and permitted catalog operations. The employee has a narrower set of store operations, including checkout and customer management.
- SQLite uses bound query parameters, foreign keys, check constraints, and transactions. Inventory updates and their movement records are written together. Request identifiers make inventory movements and sale confirmation safe to retry with the same input. Reusing a request identifier with changed input produces a conflict.
- Audit records associate business operations with a demo actor ID, business entity, store, and time. They support reviewing local activity. A user with filesystem access can edit or delete the underlying SQLite file.

## Configuration and reporting

`.env.example` contains local configuration for the port and database path. Keep `.env` and SQLite files out of version control. Only use synthetic customer and employee records in the demo. The test report lists the boundaries verified by automated checks and the manual verification performed for this release.

Report suspected security issues through a private channel to the repository owner. Include the affected version and the relevant behavior. Redact session identifiers and business records from screenshots and logs.
