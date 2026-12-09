# Afterslop public downloads

The page is at https://afterslop.com (repository **cdiak/afterslop.com**, which holds only the built page). Until the domain points at GitHub, the same build is here at https://cdiak.github.io/afterslop/.

The page is sealed with a word: the text and the film are encrypted (AES-256-GCM, a key made from the word by PBKDF2 in the browser), so this public repository holds no readable text of it. The source and the build are in **cdiak/afterslop-v4**: `site/`, `bin/build-site`, and `docs/site.md`. Search engines are asked not to list it.

Source code is in **cdiak/afterslop-v4** (private).
**The DMG link must not point at that repository**: GitHub returns 404 for a guest.

## Public DMG hosting

The notarized DMG is an asset of a release of **cdiak/cdiak.github.io** (public). Anyone who has the link can download it.

```bash
cd afterslop-v4
bin/build-release                 # the signed app and the disk image
bin/notarize afterslop-notary     # Apple checks it; the ticket is stapled
gh release create v4.0.0 var/build/release/Afterslop-4.0.0-arm64.dmg \
  --repo cdiak/cdiak.github.io --title "Afterslop 4.0.0" --notes "Afterslop 4.0.0 for Apple Silicon."
```

Then check, in a private window:

- https://github.com/cdiak/cdiak.github.io/releases/download/v4.0.0/Afterslop-4.0.0-arm64.dmg

Update `afterslop/index.html` when the tag or the file name changes.
