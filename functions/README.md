# Cloud Function: createStaffAccount

This callable Cloud Function creates a Firebase Auth user with a temporary password and writes an `employees/{uid}` document.

Deployment:

1. Install dependencies:

```bash
cd functions
npm install
```

2. Only the owner may call it: the account must have an `owners/{uid}` document (see `docs/ACCES.md`).

3. Deploy:

```bash
firebase deploy --only functions:createStaffAccount
```

Client usage (Web/Android): use callable functions SDK and call `createStaffAccount` with `{ email, displayName, role }`.
