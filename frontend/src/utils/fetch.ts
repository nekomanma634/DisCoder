export const stripFrontmatter = (md: string): string =>
  md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

const isInvalidPublicResponse = (res: Response): boolean => {
  const contentType = res.headers.get('content-type') || '';
  return !res.ok || contentType.includes('text/html');
};

export const buildPublicUrl = (path: string, cacheBust = false): string => {
  const url = `${import.meta.env.BASE_URL}${path}`;
  return cacheBust ? `${url}?t=${Date.now()}` : url;
};

export async function fetchPublicJson<T>(
  path: string,
  options?: { cacheBust?: boolean; notFoundMessage?: string }
): Promise<T> {
  const res = await fetch(buildPublicUrl(path, options?.cacheBust));
  if (isInvalidPublicResponse(res)) {
    throw new Error(options?.notFoundMessage ?? `${path} not found`);
  }
  return (await res.json()) as T;
}

export async function fetchPublicJsonOrDefault<T>(
  path: string,
  fallback: T,
  options?: { cacheBust?: boolean }
): Promise<T> {
  try {
    return await fetchPublicJson<T>(path, options);
  } catch {
    return fallback;
  }
}

export async function fetchPublicMarkdown(
  path: string,
  fallbackMarkdown: string,
  options?: { cacheBust?: boolean }
): Promise<string> {
  try {
    const res = await fetch(buildPublicUrl(path, options?.cacheBust));
    if (isInvalidPublicResponse(res)) {
      throw new Error('Markdown not found');
    }
    return stripFrontmatter(await res.text());
  } catch {
    return fallbackMarkdown;
  }
}