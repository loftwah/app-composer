const storagePrefix = "share/app-composer-tour/20261201";
const watchPath = "/media-studio/watch/";

/** @param {string} storedName @param {string} type @param {string} publicName */
function media(storedName, type, publicName, edition = "v3") {
  return { publicName, url: watchPath + publicName, type, key: `${storagePrefix}/${edition}/${storedName}` };
}

/** @param {string} edition */
function landscapeMedia(edition) {
  return {
    film: media("tour.mp4", "video/mp4", `app-composer-tour-20261201-${edition}.mp4`, edition),
    captioned: media("tour-captioned.mp4", "video/mp4", `app-composer-tour-captioned-20261201-${edition}.mp4`, edition),
    captions: media("tour.en.vtt", "text/vtt; charset=utf-8", `app-composer-tour-20261201-${edition}.en.vtt`, edition),
    subtitles: media("tour.en.srt", "text/plain; charset=utf-8", `app-composer-tour-20261201-${edition}.en.srt`, edition),
  };
}

/** @param {string} edition */
function promoMedia(edition) {
  return {
    trailer: media("trailer-30s.mp4", "video/mp4", `app-composer-tour-trailer-30s-20261201-${edition}.mp4`, edition),
    short: media("social-15s.mp4", "video/mp4", `app-composer-tour-social-15s-20261201-${edition}.mp4`, edition),
  };
}

export const appComposerTourMedia = {
  ...landscapeMedia("v6"),
  ...promoMedia("v5"),
  artwork: media("poster.jpg", "image/jpeg", "app-composer-tour-artwork-20261201-v3.jpg"),
  poster: media("thumbnail.jpg", "image/jpeg", "app-composer-tour-poster-20261201-v3.jpg"),
  transcript: media("transcript.txt", "text/plain; charset=utf-8", "app-composer-tour-transcript-20261201-v3.txt"),
};

export const appComposerTourHistoricalMedia = [
  ...Object.values(landscapeMedia("v3")),
  ...Object.values(landscapeMedia("v4")),
  ...Object.values(landscapeMedia("v5")),
  ...Object.values(promoMedia("v3")),
];

export const appComposerTour = {
  path: "/share/maestro-tour",
  title: "Maestro platform tour",
  description: "Tour Maestro, the apps, games and creative work we use, and how people can build and run their own projects with agents.",
  artworkAlt: "App Composer platform tour. Build the world you want.",
  durationSeconds: 137,
  revision: "5a161c6ca7cc7785116f1f39be850b9464c0faefea6f9bde00c843ae7929f3c2",
};

export const appComposerTourDownloads = {
  film: `${appComposerTourMedia.film.url}?download=1`,
  captioned: `${appComposerTourMedia.captioned.url}?download=1`,
};

export const appComposerTourArticle = {
  path: "/articles/maestro-tour",
  title: "Build the world you want",
  description: "A tour of Maestro, with a working sandbox you can try, projects you can explore and a public record of how the pieces came together.",
  cover: appComposerTourMedia.artwork.url,
  coverAlt: "App Composer tour artwork reading Build the world you want, with stills from the projects in the film.",
  coverCaption: "Official tour artwork featuring projects from the film.",
  published: "2026-12-01",
};
