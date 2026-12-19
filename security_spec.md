# Security Specification — RoastLedger

## 1. Data Invariants
1. Default-deny catch-all governs all undefined paths.
2. Menu items (`/menuItems`) are readable publicly for the Table QR Menu, but writable only by verified admins or managers.
3. Dining tables (`/tables`) contain no PII and are readable for QR code validation; structural edits are admin-only, status updates are allowed for verified staff.
4. Inventory records (`/inventory`) are readable only by verified admins or active staff; full edits require admin, and stock level updates by staff are constrained via `affectedKeys().hasOnly`.
5. Orders (`/orders`) allow strictly validated public `create` with `status == 'pending'`, `source == 'qr_menu'`, bounded `items` array (`size <= 25`), non-negative totals, and `request.time` timestamps. Reading/listing/updating orders requires verified admin/staff role. Terminal order states (`completed`, `cancelled`) are locked against non-admin mutations.
6. Staff records (`/staff`) contain PII (`email`, `phone`, `hourlyRate`) and are readable only by verified admins or the matching verified email owner. Never readable via blanket `isSignedIn()`.
7. All document IDs are checked via `isValidId()` on single-document operations (`get`, `create`, `update`, `delete`).
8. All timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.

## 2. Dirty Dozen Attack Payloads
1. Unauthenticated write to `/menuItems/espresso-1` -> DENIED
2. Authenticated non-admin creates `/menuItems/fake` with shadow field `featured: true` -> DENIED
3. Public user creates `/orders/o1` with `status: 'completed'` (state shortcut) -> DENIED
4. Public user creates `/orders/o2` with negative `total: -50` -> DENIED
5. Public user creates `/orders/o3` with forged `createdAt` timestamp -> DENIED
6. Public user creates `/orders/o4` with 500 items array (resource exhaustion) -> DENIED
7. Unauthenticated user attempts `list` on `/staff` (PII scrape) -> DENIED
8. Non-admin verified user attempts `get` on another user's `/staff/{otherId}` (PII leak) -> DENIED
9. Spoofed admin email with `email_verified: false` attempts write on `/inventory` -> DENIED
10. Attacker passes 1.5KB junk document ID to `/menuItems/{hugeId}` -> DENIED
11. Staff attempts to modify `order.total` when advancing status (`affectedKeys` violation) -> DENIED
12. Non-admin updates an already `'completed'` order back to `'pending'` (terminal state lock) -> DENIED
