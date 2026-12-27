export async function verifyAdminBoundary(fetcher, teamDomain) {
  const paths = [
    "/_emdash/admin/setup",
    "/_emdash/api/users",
    "/_emdash/api/setup/status",
    "/_emdash/api/plugins/composer-miniapps/read?app=guestbook&action=snapshot",
  ];
  const results = await Promise.allSettled(paths.map(async (path) => {
    const res = await fetcher("https://composer.loftwah.com" + path, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (AppComposer verification)" },
    });
    const location = res.headers.get("location"),
      redirect = location
        ? new URL(location, "https://composer.loftwah.com")
        : null;
    const accessLogin =
      [302, 303].includes(res.status) &&
      redirect?.hostname === teamDomain &&
      redirect.pathname.startsWith("/cdn-cgi/access/login");
    if (res.status !== 403 && !accessLogin)
      throw new Error(
        "Unauthenticated administration boundary failed: " + path,
      );
  }));
  const failed = results.find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
}
