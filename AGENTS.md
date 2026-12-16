# Repository workflow

- Preserve the current feature scope unless the user requests a change. Collage remains hidden.
- Use Git Flow: master is the published stable branch, develop is the integration branch, feature/* branches start from develop, release/* prepares an authorized release, and hotfix/* starts from master.
- After each completed change, run relevant checks, commit the work, merge the feature into develop with a merge commit, and push both feature and develop to origin. The user has explicitly authorized these routine remote uploads.
- Do not merge into master, create or push version tags, or publish a GitHub Release without the user's explicit permission to release that version. An ordinary request to edit, upload, build, or install locally is not permission to release.
- Before asking for release approval, finish the changes, validation, README/release notes, and reviewable build artifacts. After approval, merge release/* into master, tag vX.Y.Z, merge the release back into develop, and push.
- Logo source: public/brand/lumaframe-original.jpeg supplied by the user. Preserve the complete central symbol with generous padding and rounded platform surfaces. Run node scripts/generate-brand-icons.mjs, then npx tauri icon public/brand/lumaframe-icon.png. Generate Windows icons separately from public/brand/lumaframe-windows.png into a temporary directory and copy its icon.ico to src-tauri/icons/icon.ico.
- Do not remove or bypass third-party logo license notices.
