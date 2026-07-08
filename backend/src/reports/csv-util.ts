/**
 * Minimal CSV serialization - deliberately not a dependency. json2csv (the
 * obvious npm package for this) has shipped inconsistent/broken TypeScript
 * type declarations across its v6 alpha releases, which can break the build
 * entirely depending on exactly which version npm resolves. CSV formatting
 * is simple enough that hand-rolling it removes that entire failure mode.
 */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';

  const headers = Object.keys(rows[0]);
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];

  return lines.join('\n');
}
