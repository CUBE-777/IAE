# Printed membership cards (`/admin/membership-cards`)

## Deploy
1. Run `supabase/migrations/0069_membership_cards.sql` in the SQL Editor (rollback: `supabase/rollback/0069_membership_cards_down.sql`). No Edge Function, bucket or package change.
2. Deploy the site, and export from the **published** site: the QR code contains the current origin.

## Access
- Admin page, design, export: `developer`, `super_admin`, `secretary_general`, `members_manager` (`can_manage_member_system()`).
- Members: view and download their own card from `/member/id` (active members only).

## Data shown
- Membership number: **derived** from the member id (`IAE-` + 8 hex). The database has no official numbering.
- Club role: active `board_members` row linked to the member, else "Member".
- Program = `members.track`; academic year and status = `member_memberships` vs `current_season`.
- Joined: first recorded membership payment, else the member record creation date.

## Printing (duplex)
A4, scale **100% / actual size** (never "fit to page"), two-sided, and the same flip as chosen in the export screen (default: long edge).
Verify first:
1. Download **Alignment test page** and print it on both sides on plain paper.
2. Check the 100 mm ruler with a real ruler, then hold the sheet to the light: FRONT n and BACK n frames must coincide.
3. If the back is shifted, set **Back offset X/Y** (mm, as seen on the back page: +X right, +Y down) and test again.

Default layout: 10 cards per portrait page (margin 8 mm, gap 2 mm, bleed 1 mm, crop marks).

## Notes
- QR uses the member's permanent token (0042) and the existing `/verify/:token` page. If a member generates a new code, their printed card stops verifying: reprint it. Inactive members' codes show as invalid.
- Individual customization stores only the differences from the global template.
- Member photos hosted elsewhere without CORS cannot be drawn; initials are used and the export reports it.
