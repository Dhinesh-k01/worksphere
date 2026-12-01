export const buildDrilldownUrl = (
  path: string,
  params: Record<string, string | number | boolean | undefined | null>
): string => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  });
  const query = qs.toString();
  return query ? `${path}?${query}` : path;
};
