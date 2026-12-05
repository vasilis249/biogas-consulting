# Vendored libraries

Served from this site instead of a CDN, so no third-party server can change the code the app runs.
Each file is byte-for-byte the file in the official npm package; the package tarballs were checked
against the registry's `dist.integrity` before copying.

| File | Package | npm integrity (tarball) |
|---|---|---|
| `supabase-js-2.45.4.js`, `591.supabase.js` | `@supabase/supabase-js@2.45.4` → `dist/umd/` (MIT) | `sha512-E5p8/zOLaQ3a462MZnmnz03CrduA5ySH9hZyL03Y+QZLIOO4/Gs8Rdy4ZCKDHsN7x0xdanVEWWFN3pJFQr9/hg==` |
| `xlsx-0.18.5.full.min.js` | `xlsx@0.18.5` → `dist/xlsx.full.min.js` (Apache-2.0) | `sha512-dmg3LCjBPHZnQp5/F/+nnTa+miPJxUXB6vtk42YjBBKayDNagxGEeIdWApkYPOf3Z3pm3k62Knjzp7lMeTEtFQ==` |

`index.html` loads them with Subresource Integrity (`integrity="sha384-…"`). To update: `npm pack` the new
version, compare its integrity with `npm view <pkg>@<ver> dist.integrity`, copy the file, then run
`node tools/security_headers.mjs` (refreshes the SRI and CSP hashes in index.html).

xlsx 0.18.5 is only used to **write** Excel files. Its known advisories (CVE-2023-30533, CVE-2024-22363)
concern **reading** untrusted workbooks, which the app never does — keep it that way, or move to SheetJS ≥ 0.20.2.
