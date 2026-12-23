# A private photo game

Start at [Game Studio](https://maestro.loftwah.com/games) and choose **Write a game brief**. Ask your agent to turn a photograph you can use into two competing print requests. Choose two details that matter for each request. A close portrait and a wider view with a clue at the edge work well.

Run this from the project root with three local paths. Choose a new output name each time. The finished HTML contains the **entire photograph**, including any original metadata. Keep it in your private directory. Each edit starts a fresh save. Reopen the earlier file in the same browser to continue its round if the browser supports file storage.

```sh
node tools/contact-sheet/build.mjs chapter.json photo.jpg play.html
node --test tools/contact-sheet/test.mjs
```

Use the [fictional test](test.mjs) for the chapter fields. Confirm the JPEG digest and permission yourself. Each point is a fraction of the full image from its top left, across then down. A width of 0.5 uses half the width and half the height. Play both requests to check that the details fit. Put invented stakes and uncertain dates in the notes. Keep source references and author records outside the game.
