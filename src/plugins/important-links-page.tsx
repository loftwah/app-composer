import { adminLinkGroups } from "../lib/important-admin-links.mjs";
import { listImportantLinks, publicLinkGroups } from "../lib/important-links.mjs";
import "./command-centre-page.css";

export function ImportantLinksPage() {
  return (
    <section className="composer-command" aria-labelledby="important-links-title">
      <header className="cc-page-head">
        <h1 id="important-links-title">Important links</h1>
        <p><a href={listImportantLinks().url}>Open the tour’s public links</a></p>
      </header>
      <div className="cc-link-directory">
        {[...adminLinkGroups, ...publicLinkGroups].map(({ label, links }) => (
          <section key={label}>
            <h2>{label}</h2>
            <ul>
              {links.map((link) => (
                <li key={link.url}><a href={link.url}>{link.label}</a></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
