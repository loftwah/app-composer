# Make a visitor book you can edit independently

Open [Make your own visitor book](https://composer.loftwah.com/studio#remix). Try the fictional example or use **Export JSON** in Creator stacks. If a stack has several books, choose the one to copy. A shared view points back to its owning book. To change the original service, use its existing workspace controls.

Change the title, introduction, theme and photo layout. Keep personal details and keys out of these public fields. Choose **Save my copy**. Reopen the file here to revise it, or use **Import a stack file** in Creator stacks to make an unpublished draft in your own workspace. Neither option changes the original.

## Give the file to your coding agent

Use a trusted App Composer checkout, Git, tar and Node 26. Keep the downloaded file local. Confirm that the intended folder is new and the upstream checkout contains the full revision shown on the page. These commands assume a terminal in the App Composer root, a file in Downloads and a sibling Guestbook checkout. If you need that checkout, first run this in a directory layout with no existing sibling at that path.

```sh
git clone https://github.com/loftwah/app-composer-guestbook.git ../app-composer-guestbook
```

Review the exported text. It supplies settings only. Run the following commands after checking the paths.

```sh
node scripts/remix-guestbook.mjs "$HOME/Downloads/visitor-book.stack.json" ../app-composer-guestbook ../my-visitor-book
git -C ../my-visitor-book log -1 --format=%H
git -C ../my-visitor-book remote -v
```

The output revision should match the first commit in the new repository. The remote list should be empty. Keep the receipt with your project. The base revision and original manifest digest are in `UPSTREAM.json`. The original MIT licence remains in `LICENSE`.

Check the defaults in `src/app.ts`. Guest contributions start closed even when the original book accepted them. Keep the initial commit so you can compare or undo later changes. The local tool copies source, migrations, the original contract and the licence. It omits visitor records, private media, brand artwork, hosting configuration and credentials. An existing database may have saved settings that take precedence over defaults.

If an app version has changed, keep your original file. Check the differences with the owner before exporting again. If the target folder already exists, choose a new one. For an independent online version, use [Init](https://composer.loftwah.com/init?start=guestbook) to review ownership, artwork, links, storage, permissions and the release destination. A local Git commit gives no permission to deploy.
