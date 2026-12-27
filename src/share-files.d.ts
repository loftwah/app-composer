declare module "virtual:share-web-files" {
  const paths: string[];
  export const coverage: {
    digests: string[];
    extras: [string, string][];
    revision: string;
  };
  export default paths;
}
