const storagePrefix = "share/app-composer-tour/20261201/v1";
const watchPath = "/media-studio/watch/";

function media(storedName, type, publicName) {
  return { publicName, url: watchPath + publicName, type, key: `${storagePrefix}/${storedName}` };
}

export const appComposerTourMedia = {
  film: media("tour.mp4", "video/mp4", "app-composer-tour-20261201-v1.mp4"),
  captioned: media("tour-captioned.mp4", "video/mp4", "app-composer-tour-captioned-20261201-v1.mp4"),
  trailer: media("trailer-30s.mp4", "video/mp4", "app-composer-tour-trailer-30s-20261201-v1.mp4"),
  short: media("social-15s.mp4", "video/mp4", "app-composer-tour-social-15s-20261201-v1.mp4"),
  artwork: media("poster.jpg", "image/jpeg", "app-composer-tour-artwork-20261201-v1.jpg"),
  poster: media("thumbnail.jpg", "image/jpeg", "app-composer-tour-poster-20261201-v1.jpg"),
  captions: media("tour.en.vtt", "text/vtt; charset=utf-8", "app-composer-tour-20261201-v1.en.vtt"),
  subtitles: media("tour.en.srt", "text/plain; charset=utf-8", "app-composer-tour-20261201-v1.en.srt"),
  transcript: media("transcript.txt", "text/plain; charset=utf-8", "app-composer-tour-transcript-20261201-v1.txt"),
};

export const appComposerTour = {
  path: "/share/app-composer-tour",
  title: "App Composer platform tour",
  description: "Take a three-minute tour of App Composer. See the apps, games and creative work we use, and how people can build and run their own projects with agents.",
  artworkAlt: "App Composer platform tour. Build the world you want.",
  durationSeconds: 180,
  revision: "d847d3285b3097ac0b6078c4ae9130ec18ae0a3bbde11009cd15b6812bf076d3",
};
