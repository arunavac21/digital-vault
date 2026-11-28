# Security Summary

**Reviewed Files**: 34
**Issues Resolved**: 2

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Active Web MIME in Preview Frame | `src/components/FilePreviewModal.tsx` | 60–170 | Any file whose name ended in `.pdf` was rendered inside an unsandboxed `<iframe>` and exposed as a same-origin `_blank` blob URL unless its Blob MIME type equaled `text/plain`, allowing a crafted `text/html` or `application/xhtml+xml` payload named `*.pdf` to execute scripts in the app origin. | High | Fixed | Enforced strict `application/pdf` Blob MIME verification before creating preview `objectUrl`s or rendering `<iframe>`/viewer links, and explicitly blocked active web MIME types (`text/html`, `application/xhtml+xml`, JavaScript) so they render only as escaped plain text inside `<pre>`. |
| Restored Blob MIME Sanitization | `src/services/vaultBackup.ts` | 182–235 | When restoring JSON backups via `base64ToBlob`, untrusted `metadata.mimeType` values such as `text/html`, `application/xhtml+xml`, JavaScript, or `image/svg+xml` were assigned directly to reconstructed `Blob` objects. | Medium | Fixed | Added `sanitizeRestoredBlobMimeType` to normalize active scriptable web MIME types to `text/plain` on backup restoration while preserving the original file bytes and filename. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| PIN Derivation & Key Wrapping | `src/services/vaultCrypto.ts` | Uses Web Crypto `PBKDF2-SHA256` (310,000 iterations) with a 16-byte random salt and `AES-GCM` (256-bit) key wrapping; never stores plaintext PINs and zeroes sensitive byte arrays in `finally` blocks. |
| Biometric Authentication (WebAuthn) | `src/services/vaultBiometrics.ts` | Verifies `clientDataJSON` (`type`, `challenge`, `origin`), `authenticatorData` RP ID hash (`SHA-256`), user presence/verification flags, and ECDSA P-256 signature via `crypto.subtle.verify`; stores no biometric templates or secrets. |
| Backup Export & Input Validation | `src/services/vaultBackup.ts` | Excludes PIN hashes, salts, and wrapping keys from all exports and previews; validates JSON schema, array structures, and base64 chunk integrity before writing to IndexedDB. |
| API Keys & Client Storage Hygiene | `vite.config.ts`, `.env.example`, `src/` | Zero runtime API keys are bundled or exposed in client code; zero usage of `localStorage`, `sessionStorage`, `dangerouslySetInnerHTML`, `eval`, or `new Function`. |
| Activity Log Privacy | `src/services/vaultActivityDb.ts`, `src/App.tsx` | Logs only action labels, timestamps, and item titles/names—never PINs, passwords, note bodies, or file contents. |

## PoC Verification

### Active HTML Payload Disguised as PDF in File Preview

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Active Web Content Rendering in Blob Preview |
| Impact | High |
| Affected File | `src/components/FilePreviewModal.tsx:60-170`, `src/services/vaultBackup.ts:182-235` |
| Test Scenario | A restored or uploaded file named `malicious.pdf` carrying `mimeType: "text/html"` and base64 payload `<script>alert(1)</script>` |

#### How It Was Fixed
`vaultBackup.ts` normalizes active scriptable MIME types (`text/html`, `application/xhtml+xml`, JavaScript MIME types, and `image/svg+xml`) to `text/plain` when decoding base64 payloads into `Blob` objects, and `FilePreviewModal.tsx` requires the normalized Blob MIME type to strictly equal `application/pdf` before creating an embeddable object URL or mounting an `<iframe>` / `_blank` viewer link.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Backup JSON entry `{ name: "malicious.pdf", mimeType: "text/html", contentBase64: "PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" }` is parsed by `parseAndValidateVaultBackup` | Calls `base64ToBlob` at `src/services/vaultBackup.ts:788` |
| 2 | `sanitizeRestoredBlobMimeType("text/html")` executes at `src/services/vaultBackup.ts:182-196` | Rewrites the Blob type to `"text/plain"` while keeping raw file bytes intact |
| 3 | User opens `malicious.pdf` in `FilePreviewModal`; `isPdfPreviewable(file, blob.type)` runs at `src/components/FilePreviewModal.tsx:60-69` | Returns `false` because normalized MIME (`"text/plain"`) is not `"application/pdf"` |
| 4 | Even if a live browser Blob retained `"text/html"`, `ACTIVE_WEB_MIME_TYPES` and `canShowPdf` (`normalizedMime === "application/pdf"`) at `src/components/FilePreviewModal.tsx:30-169` block `<iframe>`, `<img/audio/video>`, and `_blank` links, routing to `isTextPreviewable` | Renders escaped literal text inside `<pre>{textContent}</pre>` with zero script execution |

#### Conclusion
**Fix Verified** - Active web payloads disguised with a `.pdf` filename can no longer mount an `<iframe>` or same-origin `_blank` blob URL and are rendered safely as plain text.
