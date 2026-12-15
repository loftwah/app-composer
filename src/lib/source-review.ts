import lock from '../../composition.lock.json' with { type: 'json' };
import snapshot from '../../config/mounted-source-review.json' with { type: 'json' };

const messages = {
  matched: 'The manifest and mounted build matched the installed commit.',
  limited: 'GitHub limited access. Check again later.',
  'different-build': 'The mounted build differed from the installed commit.',
  'different-manifest': 'The pinned manifest was unreadable or differed from the reviewed copy.',
  unconfirmed: 'The source or mounted build could not be verified.',
};

export function sourceReview(id:string, report = snapshot) {
  const app = lock.apps.find(a => a.id === id);
  const row = report.apps.find(a => a.id === id);
  if (!app || !row || report.version !== 1 || report.composition !== lock.id ||
      row.repository !== app.repository || row.commit !== app.commit ||
      row.manifestDigest !== app.manifestDigest || !Number.isFinite(Date.parse(report.checked)) ||
      !Object.hasOwn(messages, row.result)) return null;
  if (row.result === 'matched' && !/^[0-9a-f]{40}$/.test(row.head)) return null;
  return {
    checked: report.checked,
    message: messages[row.result as keyof typeof messages],
    head: row.result === 'matched' ? row.head : null,
  };
}
