# Putting Moonsleeve online

Written for Claude Code and for the person who owns the project. Do the parts in order. **Ask the owner before each step marked 🙋**: those make something public, or need their own sign-in.

## 1. Check it here
```bash
npm ci
npm test
npm run site
```
All tests must pass, and `site-dist/` must hold `index.html`, `Moonsleeve-for-Chrome.zip` and `Moonsleeve-android.apk`.

## 2. GitHub
1. Commits show a name and an email address to everyone. Ask the owner which name to use, and use GitHub's private address (`…@users.noreply.github.com`, under **Settings → Emails**).
2. ```bash
   git init -b main
   git add -A
   git status --short
   ```
   There must be no `.jks`, `key.properties`, `.env`, installer or `node_modules` in the list.
3. Commit it.
4. 🙋 Create a **public** repository called `moonsleeve`, without a README or licence, and push `main` to it. The owner signs in to GitHub.
5. Under **Actions**, wait for **Check** to turn green.

## 3. Vercel (the download page)
1. 🙋 The owner signs in at <https://vercel.com/new> and imports the repository.
2. Change nothing: `vercel.json` sets the install command, the build command and the output folder. No environment variables are needed.
3. Press **Deploy**. From then on, every push to `main` updates the page.
4. Open the address on a computer and a phone. Check that the ring moves, the film and the sound button play, and the **Chrome helper** and **Android** downloads work.

At this point the Mac and Windows buttons say **Coming soon**. That is correct.

With their own domain, the owner adds it in Vercel under **Settings → Domains**. Then put it in `site/links.json` as `home`, for example `https://example.com`.

## 4. The Mac and Windows downloads
No secrets are needed. The Android app is already signed and comes with the project, in `site/Moonsleeve-android.apk`. Its signing key stays on the owner's computer. Claude: never ask for it.

1. 🙋 Push a version tag:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   The **Release** workflow builds and opens the Mac and Windows apps, adds the Android app, and prepares a **draft** release.
2. Look at the two pictures the workflow took. Try the Windows installer on a real PC before going further.
3. 🙋 Publish the draft.
4. **Only now** put the repository in `site/links.json`, as `"repo": "owner/moonsleeve"`. Commit and push. Vercel updates the page, and all the download buttons work.

## If something goes wrong
- **Vercel can't build:** the Node.js version under **Settings → General** must be 24.x, and the root directory must be empty.
- **A download button gives "Not Found":** `repo` was filled in before the release was published, or the release is still a draft.
- **A shared link shows no picture:** apps remember old previews. Try again later, or add `?1` to the link.

Store sign-ups and later versions are in [RELEASING.md](RELEASING.md).
