declare module "virtual:share-web-files" {
  export const captionIndex: Map<string, import("./lib/share-captions").CaptionCue[]>;
  const paths: string[];
  export const coverage: {
    digests: string[];
    extras: [string, string][];
    revision: string;
  };
  export default paths;
}
