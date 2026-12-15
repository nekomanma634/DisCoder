export const stripFrontmatter = (md: string): string =>
  md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

export const isAbortError = (err: unknown): boolean =>
  err instanceof DOMException && err.name === 'AbortError';

const isInvalidPublicResponse = (res: Response): boolean => {
  const contentType = res.headers.get('content-type') || '';
  return !res.ok || contentType.includes('text/html');
};

export const buildPublicUrl = (path: string, cacheBust = false): string => {
  const url = `${import.meta.env.BASE_URL}${path}`;
  return cacheBust ? `${url}?t=${Date.now()}` : url;
};

export interface FetchPublicOptions {
  cacheBust?: boolean;
  notFoundMessage?: string;
  signal?: AbortSignal;
}

export async function fetchPublicJson<T>(
  path: string,
  options?: FetchPublicOptions
): Promise<T> {
  const res = await fetch(buildPublicUrl(path, options?.cacheBust), {
    signal: options?.signal,
  });
  if (isInvalidPublicResponse(res)) {
    throw new Error(options?.notFoundMessage ?? `${path} not found`);
  }
  return (await res.json()) as T;
}

export async function fetchPublicJsonOrDefault<T>(
  path: string,
  fallback: T,
  options?: Omit<FetchPublicOptions, 'notFoundMessage'>
): Promise<T> {
  try {
    return await fetchPublicJson<T>(path, options);
  } catch (err) {
    if (isAbortError(err) || options?.signal?.aborted) throw err;
    return fallback;
  }
}

export async function fetchPublicMarkdown(
  path: string,
  fallbackMarkdown: string,
  options?: Omit<FetchPublicOptions, 'notFoundMessage'>
): Promise<string> {
  try {
    const res = await fetch(buildPublicUrl(path, options?.cacheBust), {
      signal: options?.signal,
    });
    if (isInvalidPublicResponse(res)) {
      throw new Error('Markdown not found');
    }
    return stripFrontmatter(await res.text());
  } catch (err) {
    if (isAbortError(err) || options?.signal?.aborted) throw err;
    return fallbackMarkdown;
  }
}