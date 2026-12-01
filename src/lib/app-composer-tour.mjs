const storagePrefix = "share/app-composer-tour/20261201";
const watchPath = "/media-studio/watch/";

function media(storedName, type, publicName, edition = "v3") {
  return { publicName, url: watchPath + publicName, type, key: `${storagePrefix}/${edition}/${storedName}` };
}

function landscapeMedia(edition) {
  return {
    film: media("tour.mp4", "video/mp4", `app-composer-tour-20261201-${edition}.mp4`, edition),
    captioned: media("tour-captioned.mp4", "video/mp4", `app-composer-tour-captioned-20261201-${edition}.mp4`, edition),
    captions: media("tour.en.vtt", "text/vtt; charset=utf-8", `app-composer-tour-20261201-${edition}.en.vtt`, edition),
    subtitles: media("tour.en.srt", "text/plain; charset=utf-8", `app-composer-tour-20261201-${edition}.en.srt`, edition),
  };
}

export const appComposerTourMedia = {
  ...landscapeMedia("v4"),
  trailer: media("trailer-30s.mp4", "video/mp4", "app-composer-tour-trailer-30s-20261201-v3.mp4"),
  short: media("social-15s.mp4", "video/mp4", "app-composer-tour-social-15s-20261201-v3.mp4"),
  artwork: media("poster.jpg", "image/jpeg", "app-composer-tour-artwork-20261201-v3.jpg"),
  poster: media("thumbnail.jpg", "image/jpeg", "app-composer-tour-poster-20261201-v3.jpg"),
  transcript: media("transcript.txt", "text/plain; charset=utf-8", "app-composer-tour-transcript-20261201-v3.txt"),
};

export const appComposerTourHistoricalMedia = Object.values(landscapeMedia("v3"));

export const appComposerTour = {
  path: "/share/app-composer-tour",
  title: "App Composer platform tour",
  description: "Take a three-minute tour of App Composer. See the apps, games and creative work we use, and how people can build and run their own projects with agents.",
  artworkAlt: "App Composer platform tour. Build the world you want.",
  durationSeconds: 180,
  revision: "67bafb026b01efd382f6103e0724d70978e9d58b902d4dfd6249d0c50d6b108f",
};
