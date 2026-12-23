// Hands the player a text file. On the hosted claude.ai page downloads go through the page's own
// download service; everywhere else a normal browser download works.

interface Downloads {
  save(f: { filename: string; data: string | Blob }): Promise<unknown>;
}
interface HostClaude {
  use(name: string): Promise<unknown>;
}
const host = (): HostClaude | null => {
  const c = (window as unknown as { claude?: HostClaude }).claude;
  return c && typeof c.use === 'function' ? c : null;
};

let hosted: Promise<Downloads | null> | null = null;
/** Ask for the download service early: it can take a moment to answer. */
export function warmDownloads() {
  const h = host();
  if (h && !hosted) hosted = h.use('downloads').then((d) => (d as Downloads) ?? null, () => null);
}

/** 'saved' = handed to the browser; 'declined' = the player said no; 'blocked' = show the code instead. */
export async function saveFile(filename: string, text: string): Promise<'saved' | 'declined' | 'blocked'> {
  const blob = new Blob([text], { type: 'text/plain' });
  if (host()) {
    warmDownloads();
    const d = await Promise.race([hosted!, new Promise<null>((r) => window.setTimeout(() => r(null), 5000))]);
    if (!d) return 'blocked';
    try {
      await d.save({ filename, data: blob });
      return 'saved';
    } catch (e) {
      return /declin|cancel|denied|abort/i.test(`${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? ''}`) ? 'declined' : 'blocked';
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    return 'saved';
  } catch {
    return 'blocked';
  }
}
